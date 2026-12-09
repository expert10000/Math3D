#!/usr/bin/env python3
import sys
import json
import base64
import traceback
import math
import os
import contextlib
from typing import Any, Dict, List, Optional, Tuple

if __package__ in (None, ""):
    _HERE = os.path.dirname(os.path.abspath(__file__))
    if _HERE not in sys.path:
        sys.path.insert(0, _HERE)
    from runtime import bootstrap_worker_paths, dependency_probe
else:
    from .runtime import bootstrap_worker_paths, dependency_probe

bootstrap_worker_paths()

WORKER_VERSION = "1.0.0"
PROTOCOL_VERSION = "2026-03-15"


def send(obj: Dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


def send_error(
    job_id: str,
    code: str,
    message: str,
    details: Optional[Any] = None,
    request_type: Optional[str] = None,
) -> None:
    payload: Dict[str, Any] = {
        "type": "error",
        "jobId": job_id or "",
        "ok": False,
        "code": code,
        "message": str(message),
        "error": {
            "code": code,
            "message": str(message),
            "details": details,
        },
    }
    if details is not None:
        payload["details"] = details
    if request_type:
        payload["requestType"] = request_type
    send(payload)


def send_binary(obj: Dict[str, Any], parts: List[Tuple[str, bytes]]) -> None:
    meta = dict(obj)
    meta["binary"] = [{"name": name, "bytes": len(data)} for name, data in parts]
    sys.stdout.write(json.dumps(meta) + "\n")
    sys.stdout.flush()
    for _name, data in parts:
        if data:
            sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def read_exact(count: int) -> bytes:
    if count <= 0:
        return b""
    out = bytearray()
    while len(out) < count:
        chunk = sys.stdin.buffer.read(count - len(out))
        if not chunk:
            raise EOFError("Unexpected EOF while reading binary payload")
        out.extend(chunk)
    return bytes(out)


def read_message() -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, bytes]], bool]:
    line = sys.stdin.buffer.readline()
    if not line:
        return None, None, True
    line = line.strip()
    if not line:
        return None, None, False
    try:
        msg = json.loads(line)
    except Exception as e:
        send_error("", "BAD_JSON", f"Bad JSON: {e}")
        return None, None, False
    payloads = None
    parts = msg.get("binary")
    if isinstance(parts, list):
        payloads = {}
        for part in parts:
            name = str(part.get("name", ""))
            size = int(part.get("bytes", 0) or 0)
            payloads[name] = read_exact(size)
    return msg, payloads, False

def b64_f32(arr) -> str:
    import numpy as np
    a = np.asarray(arr, dtype=np.float32)
    return base64.b64encode(a.tobytes(order="C")).decode("ascii")


def b64_u32(arr) -> str:
    import numpy as np
    a = np.asarray(arr, dtype=np.uint32)
    return base64.b64encode(a.tobytes(order="C")).decode("ascii")


def safe_lambdify(expr: str):
    import sympy as sp
    from sympy.parsing.sympy_parser import (
        parse_expr,
        standard_transformations,
        implicit_multiplication_application,
        convert_xor,
    )
    x, y, z = sp.symbols("x y z")
    allowed = {
        "x": x, "y": y, "z": z,
        "sin": sp.sin, "cos": sp.cos, "tan": sp.tan,
        "asin": sp.asin, "acos": sp.acos, "atan": sp.atan,
        "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh,
        "exp": sp.exp, "log": sp.log, "sqrt": sp.sqrt,
        "Abs": sp.Abs, "abs": sp.Abs,
        "pi": sp.pi, "e": sp.E,
        "min": sp.Min, "max": sp.Max,
    }
    transformations = standard_transformations + (implicit_multiplication_application, convert_xor)
    parsed = parse_expr(expr, local_dict=allowed, transformations=transformations)
    f = sp.lambdify((x, y, z), parsed, modules=["numpy"])
    return f


def norm3(a: float, b: float, c: float) -> float:
    return math.sqrt(a * a + b * b + c * c)


def bbox_center_radius(bmin: List[float], bmax: List[float]) -> Tuple[List[float], float]:
    cx = 0.5 * (bmin[0] + bmax[0])
    cy = 0.5 * (bmin[1] + bmax[1])
    cz = 0.5 * (bmin[2] + bmax[2])
    dx = (bmax[0] - bmin[0])
    dy = (bmax[1] - bmin[1])
    dz = (bmax[2] - bmin[2])
    r = 0.5 * norm3(dx, dy, dz)
    return [cx, cy, cz], r


def compute_scalar(name: Optional[str], f_xyz, pts_np):
    import numpy as np
    if not name:
        return None
    name = name.lower()
    if name == "f":
        return f_xyz(pts_np[:, 0], pts_np[:, 1], pts_np[:, 2]).astype(np.float32)
    if name in ("grad_norm", "grad", "gradnorm"):
        h = 1e-4
        x = pts_np[:, 0]
        y = pts_np[:, 1]
        z = pts_np[:, 2]
        fx1 = f_xyz(x + h, y, z)
        fx0 = f_xyz(x - h, y, z)
        fy1 = f_xyz(x, y + h, z)
        fy0 = f_xyz(x, y - h, z)
        fz1 = f_xyz(x, y, z + h)
        fz0 = f_xyz(x, y, z - h)
        gx = (fx1 - fx0) / (2 * h)
        gy = (fy1 - fy0) / (2 * h)
        gz = (fz1 - fz0) / (2 * h)
        return np.sqrt(gx * gx + gy * gy + gz * gz).astype(np.float32)
    return None


def is_truthy_env(name: str) -> bool:
    val = os.environ.get(name, "")
    return val.lower() in ("1", "true", "yes", "on", "y")


@contextlib.contextmanager
def redirect_stdout_to_stderr():
    saved = os.dup(1)
    try:
        os.dup2(2, 1)
        yield
    finally:
        os.dup2(saved, 1)
        os.close(saved)


def preflight_sample(f_xyz, iso: float, bmin: List[float], bmax: List[float], samples: int = 10):
    import numpy as np
    n = max(3, int(samples))
    xs = np.linspace(bmin[0], bmax[0], n, dtype=np.float64)
    ys = np.linspace(bmin[1], bmax[1], n, dtype=np.float64)
    zs = np.linspace(bmin[2], bmax[2], n, dtype=np.float64)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    try:
        vals = f_xyz(X, Y, Z) - iso
    except Exception:
        return {"ok": False, "count": int(X.size), "nonfinite": int(X.size)}
    vals = np.asarray(vals, dtype=np.float64)
    finite = np.isfinite(vals)
    nonfinite = int(finite.size - int(finite.sum()))
    if finite.any():
        vmin = float(np.nanmin(vals))
        vmax = float(np.nanmax(vals))
    else:
        vmin = float("nan")
        vmax = float("nan")
    return {"ok": True, "count": int(finite.size), "nonfinite": nonfinite, "min": vmin, "max": vmax}


def estimate_triangles_from_bbox(bmin: List[float], bmax: List[float], target_edge: float) -> int:
    if not target_edge or target_edge <= 0:
        return 0
    center, r = bbox_center_radius(bmin, bmax)
    _ = center
    area = 4.0 * math.pi * r * r
    tri_area = (math.sqrt(3.0) / 4.0) * (target_edge * target_edge)
    est = int(max(0.0, area / max(1e-12, tri_area)))
    return est


def handle_job(msg: Dict[str, Any]) -> None:
    job_id = msg.get("jobId", "")
    expr = msg.get("expr", "") or msg.get("f", "")
    if not expr:
        raise RuntimeError("Missing expr")
    iso = float(msg.get("iso", 0.0))

    bbox = msg.get("bbox") or msg.get("domain")
    if not bbox or "min" not in bbox or "max" not in bbox:
        raise RuntimeError("Missing bbox")

    bmin = [float(v) for v in bbox["min"]]
    bmax = [float(v) for v in bbox["max"]]
    quality = msg.get("quality", {})
    scalar = msg.get("scalar", None)

    send({"type": "progress", "jobId": job_id, "phase": "parse", "pct": 5, "msg": "parsing expression"})
    f_sym = safe_lambdify(expr)

    center, r = bbox_center_radius(bmin, bmax)
    pad = float(msg.get("boundingPad", 1.05))
    r2 = (r * pad) ** 2

    safe_scale = 1e6 * (1.0 + abs(iso))

    def g_eval(u):
        x = u[0] + center[0]
        y = u[1] + center[1]
        z = u[2] + center[2]
        try:
            v = float(f_sym(x, y, z) - iso)
        except Exception:
            return safe_scale
        if not math.isfinite(v):
            return safe_scale
        return v

    try:
        import pygalmesh
    except Exception:
        raise RuntimeError("pygalmesh not installed (robust meshing unavailable)")

    class ImplicitDomain(pygalmesh.DomainBase):
        def __init__(self):
            super().__init__()

        def eval(self, x):
            return g_eval(x)

        def get_bounding_sphere_squared_radius(self):
            return r2

    dom = ImplicitDomain()

    min_facet_angle = float(quality.get("minFacetAngle", 30.0))
    radius_bound = float(quality.get("radiusBound", quality.get("max_radius_surface_delaunay_ball", 0.1)))
    distance_bound = float(
        quality.get(
            "distanceBound",
            quality.get("max_facet_distance", quality.get("target_edge", 0.02)),
        )
    )
    if "target_edge" in quality:
        try:
            distance_bound = float(quality.get("target_edge"))
        except Exception:
            pass
    if distance_bound > 0 and radius_bound > 0:
        radius_bound = min(radius_bound, distance_bound)

    preflight_n = int(msg.get("preflightSamples", 10))
    preflight = preflight_sample(f_sym, iso, bmin, bmax, preflight_n)
    if preflight.get("count"):
        nonfinite = preflight.get("nonfinite", 0)
        count = preflight.get("count", 1)
        frac = 100.0 * float(nonfinite) / float(max(1, count))
        if nonfinite > 0:
            send({
                "type": "progress",
                "jobId": job_id,
                "phase": "preflight",
                "pct": 10,
                "msg": f"preflight: {nonfinite}/{count} non-finite ({frac:.1f}%)",
            })
        else:
            send({"type": "progress", "jobId": job_id, "phase": "preflight", "pct": 10, "msg": "preflight: OK"})

        vmin = preflight.get("min")
        vmax = preflight.get("max")
        if (
            isinstance(vmin, (int, float))
            and isinstance(vmax, (int, float))
            and math.isfinite(vmin)
            and math.isfinite(vmax)
        ):
            if vmin * vmax > 0:
                min_abs = min(abs(vmin), abs(vmax))
                tol = max(1e-4, 2.0 * distance_bound)
                if min_abs > tol:
                    raise RuntimeError(
                        f"No sign change in domain (f-iso min={vmin:.3g}, max={vmax:.3g}). "
                        "Expand the domain or adjust iso/expr."
                    )

    est_tris = estimate_triangles_from_bbox(bmin, bmax, distance_bound)
    send({
        "type": "progress",
        "jobId": job_id,
        "phase": "setup",
        "pct": 15,
        "msg": f"edge~{distance_bound:.4g}, radius~{radius_bound:.4g}, estTris~{est_tris}",
    })

    verbose_flag = bool(msg.get("verbose", False)) or is_truthy_env("MATH3D_CGAL_VERBOSE")

    send({"type": "progress", "jobId": job_id, "phase": "meshing", "pct": 20, "msg": "running CGAL surface mesher"})
    if verbose_flag:
        with redirect_stdout_to_stderr():
            mesh = pygalmesh.generate_surface_mesh(
                dom,
                min_facet_angle=min_facet_angle,
                max_radius_surface_delaunay_ball=radius_bound,
                max_facet_distance=distance_bound,
                verbose=True,
            )
    else:
        mesh = pygalmesh.generate_surface_mesh(
            dom,
            min_facet_angle=min_facet_angle,
            max_radius_surface_delaunay_ball=radius_bound,
            max_facet_distance=distance_bound,
            verbose=False,
        )

    import numpy as np
    pts = np.asarray(mesh.points, dtype=np.float32)
    if pts.ndim != 2 or pts.shape[1] != 3:
        raise RuntimeError("Mesh points array is invalid")
    pts += np.asarray(center, dtype=np.float32)

    tri = None
    if hasattr(mesh, "cells_dict") and isinstance(mesh.cells_dict, dict):
        tri = mesh.cells_dict.get("triangle")
    if tri is None and hasattr(mesh, "cells"):
        for cell in mesh.cells:
            if isinstance(cell, tuple) and len(cell) == 2:
                if cell[0] == "triangle":
                    tri = cell[1]
                    break
            else:
                cell_type = getattr(cell, "type", None)
                cell_data = getattr(cell, "data", None)
                if cell_type == "triangle":
                    tri = cell_data
                    break
    if tri is None:
        raise RuntimeError("Triangle cells not found in mesh")

    tri = np.asarray(tri, dtype=np.uint32)
    if tri.ndim != 2 or tri.shape[1] != 3:
        tri = tri.reshape(-1, 3)

    send({"type": "progress", "jobId": job_id, "phase": "encode", "pct": 90, "msg": "encoding buffers"})

    positions_b64 = b64_f32(pts.reshape(-1))
    indices_b64 = b64_u32(tri.reshape(-1))

    scalar_arr = compute_scalar(scalar, f_sym, pts) if scalar else None

    res = {
        "type": "result",
        "jobId": job_id,
        "ok": True,
        "positions_b64": positions_b64,
        "indices_b64": indices_b64,
        "vertexCount": int(pts.shape[0]),
        "triCount": int(tri.shape[0]),
    }
    if scalar_arr is not None:
        res["scalar_b64"] = b64_f32(scalar_arr)

    send(res)


def handle_health(msg: Dict[str, Any]) -> None:
    job_id = msg.get("jobId", "")
    probe = dependency_probe()
    dependencies = probe.get("dependencies") or {}
    if not probe.get("ok"):
        missing_required = [
            name
            for name, info in dependencies.items()
            if info and bool(info.get("required")) and not bool(info.get("ok"))
        ]
        detail = {
            "missingRequired": missing_required,
            "dependencies": dependencies,
            "optionalMissing": probe.get("optionalMissing", []),
        }
        send_error(
            job_id,
            "DEPENDENCY_MISSING",
            f"Python deps unavailable: missing required modules ({', '.join(missing_required)})",
            detail,
            "health",
        )
        return

    send(
        {
            "type": "health",
            "jobId": job_id,
            "ok": True,
            "version": WORKER_VERSION,
            "protocol": PROTOCOL_VERSION,
            "dependencies": dependencies,
            "optionalMissing": probe.get("optionalMissing", []),
        }
    )


def handle_validate_mesh(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    import numpy as np

    job_id = msg.get("jobId", "")
    if not payloads:
        raise RuntimeError("Missing mesh validation payloads")
    positions_raw = payloads.get("positions")
    indices_raw = payloads.get("indices")
    if not positions_raw or not indices_raw:
        raise RuntimeError("Missing mesh validation buffers")

    send({"type": "progress", "jobId": job_id, "phase": "validate", "pct": 5, "msg": "decoding mesh buffers"})
    positions = np.frombuffer(positions_raw, dtype=np.float32)
    indices = np.frombuffer(indices_raw, dtype=np.uint32)
    if positions.size % 3 or indices.size % 3:
        raise RuntimeError("Mesh validation requires complete positions and triangle indices")
    vertex_count = int(positions.size // 3)
    face_count = int(indices.size // 3)
    if vertex_count <= 0 or face_count <= 0:
        raise RuntimeError("Mesh validation requires non-empty indexed triangle mesh")
    pts = positions[: vertex_count * 3].reshape((-1, 3))
    faces = indices[: face_count * 3].reshape((-1, 3))

    send({"type": "progress", "jobId": job_id, "phase": "validate", "pct": 25, "msg": "checking faces and edges"})
    parent = list(range(vertex_count))
    rank = [0] * vertex_count

    def find(a: int) -> int:
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a: int, b: int) -> None:
        ra = find(a)
        rb = find(b)
        if ra == rb:
            return
        if rank[ra] < rank[rb]:
            parent[ra] = rb
        elif rank[ra] > rank[rb]:
            parent[rb] = ra
        else:
            parent[rb] = ra
            rank[ra] += 1

    edge_counts: Dict[Tuple[int, int], int] = {}
    edge_dirs: Dict[Tuple[int, int], List[Tuple[int, int]]] = {}
    seen_faces = set()
    invalid_faces = 0
    degenerate_faces = 0
    duplicate_faces = 0
    used_vertices = set()
    vertex_links: Dict[int, Dict[int, set]] = {}
    valid_face_indices = []

    for tri in faces:
        a = int(tri[0])
        b = int(tri[1])
        c = int(tri[2])
        if a < 0 or b < 0 or c < 0 or a >= vertex_count or b >= vertex_count or c >= vertex_count:
            invalid_faces += 1
            continue
        triangle = pts[[a, b, c]].astype(np.float64)
        if not np.isfinite(triangle).all():
            invalid_faces += 1
            continue
        if a == b or b == c or c == a:
            degenerate_faces += 1
            continue
        ab, ac = triangle[1] - triangle[0], triangle[2] - triangle[0]
        edge_scale_squared = max(float(np.dot(ab, ab)), float(np.dot(ac, ac)), float(np.dot(triangle[2] - triangle[1], triangle[2] - triangle[1])))
        if float(np.linalg.norm(np.cross(ab, ac))) <= np.finfo(np.float64).eps * edge_scale_squared * 16:
            degenerate_faces += 1
            continue
        valid_face_indices.append((a, b, c))
        for center, u, v in ((a, b, c), (b, c, a), (c, a, b)):
            link = vertex_links.setdefault(center, {})
            link.setdefault(u, set()).add(v)
            link.setdefault(v, set()).add(u)
        key_face = tuple(sorted((a, b, c)))
        if key_face in seen_faces:
            duplicate_faces += 1
        seen_faces.add(key_face)
        used_vertices.update((a, b, c))
        union(a, b)
        union(b, c)
        for u, v in ((a, b), (b, c), (c, a)):
            key = (u, v) if u < v else (v, u)
            edge_counts[key] = edge_counts.get(key, 0) + 1
            edge_dirs.setdefault(key, []).append((u, v))

    boundary_edges = sum(1 for count in edge_counts.values() if count == 1)
    non_manifold_edges = sum(1 for count in edge_counts.values() if count > 2)
    edge_count = len(edge_counts)
    component_roots = {find(v) for v in used_vertices}
    component_count = len(component_roots)

    inconsistent_orientation_edges = 0
    for incidences in edge_dirs.values():
        if len(incidences) != 2:
            continue
        if incidences[0] == incidences[1]:
            inconsistent_orientation_edges += 1

    non_manifold_vertices = 0
    for link in vertex_links.values():
        unseen = set(link)
        stack = [next(iter(unseen))]
        while stack:
            current = stack.pop()
            if current not in unseen:
                continue
            unseen.remove(current)
            stack.extend(link[current] & unseen)
        degrees = [len(neighbors) for neighbors in link.values()]
        if unseen or any(degree not in (1, 2) for degree in degrees) or degrees.count(1) not in (0, 2):
            non_manifold_vertices += 1
    invalid_vertices = int(np.count_nonzero(~np.isfinite(pts).all(axis=1)))
    manifold = (non_manifold_edges == 0 and non_manifold_vertices == 0 and invalid_faces == 0
                and invalid_vertices == 0 and degenerate_faces == 0 and duplicate_faces == 0
                and len(used_vertices) == vertex_count)
    watertight = manifold and boundary_edges == 0
    oriented = inconsistent_orientation_edges == 0

    send({"type": "progress", "jobId": job_id, "phase": "validate", "pct": 65, "msg": "sampling self-intersection broad phase"})
    options = msg.get("options", {}) if isinstance(msg.get("options", {}), dict) else {}
    sample_limit = int(options.get("selfIntersectionSampleLimit", 1200))
    sample_limit = max(0, min(sample_limit, 5000))
    valid_faces = np.asarray(valid_face_indices, dtype=np.uint32).reshape((-1, 3))
    sampled_faces = int(min(sample_limit, valid_faces.shape[0]))
    suspected_pairs = 0
    eps = 1e-7

    def segment_triangle_hit(p0, p1, t0, t1, t2) -> bool:
        direction = p1 - p0
        edge1 = t1 - t0
        edge2 = t2 - t0
        h = np.cross(direction, edge2)
        det = float(np.dot(edge1, h))
        if -eps < det < eps:
            return False
        inv_det = 1.0 / det
        s = p0 - t0
        u = inv_det * float(np.dot(s, h))
        if u < eps or u > 1.0 - eps:
            return False
        q = np.cross(s, edge1)
        v = inv_det * float(np.dot(direction, q))
        if v < eps or u + v > 1.0 - eps:
            return False
        t = inv_det * float(np.dot(edge2, q))
        return eps < t < 1.0 - eps

    def triangles_cross(a_pts, b_pts) -> bool:
        for i0, i1 in ((0, 1), (1, 2), (2, 0)):
            if segment_triangle_hit(a_pts[i0], a_pts[i1], b_pts[0], b_pts[1], b_pts[2]):
                return True
        for i0, i1 in ((0, 1), (1, 2), (2, 0)):
            if segment_triangle_hit(b_pts[i0], b_pts[i1], a_pts[0], a_pts[1], a_pts[2]):
                return True
        return False

    if sampled_faces > 1 and sample_limit > 0:
        if valid_faces.shape[0] > sampled_faces:
            sample_indices = np.linspace(0, valid_faces.shape[0] - 1, sampled_faces, dtype=np.int64)
            sampled = valid_faces[sample_indices]
        else:
            sampled = valid_faces
        tri_pts = pts[sampled]
        bmins = tri_pts.min(axis=1)
        bmaxs = tri_pts.max(axis=1)
        for i in range(sampled_faces):
            a_min = bmins[i]
            a_max = bmaxs[i]
            a_set = {int(sampled[i, 0]), int(sampled[i, 1]), int(sampled[i, 2])}
            for j in range(i + 1, sampled_faces):
                if a_max[0] < bmins[j, 0] or bmaxs[j, 0] < a_min[0]:
                    continue
                if a_max[1] < bmins[j, 1] or bmaxs[j, 1] < a_min[1]:
                    continue
                if a_max[2] < bmins[j, 2] or bmaxs[j, 2] < a_min[2]:
                    continue
                if a_set.intersection((int(sampled[j, 0]), int(sampled[j, 1]), int(sampled[j, 2]))):
                    continue
                if triangles_cross(tri_pts[i], tri_pts[j]):
                    suspected_pairs += 1

    diagnostics = [
        f"Watertight: {'yes' if watertight else 'no'}",
        f"Manifold: {'yes' if manifold else 'no'}",
        f"Connected components: {component_count}",
        f"Boundary edges: {boundary_edges}",
        f"Non-manifold edges: {non_manifold_edges}",
        f"Non-manifold vertices: {non_manifold_vertices}",
        f"Non-finite vertices: {invalid_vertices}",
        f"Invalid faces: {invalid_faces}",
        f"Degenerate faces: {degenerate_faces}",
        f"Duplicate faces: {duplicate_faces}",
        f"Orientation-consistent winding: {'yes' if oriented else 'no'}",
        f"Self-intersection broad phase: {suspected_pairs} suspected pair(s) from {sampled_faces} sampled faces",
    ]
    warnings = ["Validation uses NumPy incidence and sampled segment-triangle tests, not an exact CGAL intersection predicate. Coplanar and boundary contacts are not certified."]
    if not watertight:
        warnings.append("Mesh is not watertight.")
    if not manifold:
        warnings.append("Mesh is not manifold or contains invalid/degenerate faces.")
    if component_count > 1:
        warnings.append(f"Mesh has {component_count} connected components.")
    if not oriented:
        warnings.append(f"Mesh has {inconsistent_orientation_edges} inconsistent shared-edge orientation(s).")
    if suspected_pairs > 0:
        warnings.append("Possible self-intersections detected by sampled AABB broad phase.")
    if valid_faces.shape[0] > sampled_faces:
        warnings.append("Self-intersection check was sampled; increase the limit for deeper inspection.")

    send(
        {
            "type": "cgal_validate_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": vertex_count,
            "faceCount": face_count,
            "edgeCount": edge_count,
            "componentCount": component_count,
            "boundaryEdgeCount": boundary_edges,
            "nonManifoldEdgeCount": non_manifold_edges,
            "invalidFaceCount": invalid_faces,
            "degenerateFaceCount": degenerate_faces,
            "duplicateFaceCount": duplicate_faces,
            "watertight": watertight,
            "manifold": manifold,
            "oriented": oriented,
            "selfIntersection": {
                "checked": sample_limit > 0,
                "suspectedPairs": suspected_pairs,
                "sampledFaces": sampled_faces,
                "truncated": valid_faces.shape[0] > sampled_faces,
                "complete": False,
                "method": "numpy-sampled-segment-triangle",
            },
            "diagnostics": diagnostics,
            "warnings": warnings,
        }
    )


def handle_repair_mesh(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    import numpy as np

    job_id = msg.get("jobId", "")
    if not payloads:
        raise RuntimeError("Missing mesh repair payloads")
    positions_raw = payloads.get("positions")
    indices_raw = payloads.get("indices")
    if not positions_raw or not indices_raw:
        raise RuntimeError("Missing mesh repair buffers")

    options = msg.get("options", {}) if isinstance(msg.get("options", {}), dict) else {}
    remove_degenerate = bool(options.get("removeDegenerateFaces", True))
    remove_duplicate = bool(options.get("removeDuplicateFaces", True))
    compact_vertices = bool(options.get("compactVertices", True))
    orient_faces = bool(options.get("orientFaces", True))
    fill_small_holes = bool(options.get("fillSmallHoles", True))
    max_hole_edges = int(options.get("maxHoleEdges", 3) or 3)
    max_hole_edges = max(3, min(12, max_hole_edges))

    send({"type": "progress", "jobId": job_id, "phase": "repair", "pct": 5, "msg": "decoding mesh buffers"})
    positions = np.frombuffer(positions_raw, dtype=np.float32)
    indices = np.frombuffer(indices_raw, dtype=np.uint32)
    vertex_count = int(positions.size // 3)
    face_count = int(indices.size // 3)
    if vertex_count <= 0 or face_count <= 0:
        raise RuntimeError("Mesh repair requires non-empty indexed triangle mesh")

    pts = positions[: vertex_count * 3].reshape((-1, 3)).astype(np.float32, copy=True)
    faces_in = indices[: face_count * 3].reshape((-1, 3))

    send({"type": "progress", "jobId": job_id, "phase": "repair", "pct": 20, "msg": "filtering invalid faces"})
    repaired_faces: List[List[int]] = []
    seen_faces = set()
    removed_invalid = 0
    removed_degenerate = 0
    removed_duplicate = 0
    area_eps = 1e-18

    for tri in faces_in:
        a = int(tri[0])
        b = int(tri[1])
        c = int(tri[2])
        if a < 0 or b < 0 or c < 0 or a >= vertex_count or b >= vertex_count or c >= vertex_count:
            removed_invalid += 1
            continue
        degenerate = a == b or b == c or c == a
        if not degenerate:
            pa = pts[a]
            pb = pts[b]
            pc = pts[c]
            degenerate = float(np.dot(np.cross(pb - pa, pc - pa), np.cross(pb - pa, pc - pa))) <= area_eps
        if degenerate and remove_degenerate:
            removed_degenerate += 1
            continue
        key_face = tuple(sorted((a, b, c)))
        if remove_duplicate and key_face in seen_faces:
            removed_duplicate += 1
            continue
        seen_faces.add(key_face)
        repaired_faces.append([a, b, c])

    if not repaired_faces:
        raise RuntimeError("Repair removed every face; mesh has no valid triangles")
    faces = np.asarray(repaired_faces, dtype=np.uint32)

    def compact(pts_in, faces_in_arr):
        used = np.unique(faces_in_arr.reshape(-1))
        if used.size == pts_in.shape[0]:
            return pts_in, faces_in_arr, 0
        remap = np.full((pts_in.shape[0],), -1, dtype=np.int64)
        remap[used.astype(np.int64)] = np.arange(used.size, dtype=np.int64)
        compacted_faces = remap[faces_in_arr.astype(np.int64)].astype(np.uint32)
        compacted_pts = pts_in[used.astype(np.int64)].astype(np.float32, copy=True)
        return compacted_pts, compacted_faces, int(pts_in.shape[0] - compacted_pts.shape[0])

    removed_unused = 0
    if compact_vertices:
        send({"type": "progress", "jobId": job_id, "phase": "repair", "pct": 40, "msg": "compacting unused vertices"})
        pts, faces, removed_unused = compact(pts, faces)

    def directed_edge(face, key):
        a, b, c = int(face[0]), int(face[1]), int(face[2])
        for u, v in ((a, b), (b, c), (c, a)):
            if (u, v) == key or (v, u) == key:
                return (u, v)
        return None

    oriented_components = 0
    if orient_faces and faces.shape[0] > 0:
        send({"type": "progress", "jobId": job_id, "phase": "repair", "pct": 55, "msg": "orienting connected components"})
        edge_to_faces: Dict[Tuple[int, int], List[int]] = {}
        for fi, tri in enumerate(faces):
            a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
            for u, v in ((a, b), (b, c), (c, a)):
                key = (u, v) if u < v else (v, u)
                edge_to_faces.setdefault(key, []).append(fi)
        adjacency: List[List[Tuple[int, Tuple[int, int]]]] = [[] for _ in range(int(faces.shape[0]))]
        for key, incident in edge_to_faces.items():
            if len(incident) != 2:
                continue
            f0, f1 = incident[0], incident[1]
            adjacency[f0].append((f1, key))
            adjacency[f1].append((f0, key))
        visited = np.zeros((faces.shape[0],), dtype=np.bool_)
        for start in range(int(faces.shape[0])):
            if visited[start]:
                continue
            oriented_components += 1
            visited[start] = True
            queue = [start]
            while queue:
                current = queue.pop(0)
                for neighbor, key in adjacency[current]:
                    if visited[neighbor]:
                        continue
                    cur_dir = directed_edge(faces[current], key)
                    nbr_dir = directed_edge(faces[neighbor], key)
                    if cur_dir is not None and nbr_dir is not None and cur_dir == nbr_dir:
                        faces[neighbor] = faces[neighbor][[0, 2, 1]]
                    visited[neighbor] = True
                    queue.append(neighbor)

    def edge_counts_for(mesh_faces):
        counts: Dict[Tuple[int, int], int] = {}
        for tri in mesh_faces:
            a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
            for u, v in ((a, b), (b, c), (c, a)):
                key = (u, v) if u < v else (v, u)
                counts[key] = counts.get(key, 0) + 1
        return counts

    filled_holes = 0
    if fill_small_holes:
        send({"type": "progress", "jobId": job_id, "phase": "repair", "pct": 72, "msg": "filling tiny boundary loops"})
        counts = edge_counts_for(faces)
        boundary_edges = {key for key, count in counts.items() if count == 1}
        adjacency: Dict[int, List[int]] = {}
        for a, b in boundary_edges:
            adjacency.setdefault(a, []).append(b)
            adjacency.setdefault(b, []).append(a)

        unused_edges = set(boundary_edges)
        additions: List[List[int]] = []
        while unused_edges:
            first = next(iter(unused_edges))
            unused_edges.remove(first)
            start, current = first
            prev = start
            loop = [start, current]
            closed = False
            while len(loop) <= max_hole_edges + 1:
                if len(loop) >= 3:
                    close_key = (current, start) if current < start else (start, current)
                    if close_key in unused_edges:
                        unused_edges.remove(close_key)
                        closed = True
                        break
                candidates = []
                for nxt in adjacency.get(current, []):
                    if nxt == prev:
                        continue
                    key = (current, nxt) if current < nxt else (nxt, current)
                    if key in unused_edges:
                        candidates.append(nxt)
                if not candidates:
                    break
                nxt = candidates[0]
                key = (current, nxt) if current < nxt else (nxt, current)
                unused_edges.remove(key)
                loop.append(nxt)
                prev, current = current, nxt
            if closed and 3 <= len(loop) <= max_hole_edges:
                existing = {tuple(sorted(map(int, tri))) for tri in faces}
                added_for_loop = 0
                for i in range(1, len(loop) - 1):
                    tri = [int(loop[0]), int(loop[i]), int(loop[i + 1])]
                    key_face = tuple(sorted(tri))
                    if key_face in existing:
                        continue
                    existing.add(key_face)
                    additions.append(tri)
                    added_for_loop += 1
                if added_for_loop > 0:
                    filled_holes += 1
        if additions:
            faces = np.vstack([faces, np.asarray(additions, dtype=np.uint32)])

    send({"type": "progress", "jobId": job_id, "phase": "repair", "pct": 88, "msg": "computing normals"})
    normals = np.zeros_like(pts, dtype=np.float32)
    for tri in faces:
        a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
        normal = np.cross(pts[b] - pts[a], pts[c] - pts[a])
        normals[a] += normal
        normals[b] += normal
        normals[c] += normal
    lengths = np.linalg.norm(normals, axis=1)
    nz = lengths > 1e-20
    normals[nz] /= lengths[nz, None]

    final_counts = edge_counts_for(faces)
    final_boundary_edges = sum(1 for count in final_counts.values() if count == 1)
    final_non_manifold_edges = sum(1 for count in final_counts.values() if count > 2)
    diagnostics = [
        f"Removed invalid faces: {removed_invalid}",
        f"Removed degenerate faces: {removed_degenerate}",
        f"Removed duplicate faces: {removed_duplicate}",
        f"Removed unused vertices: {removed_unused}",
        f"Oriented components: {oriented_components}",
        f"Filled small holes: {filled_holes}",
        f"Remaining boundary edges: {final_boundary_edges}",
        f"Remaining non-manifold edges: {final_non_manifold_edges}",
    ]
    warnings = []
    if final_boundary_edges > 0:
        warnings.append("Mesh still has boundary edges after conservative repair.")
    if final_non_manifold_edges > 0:
        warnings.append("Mesh still has non-manifold edges after conservative repair.")
    if not fill_small_holes:
        warnings.append("Small hole filling was disabled.")

    pts_out = np.asarray(pts, dtype=np.float32)
    faces_out = np.asarray(faces, dtype=np.uint32)
    normals_out = np.asarray(normals, dtype=np.float32)
    send_binary(
        {
            "type": "cgal_repair_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": int(pts_out.shape[0]),
            "triCount": int(faces_out.shape[0]),
            "repair": {
                "inputVertices": vertex_count,
                "inputFaces": face_count,
                "outputVertices": int(pts_out.shape[0]),
                "outputFaces": int(faces_out.shape[0]),
                "removedInvalidFaces": removed_invalid,
                "removedDegenerateFaces": removed_degenerate,
                "removedDuplicateFaces": removed_duplicate,
                "removedUnusedVertices": removed_unused,
                "orientedComponents": oriented_components,
                "filledHoles": filled_holes,
                "diagnostics": diagnostics,
                "warnings": warnings,
            },
        },
        [
            ("positions", pts_out.tobytes(order="C")),
            ("indices", faces_out.tobytes(order="C")),
            ("normals", normals_out.tobytes(order="C")),
        ],
    )


def handle_remesh_mesh(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    import numpy as np

    job_id = msg.get("jobId", "")
    if not payloads:
        raise RuntimeError("Missing mesh remesh payloads")
    positions_raw = payloads.get("positions")
    indices_raw = payloads.get("indices")
    if not positions_raw or not indices_raw:
        raise RuntimeError("Missing mesh remesh buffers")

    options = msg.get("options", {}) if isinstance(msg.get("options", {}), dict) else {}
    target_edge = float(options.get("targetEdgeLength", 0.0) or 0.0)
    iterations = int(options.get("iterations", 1))
    iterations = max(0, min(6, iterations))
    preserve_sharp = bool(options.get("preserveSharpEdges", True))
    smooth_iterations = int(options.get("smoothIterations", iterations))
    smooth_iterations = max(0, min(8, smooth_iterations))

    send({"type": "progress", "jobId": job_id, "phase": "remesh", "pct": 5, "msg": "decoding mesh buffers"})
    positions = np.frombuffer(positions_raw, dtype=np.float32)
    indices = np.frombuffer(indices_raw, dtype=np.uint32)
    if positions.size % 3 or indices.size % 3:
        raise RuntimeError("Remesh requires complete positions and triangle indices")
    if not np.isfinite(positions).all():
        raise RuntimeError("Remesh requires finite positions")
    vertex_count = int(positions.size // 3)
    face_count = int(indices.size // 3)
    if vertex_count <= 0 or face_count <= 0:
        raise RuntimeError("Mesh remesh requires non-empty indexed triangle mesh")

    if np.any(indices >= vertex_count):
        raise RuntimeError("Remesh triangle index is out of range")

    pts = positions[: vertex_count * 3].reshape((-1, 3)).astype(np.float32, copy=True)
    faces = indices[: face_count * 3].reshape((-1, 3)).astype(np.uint32, copy=True)

    def edge_lengths(sample_faces):
        values = []
        limit = min(int(sample_faces.shape[0]), 50000)
        if limit <= 0:
            return values
        step = max(1, int(sample_faces.shape[0] // limit))
        for tri in sample_faces[::step]:
            a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
            if a >= pts.shape[0] or b >= pts.shape[0] or c >= pts.shape[0]:
                continue
            values.append(float(np.linalg.norm(pts[a] - pts[b])))
            values.append(float(np.linalg.norm(pts[b] - pts[c])))
            values.append(float(np.linalg.norm(pts[c] - pts[a])))
        return values

    sampled_lengths = edge_lengths(faces)
    if target_edge <= 0 or not np.isfinite(target_edge):
        target_edge = float(np.median(np.asarray(sampled_lengths, dtype=np.float64))) if sampled_lengths else 1.0
    target_edge = max(1e-9, target_edge)

    def edge_counts_for(mesh_faces):
        counts: Dict[Tuple[int, int], int] = {}
        for tri in mesh_faces:
            a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
            for u, v in ((a, b), (b, c), (c, a)):
                key = (u, v) if u < v else (v, u)
                counts[key] = counts.get(key, 0) + 1
        return counts

    send({"type": "progress", "jobId": job_id, "phase": "remesh", "pct": 20, "msg": "splitting long edges"})
    split_edges = 0
    max_faces = max(int(face_count), min(1_000_000, int(face_count * 8)))
    warnings: List[str] = []
    for iteration in range(iterations):
        # Mark edges globally, then split every incident face. Per-face longest-edge
        # choices leave T-junctions when neighboring faces choose different edges.
        threshold = target_edge * 1.35
        marked = {}
        extra_faces = 0
        for tri in faces:
            a, b, c = map(int, tri)
            for u, v in ((a, b), (b, c), (c, a)):
                key = (min(u, v), max(u, v))
                if float(np.linalg.norm(pts[u].astype(np.float64) - pts[v])) > threshold:
                    marked[key] = None
                    extra_faces += 1
        changed = bool(marked)
        if not changed:
            break
        if int(faces.shape[0]) + extra_faces > max_faces:
            warnings.append("Remesh stopped before a conforming split would exceed the face-growth limit.")
            break
        points_list = pts.tolist()
        for u, v in marked:
            marked[(u, v)] = len(points_list)
            points_list.append(((pts[u].astype(np.float64) + pts[v]) * 0.5).tolist())
        split_edges += len(marked)
        new_faces = []
        for tri in faces:
            a, b, c = map(int, tri)
            children = [[a, b, c]]
            for u, v in ((a, b), (b, c), (c, a)):
                midpoint = marked.get((min(u, v), max(u, v)))
                if midpoint is None:
                    continue
                for index, child in enumerate(children):
                    for edge in range(3):
                        x, y, z = child[edge], child[(edge + 1) % 3], child[(edge + 2) % 3]
                        if (x == u and y == v) or (x == v and y == u):
                            children[index:index + 1] = [[x, midpoint, z], [midpoint, y, z]]
                            break
                    else:
                        continue
                    break
            new_faces.extend(children)
        pts = np.asarray(points_list, dtype=np.float32)
        faces = np.asarray(new_faces, dtype=np.uint32)
        pct = 20 + int(((iteration + 1) / max(1, iterations)) * 35)
        send({"type": "progress", "jobId": job_id, "phase": "remesh", "pct": pct, "msg": f"split pass {iteration + 1}/{iterations}"})
        if not changed:
            break
        if int(faces.shape[0]) >= max_faces:
            warnings.append("Remesh stopped at the conservative face-growth limit.")
            break

    send({"type": "progress", "jobId": job_id, "phase": "remesh", "pct": 62, "msg": "smoothing remeshed surface"})
    edge_counts = edge_counts_for(faces)
    preserved = set()
    if preserve_sharp:
        edge_normals = {}
        for tri in faces:
            a, b, c = map(int, tri)
            normal = np.cross(pts[b].astype(np.float64) - pts[a], pts[c].astype(np.float64) - pts[a])
            length = float(np.linalg.norm(normal))
            normal = normal / length if length > 0 else normal
            for u, v in ((a, b), (b, c), (c, a)):
                edge_normals.setdefault((min(u, v), max(u, v)), []).append(normal)
        for key, count in edge_counts.items():
            normals = edge_normals[key]
            if count != 2 or float(np.dot(normals[0], normals[1])) < math.cos(math.radians(30)):
                preserved.update(key)

    smoothed_vertices = 0
    if smooth_iterations > 0:
        adjacency: List[set] = [set() for _ in range(int(pts.shape[0]))]
        for tri in faces:
            a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
            adjacency[a].update((b, c))
            adjacency[b].update((a, c))
            adjacency[c].update((a, b))
        movable = [idx for idx, neighbors in enumerate(adjacency) if neighbors and idx not in preserved]
        smoothed_vertices = len(movable)
        for _ in range(smooth_iterations):
            new_pts = pts.copy()
            for idx in movable:
                neighbors = list(adjacency[idx])
                avg = np.mean(pts[neighbors], axis=0)
                new_pts[idx] = pts[idx] * 0.65 + avg * 0.35
            pts = new_pts

    send({"type": "progress", "jobId": job_id, "phase": "remesh", "pct": 86, "msg": "computing normals"})
    normals = np.zeros_like(pts, dtype=np.float32)
    for tri in faces:
        a, b, c = int(tri[0]), int(tri[1]), int(tri[2])
        normal = np.cross(pts[b] - pts[a], pts[c] - pts[a])
        normals[a] += normal
        normals[b] += normal
        normals[c] += normal
    lengths = np.linalg.norm(normals, axis=1)
    nz = lengths > 1e-20
    normals[nz] /= lengths[nz, None]

    final_counts = edge_counts_for(faces)
    boundary_edges = sum(1 for count in final_counts.values() if count == 1)
    non_manifold_edges = sum(1 for count in final_counts.values() if count > 2)
    diagnostics = [
        f"Target edge length: {target_edge:.6g}",
        f"Split edges: {split_edges}",
        f"Smoothed vertices per pass: {smoothed_vertices}",
        f"Preserved boundary/non-manifold/sharp vertices: {len(preserved)}",
        f"Remaining boundary edges: {boundary_edges}",
        f"Remaining non-manifold edges: {non_manifold_edges}",
    ]
    if split_edges == 0:
        warnings.append("No long edges exceeded the target threshold; remesh mostly smoothed the existing mesh.")
    if non_manifold_edges > 0:
        warnings.append("Remeshed mesh still has non-manifold edges.")

    pts_out = np.asarray(pts, dtype=np.float32)
    faces_out = np.asarray(faces, dtype=np.uint32)
    normals_out = np.asarray(normals, dtype=np.float32)
    send_binary(
        {
            "type": "cgal_remesh_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": int(pts_out.shape[0]),
            "triCount": int(faces_out.shape[0]),
            "remesh": {
                "inputVertices": vertex_count,
                "inputFaces": face_count,
                "outputVertices": int(pts_out.shape[0]),
                "outputFaces": int(faces_out.shape[0]),
                "targetEdgeLength": target_edge,
                "iterations": iterations,
                "splitEdges": split_edges,
                "smoothedVertices": smoothed_vertices,
                "preservedVertices": len(preserved),
                "diagnostics": diagnostics,
                "warnings": warnings,
            },
        },
        [
            ("positions", pts_out.tobytes(order="C")),
            ("indices", faces_out.tobytes(order="C")),
            ("normals", normals_out.tobytes(order="C")),
        ],
    )


def handle_geodesic_heat(msg: Dict[str, Any]) -> None:
    job_id = msg.get("jobId", "")
    mesh = msg.get("mesh") or {}
    V = mesh.get("V")
    F = mesh.get("F")
    if V is None or F is None:
        raise RuntimeError("Missing mesh V/F for geodesic heat")
    source = msg.get("source")
    target = msg.get("target")
    if not source or not target:
        raise RuntimeError("Missing source/target for geodesic heat")

    import numpy as np
    from geodesic.heat import heat_geodesic

    V_np = np.asarray(V, dtype=np.float64)
    F_np = np.asarray(F, dtype=np.int32)
    if V_np.ndim != 2 or V_np.shape[1] != 3:
        raise RuntimeError("V must be Nx3")
    if F_np.ndim != 2 or F_np.shape[1] != 3:
        raise RuntimeError("F must be Mx3")
    face_count = int(F_np.shape[0])
    src_face = int(source.get("face", -1))
    tgt_face = int(target.get("face", -1))
    if src_face < 0 or src_face >= face_count or tgt_face < 0 or tgt_face >= face_count:
        raise RuntimeError("Source/target face out of range")

    options = msg.get("options", {}) or {}
    res = heat_geodesic(V_np, F_np, source, target, options)
    res["type"] = "geodesic_heat_result"
    res["jobId"] = job_id
    send(res)


def handle_geodesic_surface_path(msg: Dict[str, Any]) -> None:
    job_id = msg.get("jobId", "")
    mesh = msg.get("mesh") or {}
    V = mesh.get("V")
    F = mesh.get("F")
    if V is None or F is None:
        raise RuntimeError("Missing mesh V/F for CGAL surface shortest path")
    sources = msg.get("sources")
    target = msg.get("target")
    if not isinstance(sources, list) or not sources or not target:
        raise RuntimeError("Missing sources/target for CGAL surface shortest path")

    import numpy as np
    from geodesic.surface_path import cgal_surface_shortest_path

    result = cgal_surface_shortest_path(
        np.asarray(V, dtype=np.float64),
        np.asarray(F, dtype=np.int64),
        sources,
        target,
    )
    result["type"] = "geodesic_surface_path_result"
    result["jobId"] = job_id
    send(result)


def handle_vtk_preview(msg: Dict[str, Any]) -> None:
    job_id = msg.get("jobId", "")
    expr = msg.get("expr", "") or msg.get("f", "")
    if not expr:
        raise RuntimeError("Missing expr for vtk preview")
    iso = float(msg.get("iso", 0.0))
    bbox = msg.get("bbox") or msg.get("domain")
    if not bbox or "min" not in bbox or "max" not in bbox:
        raise RuntimeError("Missing bbox for vtk preview")
    bmin = [float(v) for v in bbox["min"]]
    bmax = [float(v) for v in bbox["max"]]

    resolution = int(msg.get("resolution", 80))
    resolution = max(8, min(220, resolution))

    try:
        import numpy as np
        import vtk
        from vtk.util import numpy_support as nps
    except Exception as e:
        raise RuntimeError(f"VTK preview requires numpy+vtk: {e}")

    send({"type": "progress", "jobId": job_id, "phase": "parse", "pct": 5, "msg": "parsing expression"})
    f_sym = safe_lambdify(expr)

    xs = np.linspace(bmin[0], bmax[0], resolution, dtype=np.float32)
    ys = np.linspace(bmin[1], bmax[1], resolution, dtype=np.float32)
    zs = np.linspace(bmin[2], bmax[2], resolution, dtype=np.float32)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    try:
        vals = f_sym(X, Y, Z).astype(np.float32) - np.float32(iso)
    except Exception as e:
        raise RuntimeError(f"Failed to evaluate expression on grid: {e}")

    safe_scale = np.float32(1e6 * (1.0 + abs(iso)))
    vals = np.where(np.isfinite(vals), vals, safe_scale).astype(np.float32, copy=False)

    img = vtk.vtkImageData()
    img.SetDimensions(resolution, resolution, resolution)
    dx = (bmax[0] - bmin[0]) / max(1, resolution - 1)
    dy = (bmax[1] - bmin[1]) / max(1, resolution - 1)
    dz = (bmax[2] - bmin[2]) / max(1, resolution - 1)
    img.SetOrigin(bmin[0], bmin[1], bmin[2])
    img.SetSpacing(dx, dy, dz)

    flat = vals.ravel(order="F")
    scalars = nps.numpy_to_vtk(flat, deep=1, array_type=vtk.VTK_FLOAT)
    img.GetPointData().SetScalars(scalars)

    send({"type": "progress", "jobId": job_id, "phase": "meshing", "pct": 35, "msg": "running VTK flying edges"})
    if hasattr(vtk, "vtkFlyingEdges3D"):
        fe = vtk.vtkFlyingEdges3D()
        fe.SetInputData(img)
        fe.SetValue(0, 0.0)
        fe.Update()
        poly = fe.GetOutput()
    else:
        mc = vtk.vtkMarchingCubes()
        mc.SetInputData(img)
        mc.SetValue(0, 0.0)
        mc.Update()
        poly = mc.GetOutput()

    target_faces = msg.get("targetFaces")
    target_reduction = msg.get("targetReduction")
    if target_faces or target_reduction:
        try:
            tri = vtk_triangles_only(poly)
            face_count = max(1, int(tri.GetNumberOfPolys()))
            reduction = None
            if isinstance(target_faces, (int, float)) and target_faces > 0:
                reduction = 1.0 - float(target_faces) / float(face_count)
            if reduction is None:
                reduction = float(target_reduction or 0.5)
            reduction = min(max(reduction, 0.0), 0.95)
            dec = vtk.vtkDecimatePro()
            dec.SetInputData(tri)
            dec.SetTargetReduction(reduction)
            dec.PreserveTopologyOn()
            dec.BoundaryVertexDeletionOff()
            dec.Update()
            poly = dec.GetOutput()
        except Exception:
            pass

    send({"type": "progress", "jobId": job_id, "phase": "encode", "pct": 85, "msg": "encoding buffers"})
    pos_out, idx_out, normals_out, vcount, tcount = vtk_poly_to_buffers(poly, True)
    parts: List[Tuple[str, bytes]] = [("positions", pos_out), ("indices", idx_out)]
    if normals_out:
        parts.append(("normals", normals_out))

    send_binary(
        {
            "type": "vtk_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": vcount,
            "triCount": tcount,
        },
        parts,
    )


def handle_volume_slice(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    dims = msg.get("dims") or msg.get("dimensions")
    if not dims or len(dims) != 3:
        raise RuntimeError("Missing dims for volume slice")
    if not payloads or "scalars" not in payloads:
        raise RuntimeError("Missing scalars payload for volume slice")

    spacing = msg.get("spacing") or [1.0, 1.0, 1.0]
    origin = msg.get("origin") or [0.0, 0.0, 0.0]
    plane = msg.get("plane") or None
    window = msg.get("window") or None

    try:
        import numpy as np
        import vtk
        from vtk.util import numpy_support as nps
    except Exception as e:
        raise RuntimeError(f"VTK volume slice requires numpy+vtk: {e}")

    nx, ny, nz = [int(v) for v in dims]
    total = max(0, nx * ny * nz)
    scalars_np = np.frombuffer(payloads["scalars"], dtype=np.float32)
    if scalars_np.size < total:
        raise RuntimeError("Scalars buffer too small for volume slice")
    if scalars_np.size > total:
        scalars_np = scalars_np[:total]

    img = vtk.vtkImageData()
    img.SetDimensions(nx, ny, nz)
    img.SetSpacing(float(spacing[0]), float(spacing[1]), float(spacing[2]))
    img.SetOrigin(float(origin[0]), float(origin[1]), float(origin[2]))
    scalars_vtk = nps.numpy_to_vtk(scalars_np, deep=1, array_type=vtk.VTK_FLOAT)
    img.GetPointData().SetScalars(scalars_vtk)

    def normalize_vec(vec, fallback):
        try:
            v = [float(vec[0]), float(vec[1]), float(vec[2])]
        except Exception:
            return fallback
        n = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
        if n <= 0:
            return fallback
        return [v[0] / n, v[1] / n, v[2] / n]

    if plane:
        center = plane.get("center") or [0.0, 0.0, 0.0]
        u = normalize_vec(plane.get("u"), [1.0, 0.0, 0.0])
        v = normalize_vec(plane.get("v"), [0.0, 1.0, 0.0])
        n = normalize_vec(plane.get("normal"), [0.0, 0.0, 1.0])
        width_world = float(plane.get("width", 0.0) or 0.0)
        height_world = float(plane.get("height", 0.0) or 0.0)
        resolution = plane.get("resolution") or plane.get("dims")
        width = int(resolution[0]) if resolution and len(resolution) >= 2 else max(1, nx)
        height = int(resolution[1]) if resolution and len(resolution) >= 2 else max(1, ny)
    else:
        axis = str(msg.get("axis", "z")).lower()
        index = int(msg.get("index", 0))
        if axis == "x":
            idx = max(0, min(nx - 1, index))
            width, height = ny, nz
            u = [0.0, 1.0, 0.0]
            v = [0.0, 0.0, 1.0]
            n = [1.0, 0.0, 0.0]
            center = [
                float(origin[0] + idx * spacing[0]),
                float(origin[1] + (ny - 1) * spacing[1] * 0.5),
                float(origin[2] + (nz - 1) * spacing[2] * 0.5),
            ]
            width_world = max(0.0, (ny - 1) * float(spacing[1]))
            height_world = max(0.0, (nz - 1) * float(spacing[2]))
        elif axis == "y":
            idx = max(0, min(ny - 1, index))
            width, height = nx, nz
            u = [1.0, 0.0, 0.0]
            v = [0.0, 0.0, 1.0]
            n = [0.0, 1.0, 0.0]
            center = [
                float(origin[0] + (nx - 1) * spacing[0] * 0.5),
                float(origin[1] + idx * spacing[1]),
                float(origin[2] + (nz - 1) * spacing[2] * 0.5),
            ]
            width_world = max(0.0, (nx - 1) * float(spacing[0]))
            height_world = max(0.0, (nz - 1) * float(spacing[2]))
        else:
            idx = max(0, min(nz - 1, index))
            width, height = nx, ny
            u = [1.0, 0.0, 0.0]
            v = [0.0, 1.0, 0.0]
            n = [0.0, 0.0, 1.0]
            center = [
                float(origin[0] + (nx - 1) * spacing[0] * 0.5),
                float(origin[1] + (ny - 1) * spacing[1] * 0.5),
                float(origin[2] + idx * spacing[2]),
            ]
            width_world = max(0.0, (nx - 1) * float(spacing[0]))
            height_world = max(0.0, (ny - 1) * float(spacing[1]))

    width = max(1, int(width))
    height = max(1, int(height))
    spacing_u = width_world / (width - 1) if width > 1 else max(width_world, 1.0)
    spacing_v = height_world / (height - 1) if height > 1 else max(height_world, 1.0)

    axes = vtk.vtkMatrix4x4()
    for i in range(3):
        axes.SetElement(i, 0, float(u[i]))
        axes.SetElement(i, 1, float(v[i]))
        axes.SetElement(i, 2, float(n[i]))
        axes.SetElement(i, 3, float(center[i]))

    reslice = vtk.vtkImageReslice()
    reslice.SetInputData(img)
    reslice.SetOutputDimensionality(2)
    reslice.SetInterpolationModeToLinear()
    reslice.SetResliceAxes(axes)
    reslice.SetOutputOrigin(-0.5 * width_world, -0.5 * height_world, 0.0)
    reslice.SetOutputSpacing(float(spacing_u), float(spacing_v), 1.0)
    reslice.SetOutputExtent(0, width - 1, 0, height - 1, 0, 0)
    reslice.Update()

    out = reslice.GetOutput()
    out_scalars = out.GetPointData().GetScalars()
    if out_scalars is None:
        raise RuntimeError("VTK volume slice missing scalars")

    vals = nps.vtk_to_numpy(out_scalars)
    vals = np.asarray(vals, dtype=np.float32, order="C")
    expected = int(max(0, width * height))
    if vals.size < expected:
        raise RuntimeError("VTK volume slice returned empty data")
    if vals.size > expected:
        vals = vals[:expected]
    vals = vals.reshape((height, width))

    finite = np.isfinite(vals)
    if finite.any():
        vmin = float(np.nanmin(vals))
        vmax = float(np.nanmax(vals))
    else:
        vmin = 0.0
        vmax = 0.0

    low = None
    high = None
    if isinstance(window, dict):
        low = window.get("low")
        high = window.get("high")
    if low is None or high is None:
        low = vmin
        high = vmax

    try:
        low = float(low)
        high = float(high)
    except Exception:
        low = vmin
        high = vmax

    vrange = high - low
    if vrange > 1e-8:
        scaled = (vals - low) / vrange
        scaled = np.where(finite, scaled, 0.0)
        gray = np.clip(scaled * 255.0, 0.0, 255.0).astype(np.uint8)
    else:
        gray = np.zeros((height, width), dtype=np.uint8)

    rgba = np.empty((height, width, 4), dtype=np.uint8)
    rgba[..., 0] = gray
    rgba[..., 1] = gray
    rgba[..., 2] = gray
    rgba[..., 3] = 255

    send_binary(
        {
            "type": "volume_slice_result",
            "jobId": job_id,
            "ok": True,
            "width": int(width),
            "height": int(height),
            "format": "rgba8",
            "min": vmin,
            "max": vmax,
        },
        [("data", rgba.tobytes(order="C"))],
    )


def handle_volume_isosurface(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    dims = msg.get("dims") or msg.get("dimensions")
    if not dims or len(dims) != 3:
        raise RuntimeError("Missing dims for volume isosurface")
    if not payloads or "scalars" not in payloads:
        raise RuntimeError("Missing scalars payload for volume isosurface")

    iso = float(msg.get("iso", 0.0))
    spacing = msg.get("spacing") or [1.0, 1.0, 1.0]
    origin = msg.get("origin") or [0.0, 0.0, 0.0]

    try:
        import numpy as np
        import vtk
        from vtk.util import numpy_support as nps
    except Exception as e:
        raise RuntimeError(f"VTK volume isosurface requires numpy+vtk: {e}")

    nx, ny, nz = [int(v) for v in dims]
    total = max(0, nx * ny * nz)
    scalars_np = np.frombuffer(payloads["scalars"], dtype=np.float32)
    if scalars_np.size < total:
        raise RuntimeError("Scalars buffer too small for volume isosurface")
    if scalars_np.size > total:
        scalars_np = scalars_np[:total]

    img = vtk.vtkImageData()
    img.SetDimensions(nx, ny, nz)
    img.SetSpacing(float(spacing[0]), float(spacing[1]), float(spacing[2]))
    img.SetOrigin(float(origin[0]), float(origin[1]), float(origin[2]))
    scalars_vtk = nps.numpy_to_vtk(scalars_np, deep=1, array_type=vtk.VTK_FLOAT)
    img.GetPointData().SetScalars(scalars_vtk)

    if hasattr(vtk, "vtkFlyingEdges3D"):
        fe = vtk.vtkFlyingEdges3D()
        fe.SetInputData(img)
        fe.SetValue(0, iso)
        fe.Update()
        poly = fe.GetOutput()
    else:
        mc = vtk.vtkMarchingCubes()
        mc.SetInputData(img)
        mc.SetValue(0, iso)
        mc.Update()
        poly = mc.GetOutput()

    pos_out, idx_out, normals_out, vcount, tcount = vtk_poly_to_buffers(poly, True)
    parts: List[Tuple[str, bytes]] = [("positions", pos_out), ("indices", idx_out)]
    if normals_out:
        parts.append(("normals", normals_out))

    send_binary(
        {
            "type": "volume_isosurface_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": vcount,
            "triCount": tcount,
        },
        parts,
    )


def handle_volume_distance(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    dims = msg.get("dims") or msg.get("dimensions")
    if not dims or len(dims) != 3:
        raise RuntimeError("Missing dims for volume distance")
    if not payloads or "positions" not in payloads or "indices" not in payloads:
        raise RuntimeError("Missing mesh payload for volume distance")

    spacing = msg.get("spacing") or [1.0, 1.0, 1.0]
    origin = msg.get("origin") or [0.0, 0.0, 0.0]
    signed = bool(msg.get("signed", False))
    use_winding = bool(msg.get("windingNumber", signed))

    try:
        import numpy as np
        import vtk
        from vtk.util import numpy_support as nps
    except Exception as e:
        raise RuntimeError(f"VTK volume distance requires numpy+vtk: {e}")

    nx, ny, nz = [int(v) for v in dims]
    total = max(0, nx * ny * nz)
    if total <= 0:
        raise RuntimeError("Volume distance requires positive dims")

    poly = vtk_poly_from_buffers(payloads["positions"], payloads["indices"])

    implicit = vtk.vtkImplicitPolyDataDistance()
    implicit.SetInput(poly)

    minx = float(origin[0])
    miny = float(origin[1])
    minz = float(origin[2])
    maxx = minx + float(spacing[0]) * max(0, nx - 1)
    maxy = miny + float(spacing[1]) * max(0, ny - 1)
    maxz = minz + float(spacing[2]) * max(0, nz - 1)

    sample = vtk.vtkSampleFunction()
    sample.SetImplicitFunction(implicit)
    sample.SetModelBounds(minx, maxx, miny, maxy, minz, maxz)
    sample.SetSampleDimensions(nx, ny, nz)
    sample.ComputeNormalsOff()
    sample.Update()

    out = sample.GetOutput()
    out_scalars = out.GetPointData().GetScalars()
    if out_scalars is None:
        raise RuntimeError("VTK distance returned empty scalars")
    vals_raw = nps.vtk_to_numpy(out_scalars)
    vals_raw = np.asarray(vals_raw, dtype=np.float32, order="C")
    if vals_raw.size < total:
        raise RuntimeError("VTK distance returned too few samples")
    if vals_raw.size > total:
        vals_raw = vals_raw[:total]

    vals_mag = np.abs(vals_raw)
    vals = vals_raw if signed else vals_mag
    if signed and use_winding:
        inside_ok = False
        try:
            geom = vtk.vtkImageDataGeometryFilter()
            geom.SetInputData(out)
            geom.Update()
            select = vtk.vtkSelectEnclosedPoints()
            select.SetInputData(geom.GetOutput())
            select.SetSurfaceData(poly)
            select.Update()
            inside_arr = select.GetOutput().GetPointData().GetArray("SelectedPoints")
            if inside_arr is not None:
                inside = nps.vtk_to_numpy(inside_arr)
                if inside.size >= total:
                    sign = np.where(inside[:total] > 0.5, -1.0, 1.0).astype(np.float32)
                    vals = vals_mag * sign
                    inside_ok = True
        except Exception:
            inside_ok = False
        if not inside_ok:
            vals = vals_raw

    send_binary(
        {
            "type": "volume_distance_result",
            "jobId": job_id,
            "ok": True,
            "dims": [nx, ny, nz],
        },
        [("scalars", vals.tobytes(order="C"))],
    )


def handle_volume_streamlines(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    dims = msg.get("dims") or msg.get("dimensions")
    if not dims or len(dims) != 3:
        raise RuntimeError("Missing dims for volume streamlines")
    if not payloads or "vectors" not in payloads:
        raise RuntimeError("Missing vectors payload for volume streamlines")

    spacing = msg.get("spacing") or [1.0, 1.0, 1.0]
    origin = msg.get("origin") or [0.0, 0.0, 0.0]
    seeds = msg.get("seeds") or []
    step_size = float(msg.get("stepSize", 0.0) or 0.0)
    max_steps = int(msg.get("maxSteps", 0) or 0)
    max_length = float(msg.get("maxLength", 0.0) or 0.0)

    try:
        import numpy as np
        import vtk
        from vtk.util import numpy_support as nps
    except Exception as e:
        raise RuntimeError(f"VTK streamlines requires numpy+vtk: {e}")

    nx, ny, nz = [int(v) for v in dims]
    total = max(0, nx * ny * nz)
    if total <= 0:
        raise RuntimeError("Streamlines require positive dims")

    vec_np = np.frombuffer(payloads["vectors"], dtype=np.float32)
    if vec_np.size < total * 3:
        raise RuntimeError("Vectors buffer too small for streamlines")
    if vec_np.size > total * 3:
        vec_np = vec_np[: total * 3]
    vec_np = vec_np.reshape((total, 3))

    img = vtk.vtkImageData()
    img.SetDimensions(nx, ny, nz)
    img.SetSpacing(float(spacing[0]), float(spacing[1]), float(spacing[2]))
    img.SetOrigin(float(origin[0]), float(origin[1]), float(origin[2]))
    vectors_vtk = nps.numpy_to_vtk(vec_np, deep=1, array_type=vtk.VTK_FLOAT)
    vectors_vtk.SetNumberOfComponents(3)
    vectors_vtk.SetName("vectors")
    img.GetPointData().SetVectors(vectors_vtk)
    img.GetPointData().SetActiveVectors("vectors")

    if not isinstance(seeds, list) or not seeds:
        send(
            {
                "type": "volume_streamlines_result",
                "jobId": job_id,
                "ok": True,
                "lines": [],
            }
        )
        return

    points = vtk.vtkPoints()
    seed_count = 0
    for s in seeds:
        if not isinstance(s, (list, tuple)) or len(s) < 3:
            continue
        try:
            x, y, z = float(s[0]), float(s[1]), float(s[2])
        except Exception:
            continue
        points.InsertNextPoint(x, y, z)
        seed_count += 1

    if seed_count == 0:
        send(
            {
                "type": "volume_streamlines_result",
                "jobId": job_id,
                "ok": True,
                "lines": [],
            }
        )
        return

    seed_poly = vtk.vtkPolyData()
    seed_poly.SetPoints(points)

    tracer = vtk.vtkStreamTracer()
    tracer.SetInputData(img)
    tracer.SetSourceData(seed_poly)
    tracer.SetIntegratorTypeToRungeKutta4()
    tracer.SetIntegrationDirectionToBoth()
    if step_size > 0:
        tracer.SetInitialIntegrationStep(step_size)
        tracer.SetMinimumIntegrationStep(step_size * 0.2)
        tracer.SetMaximumIntegrationStep(step_size * 2.0)
    if max_steps > 0:
        tracer.SetMaximumNumberOfSteps(max_steps)
    if max_length > 0:
        tracer.SetMaximumPropagation(max_length)
    tracer.Update()

    out = tracer.GetOutput()
    out_points = out.GetPoints()
    if out_points is None or out.GetNumberOfPoints() == 0:
        send(
            {
                "type": "volume_streamlines_result",
                "jobId": job_id,
                "ok": True,
                "lines": [],
            }
        )
        return

    pts_np = nps.vtk_to_numpy(out_points.GetData())
    lines = out.GetLines()
    if lines is None:
        send(
            {
                "type": "volume_streamlines_result",
                "jobId": job_id,
                "ok": True,
                "lines": [],
            }
        )
        return

    cell_data = nps.vtk_to_numpy(lines.GetData())
    if cell_data is None or cell_data.size == 0:
        send(
            {
                "type": "volume_streamlines_result",
                "jobId": job_id,
                "ok": True,
                "lines": [],
            }
        )
        return

    polylines: List[List[List[float]]] = []
    idx = 0
    total_cells = cell_data.size
    while idx < total_cells:
        npts = int(cell_data[idx])
        idx += 1
        if npts <= 1 or idx + npts > total_cells:
            idx += max(0, npts)
            continue
        ids = cell_data[idx : idx + npts]
        idx += npts
        line: List[List[float]] = []
        for pid in ids:
            p = pts_np[int(pid)]
            line.append([float(p[0]), float(p[1]), float(p[2])])
        if len(line) >= 2:
            polylines.append(line)

    send(
        {
            "type": "volume_streamlines_result",
            "jobId": job_id,
            "ok": True,
            "lines": polylines,
        }
    )


def vtk_poly_from_buffers(pos_bytes: bytes, idx_bytes: bytes):
    import numpy as np
    import vtk
    from vtk.util import numpy_support as nps

    positions = np.frombuffer(pos_bytes, dtype=np.float32)
    if positions.size % 3 != 0:
        raise RuntimeError("Positions buffer size not divisible by 3")
    indices = np.frombuffer(idx_bytes, dtype=np.uint32)
    if indices.size % 3 != 0:
        raise RuntimeError("Indices buffer size not divisible by 3")

    pts = positions.reshape(-1, 3)
    tri = indices.reshape(-1, 3).astype(np.int64, copy=False)
    tri_count = int(tri.shape[0])

    vtk_points = vtk.vtkPoints()
    vtk_points.SetData(nps.numpy_to_vtk(pts, deep=1))

    conn = np.empty(tri_count * 4, dtype=np.int64)
    conn[0::4] = 3
    conn[1::4] = tri[:, 0]
    conn[2::4] = tri[:, 1]
    conn[3::4] = tri[:, 2]
    vtk_ids = nps.numpy_to_vtkIdTypeArray(conn, deep=1)
    cells = vtk.vtkCellArray()
    cells.SetCells(tri_count, vtk_ids)

    poly = vtk.vtkPolyData()
    poly.SetPoints(vtk_points)
    poly.SetPolys(cells)
    return poly


def vtk_compute_normals(poly):
    import vtk
    normals = vtk.vtkPolyDataNormals()
    normals.SetInputData(poly)
    normals.ComputePointNormalsOn()
    normals.ComputeCellNormalsOff()
    normals.ConsistencyOn()
    normals.AutoOrientNormalsOn()
    normals.SplittingOff()
    normals.Update()
    return normals.GetOutput()


def vtk_triangles_only(poly):
    import vtk
    tri = vtk.vtkTriangleFilter()
    tri.SetInputData(poly)
    tri.Update()
    return tri.GetOutput()


def vtk_poly_to_buffers(poly, compute_normals: bool):
    import numpy as np
    from vtk.util import numpy_support as nps

    out_poly = vtk_triangles_only(poly)
    if compute_normals:
        out_poly = vtk_compute_normals(out_poly)

    pts_vtk = out_poly.GetPoints()
    if pts_vtk is None:
        raise RuntimeError("VTK output missing points")
    pts_np = nps.vtk_to_numpy(pts_vtk.GetData())
    if pts_np is None or pts_np.size == 0:
        raise RuntimeError("VTK output has empty points")
    pts_np = np.asarray(pts_np, dtype=np.float32)

    polys = out_poly.GetPolys()
    if polys is None:
        raise RuntimeError("VTK output missing polys")
    cell_data = nps.vtk_to_numpy(polys.GetData())
    if cell_data is None or cell_data.size == 0:
        raise RuntimeError("VTK output has empty polys")
    if cell_data.size % 4 != 0:
        raise RuntimeError("VTK polys are not triangles")
    cells = cell_data.reshape(-1, 4)
    if not np.all(cells[:, 0] == 3):
        raise RuntimeError("Non-triangle cells found after triangle filter")
    indices = cells[:, 1:4].astype(np.uint32, copy=False)

    normals_buf = None
    if compute_normals:
        n_arr = out_poly.GetPointData().GetNormals()
        if n_arr is not None:
            normals_np = nps.vtk_to_numpy(n_arr)
            if normals_np is not None and normals_np.size == pts_np.size:
                normals_buf = np.asarray(normals_np, dtype=np.float32).tobytes(order="C")

    return (
        pts_np.tobytes(order="C"),
        indices.tobytes(order="C"),
        normals_buf,
        int(pts_np.shape[0]),
        int(indices.shape[0]),
    )


def vtk_prepare_poly_for_boolean(poly):
    import vtk

    tri = vtk.vtkTriangleFilter()
    tri.SetInputData(poly)
    tri.Update()

    clean = vtk.vtkCleanPolyData()
    clean.SetInputData(tri.GetOutput())
    clean.PointMergingOn()
    clean.Update()
    return clean.GetOutput()


def handle_vtk_job(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    op = msg.get("op") or msg.get("action")
    if not op:
        raise RuntimeError("Missing op for vtk_job")
    if not payloads:
        raise RuntimeError("Missing binary payloads for vtk_job")
    pos_bytes = payloads.get("positions")
    idx_bytes = payloads.get("indices")
    if not pos_bytes or not idx_bytes:
        raise RuntimeError("vtk_job requires positions + indices buffers")

    try:
        import vtk  # noqa: F401
    except Exception as e:
        raise RuntimeError(f"VTK not available: {e}")

    options = msg.get("options") or {}
    compute_normals = bool(options.get("computeNormals", True))

    poly = vtk_poly_from_buffers(pos_bytes, idx_bytes)
    if op == "vtk_clean_normals":
        import vtk
        clean = vtk.vtkCleanPolyData()
        clean.SetInputData(poly)
        clean.PointMergingOn()
        clean.Update()
        tri = vtk_triangles_only(clean.GetOutput())
        out_poly = vtk_compute_normals(tri)
        compute_normals = True
    elif op == "vtk_decimate":
        import vtk
        tri = vtk_triangles_only(poly)
        target_reduction = options.get("targetReduction")
        target_faces = options.get("targetFaces")
        reduction = None
        if isinstance(target_faces, (int, float)) and target_faces > 0:
            face_count = max(1, int(tri.GetNumberOfPolys()))
            reduction = 1.0 - float(target_faces) / float(face_count)
        if reduction is None:
            reduction = float(target_reduction or 0.5)
        reduction = min(max(reduction, 0.0), 0.95)
        dec = vtk.vtkDecimatePro()
        dec.SetInputData(tri)
        dec.SetTargetReduction(reduction)
        dec.PreserveTopologyOn()
        dec.BoundaryVertexDeletionOff()
        dec.Update()
        out_poly = dec.GetOutput()
    elif op == "vtk_smooth":
        import vtk
        tri = vtk_triangles_only(poly)
        iterations = int(options.get("iterations", 20))
        iterations = max(1, min(200, iterations))
        passband = float(options.get("passband", 0.1))
        passband = min(max(passband, 0.001), 1.0)
        smooth = vtk.vtkWindowedSincPolyDataFilter()
        smooth.SetInputData(tri)
        smooth.SetNumberOfIterations(iterations)
        smooth.SetPassBand(passband)
        smooth.NormalizeCoordinatesOn()
        smooth.FeatureEdgeSmoothingOff()
        smooth.BoundarySmoothingOn()
        smooth.NonManifoldSmoothingOn()
        smooth.Update()
        out_poly = smooth.GetOutput()
    else:
        raise RuntimeError(f"Unknown vtk op: {op}")

    pos_out, idx_out, normals_out, vcount, tcount = vtk_poly_to_buffers(out_poly, compute_normals)
    parts: List[Tuple[str, bytes]] = [("positions", pos_out), ("indices", idx_out)]
    if normals_out:
        parts.append(("normals", normals_out))

    send_binary(
        {
            "type": "vtk_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": vcount,
            "triCount": tcount,
        },
        parts,
    )


def handle_vtk_boolean(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    operation = str(msg.get("operation") or "union").lower()
    if not payloads:
        raise RuntimeError("Missing binary payloads for vtk boolean")

    pos_a = payloads.get("positionsA")
    idx_a = payloads.get("indicesA")
    pos_b = payloads.get("positionsB")
    idx_b = payloads.get("indicesB")
    if not pos_a or not idx_a or not pos_b or not idx_b:
        raise RuntimeError("vtk boolean requires positionsA/indicesA/positionsB/indicesB")

    try:
        import vtk
    except Exception as e:
        raise RuntimeError(f"VTK not available: {e}")

    options = msg.get("options") or {}
    compute_normals = bool(options.get("computeNormals", True))

    poly_a = vtk_prepare_poly_for_boolean(vtk_poly_from_buffers(pos_a, idx_a))
    poly_b = vtk_prepare_poly_for_boolean(vtk_poly_from_buffers(pos_b, idx_b))

    if operation in ("union", "difference", "intersection"):
        boolean = vtk.vtkBooleanOperationPolyDataFilter()
        if operation == "union":
            boolean.SetOperationToUnion()
        elif operation == "difference":
            boolean.SetOperationToDifference()
            if hasattr(boolean, "ReorientDifferenceCellsOn"):
                boolean.ReorientDifferenceCellsOn()
        else:
            boolean.SetOperationToIntersection()
        boolean.SetInputData(0, poly_a)
        boolean.SetInputData(1, poly_b)
        boolean.Update()
        out_poly = boolean.GetOutput()
    elif operation == "imprint":
        inter = vtk.vtkIntersectionPolyDataFilter()
        inter.SetInputData(0, poly_a)
        inter.SetInputData(1, poly_b)
        if hasattr(inter, "SplitFirstOutputOff"):
            inter.SplitFirstOutputOff()
        if hasattr(inter, "SplitSecondOutputOff"):
            inter.SplitSecondOutputOff()
        inter.Update()
        lines = inter.GetOutput(0)
        if lines is None or lines.GetNumberOfPoints() <= 0:
            raise RuntimeError("No intersection curve found for imprint.")
        radius = float(options.get("curveRadius", 0.0) or 0.0)
        if radius <= 0:
            bounds = poly_a.GetBounds()
            if bounds:
                dx = float(bounds[1] - bounds[0])
                dy = float(bounds[3] - bounds[2])
                dz = float(bounds[5] - bounds[4])
                diag = max(1e-6, (dx * dx + dy * dy + dz * dz) ** 0.5)
                radius = max(1e-4, diag * 0.0025)
            else:
                radius = 1e-3
        tube = vtk.vtkTubeFilter()
        tube.SetInputData(lines)
        tube.SetRadius(radius)
        tube.SetNumberOfSides(12)
        tube.CappingOn()
        tube.Update()
        out_poly = tube.GetOutput()
    else:
        raise RuntimeError(f"Unsupported vtk boolean operation: {operation}")

    out_poly = vtk_triangles_only(out_poly)
    if out_poly is None or out_poly.GetNumberOfPoints() <= 0 or out_poly.GetNumberOfPolys() <= 0:
        raise RuntimeError("VTK boolean produced empty output.")

    pos_out, idx_out, normals_out, vcount, tcount = vtk_poly_to_buffers(out_poly, compute_normals)
    parts: List[Tuple[str, bytes]] = [("positions", pos_out), ("indices", idx_out)]
    if normals_out:
        parts.append(("normals", normals_out))

    send_binary(
        {
            "type": "vtk_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": vcount,
            "triCount": tcount,
        },
        parts,
    )


def mesh_boolean_preflight_from_buffers(pos_bytes: bytes, idx_bytes: bytes, role: str) -> Dict[str, Any]:
    import numpy as np

    positions = np.frombuffer(pos_bytes, dtype=np.float32)
    indices = np.frombuffer(idx_bytes, dtype=np.uint32)
    vertex_count = int(positions.size // 3)
    face_count = int(indices.size // 3)
    if vertex_count <= 0 or face_count <= 0:
        return {
            "ok": False,
            "vertexCount": vertex_count,
            "faceCount": face_count,
            "edgeCount": 0,
            "boundaryEdgeCount": 0,
            "nonManifoldEdgeCount": 0,
            "invalidFaceCount": 0,
            "degenerateFaceCount": 0,
            "message": f"Operand {role} is empty.",
        }

    faces = indices[: face_count * 3].reshape((-1, 3))
    edge_counts: Dict[Tuple[int, int], int] = {}
    invalid_faces = 0
    degenerate_faces = 0

    def add_edge(a: int, b: int) -> None:
        key = (a, b) if a < b else (b, a)
        edge_counts[key] = edge_counts.get(key, 0) + 1

    for tri in faces:
        a = int(tri[0])
        b = int(tri[1])
        c = int(tri[2])
        if a >= vertex_count or b >= vertex_count or c >= vertex_count:
            invalid_faces += 1
            continue
        if a == b or b == c or c == a:
            degenerate_faces += 1
            continue
        add_edge(a, b)
        add_edge(b, c)
        add_edge(c, a)

    boundary_edges = sum(1 for count in edge_counts.values() if count == 1)
    non_manifold_edges = sum(1 for count in edge_counts.values() if count > 2)
    issues = []
    if boundary_edges:
        issues.append(f"{boundary_edges} boundary edges")
    if non_manifold_edges:
        issues.append(f"{non_manifold_edges} non-manifold edges")
    if invalid_faces:
        issues.append(f"{invalid_faces} invalid faces")
    if degenerate_faces:
        issues.append(f"{degenerate_faces} degenerate faces")

    return {
        "ok": not issues,
        "vertexCount": vertex_count,
        "faceCount": face_count,
        "edgeCount": len(edge_counts),
        "boundaryEdgeCount": boundary_edges,
        "nonManifoldEdgeCount": non_manifold_edges,
        "invalidFaceCount": invalid_faces,
        "degenerateFaceCount": degenerate_faces,
        "message": f"Operand {role} is not a closed watertight manifold mesh: {', '.join(issues)}." if issues else "",
    }


def compute_vertex_normals_from_buffers(positions, indices):
    import numpy as np

    pts = np.asarray(positions, dtype=np.float32).reshape((-1, 3))
    tris = np.asarray(indices, dtype=np.uint32).reshape((-1, 3))
    normals = np.zeros_like(pts, dtype=np.float32)
    for tri in tris:
        a = int(tri[0])
        b = int(tri[1])
        c = int(tri[2])
        if a >= pts.shape[0] or b >= pts.shape[0] or c >= pts.shape[0]:
            continue
        normal = np.cross(pts[b] - pts[a], pts[c] - pts[a])
        normals[a] += normal
        normals[b] += normal
        normals[c] += normal
    lengths = np.linalg.norm(normals, axis=1)
    nz = lengths > 1e-12
    normals[nz] /= lengths[nz, None]
    return normals.astype(np.float32, copy=False)


def cgal_polyhedron_from_buffers(pos_bytes: bytes, idx_bytes: bytes):
    import numpy as np
    from CGAL import CGAL_Kernel as K
    from CGAL import CGAL_Polyhedron_3 as PH

    positions = np.frombuffer(pos_bytes, dtype=np.float32)
    indices = np.frombuffer(idx_bytes, dtype=np.uint32)
    vertex_count = int(positions.size // 3)
    face_count = int(indices.size // 3)
    pts = positions[: vertex_count * 3].reshape((-1, 3))
    faces = indices[: face_count * 3].reshape((-1, 3))

    poly = PH.Polyhedron_3()
    modifier = PH.Polyhedron_modifier()
    modifier.begin_surface(vertex_count, face_count)
    for x, y, z in pts:
        modifier.add_vertex(K.Point_3(float(x), float(y), float(z)))
    for tri in faces:
        a = int(tri[0])
        b = int(tri[1])
        c = int(tri[2])
        if a == b or b == c or c == a:
            continue
        modifier.begin_facet()
        modifier.add_vertex_to_facet(a)
        modifier.add_vertex_to_facet(b)
        modifier.add_vertex_to_facet(c)
        modifier.end_facet()
    modifier.end_surface()
    poly.delegate(modifier)
    return poly


def cgal_polyhedron_to_buffers(poly, compute_normals: bool):
    import numpy as np

    vertices = list(poly.vertices())
    positions = np.zeros((len(vertices), 3), dtype=np.float32)
    for i, vertex in enumerate(vertices):
        vertex.set_id(i)
        point = vertex.point()
        positions[i] = [float(point.x()), float(point.y()), float(point.z())]

    triangles: List[List[int]] = []
    for facet in poly.facets():
        degree = int(facet.facet_degree())
        if degree < 3:
            continue
        circ = facet.facet_begin()
        ids: List[int] = []
        for _ in range(degree):
            halfedge = circ.next()
            ids.append(int(halfedge.vertex().id()))
        for i in range(1, len(ids) - 1):
            triangles.append([ids[0], ids[i], ids[i + 1]])

    indices = np.asarray(triangles, dtype=np.uint32).reshape((-1, 3))
    normals = compute_vertex_normals_from_buffers(positions, indices) if compute_normals else None
    return (
        positions.astype(np.float32, copy=False).tobytes(order="C"),
        indices.astype(np.uint32, copy=False).tobytes(order="C"),
        normals.tobytes(order="C") if normals is not None else None,
        int(positions.shape[0]),
        int(indices.shape[0]),
    )


def run_native_cgal_boolean(
    operation: str,
    pos_a: bytes,
    idx_a: bytes,
    pos_b: bytes,
    idx_b: bytes,
    compute_normals: bool,
) -> Optional[Tuple[bytes, bytes, Optional[bytes], int, int, List[str], List[str]]]:
    try:
        from CGAL import CGAL_Polygon_mesh_processing as PMP
        from CGAL import CGAL_Polyhedron_3 as PH
    except Exception as e:
        raise RuntimeError(f"Native CGAL boolean bindings unavailable: {e}")

    poly_a = cgal_polyhedron_from_buffers(pos_a, idx_a)
    poly_b = cgal_polyhedron_from_buffers(pos_b, idx_b)
    if not poly_a.is_valid() or not poly_a.is_closed():
        raise RuntimeError("Native CGAL boolean blocked: operand A is not a valid closed polyhedron.")
    if not poly_b.is_valid() or not poly_b.is_closed():
        raise RuntimeError("Native CGAL boolean blocked: operand B is not a valid closed polyhedron.")

    out_poly = PH.Polyhedron_3()
    if operation == "union":
        ok = PMP.corefine_and_compute_union(poly_a, poly_b, out_poly)
    elif operation == "difference":
        ok = PMP.corefine_and_compute_difference(poly_a, poly_b, out_poly)
    elif operation == "intersection":
        ok = PMP.corefine_and_compute_intersection(poly_a, poly_b, out_poly)
    else:
        raise RuntimeError(f"Unsupported native CGAL boolean operation: {operation}")

    if not ok or out_poly.empty() or out_poly.size_of_facets() <= 0:
        raise RuntimeError("Native CGAL boolean produced empty output.")

    pos_out, idx_out, normals_out, vcount, tcount = cgal_polyhedron_to_buffers(out_poly, compute_normals)
    diagnostics = [
        "Native CGAL Polygon_mesh_processing corefine boolean completed.",
        f"Output closed: {'yes' if out_poly.is_closed() else 'no'}.",
        f"Output valid: {'yes' if out_poly.is_valid() else 'no'}.",
    ]
    return pos_out, idx_out, normals_out, vcount, tcount, diagnostics, []


def handle_cgal_boolean(msg: Dict[str, Any], payloads: Optional[Dict[str, bytes]]) -> None:
    job_id = msg.get("jobId", "")
    operation = str(msg.get("operation") or "union").lower()
    if operation not in ("union", "difference", "intersection"):
        raise RuntimeError("CGAL robust boolean supports union, difference, and intersection. Use Fast VTK for imprint.")
    if not payloads:
        raise RuntimeError("Missing binary payloads for CGAL boolean")

    pos_a = payloads.get("positionsA")
    idx_a = payloads.get("indicesA")
    pos_b = payloads.get("positionsB")
    idx_b = payloads.get("indicesB")
    if not pos_a or not idx_a or not pos_b or not idx_b:
        raise RuntimeError("CGAL boolean requires positionsA/indicesA/positionsB/indicesB")

    preflight_a = mesh_boolean_preflight_from_buffers(pos_a, idx_a, "A")
    preflight_b = mesh_boolean_preflight_from_buffers(pos_b, idx_b, "B")
    blockers = [str(entry.get("message")) for entry in (preflight_a, preflight_b) if not entry.get("ok")]
    if blockers:
        raise RuntimeError(" ".join(blockers))

    options = msg.get("options") or {}
    compute_normals = bool(options.get("computeNormals", True))
    allow_vtk_fallback = bool(options.get("allowVtkFallback", False))
    native_warning: Optional[str] = None
    native_result = None
    try:
        native_result = run_native_cgal_boolean(operation, pos_a, idx_a, pos_b, idx_b, compute_normals)
    except Exception as e:
        native_warning = f"Native CGAL boolean failed: {e}"
        if not allow_vtk_fallback:
            raise RuntimeError(native_warning)

    if native_result is not None:
        pos_out, idx_out, normals_out, vcount, tcount, native_diagnostics, native_warnings = native_result
        kernel = "native-cgal"
        extra_diagnostics = native_diagnostics
        warnings = native_warnings
    else:
        try:
            import vtk
        except Exception as e:
            if native_warning:
                raise RuntimeError(f"{native_warning}; VTK fallback unavailable: {e}")
            raise RuntimeError(f"Native CGAL boolean kernel unavailable and VTK fallback unavailable: {e}")

        poly_a = vtk_prepare_poly_for_boolean(vtk_poly_from_buffers(pos_a, idx_a))
        poly_b = vtk_prepare_poly_for_boolean(vtk_poly_from_buffers(pos_b, idx_b))

        boolean = vtk.vtkBooleanOperationPolyDataFilter()
        if operation == "union":
            boolean.SetOperationToUnion()
        elif operation == "difference":
            boolean.SetOperationToDifference()
            if hasattr(boolean, "ReorientDifferenceCellsOn"):
                boolean.ReorientDifferenceCellsOn()
        else:
            boolean.SetOperationToIntersection()
        boolean.SetInputData(0, poly_a)
        boolean.SetInputData(1, poly_b)
        boolean.Update()
        out_poly = vtk_triangles_only(boolean.GetOutput())
        if out_poly is None or out_poly.GetNumberOfPoints() <= 0 or out_poly.GetNumberOfPolys() <= 0:
            raise RuntimeError("CGAL robust boolean adapter produced empty output.")

        pos_out, idx_out, normals_out, vcount, tcount = vtk_poly_to_buffers(out_poly, compute_normals)
        kernel = "vtk-validated"
        extra_diagnostics = ["Validation-gated VTK fallback completed."]
        warnings = [
            native_warning
            or "Native CGAL boolean kernel is unavailable; explicit VTK fallback produced the boolean output.",
        ]

    parts: List[Tuple[str, bytes]] = [("positions", pos_out), ("indices", idx_out)]
    if normals_out:
        parts.append(("normals", normals_out))

    send_binary(
        {
            "type": "cgal_boolean_result",
            "jobId": job_id,
            "ok": True,
            "vertexCount": vcount,
            "triCount": tcount,
            "boolean": {
                "operation": operation,
                "kernel": kernel,
                "inputAFaces": int(preflight_a.get("faceCount", 0)),
                "inputBFaces": int(preflight_b.get("faceCount", 0)),
                "outputFaces": tcount,
                "diagnostics": [
                    "Validation preflight passed for both operands.",
                    f"Operand A: {preflight_a.get('edgeCount', 0)} edges, {preflight_a.get('faceCount', 0)} triangles.",
                    f"Operand B: {preflight_b.get('edgeCount', 0)} edges, {preflight_b.get('faceCount', 0)} triangles.",
                    *extra_diagnostics,
                ],
                "warnings": warnings,
            },
        },
        parts,
    )

def main() -> None:
    alias_map = {
        "mesh.generate": "mesh_job",
        "mesh.validate": "validate_mesh",
        "mesh.repair": "repair_mesh",
        "mesh.remesh": "remesh_mesh",
        "mesh.cgal_boolean": "cgal_boolean",
        "mesh.transform": "vtk_job",
        "mesh.boolean": "vtk_boolean",
        "mesh.preview": "vtk_preview",
        "volume.slice": "volume_slice",
        "volume.isosurface": "volume_isosurface",
        "volume.distance": "volume_distance",
        "volume.streamlines": "volume_streamlines",
        "geodesic.heat": "geodesic_heat",
        "geodesic.surface_path": "geodesic_surface_path",
    }

    supported = [
        "ping",
        "version",
        "health",
        "mesh.generate",
        "mesh.validate",
        "mesh.repair",
        "mesh.remesh",
        "mesh.cgal_boolean",
        "mesh.transform",
        "mesh.boolean",
        "mesh.preview",
        "volume.slice",
        "volume.isosurface",
        "volume.distance",
        "volume.streamlines",
        "geodesic.heat",
        "geodesic.surface_path",
    ]

    def run_handler(msg: Dict[str, Any], handler, payloads: Optional[Dict[str, bytes]] = None) -> None:
        try:
            if payloads is None:
                handler(msg)
            else:
                handler(msg, payloads)
        except Exception as e:
            send_error(
                msg.get("jobId", ""),
                "WORKER_EXCEPTION",
                str(e),
                {"trace": traceback.format_exc()},
                str(msg.get("type", "")),
            )

    while True:
        msg, payloads, eof = read_message()
        if eof:
            break
        if msg is None:
            continue

        msg_type_raw = str(msg.get("type", ""))
        msg_type = alias_map.get(msg_type_raw, msg_type_raw)

        if msg_type == "mesh_job":
            run_handler(msg, handle_job)
        elif msg_type == "validate_mesh":
            run_handler(msg, handle_validate_mesh, payloads)
        elif msg_type == "repair_mesh":
            run_handler(msg, handle_repair_mesh, payloads)
        elif msg_type == "remesh_mesh":
            run_handler(msg, handle_remesh_mesh, payloads)
        elif msg_type == "cgal_boolean":
            run_handler(msg, handle_cgal_boolean, payloads)
        elif msg_type == "vtk_job":
            run_handler(msg, handle_vtk_job, payloads)
        elif msg_type == "vtk_boolean":
            run_handler(msg, handle_vtk_boolean, payloads)
        elif msg_type == "vtk_preview":
            run_handler(msg, handle_vtk_preview)
        elif msg_type == "volume_slice":
            run_handler(msg, handle_volume_slice, payloads)
        elif msg_type == "volume_isosurface":
            run_handler(msg, handle_volume_isosurface, payloads)
        elif msg_type == "volume_distance":
            run_handler(msg, handle_volume_distance, payloads)
        elif msg_type == "volume_streamlines":
            run_handler(msg, handle_volume_streamlines, payloads)
        elif msg_type == "ping":
            send(
                {
                    "type": "pong",
                    "jobId": msg.get("jobId", ""),
                    "ok": True,
                    "version": WORKER_VERSION,
                    "protocol": PROTOCOL_VERSION,
                }
            )
        elif msg_type == "version":
            send(
                {
                    "type": "version",
                    "jobId": msg.get("jobId", ""),
                    "ok": True,
                    "version": WORKER_VERSION,
                    "protocol": PROTOCOL_VERSION,
                }
            )
        elif msg_type == "health":
            handle_health(msg)
        elif msg_type == "geodesic_heat":
            run_handler(msg, handle_geodesic_heat)
        elif msg_type == "geodesic_surface_path":
            run_handler(msg, handle_geodesic_surface_path)
        else:
            send_error(
                msg.get("jobId", ""),
                "UNKNOWN_REQUEST",
                f"Unknown request type: {msg_type_raw}",
                {"supported": supported},
                msg_type_raw,
            )


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        send_error("", "WORKER_FATAL", str(e), {"trace": traceback.format_exc()}, "__main__")
