export const MAX_CURVE_MESH_STATION_RUNS = 4098;
export const CURVE_MESH_FACE_STATION_METHOD = "indexed-curve-mesh-face-stations/v1";
export type CurveMeshStationRun = readonly [firstVertex: number, parameter: number];

/** Return the distinct stored vertex stations of an indexed face, including seam branches. */
export function createCurveMeshFaceStationLookup(indices: ArrayLike<number>, vertexCount: number,
  runs: readonly CurveMeshStationRun[], { min, max }: Readonly<{ min: number; max: number }>) {
  const span = max - min;
  if (!Number.isSafeInteger(vertexCount) || vertexCount <= 0 || !indices.length || indices.length % 3 ||
      !Number.isFinite(span) || span <= 0 || !Array.isArray(runs) || !runs.length ||
      runs.length > MAX_CURVE_MESH_STATION_RUNS || runs[0]?.[0] !== 0 || runs.some((run, i) =>
        !Array.isArray(run) || run.length !== 2 || !Number.isSafeInteger(run[0]) ||
        run[0] >= vertexCount || (i > 0 && run[0] <= runs[i - 1][0]) ||
        !Number.isFinite(run[1]) || run[1] < min || run[1] > max)) {
    throw new Error("Use indexed triangles, a finite increasing Curve domain and ordered station runs covering every vertex.");
  }
  return (face: number) => {
    if (!Number.isSafeInteger(face) || face < 0 || face >= indices.length / 3)
      throw new Error("Choose a zero-based face within the index buffer.");
    const stations = new Set<number>();
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices[face * 3 + corner];
      if (!Number.isSafeInteger(vertex) || vertex < 0 || vertex >= vertexCount)
        throw new Error("The requested face has an invalid vertex index.");
      let low = 0, high = runs.length;
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (runs[mid][0] <= vertex) low = mid;
        else high = mid;
      }
      stations.add(runs[low][1]);
    }
    return [...stations].sort((a, b) => a - b).map(parameter => ({ parameter, fraction: (parameter - min) / span }));
  };
}
