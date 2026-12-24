import type {SurfaceMeshData} from "../mesh/surfaceMesh";

/** Read-only incidence identities: exact coincident positions share an ID; nearby gaps remain gaps. */
export function geometryMeshPositionIdentities(mesh:Pick<SurfaceMeshData,"positions">):Int32Array {
  const count=Math.floor(mesh.positions.length/3),ids=new Int32Array(count),seen=new Map<string,number>();
  for(let i=0;i<count;i++){
    const point=[mesh.positions[i*3],mesh.positions[i*3+1],mesh.positions[i*3+2]];
    if(!point.every(Number.isFinite)){ids[i]=i;continue;}
    const key=point.join(","),identity=seen.get(key)??i;seen.set(key,identity);ids[i]=identity;
  }
  return ids;
}

export function vertexUVs(mesh: Pick<SurfaceMeshData, "positions" | "uvs">): Float32Array | null {
  const uv = mesh.uvs;
  return uv && uv.length * 3 === mesh.positions.length * 2 && uv.every(Number.isFinite) ? uv : null;
}

/** Prepare a solid operand by joining exact display seams. Real gaps are left for the solver to validate. */
export function joinCoincidentGeometryMeshVertices(mesh: SurfaceMeshData): SurfaceMeshData {
  if (mesh.positions.length % 3 !== 0) return mesh;
  const identities = geometryMeshPositionIdentities(mesh);
  if (!identities.some((identity, index) => identity !== index)) return mesh;

  const packedByIdentity = new Uint32Array(identities.length);
  const positions = new Float32Array(mesh.positions.length);
  const input = vertexUVs(mesh);
  // A welded vertex can represent only one UV pair. Never choose a side of a texture seam.
  const uvs = input && identities.every((first, i) =>
    input[2 * first] === input[2 * i] && input[2 * first + 1] === input[2 * i + 1])
    ? new Float32Array(input.length) : null;
  let count = 0;
  for (let index = 0; index < identities.length; index++) {
    if (identities[index] !== index) continue;
    packedByIdentity[index] = count;
    positions.set(mesh.positions.subarray(index * 3, index * 3 + 3), count * 3);
    if (uvs && input) uvs.set(input.subarray(index * 2, index * 2 + 2), count * 2);
    count++;
  }
  const indices = mesh.indices
    ? Uint32Array.from(mesh.indices, index => index < identities.length ? packedByIdentity[identities[index]] : index)
    : Uint32Array.from(identities, identity => packedByIdentity[identity]);
  return {
    ...mesh, positions: positions.slice(0, count * 3), indices,
    normals: null, uvs: uvs?.slice(0, count * 2) ?? null, adjacency: null, validation: null, meanEdgeLength: null,
  };
}
