import type { SavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { matchesSurfaceChartPatchIndices, SURFACE_PATCH_MESH_RESOLUTION, surfaceChartPatchMeshGrid,
  supportsFormulaChartPatchDisk, torusChartPatchMeshTopology } from "./surfaceChartBounds";
import { compileSurfaceChartCoordinates, triangleArea } from "./surfaceConvergence";
import type { SurfaceDifferentialVec3 } from "./differentialGeometry";
import { representedNumericPreset } from "./surfaceReportDifferential";

type SavedReport = NonNullable<SavedSurfaceSnapshot["report"]>;

export type RecordedMeshVerification =
  | { status: "verified"; recordedArea: number; meshArea: number }
  | { status: "inconsistent"; reason: string };

export function requiresRecordedSurfacePatchMeshVerification({ definition, recordedPatchMesh }: SavedReport): boolean {
  return !!recordedPatchMesh && (!!recordedPatchMesh.stitchedV || supportsFormulaChartPatchDisk(definition));
}

/** Verify recorded coordinates and area with the source evaluator, without repeating convergence. */
export function verifyRecordedSurfacePatchMesh(report: SavedReport): RecordedMeshVerification | null {
  const { recordedPatchMesh: mesh, definition, convergence } = report;
  if (!mesh || !requiresRecordedSurfacePatchMeshVerification(report)) return null;
  const { resolution, positions, indices, parameterCoordinates } = mesh;
  const torus = mesh.stitchedV === true;
  const domain = convergence?.domain;
  const qualified = !!convergence && domain?.kind === "parameter" && convergence.scope === "chart-bounds" && (torus
    ? torusChartPatchMeshTopology(definition, domain, !!convergence.seam) === "closed-torus"
    : !convergence.seam && convergence.areaQualification === "offset-checked" && supportsFormulaChartPatchDisk(definition));
  const evaluate = torus ? representedNumericPreset(definition) : compileSurfaceChartCoordinates(definition.source.expressions);
  if (!evaluate || !convergence || !qualified || domain?.kind !== "parameter" || resolution !== SURFACE_PATCH_MESH_RESOLUTION) {
    return { status: "inconsistent", reason: torus
      ? "The mesh does not have a certified full Torus chart."
      : "The mesh does not have a qualified formula chart." };
  }

  const { width, height, stitchedU, stitchedV } = surfaceChartPatchMeshGrid(torus ? "closed-torus" : "disk", resolution);
  const count = width * height;
  if (mesh.stitchedU !== (stitchedU ? true : undefined) || mesh.stitchedV !== (stitchedV ? true : undefined) ||
      positions.length !== 3 * count || parameterCoordinates.length !== 2 * count ||
      !matchesSurfaceChartPatchIndices(indices, resolution, width, height)) {
    return { status: "inconsistent", reason: "Mesh buffer sizes or triangle indices disagree with the recorded chart grid." };
  }

  const { u, v } = domain;
  const du = (u.max - u.min) / resolution;
  const dv = (v.max - v.min) / resolution;
  const float32Tolerance = 2 ** -22;
  const expectedVertices: SurfaceDifferentialVec3[] = [];
  for (let vertex = 0; vertex < count; vertex++) {
    const column = vertex % width, row = Math.floor(vertex / width);
    const expectedU = column === resolution ? u.max : u.min + column * du;
    const expectedV = row === resolution ? v.max : v.min + row * dv;
    if (parameterCoordinates[2 * vertex] !== expectedU || parameterCoordinates[2 * vertex + 1] !== expectedV) {
      return { status: "inconsistent", reason: "Chart coordinates disagree with the recorded grid at vertex " + vertex + "." };
    }
    const expected = evaluate(expectedU, expectedV);
    if (!expected.every((coordinate, axis) => {
      const rounded = Math.fround(coordinate);
      const scale = Math.max(torus ? 1 : 2 ** -126, Math.abs(rounded));
      return Number.isFinite(rounded) && Math.abs(positions[3 * vertex + axis] - rounded) <= float32Tolerance * scale;
    })) {
      const chart = torus ? "Torus chart" : "recorded formula chart";
      return { status: "inconsistent", reason: "Vertex position disagrees with the " + chart + " at vertex " + vertex + "." };
    }
    expectedVertices.push(expected);
  }

  const point = (vertex: number) => [positions[3 * vertex], positions[3 * vertex + 1], positions[3 * vertex + 2]] as const;
  const roundedVertices = torus ? [] : expectedVertices.map(([x, y, z]) => [Math.fround(x), Math.fround(y), Math.fround(z)] as const);
  let meshArea = 0, expectedArea = 0, expectedFloat32Area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const area = triangleArea(point(a), point(b), point(c));
    if (!(area > 0) || !Number.isFinite(area)) return { status: "inconsistent", reason: "A stored chart triangle has invalid area." };
    meshArea += area;
    if (!torus) {
      expectedArea += triangleArea(expectedVertices[a], expectedVertices[b], expectedVertices[c]);
      expectedFloat32Area += triangleArea(roundedVertices[a], roundedVertices[b], roundedVertices[c]);
    }
  }
  const recordedArea = convergence.rows.at(-1)?.measured.meshArea;
  const agrees = (actual: number, reference: number, scale: number) => Number.isFinite(actual) && Number.isFinite(reference) &&
    Math.abs(actual - reference) <= 1e-6 * scale;
  if (recordedArea == null || !(recordedArea > 0) || (torus
    ? !agrees(meshArea, recordedArea, Math.max(1, recordedArea))
    : !agrees(expectedArea, recordedArea, recordedArea) || !agrees(meshArea, expectedFloat32Area, expectedFloat32Area))) {
    return { status: "inconsistent", reason: "Stored triangle area disagrees with the recorded mesh area." };
  }
  return { status: "verified", recordedArea, meshArea };
}
