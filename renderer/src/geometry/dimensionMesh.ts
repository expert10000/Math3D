import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 as V } from "three";
import { MeshBVH } from "three-mesh-bvh";

export type Mesh = { positions: Float32Array; indices: Uint32Array | null };
export function vertex(m: Mesh, i: number) {
  if (!Number.isSafeInteger(i) || i < 0 || 3*i+2 >= m.positions.length) throw Error("Vertex missing. Pick again.");
  return new V().fromArray(m.positions, 3*i);
}
export function face(m: Mesh, i: number) {
  const offset = 3*i;
  return [0,1,2].map(j => vertex(m, m.indices ? m.indices[offset+j] : offset+j));
}

// Integrate signed tetrahedra about a nearby reference to avoid translation cancellation.
// Weld coincident display seams only for the edge incidence test.
export function integrate(m: Mesh) {
  const bounds = new Box3().setFromArray(m.positions);
  const origin = bounds.getCenter(new V());
  const step = bounds.getSize(new V()).length()*1e-7;
  if (!(step > 0)) throw Error("Empty or collapsed mesh.");
  const ids = new Map<string,number>();
  const edges = new Map<string,{count:number; balance:number; length:number}>();
  function id(p: V) {
    const key = p.toArray().map(n => Math.round(n/step)).join(",");
    if (!ids.has(key)) ids.set(key,ids.size);
    return ids.get(key)!;
  }
  let volume=0, area=0, perimeter=0;
  const first=new V(), surface=new V(), second=new V();
  const count=(m.indices?.length ?? m.positions.length)/3;
  for(let i=0;i<count;i++) {
    const tri=face(m,i).map(p=>p.sub(origin));
    const [a,b,c]=tri;
    const ar=b.clone().sub(a).cross(c.clone().sub(a)).length()/2;
    if (!ar) continue;
    const keys=tri.map(id);
    for(let j=0;j<3;j++) {
      const k=(j+1)%3, u=keys[j], v=keys[k];
      const key=u<v ? u+"/"+v : v+"/"+u;
      const edge=edges.get(key) ?? {count:0,balance:0,length:tri[j].distanceTo(tri[k])};
      edge.count++;
      edge.balance+=u<v ? 1 : -1;
      edges.set(key,edge);
    }
    const dv=a.dot(b.clone().cross(c))/6;
    const sum=a.clone().add(b).add(c);
    volume+=dv;
    area+=ar;
    surface.addScaledVector(sum,ar/3);
    first.addScaledVector(sum,dv/4);
    // Integral of each squared coordinate, including products of different vertices.
    for(const p of [a,b,c,sum]) second.addScaledVector(p.clone().multiply(p),dv/20);
  }
  if (!(area>0)) throw Error("No nondegenerate faces.");
  let closed=Math.abs(volume)>step**3;
  for(const e of edges.values()) {
    if(e.count===1) perimeter+=e.length;
    if(e.count!==2 || e.balance!==0) closed=false;
  }
  const center=closed ? first.divideScalar(volume) : new V();
  const variance=closed ? second.divideScalar(volume).sub(center.clone().multiply(center)) : new V();
  const inertia=new V(variance.y+variance.z,variance.x+variance.z,variance.x+variance.y).multiplyScalar(Math.abs(volume));
  return {area,perimeter,closed,volume:Math.abs(volume),center:center.add(origin),surface:surface.divideScalar(area).add(origin),inertia};
}

function tree(m: Mesh) {
  const g=new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(m.positions,3));
  if(m.indices) g.setIndex(new BufferAttribute(m.indices.slice(),1));
  const bvh=new MeshBVH(g);
  g.boundsTree=bvh;
  return bvh;
}
function inside(bvh: MeshBVH, p: V) {
  return bvh.raycast(new Ray(p,new V(1,0.371,0.719).normalize()),DoubleSide).length%2===1;
}
export function closest(a: Mesh,b: Mesh,solid:boolean) {
  const x=tree(a), y=tree(b);
  try {
    const hit=()=>({point:new V(),distance:Infinity,faceIndex:-1});
    const p=hit(), q=hit();
    if(!x.closestPointToGeometry(y.geometry,new Matrix4(),p,q)) throw Error("No closest points.");
    if(solid && p.distance>0 && ((integrate(a).closed && inside(x,q.point)) ||
        (integrate(b).closed && inside(y,p.point)))) {
      return [p.point,p.point];
    }
    return [p.point,q.point];
  } finally { x.geometry.dispose(); y.geometry.dispose(); }
}
