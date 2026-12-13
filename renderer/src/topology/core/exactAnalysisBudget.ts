import type { TopologyDiagnostic, TopologyObject } from "./contracts";

/** Bounds the dense, synchronous teaching engine; the shared sparse/Sage path is separate. */
export const TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS = Object.freeze({
  maxChainDimension: 256,
  maxAttachmentOccurrences: 4096,
});

export const synchronousExactBudgetDiagnostic = (object: Pick<TopologyObject, "canonical">): TopologyDiagnostic | null => {
  const { vertices, edges, faces } = object.canonical;
  const occurrences = faces.reduce((sum, face) => sum + face.attachment.length, 0);
  if (Math.max(vertices.length, edges.length, faces.length) <= TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension &&
      occurrences <= TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences) return null;
  return {
    code: "exact-analysis/synchronous-budget",
    severity: "warning",
    message: `The synchronous exact engine supports at most ${TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension} cells in each dimension and ${TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences} attachment occurrences. Received V=${vertices.length}, E=${edges.length}, F=${faces.length}, occurrences=${occurrences}. Dense boundary matrices, homology, and presentation reduction were withheld; the source is unchanged. Use the bounded sparse/Sage analysis or a smaller explicit complex.`,
  };
};
