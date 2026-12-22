import { inspectShell, meshInput } from "./closedMesh";
import { closedMeshBytes } from "./closedMeshReference";
import { sha256Checksum } from "./documentIdentity";
import { prepareGeometry, type Triangle } from "./meshGeometry";
import { visitGeometryPairs } from "./meshGeometryHierarchy";
import { filteredPair, type PairPredicates } from "./meshGeometryPredicates";
import { integerGrid, minus, cross3, dot3, det3, side, displayRatio, type Point3 } from "./solidArithmetic";
import type { SliceMesh } from "./planeSlice";
import type { SectionVector as V } from "./obliqueSection";

export const validityMethod = "mesh-solid-validity/1" as const;
export type ShellCheck = {
  id: number;
  firstFace: number;
  faces: number;
  vertices: number;
  edges: number;
  genus: number | null;
  signedVolume: number | null;
  depth: number | null;
  parent: number | null;
  role: "material" | "cavity" | "unknown";
};
type Finding = { reason: string; faceA: number; faceB: number | null };
function parity(origin: Point3, faces: number[], points: Point3[], indices: number[], charge: () => boolean) {
  // Every ray ends at infinity. Discard a direction when the ray could
  // strike an edge or lie in a face. Require two independently resolved rays.
  let inside: boolean | undefined;
  directions: for (const dir of [
    [11n, 3n, 5n],
    [7n, -13n, 2n],
    [-5n, 17n, 19n],
    [23n, 7n, -11n],
    [2n, 31n, 13n],
  ] as Point3[]) {
    let hits = 0;
    for (const id of faces) {
      if (!charge()) return null;
      const [a, b, c] = indices.slice(3 * id, 3 * id + 3).map((i) => minus(points[i], origin));
      const u = det3(dir, a, b),
        v = det3(dir, b, c),
        w = det3(dir, c, a);
      if ((u < 0n || v < 0n || w < 0n) && (u > 0n || v > 0n || w > 0n)) continue;
      const numerator = det3(a, b, c),
        denominator = u + v + w;
      if (!denominator) {
        if (!numerator) continue directions;
        continue;
      }
      if (side(numerator) !== side(denominator)) continue;
      if (!u || !v || !w) continue directions;
      hits++;
    }
    const odd = hits % 2 === 1;
    if (inside !== undefined) return odd === inside ? odd : null;
    inside = odd;
  }
  return null;
}
export function checkSolid(input: SliceMesh, budget = 100000, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(budget) || budget < 1 || budget > 500000)
    throw Error("Invalid solid search budget");
  const mesh = meshInput(input),
    { positions, indices } = mesh;
  const { points, exponent } = integerGrid(positions);
  const { list, ids, faces } = prepareGeometry(mesh, signal);
  const groups = list.map(() => [] as number[]);
  ids.forEach((c, f) => groups[c].push(f));
  const findings: Finding[] = [];
  let invalid = 0,
    uncertain = 0,
    signTests = 0,
    probeTests = 0;
  function flag(reason: string, faceA: number, faceB: number | null = null, unknown = false) {
    if (unknown) uncertain++;
    else invalid++;
    if (findings.length < 100) findings.push({ reason, faceA, faceB });
  }
  const topology = inspectShell(mesh, signal);
  if (topology.pinched.length)
    flag("Disconnected vertex fan", Math.floor(indices.indexOf(topology.pinched[0]) / 3));
  const sums = list.map(() => 0n);
  const raw = points.map((_, i) => positions.slice(i * 3, i * 3 + 3) as V);
  const map = new Map(raw.map((p, i) => [p, points[i]]));
  const get = (p: V) => map.get(p)!;
  const triangles = faces.map((f) => f.vertices.map((i) => raw[i]) as Triangle);
  const normal = (a: V, b: V, c: V) => cross3(minus(get(b), get(a)), minus(get(c), get(a)));
  const predicates: PairPredicates = {
    scale: 1,
    eps: 0,
    plane(a, b, c, d) {
      signTests++;
      return side(dot3(normal(a, b, c), minus(get(d), get(a))));
    },
    orient(a, b, c, [i, j]) {
      signTests++;
      const x = minus(get(b), get(a)),
        y = minus(get(c), get(a));
      return side(x[i] * y[j] - x[j] * y[i]);
    },
    projection(t) {
      const n = normal(...t);
      return n[2] ? [0, 1] : n[1] ? [0, 2] : [1, 2];
    },
  };
  const boxes = faces.map((f) => {
    const t = triangles[f.id],
      n = normal(...t);
    if (!n.some(Boolean)) flag("Zero-area triangle", f.id);
    sums[ids[f.id]] += det3(get(t[0]), get(t[1]), get(t[2]));
    const bound = (fn: typeof Math.min) => [0, 1, 2].map((k) => fn(...t.map((p) => p[k]))) as V;
    return { id: f.id, lo: bound(Math.min), hi: bound(Math.max) };
  });
  const shells: ShellCheck[] = list.map((c) => {
    const vertices = new Set(groups[c.id].flatMap((f) => faces[f].vertices)).size;
    const closed = !c.boundaryEdges && !c.nonManifoldEdges && !c.windingEdges;
    if (!closed) flag("Boundary, non-manifold or inconsistent winding", c.firstFace);
    if (closed && !sums[c.id]) flag("Zero signed shell volume", c.firstFace);
    const edges = closed
      ? (3 * c.faceCount) / 2
      : new Set(
          groups[c.id].flatMap((f) => {
            const v = faces[f].vertices;
            return v.map((a, i) => [a, v[(i + 1) % 3]].sort((x, y) => x - y).join("/"));
          }),
        ).size;
    return {
      id: c.id,
      firstFace: c.firstFace,
      vertices,
      edges,
      faces: c.faceCount,
      genus: closed && !topology.pinched.length ? 1 - (vertices - edges + c.faceCount) / 2 : null,
      signedVolume: closed ? displayRatio(sums[c.id], 6n, 3 * exponent) : null,
      depth: null,
      parent: null,
      role: "unknown",
    };
  });
  const search = visitGeometryPairs(
    boxes,
    "bvh",
    budget,
    0,
    (a, b) => {
      const shared = faces[a].vertices.filter((v) => faces[b].vertices.includes(v)).map((i) => raw[i]);
      if (shared.length === 3) {
        flag("Duplicate face", a, b);
        return;
      }
      const hit = filteredPair(triangles[a], triangles[b], shared, predicates);
      if ((hit === "expected" && ids[a] === ids[b]) || hit === "separated") return;
      flag(hit === "expected" ? "Shells share a vertex" : hit, a, b, hit === "unresolved");
    },
    signal,
  );
  if (!search.complete) flag("Pair search incomplete", 0, null, true);
  if (list.length > 32) flag("Containment limit of 32 shells", 0, null, true);
  const ancestors = shells.map(() => new Set<number>());
  function charge() {
    if (probeTests % 256 === 0) signal?.throwIfAborted();
    if (probeTests === 500000) return false;
    probeTests++;
    return true;
  }
  if (!invalid && !uncertain) {
    outer: for (const s of shells)
      for (const t of shells) {
        if (s === t) continue;
        const test = parity(points[indices[3 * s.firstFace]], groups[t.id], points, indices, charge);
        if (test === null) {
          flag("Insufficient unambiguous rays", s.firstFace, t.firstFace, true);
          break outer;
        }
        if (test) ancestors[s.id].add(t.id);
      }
  }
  if (!invalid && !uncertain)
    for (const s of shells) {
      const chain = [...ancestors[s.id]].sort((a, b) => ancestors[a].size - ancestors[b].size);
      if (
        chain.some((p, i) => ancestors[p].size !== i || chain.slice(0, i).some((q) => !ancestors[p].has(q)))
      ) {
        flag("Inconsistent shell hierarchy", s.firstFace, null, true);
        continue;
      }
      s.depth = chain.length;
      s.parent = chain.at(-1) ?? null;
      s.role = s.depth % 2 ? "cavity" : "material";
      if (sums[s.id] > 0n !== (s.role === "material"))
        flag("Expected " + (s.depth % 2 ? "inward cavity" : "outward material") + " winding", s.firstFace);
    }
  const numerator = sums.reduce((a, b) => a + b, 0n);
  const volume = displayRatio(numerator, 6n, 3 * exponent);
  if (!invalid && !uncertain && !(volume > 0 && Number.isFinite(volume)))
    flag("Volume outside numeric range", 0, null, true);
  const status = invalid ? "invalid" : uncertain ? "unresolved" : "valid";
  return {
    method: validityMethod,
    meshChecksum: sha256Checksum(closedMeshBytes(mesh)),
    budget,
    status,
    shells,
    findings,
    invalid,
    uncertain,
    signTests,
    probeTests,
    search,
    volume: status === "valid" ? volume : null,
    exactVolume:
      status === "valid" ? { numerator: numerator.toString(), exponent: 3 * exponent, divisor: 6 } : null,
  };
}
export type SolidReport = ReturnType<typeof checkSolid>;
