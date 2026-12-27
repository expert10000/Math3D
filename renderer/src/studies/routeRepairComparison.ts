import { analyzePreview, type RefinedMesh } from "./flowAnalysis";
import { meshFingerprint, type Handoff } from "./meshHandoff";

type RouteReading = {
  id: string; revision: number; fingerprint: string; previewFingerprint: string;
  face: number; parent: number; station: number; wall: "outer" | "inner"; region: "bend" | "straight";
  distance: number; length: number; curvature: number; mean: number | null;
};

export type RouteRepairComparison = { previous: RouteReading; repaired: RouteReading };

export function routeRepairReading(source: Handoff, output: RefinedMesh, face: number,
  report: ReturnType<typeof analyzePreview>): RouteReading | null {
  const { route } = source;
  if (!route || route.fingerprint !== source.fingerprint) return null;
  const parent = output.parents[face];
  const station = route.station[parent];
  if (station == null) return null;
  const section = route.samples[station];
  return {
    id: source.id, revision: source.revision, fingerprint: source.fingerprint, previewFingerprint: meshFingerprint(output.mesh),
    face, parent, station, wall: parent < route.samples.length * route.stride ? "outer" : "inner",
    region: section.bend ? "bend" : "straight", distance: section.s, length: route.length,
    curvature: section.kappa, mean: report.mean[face] ?? null,
  };
}

const validReading = (reading: unknown): reading is RouteReading => {
  if (!reading || typeof reading !== "object") return false;
  const row = reading as RouteReading;
  const validIndex = (index: number) => Number.isSafeInteger(index) && index >= 0;
  const validMeasure = (measure: number) => Number.isFinite(measure) && measure >= 0;
  const digest = (hash: string) => typeof hash === "string" && /^sha256:[a-f0-9]{64}$/.test(hash);
  return typeof row.id === "string" && row.id.length > 0 && row.id.length <= 200 &&
    [row.revision, row.face, row.parent, row.station].every(validIndex) && digest(row.fingerprint) && digest(row.previewFingerprint) &&
    (row.wall === "outer" || row.wall === "inner") && (row.region === "bend" || row.region === "straight") &&
    validMeasure(row.distance) && validMeasure(row.length) && row.length > 0 && row.distance <= row.length &&
    validMeasure(row.curvature) && (row.mean === null || validMeasure(row.mean));
};

export function readRouteRepairComparison(value: unknown, source: { id: string; revision: number; fingerprint: string },
  previewFingerprint: string | null): RouteRepairComparison | null {
  if (!value || typeof value !== "object") return null;
  const { previous, repaired } = value as RouteRepairComparison;
  if (!validReading(previous) || !validReading(repaired) || previous.id === repaired.id || previous.wall !== repaired.wall ||
      previous.region !== repaired.region || repaired.id !== source.id || repaired.revision !== source.revision ||
      repaired.fingerprint !== source.fingerprint || repaired.previewFingerprint !== previewFingerprint) return null;
  return { previous, repaired };
}
