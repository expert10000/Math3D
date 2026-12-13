import type { MeshShellVolume } from "./meshShellVolumes";
import type { SurfaceMeshData } from "./surfaceMesh";

export type MeshShellWindingPlan = Readonly<{
  source: SurfaceMeshData;
  faces: Uint32Array;
  vertices: readonly number[];
  signedVolume: number;
}>;

/** Qualify an inspected shell on the exact indexed source before previewing the edit. */
export function prepareMeshShellWinding(
  mesh: SurfaceMeshData,
  faces: Uint32Array,
  volume: MeshShellVolume,
): MeshShellWindingPlan {
  const { indices, positions, normals } = mesh;
  if (!indices || indices.length % 3 !== 0 || !faces.length || volume.signedVolume === null) {
    throw new Error("Reverse winding requires a closed, consistently wound indexed shell.");
  }
  if (normals && normals.length !== positions.length) {
    throw new Error("The source mesh has incomplete vertex normals.");
  }
  const vertexCount = Math.floor(positions.length / 3);
  const vertices = new Set<number>();
  for (let i = 0; i < faces.length; i++) {
    const offset = faces[i] * 3;
    if (offset + 2 >= indices.length || (i > 0 && faces[i] <= faces[i - 1])) {
      throw new Error("The selected shell no longer matches the source faces.");
    }
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices[offset + corner];
      if (vertex >= vertexCount) throw new Error("A selected triangle has an invalid vertex.");
      vertices.add(vertex);
    }
  }
  let nextSelected = 0;
  for (let face = 0; face < indices.length / 3; face++) {
    if (face === faces[nextSelected]) {
      nextSelected++;
      continue;
    }
    const offset = face * 3;
    if (vertices.has(indices[offset]) || vertices.has(indices[offset + 1]) || vertices.has(indices[offset + 2])) {
      throw new Error("This shell shares indexed vertices with another component.");
    }
  }
  return { source: mesh, faces, vertices: [...vertices], signedVolume: volume.signedVolume };
}

export function reverseMeshShellWinding(mesh: SurfaceMeshData, plan: MeshShellWindingPlan): SurfaceMeshData {
  if (mesh !== plan.source || !mesh.indices) {
    throw new Error("The selected shell changed. Inspect the active mesh again.");
  }
  const indices = mesh.indices.slice();
  for (const face of plan.faces) {
    const offset = face * 3;
    const second = indices[offset + 1];
    indices[offset + 1] = indices[offset + 2];
    indices[offset + 2] = second;
  }
  const normals = mesh.normals?.slice() ?? mesh.normals;
  if (normals) {
    for (const vertex of plan.vertices) {
      const offset = vertex * 3;
      normals[offset] = -normals[offset];
      normals[offset + 1] = -normals[offset + 1];
      normals[offset + 2] = -normals[offset + 2];
    }
  }
  return { ...mesh, indices, normals, adjacency: null, meanEdgeLength: null, validation: null };
}
