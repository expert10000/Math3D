import { measurePlane, type SectionSurface } from "./planeStudy";
import { sectionProfile, type SectionProfile } from "./sectionVolume";
import type { SectionVector } from "./obliqueSection";
type Sample = SectionProfile["rows"][number];
export type RefinedSlab = Sample & {
  lower: number;
  upper: number;
  width: number;
  seed: number;
  depth: number;
};
export function seedSlabs(p: SectionProfile): RefinedSlab[] {
  return p.rows.map((row, i) => ({
    ...row,
    seed: i,
    depth: 0,
    width: p.width,
    lower: (i - p.slabs / 2) * p.width,
    upper: (i + 1 - p.slabs / 2) * p.width,
  }));
}
export function splitSlab(
  mesh: SectionSurface,
  normal: SectionVector,
  parent: RefinedSlab,
  signal?: AbortSignal,
): RefinedSlab[] {
  return [parent.lower, parent.distance].map((lower, i) => {
    const upper = i === 0 ? parent.distance : parent.upper;
    const width = upper - lower,
      distance = (upper + lower) / 2;
    const c = measurePlane(mesh, normal, distance, signal);
    return {
      lower,
      upper,
      width,
      distance,
      seed: parent.seed,
      depth: parent.depth + 1,
      status: c.status,
      paths: c.contours.length,
      holes: c.contours.filter((p) => p.depth !== null && p.depth % 2).length,
      area: c.area,
      perimeter: c.length,
      contribution: c.area === null ? null : width * c.area,
    };
  });
}
