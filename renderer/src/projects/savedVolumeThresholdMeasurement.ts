import { createAnalysisResultEnvelope, matchesScientificSourceGeneration, structuralHash,
  type AnalysisResultEnvelope, type ScientificSourceGeneration } from "@math3d/core";
import type { VolumeAnalysisSnapshot } from "../volume/analysisPublication";
import type { VolumeRegionMeasurements } from "../volume/analysis";

export const SAVED_VOLUME_THRESHOLD_OPERATION = {
  type: "volume.saved.threshold-region", algorithm: "threshold-connected-grid-cells", algorithmVersion: "1",
} as const;

export const summarizeVolumeThresholdMeasurement = (
  region: Pick<VolumeRegionMeasurements, "voxelCount" | "components" | "physicalVolume" | "surfaceContactArea" | "centroid">,
  positionUnits: string,
  valueUnits: string,
) => ({
  voxelCount: region.voxelCount, componentCount: region.components.length, physicalVolume: region.physicalVolume,
  surfaceContactArea: region.surfaceContactArea, centroid: region.centroid, positionUnits, valueUnits,
});

export type VolumeThresholdAnalysisSnapshot = VolumeAnalysisSnapshot & {
  source: ScientificSourceGeneration;
  sourcePayloadChecksum: string | null;
  elapsedMs: number;
};

export function createSavedVolumeThresholdMeasurement(
  snapshot: VolumeThresholdAnalysisSnapshot,
  currentSource: ScientificSourceGeneration,
  positionUnits: string,
  valueUnits: string,
): AnalysisResultEnvelope {
  if (!matchesScientificSourceGeneration(snapshot.source, currentSource) || snapshot.summary.region.threshold.low !== snapshot.threshold)
    throw new TypeError("Volume source or analysis settings changed. Run analysis again.");
  const region = snapshot.summary.region;
  const parameters = {
    threshold: { low: region.threshold.low, high: region.threshold.high === Infinity ? "infinity" : region.threshold.high },
    neighborhood: region.neighborhood,
    ...(snapshot.sourcePayloadChecksum === null ? {} : { sourcePayloadChecksum: snapshot.sourcePayloadChecksum }),
  };
  const operation = { ...SAVED_VOLUME_THRESHOLD_OPERATION, parameters };
  return createAnalysisResultEnvelope({
    resultId: `saved-volume-threshold:${structuralHash({ source: snapshot.source, operation }).slice(7)}`,
    status: "numerical",
    provenance: { source: snapshot.source, operation, engine: { name: "Math3D Volume analysis worker", version: "1" },
      numericContext: { precision: { binaryBits: 53 } }, elapsedMs: snapshot.elapsedMs },
    summary: summarizeVolumeThresholdMeasurement(region, positionUnits, valueUnits),
    warnings: [], diagnostics: [], artifacts: [],
  });
}
