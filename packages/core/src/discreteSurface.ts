import { meshInput } from "./closedMesh";
import { meshHomology } from "./meshHomology";
import type { SliceMesh } from "./planeSlice";

export const discreteMethod = "barycentric-cotangent/1" as const;
type Vector = [number, number, number];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

// Assemble the symmetric stiffness matrix as undirected edge weights.
// The diagonal mass is the barycentric dual area. Keep negative weights
// from obtuse triangles to preserve the finite-element operator.
export function surfaceOperators(input: SliceMesh, signal?: AbortSignal) {
  const mesh = meshInput(input),
    topology = meshHomology(mesh, signal);
  if (topology.components.some((c) => !c.manifold))
    throw Error("Surface operators require manifold vertex links and edges");
  const n = mesh.positions.length / 3,
    p = mesh.positions;
  const mass = Array<number>(n).fill(0),
    angle = Array<number>(n).fill(0);
  const weights = new Map<number, { a: number; b: number; weight: number }>();
  const delta = (a: number, b: number): Vector => [
    p[3 * a] - p[3 * b],
    p[3 * a + 1] - p[3 * b + 1],
    p[3 * a + 2] - p[3 * b + 2],
  ];
  for (let f = 0; f < mesh.indices.length; f += 3) {
    if (f % 768 === 0) signal?.throwIfAborted();
    const t = mesh.indices.slice(f, f + 3);
    for (let k = 0; k < 3; k++) {
      const i = t[k],
        j = t[(k + 1) % 3],
        l = t[(k + 2) % 3];
      const u = delta(j, i),
        v = delta(l, i),
        area2 = Math.hypot(...cross(u, v)),
        prod = dot(u, v);
      if (!Number.isFinite(area2) || area2 <= 1e-12 * Math.hypot(...u) * Math.hypot(...v) || area2 / 6 === 0)
        throw Error("Degenerate or ill-conditioned face " + f / 3);
      angle[i] += Math.atan2(area2, prod);
      mass[i] += area2 / 6;
      const a = Math.min(j, l),
        b = Math.max(j, l),
        key = a * n + b;
      const edge = weights.get(key) ?? { a, b, weight: 0 };
      edge.weight += prod / (2 * area2);
      weights.set(key, edge);
    }
  }
  const ids = topology.component.flatMap((c, i) => (c < 0 ? [] : [i]));
  return { topology, ids, mass, angle, edges: [...weights.values()], delta };
}
export function discreteSurface(input: SliceMesh, signal?: AbortSignal) {
  const { topology, ids, mass, angle, edges, delta } = surfaceOperators(input, signal);
  const boundary = new Set(topology.loops.flat());
  const lap = mass.map(() => [0, 0, 0] as Vector);
  for (const { a, b, weight } of edges) {
    const d = delta(b, a);
    for (let j = 0; j < 3; j++) {
      lap[a][j] += weight * d[j];
      lap[b][j] -= weight * d[j];
    }
  }
  const sums = topology.components.map((c) => ({
    id: c.id,
    area: 0,
    interior: 0,
    boundary: 0,
    expected: 2 * Math.PI * c.chi,
  }));
  const vertices = ids.map((id) => {
    const component = topology.component[id],
      area = mass[id],
      rim = boundary.has(id);
    const defect = (rim ? Math.PI : 2 * Math.PI) - angle[id];
    const gaussian = rim ? null : defect / area;
    const meanMagnitude = rim ? null : Math.hypot(...lap[id]) / (2 * area);
    if (![gaussian ?? 0, meanMagnitude ?? 0, area].every(Number.isFinite))
      throw Error("Curvature outside numeric range");
    sums[component].area += area;
    sums[component][rim ? "boundary" : "interior"] += defect;
    return { id, component, boundary: rim, area, defect, gaussian, meanMagnitude };
  });
  const checks = sums.map((s) => ({ ...s, residual: s.interior + s.boundary - s.expected }));
  if (checks.some((c) => Math.abs(c.residual) > 1e-9 * topology.components[c.id].faces))
    throw Error("Gauss–Bonnet residual exceeds tolerance");
  return {
    method: discreteMethod,
    meshChecksum: topology.meshChecksum,
    vertices,
    checks,
    area: checks.reduce((a, c) => a + c.area, 0),
    boundaryVertices: boundary.size,
    negativeWeights: edges.filter((e) => e.weight < 0).length,
    loops: topology.loops,
  };
}
