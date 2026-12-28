import {
  createCurveMeshFaceStationLookup, encodeMeshBuffers, MAX_CURVE_MESH_STATION_RUNS,
  sha256Checksum, structuralHash, type CurveMeshStationRun,
} from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";

type Geometry = Pick<SurfaceMeshData, "positions" | "indices">;

export type CurveMeshStationBinding = Readonly<{
  schema: "math3d.curve-mesh-stations/v1";
  curveKey: string;
  geometryChecksum: string;
  runs: readonly CurveMeshStationRun[];
}>;

const checksum = ({ positions, indices }: Geometry) => sha256Checksum(encodeMeshBuffers({ positions, indices }));

export function bindCurveMeshStations(fingerprint: string, mesh: Geometry, parameters: Float64Array): CurveMeshStationBinding | undefined {
  if (!mesh.indices?.length || !parameters.length || parameters.length !== mesh.positions.length / 3) return;
  const runs: [number, number][] = [];
  for (const [vertex, parameter] of parameters.entries()) {
    if (!Number.isFinite(parameter)) return;
    if (runs.at(-1)?.[1] !== parameter) runs.push([vertex, parameter]);
    if (runs.length > MAX_CURVE_MESH_STATION_RUNS) return;
  }
  return { schema: "math3d.curve-mesh-stations/v1", curveKey: structuralHash(fingerprint), geometryChecksum: checksum(mesh), runs };
}

/** Triangle vertices can represent more than one station, including on a closed seam. */
export function checkedCurveMeshStations(mesh: SurfaceMeshData, domain: Readonly<{ min: number; max: number }>) {
  const source = mesh.source;
  if (source.kind !== "derivedCurve" || source.state === "stale" || !mesh.indices?.length) return null;
  const binding = source.stationBinding;
  if (binding?.schema !== "math3d.curve-mesh-stations/v1" || binding.geometryChecksum !== checksum(mesh)) return null;
  try {
    const lookup = createCurveMeshFaceStationLookup(mesh.indices, mesh.positions.length / 3, binding.runs, domain);
    return (face: number) => {
      try { return lookup(face); }
      catch { return []; }
    };
  } catch { return null; }
}
