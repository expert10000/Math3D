import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

export type SourceAttachmentGap = {
  kind: "join" | "closure";
  after: number;
  before: number;
  endVertex: string;
  startVertex: string;
};

/** Indices refer to signed source occurrences, including repeated uses of one edge. */
export const inspectSourceAttachment = (diagram: FundamentalDiagram, attachment: readonly HalfEdge[]) => {
  const edges = new Map(diagram.edges.map((edge) => [edge.id, edge]));
  const invalidOccurrences: number[] = [];
  const occurrences = attachment.map((token, index) => {
    const edge = edges.get(token.edgeId);
    if (!edge || (token.direction !== 1 && token.direction !== -1)) {
      invalidOccurrences.push(index);
      return null;
    }
    return token.direction === 1 ? { start: edge.from, end: edge.to } : { start: edge.to, end: edge.from };
  });
  const gaps: SourceAttachmentGap[] = [];
  const recordGap = (kind: SourceAttachmentGap["kind"], after: number, before: number) => {
    const endVertex = occurrences[after]?.end;
    const startVertex = occurrences[before]?.start;
    if (endVertex !== undefined && startVertex !== undefined && endVertex !== startVertex) {
      gaps.push({ kind, after, before, endVertex, startVertex });
    }
  };
  for (let i = 1; i < occurrences.length; i++) recordGap("join", i - 1, i);
  if (occurrences.length) recordGap("closure", occurrences.length - 1, 0);
  return {
    start: occurrences[0]?.start ?? null,
    end: occurrences.at(-1)?.end ?? null,
    closed: occurrences.length > 0 && gaps.length === 0 && invalidOccurrences.length === 0,
    gaps,
    invalidOccurrences,
  };
};
