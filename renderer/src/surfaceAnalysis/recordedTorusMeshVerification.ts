import type { SavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { SURFACE_PATCH_MESH_RESOLUTION, torusChartPatchMeshTopology } from "./surfaceChartBounds";
import { triangleArea } from "./surfaceConvergence";
import { representedNumericPreset } from "./surfaceReportDifferential";

type SavedReport = NonNullable<SavedSurfaceSnapshot["report"]>;

export type RecordedMeshVerification =
  | { status: "verified"; recordedArea: number; meshArea: number }
  | { status: "inconsistent"; reason: string };

/** Check the saved geometry against the complete Torus chart without running the study. */
export function verifyRecordedTorusMesh(report: SavedReport): RecordedMeshVerification | null {
  const { recordedPatchMesh: mesh, definition, convergence } = report;
  if (!mesh?.stitchedV) return null;
  const domain = convergence?.domain;
  const evaluate = representedNumericPreset(definition);
  const { resolution, positions, indices, parameterCoordinates } = mesh;
  if (!evaluate || !convergence || !domain || domain.kind !== "parameter" || convergence.scope !== "chart-bounds" ||
      torusChartPatchMeshTopology(definition, domain, !!convergence.seam) !== "closed-torus" ||
      resolution !== SURFACE_PATCH_MESH_RESOLUTION) {
    return { status: "inconsistent", reason: "The mesh does not have a certified full Torus chart." };
  }

  const { u, v } = domain;
  const du = (u.max - u.min) / resolution;
  const dv = (v.max - v.min) / resolution;
  // Allow Float32 rounding differences across runtimes, including coordinates near zero.
  const float32Tolerance = 2 ** -22;
  for (let vertex = 0; vertex < resolution ** 2; vertex++) {
    const expectedU = u.min + (vertex % resolution) * du;
    const expectedV = v.min + Math.floor(vertex / resolution) * dv;
    if (parameterCoordinates[2 * vertex] !== expectedU || parameterCoordinates[2 * vertex + 1] !== expectedV) {
      return { status: "inconsistent", reason: `Chart coordinates disagree with the recorded grid at vertex ${vertex}.` };
    }
    const expected = evaluate(expectedU, expectedV);
    if (!expected.every((coordinate, axis) => {
      const rounded = Math.fround(coordinate);
      return Math.abs(positions[3 * vertex + axis] - rounded) <= float32Tolerance * Math.max(1, Math.abs(rounded));
    })) {
      return { status: "inconsistent", reason: `Vertex position disagrees with the Torus chart at vertex ${vertex}.` };
    }
  }

  const point = (vertex: number) => [positions[3 * vertex], positions[3 * vertex + 1], positions[3 * vertex + 2]] as const;
  let meshArea = 0;
  for (let i = 0; i < indices.length; i += 3) {
    meshArea += triangleArea(point(indices[i]), point(indices[i + 1]), point(indices[i + 2]));
  }
  const recordedArea = convergence.rows.at(-1)?.measured.meshArea;
  // The study sums Float64 chart triangles, while the saved vertices use Float32.
  if (recordedArea == null || !Number.isFinite(recordedArea) ||
      !(Math.abs(meshArea - recordedArea) <= 1e-6 * Math.max(1, recordedArea))) {
    return { status: "inconsistent", reason: "Stored triangle area disagrees with the recorded mesh area." };
  }
  return { status: "verified", recordedArea, meshArea };
}
