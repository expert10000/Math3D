import { meshInput } from "./closedMesh";
import { closedMeshBytes } from "./closedMeshReference";
import { sha256Checksum } from "./documentIdentity";
import { faceArea } from "./meshSplit";
import type { SliceMesh } from "./planeSlice";
export const mirrorMethod = "plane-reflection-oriented/1" as const;
export function meshMirror(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (!Array.isArray(settings) || settings.length !== 4 || !settings.every(Number.isFinite))
    throw Error("Choose a finite normal and signed offset");
  const n = settings.slice(0, 3),
    offset = settings[3],
    scale = Math.max(...n.map(Math.abs));
  if (!scale) throw Error("Mirror plane needs a nonzero normal");
  const scaled = n.map((x) => x / scale),
    norm = Math.hypot(...scaled),
    normal = scaled.map((x) => x / norm);
  const mesh = meshInput(input),
    positions: number[] = [],
    indices: number[] = [],
    sourceFaces: number[] = [],
    faceAreas: number[] = [],
    distance: number[] = [],
    displacements: number[] = [],
    errors: number[] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (i % 768 === 0) signal?.throwIfAborted();
    const d = normal.reduce((sum, v, j) => sum + v * mesh.positions[i + j], 0) - offset;
    distance.push(d);
    normal.forEach((v, j) => positions.push(mesh.positions[i + j] - 2 * v * d));
  }
  let area = 0,
    sourceArea = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    if (i % 768 === 0) signal?.throwIfAborted();
    const [a, b, c] = mesh.indices.slice(i, i + 3);
    indices.push(a, c, b);
    const before = faceArea(mesh.positions, a, b, c),
      after = faceArea(positions, a, c, b);
    if (
      !(before > 0 && after > 0) ||
      !Number.isFinite(before + after) ||
      Math.abs(after - before) > before * 1e-8
    )
      throw Error("Cannot verify reflected area at face " + i / 3);
    sourceFaces.push(i / 3);
    faceAreas.push(after);
    errors.push(after - before);
    displacements.push(2 * Math.max(...[a, b, c].map((k) => Math.abs(distance[k]))));
    area += after;
    sourceArea += before;
  }
  meshInput({ positions, indices });
  return {
    method: mirrorMethod,
    meshChecksum: sha256Checksum(closedMeshBytes(mesh)),
    normal,
    offset,
    sourceArea,
    parts: [{ positions, indices, sourceFaces, faceAreas, area, name: "Mirror" }],
    displacements,
    errors,
    maxError: Math.max(...errors.map(Math.abs)),
  };
}
