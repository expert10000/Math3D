import { meshInput, type MeshInput } from "./closedMesh";
import { closedMeshBytes } from "./closedMeshReference";
import { sha256Checksum } from "./documentIdentity";
import type { SectionVector } from "./obliqueSection";
import type { SliceMesh } from "./planeSlice";
export type Triangle = [SectionVector,SectionVector,SectionVector];
export const geometryMethod = "mesh-nonadjacent-geometry/1" as const;
export const geometryClasses = ["crossing","coplanar-overlap","contact","unresolved"] as const;
export type GeometryClass = typeof geometryClasses[number];
export type TriangleRelation = GeometryClass|"separated";
export type GeometryCounts = Record<GeometryClass,number>;
const zeroCounts=():GeometryCounts=>({crossing:0,"coplanar-overlap":0,contact:0,unresolved:0});
export const geometryTolerance=1e-10;
export const maxGeometryPairs=500000;
export const maxGeometryIssues=1000;
const sub=(a:SectionVector,b:SectionVector):SectionVector=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a:SectionVector,b:SectionVector):SectionVector=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a:SectionVector,s:number):SectionVector=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a:SectionVector,b:SectionVector)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:SectionVector,b:SectionVector):SectionVector=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:SectionVector)=>Math.hypot(...a);
const edges=(t:Triangle)=>[sub(t[1],t[0]),sub(t[2],t[1]),sub(t[0],t[2])];
function normal(t:Triangle,eps:number):SectionVector|null{
  const e=edges(t),scale=Math.max(...e.map(norm)),n=cross(e[0],e[1]),length=norm(n);
  return scale>eps&&length>eps*scale?mul(n,1/length):null;
}
function extent(t:Triangle,axis:SectionVector){const x=t.map(p=>dot(p,axis));return [Math.min(...x),Math.max(...x)] as const;}
function gap(a:readonly number[],b:readonly number[]){return Math.max(a[0]-b[1],b[0]-a[1]);}
function coplanar(a:Triangle,b:Triangle,n:SectionVector,eps:number):TriangleRelation{
  // In-plane separating axes, normalized to distance units.
  let largest=-Infinity;
  for(const e of [...edges(a),...edges(b)]){
    const axis=cross(n,e),length=norm(axis);
    if(length<=eps)return "unresolved";
    const unit=mul(axis,1/length),g=gap(extent(a,unit),extent(b,unit));
    if(g>eps)return "separated";
    largest=Math.max(largest,g);
  }
  if(largest < -eps)return "coplanar-overlap";
  return largest===0?"contact":"unresolved";
}
function cutRange(t:Triangle,h:number[],axis:SectionVector,eps:number){
  const values:number[]=[];
  for(let i=0;i<3;i++){
    const j=(i+1)%3,a=h[i],b=h[j];
    if(Math.abs(a)<=eps)values.push(dot(t[i],axis));
    if((a>eps&&b< -eps)||(a< -eps&&b>eps)){
      values.push(dot(add(t[i],mul(sub(t[j],t[i]),a/(a-b))),axis));
    }
  }
  return values.length?[Math.min(...values),Math.max(...values)] as const:null;
}
// Input triangles are centered/scaled to a common mesh frame. No exact predicates:
// near-degenerate, near-parallel and tolerance-scale cases remain unresolved.
export function classifyTrianglePair(a:Triangle,b:Triangle,eps=geometryTolerance):TriangleRelation{
  const na=normal(a,eps),nb=normal(b,eps);
  if(!na||!nb)return "unresolved";
  const ha=a.map(p=>dot(sub(p,b[0]),nb)),hb=b.map(p=>dot(sub(p,a[0]),na));
  const oneSide=(h:number[])=>h.every(v=>v>eps)||h.every(v=>v< -eps);
  if(oneSide(ha)||oneSide(hb))return "separated";
  const direction=cross(na,nb),length=norm(direction);
  if(length<=eps){
    // Strict coplanarity up to roundoff, not a positive-thickness overlap.
    if([...ha,...hb].every(h=>Math.abs(h)<=32*Number.EPSILON))
      return coplanar(a,b,na,eps);
    return "unresolved";
  }
  const axis=mul(direction,1/length),ra=cutRange(a,ha,axis,eps),rb=cutRange(b,hb,axis,eps);
  if(!ra||!rb)return "unresolved";
  const g=gap(ra,rb);
  if(g>eps)return "separated";
  if(g>0)return "unresolved";
  if(g< -eps){
    const strict=(h:number[])=>h.some(v=>v>eps)&&h.some(v=>v< -eps);
    if(strict(ha)&&strict(hb))return "crossing";
    return [...ha,...hb].every(h=>h===0||Math.abs(h)>eps)?"contact":"unresolved";
  }
  // An exact interval endpoint touch with no near-plane ambiguity is contact.
  return g===0&&[...ha,...hb].every(h=>h===0||Math.abs(h)>eps)?"contact":"unresolved";
}
export function geometryTriangle(mesh:MeshInput,face:number):Triangle{
  if(!Number.isSafeInteger(face)||face<0||face>=mesh.indices.length/3)throw Error("Invalid face index");
  return mesh.indices.slice(3*face,3*face+3).map(i=>mesh.positions.slice(3*i,3*i+3) as SectionVector) as Triangle;
}
export function meshGeometryFrame(mesh:MeshInput){
  const lo:[number,number,number]=[Infinity,Infinity,Infinity],hi:[number,number,number]=[-Infinity,-Infinity,-Infinity];
  for(const i of new Set(mesh.indices))for(let k=0;k<3;k++){
    const v=mesh.positions[3*i+k];lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);
  }
  const origin=lo,scale=Math.max(...hi.map((v,k)=>v-lo[k]))||1;
  return {origin,scale};
}
export function combineIndexedMeshes(a:MeshInput,b:MeshInput,shift:SectionVector):MeshInput{
  return meshInput({positions:[...a.positions,...b.positions.map((v,i)=>v+shift[i%3])],indices:[...a.indices,...b.indices.map(i=>i+a.positions.length/3)]});
}
