import type { SectionPlane, SectionPlanePreset } from "./meshSection";
import type { SectionSide } from "./sectionVolumes";
import type { Vec3 } from "./types";

type SectionCutPlane = SectionPlane & { preset: SectionPlanePreset; offset: number };

export type SectionSlicePlanes = { lower: SectionCutPlane; upper: SectionCutPlane };

export type SectionCutProvenance = { sourceName: string } & (
  { side: SectionSide; plane: SectionCutPlane } | { planes: SectionSlicePlanes }
);

const finitePoint = (value: Vec3 | undefined) => value && [value.x, value.y, value.z].every(Number.isFinite);

function clonePlane(plane: SectionCutPlane | undefined): SectionCutPlane | undefined {
  if (!plane || !["xy", "xz", "yz", "custom"].includes(plane.preset) ||
      !Number.isFinite(plane.offset) || !finitePoint(plane.origin) || !finitePoint(plane.normal)) return;
  return { ...plane, origin: { ...plane.origin }, normal: { ...plane.normal } };
}

export function cloneSectionCutProvenance(value: SectionCutProvenance | null | undefined): SectionCutProvenance | undefined {
  if (!value || typeof value.sourceName !== "string") return;
  if ("planes" in value) {
    const lower = clonePlane(value.planes?.lower), upper = clonePlane(value.planes?.upper);
    if (!lower || !upper || lower.offset >= upper.offset || lower.preset !== upper.preset ||
        Math.abs(Math.hypot(lower.normal.x, lower.normal.y, lower.normal.z) - 1) > 1e-12 ||
        lower.normal.x !== upper.normal.x || lower.normal.y !== upper.normal.y || lower.normal.z !== upper.normal.z) return;
    return { sourceName: value.sourceName, planes: { lower, upper } };
  }
  if (value.side !== "positive" && value.side !== "negative") return;
  const plane = clonePlane(value.plane);
  if (plane) return { sourceName: value.sourceName, side: value.side, plane };
}
