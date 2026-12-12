import type { SectionPlane, SectionPlanePreset } from "./meshSection";
import type { SectionSide } from "./sectionVolumes";
import type { Vec3 } from "./types";

export type SectionCutProvenance = {
  sourceName: string;
  side: SectionSide;
  plane: SectionPlane & { preset: SectionPlanePreset; offset: number };
};

const finitePoint = (value: Vec3 | undefined) => value && [value.x, value.y, value.z].every(Number.isFinite);

export function cloneSectionCutProvenance(value: SectionCutProvenance | null | undefined): SectionCutProvenance | undefined {
  if (!value || typeof value.sourceName !== "string" || (value.side !== "positive" && value.side !== "negative")) return;
  const plane = value.plane;
  if (!plane || !["xy", "xz", "yz", "custom"].includes(plane.preset) ||
      !Number.isFinite(plane.offset) || !finitePoint(plane.origin) || !finitePoint(plane.normal)) return;
  return { sourceName: value.sourceName, side: value.side,
    plane: { ...plane, origin: { ...plane.origin }, normal: { ...plane.normal } } };
}
