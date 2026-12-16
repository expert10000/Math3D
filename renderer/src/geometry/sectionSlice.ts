import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshSection, type SectionPlanePreset } from "./meshSection";
import type { SectionSlicePlanes } from "./sectionCutProvenance";
import { buildSectionSolidMesh, type SectionMeshBuffers } from "./sectionSolidMesh";
import { measureSectionVolumes, qualifySectionSolid, type SectionSide } from "./sectionVolumes";
import type { Vec3 } from "./types";

export function buildSectionSlice(input: {
  mesh: SurfaceMeshData;
  center: Vec3;
  normal: Vec3;
  preset: SectionPlanePreset;
  lowerOffset: number;
  upperOffset: number;
  tolerance: number;
}): { buffers: SectionMeshBuffers; planes: SectionSlicePlanes } | { reason: string } {
  const { mesh, center, normal, preset, lowerOffset, upperOffset, tolerance } = input;
  if (![lowerOffset, upperOffset].every(Number.isFinite))
    return { reason: "Enter a finite lower and upper offset." };
  if (lowerOffset >= upperOffset)
    return { reason: "The upper offset must be greater than the lower offset." };
  if (!Number.isFinite(tolerance) || tolerance <= 0 ||
      ![center.x, center.y, center.z, normal.x, normal.y, normal.z].every(Number.isFinite) ||
      Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) > 1e-12)
    return { reason: "Choose a valid section plane." };
  if (upperOffset - lowerOffset <= 2 * tolerance)
    return { reason: "The offsets are too close for this mesh's section tolerance." };

  // Both planes use the original bounds center. Clipping changes the intermediate mesh's center.
  const atOffset = (offset: number) => ({
    origin: {
      x: center.x + normal.x * offset,
      y: center.y + normal.y * offset,
      z: center.z + normal.z * offset,
    },
    normal,
    preset,
    offset,
  });
  const planes = { lower: atOffset(lowerOffset), upper: atOffset(upperOffset) };
  const cut = (source: SurfaceMeshData, end: keyof SectionSlicePlanes, side: SectionSide) => {
    const plane = planes[end];
    const solid = qualifySectionSolid(source);
    if ("reason" in solid) return solid;
    const section = computeMeshSection(source, plane, tolerance);
    const volumes = measureSectionVolumes(solid, plane, section, tolerance);
    return buildSectionSolidMesh(volumes, section, plane, side, tolerance);
  };
  const lower = cut(mesh, "lower", "positive");
  if ("reason" in lower) return { reason: `The lower cut failed. ${lower.reason}` };
  const upper = cut({ ...lower.buffers, label: mesh.label, source: mesh.source }, "upper", "negative");
  if ("reason" in upper) return { reason: `The upper cut failed. ${upper.reason}` };
  return { buffers: upper.buffers, planes };
}
