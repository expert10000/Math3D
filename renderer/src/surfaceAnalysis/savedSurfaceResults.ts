import { analysisResultKey } from "../analysis/resultStore";
import type { CanonicalSurfaceDefinition, SurfaceIdentity } from "./contracts";
import type { SurfaceAnalysisResult, SurfaceAnalysisResultStore } from "./infrastructure";
import type { SavedSurfaceResultReference } from "./persistence";
import { presentSurfaceAnalysisResult } from "./surfaceResultPresentation";
import { qualifySurfaceLayerResult } from "./surfaceLayerQualification";
import { readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";

export const surfaceResultReceipt = (result: SurfaceAnalysisResult): NonNullable<SavedSurfaceResultReference["resultReceipt"]> => ({
  resultVersion: result.resultVersion, updatedAt: result.updatedAt, parameterHash: result.parameterHash,
});

export type SavedSurfaceResultQualification = Readonly<{
  status: "current" | "historical" | "reference-only" | "different-surface" | "snapshot" | "artifact";
  reason: string;
  canInspect: boolean;
  canRecompute: boolean;
}>;

const sameIdentity = (a: SurfaceIdentity, b: SurfaceIdentity) => a.key === b.key && a.surfaceId === b.surfaceId &&
  a.surfaceRevision === b.surfaceRevision && a.representation === b.representation;

/** A saved pointer never substitutes a newer result occupying the same slot. */
export const qualifySavedSurfaceResult = (
  reference: SavedSurfaceResultReference,
  definition: CanonicalSurfaceDefinition,
  store: SurfaceAnalysisResultStore,
): SavedSurfaceResultQualification => {
  const unavailable = (status: SavedSurfaceResultQualification["status"], reason: string, canRecompute = false): SavedSurfaceResultQualification =>
    ({ status, reason, canInspect: false, canRecompute });
  if (reference.snapshotArtifact && reference.snapshot === undefined) return { status: "artifact",
    reason: "Saved data is stored separately. Open it to verify and inspect the recorded snapshot.", canInspect: true, canRecompute: false };
  if (reference.snapshot !== undefined) {
    const recovered = readSavedSurfaceSnapshot(reference);
    if (!recovered.snapshot) return unavailable("reference-only", recovered.error ?? "The saved snapshot is unavailable.");
    return { status: "snapshot", reason: "Exact saved data and source definition are available as a read-only snapshot; live analysis is unchanged.",
      canInspect: true, canRecompute: false };
  }
  if (reference.identity.surfaceId !== definition.identity.surfaceId) return unavailable("different-surface", "Select the recorded Surface to recover this reference.");
  if (!sameIdentity(reference.identity, definition.identity)) return unavailable("historical", "The recorded Surface generation is no longer active. Numerical values are withheld.");
  if (reference.resultKey !== analysisResultKey(reference.identity, reference.kind, reference.variant)) return unavailable("reference-only", "The recorded result key is inconsistent.");
  const canRecompute = reference.variant === "default" && (reference.kind === "curvature-field" || reference.kind === "chart-diagnostics");
  const result = store.entries[reference.resultKey] as SurfaceAnalysisResult | undefined;
  const receipt = reference.resultReceipt;
  if (!result?.payload || !receipt) return unavailable("reference-only", "Metadata only; no exact saved computation is available. Recompute uses current settings; save again to update the reference.", canRecompute);
  if (!sameIdentity(result.identity, reference.identity) || result.kind !== reference.kind || result.variant !== reference.variant ||
      result.resultVersion !== receipt.resultVersion || result.updatedAt !== receipt.updatedAt || result.parameterHash !== receipt.parameterHash) {
    return unavailable("reference-only", "The result slot has changed since saving. Recompute uses current settings; save again to update the reference.", canRecompute);
  }
  const presentation = presentSurfaceAnalysisResult(definition, result, store);
  if (!presentation.canUseCurrentValues) return unavailable("historical", presentation.reason, canRecompute);
  const data = result.payload.data;
  let canInspect = (reference.kind === "curvature-field" && data.kind === "curvature") ||
    (reference.kind === "chart-diagnostics" && data.kind === "chart");
  if (reference.kind === "surface-probe") canInspect = data.kind === "local-probe" && !!reference.targetId && data.probeId === reference.targetId;
  if (reference.kind === "surface-curves" || reference.kind === "surface-features") {
    canInspect = (data.kind === "curve-layers" || data.kind === "feature-layers") && !!reference.targetId &&
      data.layers.some(layer => layer.layerId === reference.targetId) && qualifySurfaceLayerResult(definition, result, store).canUseCurrentActions;
  }
  if (!canInspect) return unavailable("reference-only", "The saved probe, layer, or supported result view is unavailable.", canRecompute);
  return { status: "current", reason: "The exact saved computation and its source dependencies are available.", canInspect: true, canRecompute };
};
