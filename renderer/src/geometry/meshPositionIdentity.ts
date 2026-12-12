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
