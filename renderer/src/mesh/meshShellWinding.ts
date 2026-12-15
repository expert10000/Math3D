import { copyMeshFaceComponent } from "./meshFaceComponents";
import { computeVertexNormals } from "./meshOps";
import { measureMeshShellVolumes, type MeshShellVolume } from "./meshShellVolumes";
import type { SurfaceMeshData } from "./surfaceMesh";
import { isManifoldVertexLink } from "./vertexLink";

export type MeshShellWindingPlan = Readonly<{
  source: SurfaceMeshData;
  faces: Uint32Array;
  vertices: readonly number[];
  signedVolume: number;
}>;

export type MeshShellWindingRepair = Readonly<{
  source: SurfaceMeshData;
  shellFaces: Uint32Array;
  faces: Uint32Array;
  signedVolume: number | null;
}>;

/** Qualify an inspected shell on the exact indexed source before previewing the edit. */
export function prepareMeshShellWinding(
  mesh: SurfaceMeshData,
  faces: Uint32Array,
  volume: MeshShellVolume,
): MeshShellWindingPlan {
  if (!mesh.indices || mesh.indices.length % 3 !== 0 || !faces.length || volume.signedVolume === null) {
    throw new Error("Reverse winding requires a closed, consistently wound indexed shell.");
  }
  const vertices = [...exclusiveShellVertices(mesh, mesh.indices, faces)];
  return { source: mesh, faces, vertices, signedVolume: volume.signedVolume };
}

function exclusiveShellVertices(mesh: SurfaceMeshData, indices: Uint32Array, faces: Uint32Array): Set<number> {
  const { positions, normals } = mesh;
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
  return vertices;
}

function flipFaces(indices: Uint32Array, faces: Uint32Array) {
  for (const face of faces) {
    const offset = face * 3;
    const second = indices[offset + 1];
    indices[offset + 1] = indices[offset + 2];
    indices[offset + 2] = second;
  }
}

function windingIndices(mesh: SurfaceMeshData, plan: Pick<MeshShellWindingPlan, "source" | "faces">) {
  if (mesh !== plan.source || !mesh.indices) {
    throw new Error("The selected shell changed. Inspect the active mesh again.");
  }
  const indices = mesh.indices.slice();
  flipFaces(indices, plan.faces);
  return indices;
}

export function reverseMeshShellWinding(mesh: SurfaceMeshData, plan: MeshShellWindingPlan): SurfaceMeshData {
  const indices = windingIndices(mesh, plan);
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

export function canRepairMeshShellWinding(volume: MeshShellVolume): boolean {
  return volume.reason === "inconsistent-winding" || (volume.reason === "open" && volume.inconsistentInteriorEdges > 0);
}

/** Solve the edge-orientation constraints and retain the larger set of original face directions. */
export function prepareMeshShellWindingRepair(
  mesh: SurfaceMeshData,
  faces: Uint32Array,
  volume: MeshShellVolume,
): MeshShellWindingRepair {
  const { indices, positions } = mesh;
  if (!indices || indices.length % 3 !== 0 || !faces.length || !canRepairMeshShellWinding(volume)) {
    throw new Error("Repair winding requires an indexed component with inconsistent interior edges.");
  }
  exclusiveShellVertices(mesh, indices, faces);
  const shellIndices = new Uint32Array(faces.length * 3);
  const opposite = new Int32Array(shellIndices.length).fill(-1);
  const sameDirection = new Uint8Array(shellIndices.length);
  const edges = new Map<string, { slot: number; ascending: boolean }>();
  const links = new Map<number, [number, number][]>();
  for (let face = 0; face < faces.length; face++) {
    const offset = face * 3;
    shellIndices.set(indices.subarray(faces[face] * 3, faces[face] * 3 + 3), offset);
    for (let corner = 0; corner < 3; corner++) {
      const slot = offset + corner;
      const a = shellIndices[slot], b = shellIndices[offset + (corner + 1) % 3];
      const vertex = shellIndices[offset + (corner + 2) % 3];
      const link = links.get(vertex);
      if (link) link.push([a, b]);
      else links.set(vertex, [[a, b]]);
      const ascending = a < b;
      const key = ascending ? `${a}/${b}` : `${b}/${a}`;
      const first = edges.get(key);
      if (!first) {
        edges.set(key, { slot, ascending });
      } else {
        if (opposite[first.slot] >= 0) throw new Error("A selected edge has more than two incident faces.");
        opposite[slot] = first.slot;
        opposite[first.slot] = slot;
        sameDirection[slot] = sameDirection[first.slot] = Number(ascending === first.ascending);
      }
    }
  }
  for (const [vertex, link] of links) {
    if (!isManifoldVertexLink(link)) throw new Error(`The selected component has a nonmanifold vertex v${vertex}.`);
  }

  const assignment = new Int8Array(faces.length).fill(-1);
  assignment[0] = 0;
  const queue = [0];
  for (let i = 0; i < queue.length; i++) {
    const face = queue[i];
    for (let slot = face * 3; slot < face * 3 + 3; slot++) {
      if (opposite[slot] < 0) continue;
      const neighbor = Math.floor(opposite[slot] / 3);
      const required = assignment[face] ^ sameDirection[slot];
      if (assignment[neighbor] === -1) {
        assignment[neighbor] = required;
        queue.push(neighbor);
      } else if (assignment[neighbor] !== required) {
        throw new Error("The selected shell is nonorientable.");
      }
    }
  }
  if (queue.length !== faces.length) throw new Error("The selected faces are no longer one edge-connected shell.");

  const flipCount = assignment.reduce((count, value) => count + value, 0);
  // Both assignments satisfy the constraints. In a tie keep the first source face.
  const valueToFlip = flipCount > faces.length / 2 ? 0 : 1;
  const localFaces = Uint32Array.from(assignment, (_, face) => face);
  const flipLocal = localFaces.filter(face => assignment[face] === valueToFlip);
  if (!flipLocal.length) throw new Error("The selected shell already has consistent winding.");
  flipFaces(shellIndices, flipLocal);
  const [verified] = measureMeshShellVolumes(positions, shellIndices, {
    faces: localFaces,
    components: [{ firstFace: 0, offset: 0, faceCount: faces.length }],
  });
  if (verified.signedVolume === null && !(verified.reason === "open" && verified.inconsistentInteriorEdges === 0)) {
    throw new Error("The repaired component could not be qualified.");
  }
  return { source: mesh, shellFaces: faces, faces: flipLocal.map(face => faces[face]), signedVolume: verified.signedVolume };
}

export function repairMeshShellWinding(mesh: SurfaceMeshData, plan: MeshShellWindingRepair): SurfaceMeshData {
  const indices = windingIndices(mesh, plan);
  const normals = mesh.normals?.slice() ?? mesh.normals;
  if (normals) {
    const compact = copyMeshFaceComponent({ ...mesh, indices, normals: null, uvs: null }, plan.shellFaces, mesh.label);
    // Uniform scaling preserves normal directions and keeps tiny or huge shells in range.
    const origin = compact.positions.slice(0, 3);
    const scale = compact.positions.reduce((max, value, i) => Math.max(max, Math.abs(value - origin[i % 3])), 0);
    const positions = compact.positions.map((value, i) => (value - origin[i % 3]) / scale);
    const computed = computeVertexNormals({ ...compact, positions }).normals!;
    if (!computed.every(Number.isFinite)) throw new Error("The repaired shell has undefined vertex normals.");
    for (let face = 0; face < plan.shellFaces.length; face++) {
      for (let corner = 0; corner < 3; corner++) {
        const vertex = indices[plan.shellFaces[face] * 3 + corner];
        const compactOffset = compact.indices![face * 3 + corner] * 3;
        normals.set(computed.subarray(compactOffset, compactOffset + 3), vertex * 3);
      }
    }
  }
  return { ...mesh, indices, normals, adjacency: null, meanEdgeLength: null, validation: null };
}
