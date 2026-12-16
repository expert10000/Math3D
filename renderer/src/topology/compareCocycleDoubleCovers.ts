import { checkCocycleCoverAssignment, sheetChangeParity, type CocycleCoverIssue } from "./cocycleDoubleCover";
import type { CanonicalTopologyComplex } from "./core/contracts";
import { findQuotientWalkGap } from "./core/orderedQuotientWalk";
import type { FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

export type CocycleCoverComparison =
  | { kind: "equivalent"; flippedVertices: string[] }
  | { kind: "different"; witness: HalfEdge[]; referenceParity: number; currentParity: number }
  | { kind: "invalid-assignment"; assignment: "Reference" | "Current"; issue: CocycleCoverIssue };

type GraphStep = HalfEdge & { to: string };

const reverseStep = ({ edgeId, direction }: HalfEdge): HalfEdge =>
  ({ edgeId, direction: direction === 1 ? -1 : 1 });

const backToRoot = (start: string, parent: ReadonlyMap<string, GraphStep>) => {
  const path: GraphStep[] = [];
  let vertex = start;
  for (let step = parent.get(vertex); step; step = parent.get(vertex)) {
    path.push(step);
    vertex = step.to;
  }
  return path;
};

export const compareCocycleDoubleCovers = (
  complex: CanonicalTopologyComplex,
  referenceEdges: readonly string[],
  currentEdges: readonly string[],
): CocycleCoverComparison => {
  const reference = checkCocycleCoverAssignment(complex, referenceEdges);
  if (reference.kind !== "valid") return { kind: "invalid-assignment", assignment: "Reference", issue: reference };
  const current = checkCocycleCoverAssignment(complex, currentEdges);
  if (current.kind !== "valid") return { kind: "invalid-assignment", assignment: "Current", issue: current };

  const { vertices, edges } = complex;
  const neighbors = new Map(vertices.map(({ id }) => [id, [] as GraphStep[]]));
  for (const { id, endpoints: [from, to] } of edges) {
    neighbors.get(from)!.push({ edgeId: id, direction: 1, to });
    neighbors.get(to)!.push({ edgeId: id, direction: -1, to: from });
  }
  const difference = (id: string) => Number(reference.selected.has(id) !== current.selected.has(id));
  const labels = new Map<string, number>();
  const parent = new Map<string, GraphStep>();
  // On each tree choose a fixed root. Its labels solve all tree-edge relabelings.
  for (const { id: root } of vertices) {
    if (labels.has(root)) continue;
    labels.set(root, 0);
    const queue = [root];
    for (let index = 0; index < queue.length; index++) {
      const vertex = queue[index]!;
      for (const step of neighbors.get(vertex)!) {
        if (labels.has(step.to)) continue;
        labels.set(step.to, labels.get(vertex)! ^ difference(step.edgeId));
        parent.set(step.to, { ...reverseStep(step), to: vertex });
        queue.push(step.to);
      }
    }
  }

  for (const { id, endpoints: [from, to] } of edges) {
    if ((labels.get(from)! ^ labels.get(to)!) === difference(id)) continue;
    const fromPath = backToRoot(from, parent);
    const toPath = backToRoot(to, parent);
    // Drop the shared tree path so the certificate follows just the cycle.
    while (fromPath.length && fromPath.at(-1) === toPath.at(-1)) {
      fromPath.pop();
      toPath.pop();
    }
    const witness: HalfEdge[] = [
      ...fromPath.reverse().map(reverseStep),
      { edgeId: id, direction: 1 },
      ...toPath.map(({ edgeId, direction }) => ({ edgeId, direction })),
    ];
    const referenceParity = sheetChangeParity(witness, reference.selected);
    const currentParity = sheetChangeParity(witness, current.selected);
    const edgesById = new Map(edges.map((edge) => [edge.id, edge]));
    if (referenceParity === currentParity || findQuotientWalkGap(edgesById, witness)) {
      throw new Error("The closed-walk witness could not be verified.");
    }
    return { kind: "different", witness, referenceParity, currentParity };
  }

  return { kind: "equivalent", flippedVertices: vertices.filter(({ id }) => labels.get(id) === 1).map(({ id }) => id) };
};
