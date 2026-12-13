import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import type { ExactCellularChain } from "./core/homology";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge, QuotientBuildResult } from "./types";

type QuotientBasis = Pick<QuotientBuildResult, "edgeClassBySource" | "vertexClassBySource" | "topologyObject">;

/** Canvas traversal signs are relative to source endpoint order, before quotient gluing. */
export const projectSourceEdgeOccurrences = (
  diagram: FundamentalDiagram,
  quotient: QuotientBasis,
  trace: readonly FundamentalDiagramBoundaryHalfEdge[],
): FundamentalDiagramBoundaryHalfEdge[] => {
  const limit = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences;
  if (trace.length > limit) throw new RangeError(`Trace at most ${limit} edge occurrences.`);
  const sourceEdges = new Map(diagram.edges.map((edge) => [edge.id, edge]));
  const canonicalById = new Map(quotient.topologyObject.canonical.edges.map((edge) => [edge.id, edge]));

  return trace.map(({ edgeId, direction }, index) => {
    const source = sourceEdges.get(edgeId);
    const basis = canonicalById.get(quotient.edgeClassBySource[edgeId]);
    const orientation = diagram.edgeOrientations[edgeId] ?? 1;
    if (!source || !basis || (direction !== 1 && direction !== -1) || (orientation !== 1 && orientation !== -1)) {
      throw new TypeError(`Occurrence ${index + 1} has no signed canonical edge for source edge '${edgeId}'.`);
    }

    // On a quotient loop the endpoints coincide, so the authored sign still determines its direction.
    const [from, to] = orientation === 1 ? [source.from, source.to] : [source.to, source.from];
    if (quotient.vertexClassBySource[from] !== basis.endpoints[0] || quotient.vertexClassBySource[to] !== basis.endpoints[1]) {
      throw new TypeError(`Occurrence ${index + 1} of '${edgeId}' disagrees with the canonical endpoint order.`);
    }
    return { edgeId: basis.id, direction: direction === orientation ? 1 : -1 };
  });
};

export const projectSourceOneChain = (
  diagram: FundamentalDiagram,
  quotient: QuotientBasis,
  trace: readonly FundamentalDiagramBoundaryHalfEdge[],
): ExactCellularChain["coefficients"] => {
  const coefficients = new Map<string, bigint>();
  for (const { edgeId, direction } of projectSourceEdgeOccurrences(diagram, quotient, trace)) {
    coefficients.set(edgeId, (coefficients.get(edgeId) ?? 0n) + BigInt(direction));
  }

  return quotient.topologyObject.canonical.edges.flatMap(({ id }) => {
    const coefficient = coefficients.get(id) ?? 0n;
    return coefficient === 0n ? [] : [{ cellId: id, coefficient: coefficient.toString() }];
  });
};
