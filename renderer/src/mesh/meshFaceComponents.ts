import type { SurfaceMeshData } from "./surfaceMesh";

type IndexedMesh = SurfaceMeshData & { indices: Uint32Array };

export type MeshFaceComponent = {
  firstFace: number;
  faceCount: number;
  offset: number;
};

export type MeshFaceComponents = {
  components: MeshFaceComponent[];
  /** Source face ordinals packed by component, in source order within each component. */
  faces: Uint32Array<ArrayBuffer>;
};

export function computeMeshFaceComponents(indices: Uint32Array, vertexCount: number): MeshFaceComponents {
  if (!indices.length || indices.length % 3 !== 0) throw new Error("Component inspection needs indexed triangles.");
  const faceCount = indices.length / 3;
  const parents = new Int32Array(faceCount).fill(-1);
  const firstFaceByEdge = new Map<string, number>();
  const root = (face: number) => {
    while (parents[face] >= 0) {
      if (parents[parents[face]] >= 0) parents[face] = parents[parents[face]];
      face = parents[face];
    }
    return face;
  };
  const connect = (a: number, b: number, face: number) => {
    const key = a < b ? `${a}/${b}` : `${b}/${a}`;
    const first = firstFaceByEdge.get(key);
    if (first === undefined) {
      firstFaceByEdge.set(key, face);
      return;
    }
    let left = root(first), right = root(face);
    if (left === right) return;
    if (parents[left] > parents[right]) [left, right] = [right, left];
    parents[left] += parents[right];
    parents[right] = left;
  };
  for (let face = 0; face < faceCount; face++) {
    const a = indices[face * 3], b = indices[face * 3 + 1], c = indices[face * 3 + 2];
    if (a >= vertexCount || b >= vertexCount || c >= vertexCount || a === b || b === c || c === a) {
      throw new Error(`Face f${face} has invalid indices. Repair it before inspecting components.`);
    }
    connect(a, b, face);
    connect(b, c, face);
    connect(c, a, face);
  }

  const writeOffsets = new Uint32Array(faceCount);
  const seen = new Uint8Array(faceCount);
  const components: MeshFaceComponent[] = [];
  const faces = new Uint32Array(faceCount);
  let nextOffset = 0;
  for (let face = 0; face < faceCount; face++) {
    const owner = root(face);
    if (!seen[owner]) {
      seen[owner] = 1;
      writeOffsets[owner] = nextOffset;
      const count = -parents[owner];
      components.push({ firstFace: face, faceCount: count, offset: nextOffset });
      nextOffset += count;
    }
    faces[writeOffsets[owner]++] = face;
  }
  components.sort((a, b) => b.faceCount - a.faceCount || a.firstFace - b.firstFace);
  return { components, faces };
}

export function copyMeshFaceComponent(mesh: SurfaceMeshData, faces: Uint32Array, label: string): IndexedMesh {
  const sourceIndices = mesh.indices;
  if (!sourceIndices || !faces.length) throw new Error("Select an indexed face component first.");
  const remap = new Map<number, number>();
  const indices = new Uint32Array(faces.length * 3);
  for (let i = 0; i < faces.length; i++) {
    const offset = faces[i] * 3;
    if (offset + 2 >= sourceIndices.length) throw new Error("The selected component no longer matches the source.");
    for (let j = 0; j < 3; j++) {
      const vertex = sourceIndices[offset + j];
      let copy = remap.get(vertex);
      if (copy === undefined) {
        copy = remap.size;
        remap.set(vertex, copy);
      }
      indices[i * 3 + j] = copy;
    }
  }
  const copyAttribute = (attribute: Float32Array, stride: number) => {
    const values = new Float32Array(remap.size * stride);
    for (const [source, target] of remap) {
      const start = source * stride;
      if (start + stride > attribute.length) throw new Error("A selected vertex has missing mesh attributes.");
      const tuple = attribute.subarray(start, start + stride);
      if (!tuple.every(Number.isFinite)) throw new Error("A selected vertex has non-finite mesh attributes.");
      values.set(tuple, target * stride);
    }
    return values;
  };
  return {
    ...mesh, label, indices,
    positions: copyAttribute(mesh.positions, 3),
    normals: mesh.normals ? copyAttribute(mesh.normals, 3) : mesh.normals,
    uvs: mesh.uvs ? copyAttribute(mesh.uvs, 2) : mesh.uvs,
    adjacency: null, meanEdgeLength: null, validation: null,
  };
}

/** Remove a component's source-ordered face ordinals and retain the other faces in source order. */
export function removeMeshFaceComponent(mesh: SurfaceMeshData, faces: Uint32Array): IndexedMesh {
  const { indices } = mesh;
  if (!indices || indices.length % 3 !== 0 || !faces.length) throw new Error("Select an indexed face component first.");
  const faceCount = indices.length / 3;
  let previous = -1;
  for (const face of faces) {
    if (face <= previous || face >= faceCount) throw new Error("The selected component no longer matches the source.");
    previous = face;
  }
  if (faces.length === faceCount) throw new Error("The last component cannot be removed.");

  const retained = new Uint32Array(faceCount - faces.length);
  let removed = 0, written = 0;
  for (let face = 0; face < faceCount; face++) {
    if (faces[removed] === face) removed++;
    else retained[written++] = face;
  }
  return copyMeshFaceComponent(mesh, retained, mesh.label);
}
