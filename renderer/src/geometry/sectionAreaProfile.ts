import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshSection } from "./meshSection";
import type { Vec3 } from "./types";

export const SECTION_AREA_PROFILE_SAMPLE_COUNT = 17;
const MAX_TRIANGLES = 20_000;
const MAX_VERTICES = 60_000;

type ProfileMesh = Pick<SurfaceMeshData, "positions" | "indices">;
export type SectionAreaProfileFrame = { center: Vec3; normal: Vec3; tolerance: number };
export type SectionAreaProfileRequest = SectionAreaProfileFrame & { mesh: ProfileMesh };
export type SectionAreaProfileSample = { offset: number; area: number | null; reason: string | null };
export type SectionAreaProfileResult = { samples: SectionAreaProfileSample[] } | { reason: string };

export function sectionAreaProfileMeshError(mesh: ProfileMesh): string | null {
  const vertexCount = mesh.positions.length / 3;
  const triangleCount = (mesh.indices?.length ?? vertexCount) / 3;
  if (!Number.isInteger(vertexCount) || !Number.isInteger(triangleCount) || triangleCount < 1)
    return "A valid triangle mesh is required.";
  if (triangleCount > MAX_TRIANGLES || vertexCount > MAX_VERTICES)
    return "Area profiles support up to 20,000 triangles and 60,000 vertices.";
  return null;
}

export function sampleSectionAreaProfile({ mesh, center, normal, tolerance }: SectionAreaProfileRequest): SectionAreaProfileResult {
  const meshError = sectionAreaProfileMeshError(mesh);
  if (meshError) return { reason: meshError };
  const length = Math.hypot(normal.x, normal.y, normal.z);
  if (!Number.isFinite(length) || Math.abs(length - 1) > 1e-10 ||
      ![center.x, center.y, center.z, tolerance].every(Number.isFinite) || tolerance <= 0)
    return { reason: "A valid section plane is required." };

  const { positions, indices } = mesh;
  const vertexCount = positions.length / 3;
  let minOffset = Infinity, maxOffset = -Infinity;
  for (let i = 0; i < (indices?.length ?? vertexCount); i++) {
    const index = indices ? indices[i] : i;
    if (!Number.isInteger(index) || index < 0 || index >= vertexCount)
      return { reason: "The mesh has an invalid triangle index." };
    const x = positions[index * 3] - center.x;
    const y = positions[index * 3 + 1] - center.y;
    const z = positions[index * 3 + 2] - center.z;
    const offset = x * normal.x + y * normal.y + z * normal.z;
    if (!Number.isFinite(offset)) return { reason: "The mesh has non-finite coordinates." };
    minOffset = Math.min(minOffset, offset);
    maxOffset = Math.max(maxOffset, offset);
  }

  const span = maxOffset - minOffset;
  if (!Number.isFinite(span) || span <= 2 * tolerance)
    return { reason: "The mesh has no measurable extent along the section normal." };

  const last = SECTION_AREA_PROFILE_SAMPLE_COUNT - 1;
  const samples = Array.from({ length: SECTION_AREA_PROFILE_SAMPLE_COUNT }, (_, index): SectionAreaProfileSample => {
    const offset = index === last ? maxOffset : minOffset + span * (index / last);
    const origin = {
      x: center.x + normal.x * offset,
      y: center.y + normal.y * offset,
      z: center.z + normal.z * offset,
    };
    const { area, areaUnavailableReason } = computeMeshSection(mesh, { origin, normal }, tolerance);
    return area !== null && Number.isFinite(area) && area >= 0
      ? { offset, area, reason: null }
      : { offset, area: null, reason: areaUnavailableReason ?? "Section area is unavailable." };
  });
  return { samples };
}
