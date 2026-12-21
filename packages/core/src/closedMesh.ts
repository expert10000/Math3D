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
