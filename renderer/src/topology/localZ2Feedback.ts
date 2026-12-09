import {
  computeLocalZ2Homology,
  constructExactSparseBoundaryMatrices,
  type ExactSparseBoundaryMatrixOutcome,
  type LocalZ2HomologyLimits,
  type LocalZ2HomologyOutcome,
  type TopologyDocument,
  type ScientificSourceGeneration,
} from "@math3d/core";
import { canonicalizeFundamentalDiagramTopologyDocument } from "./canonicalFinite2DAdapter";

/** Reuses already-derived boundaries while retaining the shared engine's source-generation check. */
export const computeTopologyLocalZ2FeedbackFromBoundary = (
  boundary: ExactSparseBoundaryMatrixOutcome,
  currentSource: ScientificSourceGeneration,
  limits?: Partial<LocalZ2HomologyLimits>
): LocalZ2HomologyOutcome => {
  if (boundary.status !== "exact") return boundary;
  return computeLocalZ2Homology({
    boundaryMatrices: boundary.payload,
    boundaryMatrixHandle: boundary.handle,
    currentSource,
    ...(limits ? { limits } : {}),
  });
};

/** Executes the complete T03 -> T06 -> T07 local feedback path for the current document. */
export const computeFundamentalDiagramLocalZ2Feedback = (
  document: TopologyDocument,
  limits?: Partial<LocalZ2HomologyLimits>
): LocalZ2HomologyOutcome => {
  const canonical = canonicalizeFundamentalDiagramTopologyDocument(document);
  if (canonical.status !== "canonicalized") {
    return {
      status: canonical.status === "unsupported" ? "unsupported" : "failed",
      diagnostics: canonical.diagnostics.map(({ code, message }) => ({ code, message })),
    };
  }
  const boundary = constructExactSparseBoundaryMatrices(canonical, document);
  return computeTopologyLocalZ2FeedbackFromBoundary(boundary, canonical.source, limits);
};
