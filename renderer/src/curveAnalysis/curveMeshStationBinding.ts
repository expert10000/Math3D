import { encodeMeshBuffers, sha256Checksum, structuralHash } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";

const MAX_STATION_RUNS = 4098;
type Geometry = Pick<SurfaceMeshData, "positions" | "indices">;

export type CurveMeshStationBinding = Readonly<{
  schema: "math3d.curve-mesh-stations/v1";
  curveKey: string;
  geometryChecksum: string;
  runs: readonly (readonly [firstVertex: number, parameter: number])[];
}>;

const checksum = ({ positions, indices }: Geometry) => sha256Checksum(encodeMeshBuffers({ positions, indices }));

export function bindCurveMeshStations(fingerprint: string, mesh: Geometry, parameters: Float64Array): CurveMeshStationBinding | undefined {
  if (!mesh.indices?.length || !parameters.length || parameters.length !== mesh.positions.length / 3) return;
  const runs: [number, number][] = [];
  for (const [vertex, parameter] of parameters.entries()) {
    if (!Number.isFinite(parameter)) return;
    if (runs.at(-1)?.[1] !== parameter) runs.push([vertex, parameter]);
    if (runs.length > MAX_STATION_RUNS) return;
  }
  return { schema: "math3d.curve-mesh-stations/v1", curveKey: structuralHash(fingerprint), geometryChecksum: checksum(mesh), runs };
}

/** Triangle vertices can represent more than one station, including on a closed seam. */
export function checkedCurveMeshStations(mesh: SurfaceMeshData, domain: Readonly<{ min: number; max: number }>) {
  const source = mesh.source;
  if (source.kind !== "derivedCurve" || source.state === "stale" || !mesh.indices?.length) return null;
  const binding = source.stationBinding;
  if (binding?.schema !== "math3d.curve-mesh-stations/v1" || !Array.isArray(binding.runs) ||
      !binding.runs.length || binding.runs.length > MAX_STATION_RUNS || binding.runs[0]?.[0] !== 0 ||
      !(domain.min < domain.max) || binding.runs.some((run, i) =>
        !Array.isArray(run) || run.length !== 2 || !Number.isSafeInteger(run[0]) ||
        run[0] >= mesh.positions.length / 3 || (i > 0 && run[0] <= binding.runs[i - 1][0]) ||
        !Number.isFinite(run[1]) || run[1] < domain.min || run[1] > domain.max) ||
      binding.geometryChecksum !== checksum(mesh)) return null;
  const { indices } = mesh;
  const runs: CurveMeshStationBinding["runs"] = binding.runs;
  return (face: number) => {
    if (!Number.isSafeInteger(face) || face < 0 || face >= indices.length / 3) return [];
    const stations = new Set<number>();
    for (const vertex of indices.subarray(face * 3, face * 3 + 3)) {
      if (vertex >= mesh.positions.length / 3) return [];
      const next = runs.findIndex(([start]) => start > vertex);
      stations.add(runs[next < 0 ? runs.length - 1 : next - 1][1]);
    }
    return [...stations].sort((a, b) => a - b).map(parameter => ({
      parameter, fraction: (parameter - domain.min) / (domain.max - domain.min),
    }));
  };
}
