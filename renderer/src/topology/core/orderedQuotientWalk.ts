import type { FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "../types";
import type { CanonicalTopologyEdge } from "./contracts";

export type QuotientEdgeEndpoints = Pick<CanonicalTopologyEdge, "id" | "endpoints">;
export type BrokenQuotientWalk = { kind: "broken-walk"; after: number; before: number; end: string; start: string; closing: boolean };

export const isBrokenQuotientWalk = (value: unknown): value is BrokenQuotientWalk => {
  const result = value as BrokenQuotientWalk | undefined;
  return result?.kind === "broken-walk" && Number.isInteger(result.after) && Number.isInteger(result.before) &&
    typeof result.end === "string" && typeof result.start === "string" && typeof result.closing === "boolean";
};

/** Indices in a reported gap are one-based traversal occurrence numbers. */
export const findQuotientWalkGap = (
  edgesById: ReadonlyMap<string, QuotientEdgeEndpoints>,
  trace: readonly HalfEdge[],
): BrokenQuotientWalk | null => {
  const endpoints = trace.map(({ edgeId, direction }, index) => {
    const edge = edgesById.get(edgeId);
    if (!edge || (direction !== 1 && direction !== -1)) throw new TypeError(`Invalid canonical edge at occurrence ${index + 1}.`);
    const [from, to] = edge.endpoints;
    return direction === 1 ? { start: from, end: to } : { start: to, end: from };
  });
  for (const [index, { end }] of endpoints.entries()) {
    const before = (index + 1) % endpoints.length;
    const { start } = endpoints[before]!;
    if (end !== start) return { kind: "broken-walk", after: index + 1, before: before + 1, end, start, closing: before === 0 };
  }
  return null;
};
