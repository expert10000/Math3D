#!/usr/bin/env python3
"""Verify native continuous path lengths and geometry against analytic references."""

from __future__ import annotations

import heapq
import math
import sys
from pathlib import Path
from typing import List, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))

from geodesic.surface_path import cgal_surface_shortest_path


def vertex_location(faces: np.ndarray, vertex: int) -> dict:
    for face_index, triangle in enumerate(faces):
        for corner, candidate in enumerate(triangle):
            if int(candidate) == vertex:
                bary = [0.0, 0.0, 0.0]
                bary[corner] = 1.0
                return {"face": face_index, "bary": bary, "vertex": vertex}
    raise AssertionError(f"vertex {vertex} is not referenced")


def grid(nx: int, ny: int) -> Tuple[np.ndarray, np.ndarray]:
    vertices = np.asarray([(x, y, 0.0) for y in range(ny + 1) for x in range(nx + 1)], dtype=np.float64)
    faces: List[Tuple[int, int, int]] = []
    stride = nx + 1
    for y in range(ny):
        for x in range(nx):
            a = y * stride + x
            b = a + 1
            d = (y + 1) * stride + x
            c = d + 1
            faces.extend([(a, b, c), (a, c, d)])
    return vertices, np.asarray(faces, dtype=np.int64)


def cylinder(theta_steps: int = 72, z_steps: int = 12) -> Tuple[np.ndarray, np.ndarray]:
    vertices = []
    for z_index in range(z_steps + 1):
        z = z_index / z_steps
        for theta_index in range(theta_steps + 1):
            theta = 2.0 * math.pi * theta_index / theta_steps
            vertices.append((math.cos(theta), math.sin(theta), z))
    faces = []
    stride = theta_steps + 1
    for z_index in range(z_steps):
        for theta_index in range(theta_steps):
            a = z_index * stride + theta_index
            b = a + 1
            d = (z_index + 1) * stride + theta_index
            c = d + 1
            faces.extend([(a, b, c), (a, c, d)])
    return np.asarray(vertices), np.asarray(faces, dtype=np.int64)


def sphere(longitudes: int = 64, latitudes: int = 32) -> Tuple[np.ndarray, np.ndarray]:
    vertices = [(0.0, 0.0, 1.0)]
    for latitude in range(1, latitudes):
        phi = math.pi * latitude / latitudes
        for longitude in range(longitudes):
            theta = 2.0 * math.pi * longitude / longitudes
            vertices.append((math.sin(phi) * math.cos(theta), math.sin(phi) * math.sin(theta), math.cos(phi)))
    south = len(vertices)
    vertices.append((0.0, 0.0, -1.0))
    faces = []
    for longitude in range(longitudes):
        nxt = (longitude + 1) % longitudes
        faces.append((0, 1 + longitude, 1 + nxt))
    for latitude in range(latitudes - 2):
        ring = 1 + latitude * longitudes
        next_ring = ring + longitudes
        for longitude in range(longitudes):
            nxt = (longitude + 1) % longitudes
            a, b = ring + longitude, ring + nxt
            d, c = next_ring + longitude, next_ring + nxt
            faces.extend([(a, d, c), (a, c, b)])
    last_ring = 1 + (latitudes - 2) * longitudes
    for longitude in range(longitudes):
        nxt = (longitude + 1) % longitudes
        faces.append((last_ring + longitude, south, last_ring + nxt))
    return np.asarray(vertices), np.asarray(faces, dtype=np.int64)


def graph_distance(vertices: np.ndarray, faces: np.ndarray, source: int, target: int) -> float:
    neighbors = [dict() for _ in vertices]
    for a, b, c in faces:
        for left, right in ((a, b), (b, c), (c, a)):
            weight = float(np.linalg.norm(vertices[left] - vertices[right]))
            neighbors[int(left)][int(right)] = min(neighbors[int(left)].get(int(right), math.inf), weight)
            neighbors[int(right)][int(left)] = min(neighbors[int(right)].get(int(left), math.inf), weight)
    distances = [math.inf] * len(vertices)
    distances[source] = 0.0
    queue = [(0.0, source)]
    while queue:
        distance, vertex = heapq.heappop(queue)
        if vertex == target:
            return distance
        if distance != distances[vertex]:
            continue
        for neighbor, weight in neighbors[vertex].items():
            candidate = distance + weight
            if candidate < distances[neighbor]:
                distances[neighbor] = candidate
                heapq.heappush(queue, (candidate, neighbor))
    return math.inf


def run_path(vertices: np.ndarray, faces: np.ndarray, source: int, target: int) -> dict:
    return cgal_surface_shortest_path(
        vertices,
        faces,
        [{**vertex_location(faces, source), "sourceKind": "selected-vertex"}],
        vertex_location(faces, target),
    )


def assert_close(label: str, actual: float, expected: float, rel: float) -> None:
    error = abs(actual - expected) / max(abs(expected), 1e-12)
    if error > rel:
        raise AssertionError(f"{label}: {actual:.8g} vs {expected:.8g} ({error:.2%} > {rel:.2%})")
    print(f"PASS {label}: {actual:.8g} (expected {expected:.8g}, error {error:.2%})")


def has_endpoints(points: np.ndarray, start: np.ndarray, target: np.ndarray) -> bool:
    def near(a: np.ndarray, b: np.ndarray) -> bool:
        return bool(np.linalg.norm(a - b) < 1e-10)

    return len(points) >= 2 and (
        (near(points[0], start) and near(points[-1], target))
        or (near(points[0], target) and near(points[-1], start))
    )


def crosses_square_hole(a: np.ndarray, b: np.ndarray, half_width: float) -> bool:
    """Test the whole segment against the open square, allowing numerical error on its boundary."""
    bound = half_width - 1e-10
    enter, leave = 0.0, 1.0
    for coordinate, delta in zip(a[:2], (b - a)[:2]):
        if abs(delta) < 1e-14:
            if abs(coordinate) >= bound:
                return False
        else:
            low, high = sorted(((-bound - coordinate) / delta, (bound - coordinate) / delta))
            enter, leave = max(enter, low), min(leave, high)
    return enter < leave


def main() -> int:
    plane_v, plane_f = grid(8, 8)
    plane = run_path(plane_v, plane_f, 0, len(plane_v) - 1)
    assert plane["ok"]
    assert_close("plane", plane["length"], math.sqrt(128.0), 1e-10)

    start = {"face": 0, "bary": [.37, .31, .32], "sourceKind": "selected-point"}
    target = {"face": 118, "bary": [.21, .53, .26]}
    p = np.asarray(start["bary"]) @ plane_v[plane_f[start["face"]]]
    q = np.asarray(target["bary"]) @ plane_v[plane_f[target["face"]]]
    plane_interior = cgal_surface_shortest_path(plane_v, plane_f, [start], target)
    assert plane_interior["ok"], plane_interior
    direction = (q - p) / np.linalg.norm(q - p)
    points = np.asarray(plane_interior["polyline"])
    assert has_endpoints(points, p, q)
    plane_deviation = max(np.linalg.norm(np.cross(point - p, direction)) for point in points)
    assert_close("plane interior length", plane_interior["length"], float(np.linalg.norm(q - p)), 1e-10)
    assert plane_deviation < 1e-10
    print(f"PASS plane interior line deviation: {plane_deviation:.3g}")

    cyl_v, cyl_f = cylinder()
    stride = 73
    cyl_source = 6 * stride + 8
    cyl_target = 10 * stride + 26
    cylinder_result = run_path(cyl_v, cyl_f, cyl_source, cyl_target)
    assert cylinder_result["ok"]
    expected_cylinder = math.hypot(2.0 * math.pi * 18 / 72, 4 / 12)
    assert_close("cylinder", cylinder_result["length"], expected_cylinder, 0.02)

    sphere_v, sphere_f = sphere()
    equator_ring = 1 + (16 - 1) * 64
    sphere_result = run_path(sphere_v, sphere_f, equator_ring, equator_ring + 16)
    assert sphere_result["ok"]
    assert_close("sphere", sphere_result["length"], math.pi / 2.0, 0.03)

    a, b = 1 + 11 * 64 + 3, 1 + 19 * 64 + 23
    p, q = sphere_v[a], sphere_v[b]
    normal = np.cross(p, q)
    reference = math.atan2(np.linalg.norm(normal), np.dot(p, q))
    sphere_off_axis = run_path(sphere_v, sphere_f, a, b)
    assert sphere_off_axis["ok"], sphere_off_axis
    points = np.asarray(sphere_off_axis["polyline"])
    great_circle_deviation = float(np.max(np.abs(points @ (normal / np.linalg.norm(normal)))))
    assert_close("sphere off-axis length", sphere_off_axis["length"], reference, .005)
    assert great_circle_deviation < .01
    print(f"PASS sphere off-axis great-circle plane deviation: {great_circle_deviation:.4g}")

    difference_v, difference_f = grid(1, 1)
    surface_result = run_path(difference_v, difference_f, 1, 2)
    assert surface_result["ok"]
    edge_graph_length = graph_distance(difference_v, difference_f, 1, 2)
    if not edge_graph_length > surface_result["length"] * 1.3:
        raise AssertionError("graph-versus-surface test did not expose the expected edge-routing overestimate")
    print(f"PASS graph-versus-surface: graph={edge_graph_length:.8g}, surface={surface_result['length']:.8g}")

    disconnected_v = np.asarray([(0, 0, 0), (1, 0, 0), (0, 1, 0), (3, 0, 0), (4, 0, 0), (3, 1, 0)], dtype=float)
    disconnected_f = np.asarray([(0, 1, 2), (3, 4, 5)], dtype=np.int64)
    disconnected = run_path(disconnected_v, disconnected_f, 0, 3)
    if disconnected.get("ok") or not disconnected.get("disconnected"):
        raise AssertionError(f"disconnected endpoint test failed: {disconnected}")
    print("PASS disconnected endpoints")

    # A missing central region is an actual boundary, not a chart description.
    ring_v = np.asarray([(-1,-1,0),(1,-1,0),(1,1,0),(-1,1,0),(-.25,-.25,0),(.25,-.25,0),(.25,.25,0),(-.25,.25,0)], dtype=float)
    ring_f = np.asarray([(0,1,5),(0,5,4),(1,2,6),(1,6,5),(2,3,7),(2,7,6),(3,0,4),(3,4,7)], dtype=np.int64)
    ring = run_path(ring_v, ring_f, 4, 6)
    assert ring["ok"]
    assert_close("trimmed square hole", ring["length"], 1.0, 1e-10)
    ring_start = {"face": 6, "bary": [3 / 8, 7 / 24, 1 / 3], "sourceKind": "selected-point"}
    ring_target = {"face": 2, "bary": [3 / 8, 7 / 24, 1 / 3]}
    ring_interior = cgal_surface_shortest_path(ring_v, ring_f, [ring_start], ring_target)
    assert ring_interior["ok"], ring_interior
    assert_close("trimmed square hole with interior picks", ring_interior["length"], .5 + math.sqrt(1.25), 1e-10)
    p, q = np.array([-.75, 0, 0]), np.array([.75, 0, 0])
    assert has_endpoints(np.asarray(ring_interior["polyline"]), p, q)
    assert crosses_square_hole(p, q, .25)
    for result in (ring, ring_interior):
        points = np.asarray(result["polyline"])
        assert len(points) >= 2 and not any(crosses_square_hole(a, b, .25) for a, b in zip(points, points[1:]))

    large_v, large_f = grid(75, 75)
    large = run_path(large_v, large_f, 0, len(large_v) - 1)
    assert large["ok"] and len(large["polyline"]) >= 2
    assert_close("large mesh", large["length"], math.hypot(75, 75), 1e-10)
    print(f"PASS large mesh: {len(large_v)} vertices / {len(large_f)} faces")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
