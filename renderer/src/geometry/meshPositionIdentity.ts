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

/** Prepare a solid operand by joining exact display seams. Real gaps are left for the solver to validate. */
export function joinCoincidentGeometryMeshVertices(mesh: SurfaceMeshData): SurfaceMeshData {
  if (mesh.positions.length % 3 !== 0) return mesh;
  const identities = geometryMeshPositionIdentities(mesh);
  if (!identities.some((identity, index) => identity !== index)) return mesh;

  const packedByIdentity = new Uint32Array(identities.length);
  const positions = new Float32Array(mesh.positions.length);
  let count = 0;
  for (let index = 0; index < identities.length; index++) {
    if (identities[index] !== index) continue;
    packedByIdentity[index] = count;
    positions.set(mesh.positions.subarray(index * 3, index * 3 + 3), count * 3);
    count++;
  }
  const indices = mesh.indices
    ? Uint32Array.from(mesh.indices, index => index < identities.length ? packedByIdentity[identities[index]] : index)
    : Uint32Array.from(identities, identity => packedByIdentity[identity]);
  return {
    ...mesh, positions: positions.slice(0, count * 3), indices,
    normals: null, uvs: null, adjacency: null, validation: null, meanEdgeLength: null,
  };
}
