import type { VolumeStreamScan, VolumeStreamSource, VolumeStreamTileRanking } from "../../../src/shared/volumeStreaming";
import { validStreamTileRanking } from "./streamedRegion";

const format = "math3d.volume-hotspot-ranking";
export const MAX_SAVED_STREAM_RANKING_BYTES = 64 * 1024;

const rankingSource = (source: VolumeStreamSource) => ({
  fileName: source.fileName,
  format: source.format,
  versionToken: source.versionToken,
  dimensions: [...source.metadata.dimensions],
  components: source.metadata.components,
  valueUnits: source.metadata.valueUnits,
  tileEdge: source.tileRanking.edge,
});

export type SavedStreamRanking = {
  format: typeof format;
  version: 1;
  source: ReturnType<typeof rankingSource>;
  component: number;
  threshold: number;
  aboveCount: number;
  ranking: VolumeStreamTileRanking;
};

function isSourceMatch(saved: SavedStreamRanking["source"], current: SavedStreamRanking["source"]) {
  return saved.versionToken === current.versionToken && saved.fileName === current.fileName &&
    saved.format === current.format && saved.components === current.components &&
    saved.valueUnits === current.valueUnits && saved.tileEdge === current.tileEdge &&
    Array.isArray(saved.dimensions) && saved.dimensions.length === 3 &&
    current.dimensions.every((length, axis) => saved.dimensions[axis] === length);
}

export function readSavedStreamRanking(text: string, source: VolumeStreamSource): SavedStreamRanking {
  let record: Partial<SavedStreamRanking> | null;
  try { record = JSON.parse(text); }
  catch { throw new Error("The hotspot ranking file is not valid JSON."); }
  if (!record || record.format !== format || record.version !== 1)
    throw new Error("This hotspot ranking format or version is unsupported.");
  const { component, threshold, aboveCount, ranking, source: savedSource } = record;
  const current = rankingSource(source);
  if (!savedSource || !isSourceMatch(savedSource, current))
    throw new Error("This ranking belongs to a different file generation. Open the original unchanged source.");
  if (typeof component !== "number" || !Number.isSafeInteger(component) || component < 0 ||
      component >= current.components || typeof threshold !== "number" || !Number.isFinite(threshold) ||
      typeof aboveCount !== "number" || !Number.isSafeInteger(aboveCount) || aboveCount < 0 ||
      aboveCount > current.dimensions.reduce((product, length) => product * length, 1) ||
      !ranking || !validStreamTileRanking(source, ranking, aboveCount))
    throw new Error("The saved ranking has invalid counts or tile bounds.");

  return {
    format, version: 1, source: current, component, threshold, aboveCount,
    ranking: {
      matchingTileCount: ranking.matchingTileCount, counterBytes: ranking.counterBytes,
      tiles: ranking.tiles.map(({ origin, size, aboveCount }) => ({ origin: [...origin], size: [...size], aboveCount })),
    },
  };
}

export function writeSavedStreamRanking(source: VolumeStreamSource, scan: VolumeStreamScan): string {
  if (scan.sourceId !== source.id || scan.versionToken !== source.versionToken || scan.counts.length !== 1 || !scan.tileRanking)
    throw new Error("Run a hotspot ranking on the open source before saving.");
  const { threshold, aboveCount } = scan.counts[0];
  const record: SavedStreamRanking = {
    format, version: 1, source: rankingSource(source), component: scan.component,
    threshold, aboveCount, ranking: scan.tileRanking,
  };
  return JSON.stringify(record, null, 2) + "\n";
}

export function countStreamedTileAbove(values: Float32Array | Float64Array, threshold: number): number {
  // The native region loader represents declared missing values as NaN.
  let count = 0;
  for (const value of values) if (Number.isFinite(value) && value > threshold) count++;
  return count;
}
