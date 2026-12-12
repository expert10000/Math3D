import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { linearTriangleFractionBelow } from "./linearTriangleClipping";
import { computeMeshSection } from "./meshSection";
import { measureSectionVolumes, type SectionSolid } from "./sectionVolumes";
import type { Vec3 } from "./types";

const VOLUME_FRACTION_TOLERANCE = 0.0001;
const SEARCH_FRACTION_TOLERANCE = 1e-10;
const MAX_ITERATIONS = 40;

type TargetResult = { offset: number; percent: number } | { reason: string };

export const sectionVolumeTargetError = (percent: number): string | null =>
  percent > 0 && percent < 100 ? null : "Enter a target greater than 0% and less than 100%.";

export function findSectionVolumeOffset({ solid, displayMesh, center, normal, tolerance, targetPercent }: {
  solid: SectionSolid;
  displayMesh: Pick<SurfaceMeshData, "positions" | "indices">;
  center: Vec3;
  normal: Vec3;
  tolerance: number;
  targetPercent: number;
}): TargetResult {
  const inputError = sectionVolumeTargetError(targetPercent);
  if (inputError) return { reason: inputError };
  if ("reason" in solid) return solid;
  if (![center.x, center.y, center.z, normal.x, normal.y, normal.z, tolerance].every(Number.isFinite) ||
      Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) > 1e-12 || tolerance <= 0)
    return { reason: "A valid section plane is required to find an offset." };

  const { positions, indices } = solid.mesh;
  const count = positions.length / 3;
  const points = Array.from({ length: count }, (_, i) => {
    const x = positions[i * 3] - center.x, y = positions[i * 3 + 1] - center.y, z = positions[i * 3 + 2] - center.z;
    return { x, y, z, projection: x * normal.x + y * normal.y + z * normal.z };
  });
  const facets = [];
  let low = Infinity, high = -Infinity, whole = 0, absoluteSum = 0;
  for (let i = 0; i < (indices?.length ?? count); i += 3) {
    const a = points[indices ? indices[i] : i], b = points[indices ? indices[i + 1] : i + 1], c = points[indices ? indices[i + 2] : i + 2];
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const intercept = x * a.x + y * a.y + z * a.z;
    const slope = x * normal.x + y * normal.y + z * normal.z;
    const min = Math.min(a.projection, b.projection, c.projection), max = Math.max(a.projection, b.projection, c.projection);
    const mid = Math.max(Math.min(a.projection, b.projection), Math.min(Math.max(a.projection, b.projection), c.projection));
    facets.push({ min, mid, max, intercept, slope });
    whole += intercept;
    absoluteSum += Math.abs(intercept);
    low = Math.min(low, min);
    high = Math.max(high, max);
  }
  if (![low, high, whole, absoluteSum].every(Number.isFinite) || !(low < high) || Math.abs(whole) <= absoluteSum * 1e-12)
    return { reason: "The solid volume could not be measured reliably." };

  const target = targetPercent / 100;
  let bestOffset = low, bestError = Infinity;
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const offset = low + (high - low) / 2;
    if (offset === low || offset === high) break;
    let signedVolume = 0;
    for (const { min, mid, max, intercept, slope } of facets) {
      // The clipped face has the original signed tetrahedral contribution scaled by its retained
      // area fraction. A cap through the volume origin contributes zero, so no search step needs one.
      const retained = linearTriangleFractionBelow(-max, -mid, -min, -offset);
      signedVolume += retained * (intercept - offset * slope);
    }
    const fraction = signedVolume / whole;
    if (!Number.isFinite(fraction)) break;
    const error = Math.abs(fraction - target);
    if (error < bestError) {
      bestOffset = offset;
      bestError = error;
    }
    if (error <= SEARCH_FRACTION_TOLERANCE) break;
    if (fraction > target) low = offset;
    else high = offset;
  }
  if (bestError > VOLUME_FRACTION_TOLERANCE)
    return { reason: "Could not find an offset within 0.01 percentage points of the target." };

  const origin = {
    x: center.x + bestOffset * normal.x,
    y: center.y + bestOffset * normal.y,
    z: center.z + bestOffset * normal.z,
  };
  const plane = { origin, normal };
  const section = computeMeshSection(displayMesh, plane, tolerance);
  const measured = measureSectionVolumes(solid, plane, section, tolerance);
  if ("reason" in measured) return { reason: `The target cut is unavailable. ${measured.reason}` };
  const fraction = measured.volume.positive / (measured.volume.positive + measured.volume.negative);
  if (!Number.isFinite(fraction) || Math.abs(fraction - target) > VOLUME_FRACTION_TOLERANCE)
    return { reason: "The verified cut is outside the target tolerance of 0.01 percentage points." };
  return { offset: bestOffset, percent: fraction * 100 };
}
