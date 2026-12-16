import { checkCocycleCoverAssignment, sheetChangeParity } from "./cocycleDoubleCover";
import type { CanonicalTopologyComplex } from "./core/contracts";
import { mod2Nullspace } from "./core/homology";

const MAX_COVER_BETTI_ONE = 4;
type CoverClass = { edges: string[]; connected: boolean };
export type CocycleCoverClasses = { kind: "listed"; classes: CoverClass[] } | { kind: "unavailable"; reason: string };

export const listCocycleCoverClasses = (
  complex: CanonicalTopologyComplex,
  mod2BettiOne: number,
): CocycleCoverClasses => {
  const valid = checkCocycleCoverAssignment(complex, []);
  if (valid.kind === "unavailable") return valid;
  if (valid.kind !== "valid") throw new Error("The zero assignment failed the cocycle check.");
  if (mod2BettiOne > MAX_COVER_BETTI_ONE) {
    return { kind: "unavailable", reason: `Listing covers supports mod-2 β₁ up to ${MAX_COVER_BETTI_ONE}.` };
  }

  const { vertices, edges, faces } = complex;
  const root = vertices[0]?.id;
  if (root === undefined) return { kind: "unavailable", reason: "Listing covers requires a connected source." };
  const neighbors = new Map(vertices.map(({ id }) => [id, [] as { edgeId: string; vertex: string }[]]));
  for (const { id, endpoints: [from, to] } of edges) {
    neighbors.get(from)!.push({ edgeId: id, vertex: to });
    neighbors.get(to)!.push({ edgeId: id, vertex: from });
  }

  const tree = new Set<string>();
  const visited = new Set([root]);
  const queue = [root];
  for (let index = 0; index < queue.length; index++) {
    for (const next of neighbors.get(queue[index]!)!) {
      if (visited.has(next.vertex)) continue;
      visited.add(next.vertex);
      tree.add(next.edgeId);
      queue.push(next.vertex);
    }
  }
  if (visited.size !== vertices.length) {
    return { kind: "unavailable", reason: "Listing covers requires a connected source." };
  }

  // Set tree coefficients to zero using vertex relabelings. Each class has one such assignment.
  const remaining = edges.filter(({ id }) => !tree.has(id)).map(({ id }) => id);
  const columns = new Map(remaining.map((id, index) => [id, index]));
  const equations = faces.map(({ attachment }) => {
    const row = Array<number>(remaining.length).fill(0);
    for (const { edgeId } of attachment) {
      const column = columns.get(edgeId);
      if (column !== undefined) row[column] ^= 1;
    }
    return row;
  });
  const basis = mod2Nullspace(equations, remaining.length);
  if (basis.length !== mod2BettiOne) {
    return { kind: "unavailable", reason: "The cover classes could not be verified against the current mod-2 homology." };
  }

  const classes = Array.from({ length: 2 ** basis.length }, (_, combination) => {
    const chosen = basis.filter((_, bit) => (combination & (1 << bit)) !== 0);
    const selected = remaining.filter((_, column) => chosen.reduce((parity, vector) => parity ^ vector[column]!, 0) === 1);
    // On a connected source, a nonzero tree-normalized assignment exchanges sheets on some loop.
    return { edges: selected, connected: selected.length > 0 };
  });
  for (const cover of classes) {
    const selected = new Set(cover.edges);
    if (faces.some(({ attachment }) => sheetChangeParity(attachment, selected))) {
      return { kind: "unavailable", reason: "A listed assignment failed the signed face parity check." };
    }
  }
  return { kind: "listed", classes };
};
