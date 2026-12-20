import type { Graph2DDomain, Graph2DFunctionRangeRequest } from "@math3d/core";

export function dragBounds(a: number, b: number, domain: Graph2DDomain) {
  const min = Math.max(domain.min, Math.min(a, b));
  const max = Math.min(domain.max, Math.max(a, b));
  return Number.isFinite(max - min) && max > min ? { min, max } : null;
}

export function commitBounds(history: readonly Graph2DFunctionRangeRequest[], next: Graph2DFunctionRangeRequest) {
  if (JSON.stringify(history.at(-1)) === JSON.stringify(next)) return history;
  return [...history.slice(-31), next];
}
