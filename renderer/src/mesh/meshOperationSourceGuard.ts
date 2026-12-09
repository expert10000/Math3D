import { matchesScientificSourceGeneration, type ScientificSourceGeneration } from "@math3d/core";

/** Capture source authority before awaiting worker work, rather than retaining UI labels. */
export function captureMeshOperationSourceGuard(
  readSource: () => ScientificSourceGeneration | null,
  readPublication: () => number,
): () => boolean {
  const source = readSource();
  const captured = source ? { ...source } : null;
  const publication = readPublication();
  return () => {
    const current = readSource();
    if (captured) return !!current && matchesScientificSourceGeneration(captured, current);
    // A sampled/implicit mesh may not have a native document yet. Losing or
    // replacing that mesh must still invalidate work started from its buffers.
    return current === null && publication === readPublication();
  };
}
