import { matchesScientificSourceGeneration, projectCommandTransaction, viewerSourceFromDocument, volumeCommandDefinitions,
  type CanonicalJsonValue, type Math3DProject, type ScientificSourceGeneration } from "@math3d/core";
import { verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import { measureThresholdRegion } from "../volume/analysis";
import { VOLUME_ANALYSIS_METADATA_LIMIT } from "../volume/analysisWorker";
import type { VolumeReplayBundle } from "../volume/volumeDocumentAdapter";
import { buildNativeVolumeDataset } from "./nativeVolumeRestore";
import type { VerifiedProjectResources } from "./projectResources";
import { SAVED_VOLUME_THRESHOLD_OPERATION, summarizeVolumeThresholdMeasurement } from "./savedVolumeThresholdMeasurement";

const MAX_VERIFICATION_SAMPLES = 262_144;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const finiteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

const sameNumber = (recorded: unknown, recomputed: number): boolean =>
  finiteNumber(recorded) && Math.abs(recorded - recomputed) <= 32 * Number.EPSILON * Math.max(Math.abs(recorded), Math.abs(recomputed));

export type SavedVolumeThresholdDifference = {
  field: string;
  recorded: CanonicalJsonValue | undefined;
  recomputed: CanonicalJsonValue;
};

function findHistoricalVolumeSource(project: Math3DProject, source: ScientificSourceGeneration) {
  const entry = project.workspace.entries.find(item => item.module === "volume" && item.expected.id === source.documentId);
  if (!entry?.replay || source.revision >= entry.expected.revision) return;
  const replay = entry.replay.payload as VolumeReplayBundle;
  let document = replay.checkpoint;
  if (matchesScientificSourceGeneration(source, viewerSourceFromDocument(document))) return document;
  for (const { forward } of replay.transactions.slice(0, replay.cursor)) {
    if (document.identity.revision >= source.revision) return;
    const projected = projectCommandTransaction(document, [forward], volumeCommandDefinitions, "replay");
    if (!projected.ok) throw new TypeError("The retained Volume commands could not be replayed.");
    document = projected.state;
    if (matchesScientificSourceGeneration(source, viewerSourceFromDocument(document))) return document;
  }
}

export async function verifySavedVolumeThresholdMeasurement(
  project: Math3DProject,
  resultId: string,
  readArchive: (project: Math3DProject) => Promise<VerifiedProjectResources>,
  scope: "current" | "historical" = "current",
) {
  const result = project.workspace.results.find(item => item.resultId === resultId);
  const supported = SAVED_VOLUME_THRESHOLD_OPERATION;
  const operation = result?.provenance.operation;
  if (result?.status !== "numerical" || operation?.type !== supported.type ||
    operation.algorithm !== supported.algorithm || operation.algorithmVersion !== supported.algorithmVersion)
    throw new TypeError("This saved result does not use a supported Volume threshold measurement.");

  const parameters = operation.parameters;
  if (!record(parameters) || !record(parameters.threshold)) throw new TypeError("The recorded threshold or connectivity is invalid.");
  const { low, high: recordedHigh } = parameters.threshold;
  const high = recordedHigh === "infinity" ? Infinity : recordedHigh;
  const neighborhood = parameters.neighborhood;
  const recordedChecksum = parameters.sourcePayloadChecksum;
  if (!finiteNumber(low) || !(high === Infinity || finiteNumber(high)) || high < low ||
    (neighborhood !== 6 && neighborhood !== 18 && neighborhood !== 26))
    throw new TypeError("The recorded threshold or connectivity is invalid.");
  if (recordedChecksum !== undefined && (typeof recordedChecksum !== "string" || !/^sha256:[0-9a-f]{64}$/.test(recordedChecksum)))
    throw new TypeError("The recorded Volume source checksum is invalid.");

  const source = result.provenance.source;
  const resolved = verifyMixedWorkspaceReplay(project.workspace);
  if (scope === "historical" && recordedChecksum === undefined)
    throw new TypeError("No source checksum was recorded for this historical measurement.");
  const document = scope === "historical" ? findHistoricalVolumeSource(project, source) : resolved.get(source.documentId);
  if (!document || !matchesScientificSourceGeneration(source, viewerSourceFromDocument(document)))
    throw new TypeError(scope === "historical" ? "The exact Volume source generation is unavailable in the retained Project history." :
      "The recorded Volume source generation is stale or unavailable.");
  if (document.format !== "math3d.volume-document" || document.source.representation !== "dense-scalar-grid" ||
    document.source.recipe.kind !== "dense-grid" || document.source.payload?.components !== 1)
    throw new TypeError("Verification requires a saved single-component dense scalar Volume.");
  if (document.source.spatial.dimensions.reduce((size, dimension) => size * dimension, 1) > MAX_VERIFICATION_SAMPLES)
    throw new RangeError("Volume threshold verification supports up to 262,144 samples.");

  const resources = await readArchive(project);
  if (!resources.verifiedFor(project)) throw new TypeError("The verified source archive belongs to a different Project snapshot.");
  if (recordedChecksum !== undefined) {
    const handle = document.source.payload.handle;
    const checksum = resources.checksum({ kind: "volume-payload", id: handle });
    if (checksum === null) throw new TypeError(`Missing or invalid Volume source resource '${handle}'.`);
    if (checksum !== recordedChecksum) throw new TypeError("The archived Volume source checksum differs from the checksum recorded with this measurement.");
  }
  const { grid } = buildNativeVolumeDataset(document, resources);
  const region = measureThresholdRegion(grid, low, high, neighborhood, VOLUME_ANALYSIS_METADATA_LIMIT);
  const { positionUnits, valueUnits } = document.source.spatial;
  // Match the native Volume adapter's unit labels without resampling the grid.
  const summary = summarizeVolumeThresholdMeasurement(region, positionUnits.trim() || "unit", valueUnits.trim() || "unitless");
  const differences: SavedVolumeThresholdDifference[] = [];
  for (const [field, recomputed] of Object.entries(summary)) {
    const recorded = result.summary[field];
    const matches = Array.isArray(recomputed)
      ? Array.isArray(recorded) && recorded.length === recomputed.length &&
        recomputed.every((value, index) => sameNumber(recorded[index], value))
      : typeof recomputed === "number" && (field === "physicalVolume" || field === "surfaceContactArea")
        ? sameNumber(recorded, recomputed)
        : recorded === recomputed;
    if (!matches) differences.push({ field, recorded, recomputed });
  }
  return { summary, differences, sourceChecksum: recordedChecksum === undefined ? "missing" as const : "matched" as const };
}
