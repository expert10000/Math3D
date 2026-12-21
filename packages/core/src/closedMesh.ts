import type { SliceMesh } from "./planeSlice";
import type { SectionVector } from "./obliqueSection";

export type MeshInput = { positions: number[]; indices: number[] };
export function exampleBox(): MeshInput {
  return {
    positions: [
      0, 0, 0, 2, 0, 0, 2, 3, 0, 0, 3, 0, 0, 0, 4, 2, 0, 4, 2, 3, 4, 0, 3, 4,
    ],
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2,
      3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}
export function meshInput(mesh: SliceMesh): MeshInput {
  const p = mesh?.positions,
    f = mesh?.indices;
  if (
    !p ||
    !f ||
    ![p.length, f.length].every(
      (n) => Number.isSafeInteger(n) && n >= 3 && n <= 30000 && n % 3 === 0,
    )
  )
    throw Error("Supply 1–10,000 vertices and triangles as flat triples");
  const positions = Array.from(p),
    indices = Array.from(f);
  if (positions.some((x) => !Number.isFinite(x) || Math.abs(x) > 1e9))
    throw Error("Coordinates must be finite and within ±1e9");
  if (indices.some((i) => !Number.isInteger(i) || i < 0 || 3 * i >= p.length))
    throw Error("Invalid zero-based triangle index");
  return { positions, indices };
}
type Edge = { a: number; b: number; count: number; balance: number };
export function meshEdges(indices: number[], signal?: AbortSignal) {
  const edges = new Map<string, Edge>();
  for (let k = 0; k < indices.length; k += 3) {
    if (k % 768 === 0) signal?.throwIfAborted();
    for (let j = 0; j < 3; j++) {
      const u = indices[k + j],
        v = indices[k + ((j + 1) % 3)],
        a = Math.min(u, v),
        b = Math.max(u, v),
        key = a + "/" + b;
      const edge = edges.get(key) ?? { a, b, count: 0, balance: 0 };
      edge.count++;
      edge.balance += u < v ? 1 : -1;
      edges.set(key, edge);
    }
  }
  const issues = [];
  for (const { a, b, count, balance } of edges.values()) {
    const reason =
      count === 1
        ? "boundary"
        : count > 2
          ? "non-manifold"
          : balance
            ? "winding"
            : null;
    if (reason) issues.push({ a, b, count, reason });
  }
  return { edges: edges.size, issues };
}

// A manifold vertex has one connected cycle of opposite edges. Counting
// incident faces per edge alone misses two shells pinched at a vertex.
function connected(graph: Map<number, number[]>) {
  const queue = [graph.keys().next().value!],
    seen = new Set(queue);
  for (const v of queue)
    for (const w of graph.get(v) ?? [])
      if (!seen.has(w)) {
        seen.add(w);
        queue.push(w);
      }
  return seen.size === graph.size;
}
function link(g: Map<number, number[]>, a: number, b: number) {
  const list = g.get(a) ?? [];
  list.push(b);
  g.set(a, list);
}
export function inspectShell(mesh: SliceMesh, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { positions: p, indices: f } = meshInput(mesh),
    incidence = meshEdges(f, signal);
  const fans = new Map<number, Map<number, number[]>>(),
    vertices = new Map<number, number[]>();
  const badFaces: number[] = [],
    seen = new Set<string>();
  const point = (i: number): SectionVector => [
    p[3 * i],
    p[3 * i + 1],
    p[3 * i + 2],
  ];
  const origin = point(f[0]);
  const sub = (a: SectionVector, b: SectionVector): SectionVector => [
    a[0] - b[0],
    a[1] - b[1],
    a[2] - b[2],
  ];
  // Sum signed tetrahedra about a mesh vertex to avoid large global offsets.
  let sum = 0,
    correction = 0,
    scale = 0;
  for (let k = 0; k < f.length; k += 3) {
    if (k % 768 === 0) signal?.throwIfAborted();
    const ids = f.slice(k, k + 3);
    for (let j = 0; j < 3; j++) {
      const a = ids[j],
        b = ids[(j + 1) % 3],
        c = ids[(j + 2) % 3],
        fan = fans.get(a) ?? new Map<number, number[]>();
      link(vertices, a, b);
      link(vertices, a, c);
      link(fan, b, c);
      link(fan, c, b);
      fans.set(a, fan);
    }
    const [a, b, c] = ids.map(point),
      u = sub(b, a),
      v = sub(c, a),
      w = sub(a, origin);
    const x = u[1] * v[2] - u[2] * v[1],
      y = u[2] * v[0] - u[0] * v[2],
      z = u[0] * v[1] - u[1] * v[0];
    const face = ids.sort((l, r) => l - r).join("/");
    if (
      seen.has(face) ||
      !(
        Math.hypot(x, y, z) >
        32 * Number.EPSILON * Math.hypot(...u) * Math.hypot(...v)
      )
    )
      badFaces.push(k / 3);
    seen.add(face);
    const term = w[0] * x + w[1] * y + w[2] * z;
    scale += Math.abs(term);
    const adjusted = term - correction,
      next = sum + adjusted;
    correction = next - sum - adjusted;
    sum = next;
  }
  const pinched = Array.from(fans)
    .filter(([, fan]) => !connected(fan))
    .map(([i]) => i);
  const problems: string[] = [];
  if (incidence.issues.length)
    problems.push("Check boundary, non-manifold or winding edges");
  if (badFaces.length) problems.push("Degenerate or duplicate triangles");
  if (pinched.length) problems.push("Disconnected vertex fans");
  if (!connected(vertices)) problems.push("Expected one connected shell");
  if (!(Math.abs(sum) > 64 * Number.EPSILON * scale && Math.abs(sum / 6) > 0))
    problems.push("Unresolved signed volume");
  const signed = problems.length ? null : sum / 6;
  if (signed !== null && signed < 0)
    problems.push("Inward winding. Reverse all faces");
  return {
    ...incidence,
    vertices: vertices.size,
    triangles: f.length / 3,
    badFaces,
    pinched,
    problems,
    signed,
    volume: problems.length ? null : signed,
  };
}
