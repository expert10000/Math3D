import { meshInput } from "./closedMesh";
import { meshBands } from "./meshBands";
import { clipPatch } from "./meshSplit";
import type { SliceMesh } from "./planeSlice";
export const extractMethod = "indexed-harmonic-band/1" as const;
export function meshExtract(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  if (
    !Array.isArray(settings) ||
    settings.length !== 4 ||
    !Number.isSafeInteger(settings[3]) ||
    settings[3] < 1 ||
    settings[3] > settings[2]
  )
    throw Error("Select a band number between 1 and the band count");
  const mesh = meshInput(input),
    report = meshBands(mesh, settings.slice(0, 3), signal);
  const { meshChecksum, source, target, count, targetArea, excludedFaces } = report,
    band = report.bands[settings[3] - 1];
  const patch = clipPatch(
    mesh,
    report,
    "Band_" + band.id,
    band.id === 1 ? null : band.lower,
    band.upper,
    signal,
  );
  const error = Math.abs(patch.area - targetArea);
  if (!patch.indices.length || error > targetArea * 2e-8)
    throw Error("Extracted patch failed its target area check");
  return {
    method: extractMethod,
    meshChecksum,
    source,
    target,
    count,
    band,
    targetArea,
    error,
    excludedFaces,
    parts: [patch],
  };
}
