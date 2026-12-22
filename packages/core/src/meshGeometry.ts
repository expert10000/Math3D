import { filteredPair, OrientationFilter, predicateMethod, type PredicateEvidence } from "./meshGeometryPredicates";
import { visitGeometryPairs, type GeometryStrategy } from "./meshGeometryHierarchy";
import { componentProbes, probeMethod } from "./meshGeometryContainment";
export { predicateMethod, type PredicateEvidence } from "./meshGeometryPredicates";
export { probeMethod, type ComponentRelation } from "./meshGeometryContainment";
export type { GeometryStrategy } from "./meshGeometryHierarchy";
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
  // Actual length of the common line interval, including containment.
  const g=Math.max(ra[0],rb[0])-Math.min(ra[1],rb[1]);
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
type Face={id:number;vertices:number[];points:Triangle;lo:SectionVector;hi:SectionVector;degenerate:boolean};
type EdgeUse={face:number;sign:number};
export type GeometryIssue={id:string;faceA:number;faceB:number;componentA:number;componentB:number;classification:GeometryClass};
export type GeometryComponent={id:number;firstFace:number;faceCount:number;boundaryEdges:number;nonManifoldEdges:number;windingEdges:number;degenerateFaces:number;signedVolume:number|null;orientation:"outward"|"inward"|"unresolved";counts:GeometryCounts};
function components(faces:Face[],scale:number,signal?:AbortSignal){
  const union=faces.map(f=>f.id),find=(i:number):number=>{while(union[i]!==i){union[i]=union[union[i]];i=union[i];}return i;};
  const join=(a:number,b:number)=>{const x=find(a),y=find(b);if(x!==y)union[Math.max(x,y)]=Math.min(x,y);};
  const incidence=new Map<string,EdgeUse[]>();
  for(const f of faces){
    if(f.id%256===0)signal?.throwIfAborted();
    for(let i=0;i<3;i++){
      const a=f.vertices[i],b=f.vertices[(i+1)%3],key=Math.min(a,b)+"/"+Math.max(a,b),uses=incidence.get(key)??[];
      if(uses.length)join(f.id,uses[0].face);
      uses.push({face:f.id,sign:a<b?1:-1});incidence.set(key,uses);
    }
  }
  const roots=new Map<number,number>(),list:GeometryComponent[]=[],ids:number[]=[],origin:SectionVector[]=[],sums:number[]=[],compensations:number[]=[],magnitudes:number[]=[];
  for(const f of faces){
    if(f.id%256===0)signal?.throwIfAborted();
    const root=find(f.id);
    let id=roots.get(root);
    if(id===undefined){
      id=list.length;roots.set(root,id);
      list.push({id,firstFace:f.id,faceCount:0,boundaryEdges:0,nonManifoldEdges:0,windingEdges:0,degenerateFaces:0,signedVolume:null,orientation:"unresolved",counts:zeroCounts()});
      origin.push(f.points[0]);sums.push(0);compensations.push(0);magnitudes.push(0);
    }
    ids[f.id]=id;const c=list[id];c.faceCount++;if(f.degenerate)c.degenerateFaces++;
    const [a,b,d]=f.points.map(p=>sub(p,origin[id]));
    const term=dot(a,cross(b,d));magnitudes[id]+=Math.abs(term);
    const y=term-compensations[id],next=sums[id]+y;compensations[id]=next-sums[id]-y;sums[id]=next;
  }
  for(const uses of incidence.values()){
    const c=list[ids[uses[0].face]];
    if(uses.length===1)c.boundaryEdges++;
    else if(uses.length!==2)c.nonManifoldEdges++;
    else if(uses[0].sign+uses[1].sign!==0)c.windingEdges++;
  }
  for(const c of list){
    const value=sums[c.id]/6*scale**3;
    if(!c.boundaryEdges&&!c.nonManifoldEdges&&!c.windingEdges&&!c.degenerateFaces&&Math.abs(sums[c.id])>64*Number.EPSILON*magnitudes[c.id]&&Number.isFinite(value)&&value!==0){
      c.signedVolume=value;c.orientation=value>0?"outward":"inward";
    }
  }
  return {list,ids};
}
export function prepareGeometry(mesh:MeshInput,signal?:AbortSignal){
  const frame=meshGeometryFrame(mesh),eps=geometryTolerance;
  const faces:Face[]=Array.from({length:mesh.indices.length/3},(_,id)=>{
    if(id%256===0)signal?.throwIfAborted();
    const points=geometryTriangle(mesh,id).map(p=>sub(p,frame.origin).map(v=>v/frame.scale) as SectionVector) as Triangle;
    const lo=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))) as SectionVector,hi=[0,1,2].map(k=>Math.max(...points.map(p=>p[k]))) as SectionVector;
    return {id,vertices:mesh.indices.slice(3*id,3*id+3),points,lo,hi,degenerate:normal(points,eps)===null};
  });
  const {list,ids}=components(faces,frame.scale,signal);
  return {frame,eps,faces,list,ids};
}
export function diagnoseMeshGeometry(input:SliceMesh,budget=100000,signal?:AbortSignal){
  signal?.throwIfAborted();
  const mesh=meshInput(input);
  if(!Number.isSafeInteger(budget)||budget<1||budget>maxGeometryPairs)throw Error("Invalid geometric pair budget");
  const {frame,eps,faces,list,ids}=prepareGeometry(mesh,signal);
  const order=[...faces].sort((a,b)=>a.lo[0]-b.lo[0]||a.id-b.id),counts=zeroCounts(),issues:GeometryIssue[]=[];
  let examined=0,pruned=0,excludedAdjacency=0,candidatePairs=0,separated=0,exhausted=false;
  outer:for(let i=0;i<order.length;i++){
    const a=order[i];
    for(let j=i+1;j<order.length;j++){
      if(examined%128===0)signal?.throwIfAborted();
      if(examined===budget){exhausted=true;break outer;}
      const b=order[j];examined++;
      if(b.lo[0]>a.hi[0]+eps){pruned+=order.length-j;break;}
      if([1,2].some(k=>a.hi[k]+eps<b.lo[k]||b.hi[k]+eps<a.lo[k])){pruned++;continue;}
      // Intentionally exclude pairs sharing any vertex ID. This is a bounded
      // *nonadjacent* diagnostic, not a proof of absence of self-intersection.
      if(a.vertices.some(v=>b.vertices.includes(v))){excludedAdjacency++;continue;}
      candidatePairs++;
      const relation=classifyTrianglePair(a.points,b.points,eps);
      if(relation==="separated"){separated++;continue;}
      counts[relation]++;
      const faceA=Math.min(a.id,b.id),faceB=Math.max(a.id,b.id),componentA=ids[faceA],componentB=ids[faceB];
      list[componentA].counts[relation]++;if(componentB!==componentA)list[componentB].counts[relation]++;
      if(issues.length<maxGeometryIssues)issues.push({id:faceA+"/"+faceB,faceA,faceB,componentA,componentB,classification:relation});
    }
  }
  issues.sort((a,b)=>a.faceA-b.faceA||a.faceB-b.faceB);
  const totalPairs=faces.length*(faces.length-1)/2,issueCount=Object.values(counts).reduce((a,b)=>a+b,0);
  const degenerateFaces=faces.filter(f=>f.degenerate).map(f=>f.id);
  return {method:geometryMethod,meshChecksum:sha256Checksum(closedMeshBytes(mesh)),frame,tolerance:eps,budget,faceCount:faces.length,totalPairs,examined,pruned,excludedAdjacency,candidatePairs,separated,unvisitedPairs:totalPairs-pruned-excludedAdjacency-candidatePairs,complete:!exhausted,degenerateFaces,counts,issueCount,issues,truncated:issues.length<issueCount,components:list};
}
export type MeshGeometryReport=ReturnType<typeof diagnoseMeshGeometry>;

export const advancedGeometryMethod = "mesh-adjacency-geometry/2" as const;
export type AdvancedGeometryOptions = {
  budget?: number;
  strategy?: GeometryStrategy;
  containment?: boolean;
};
export type AdvancedGeometryIssue = GeometryIssue & {
  sharedVertices: number[];
  adjacency: "none" | "vertex" | "edge" | "duplicate";
};
export type AdvancedGeometryPair = Omit<AdvancedGeometryIssue,"classification"> & {
  classification: TriangleRelation | "expected";
};

const pairOrder = (a: AdvancedGeometryPair,b: AdvancedGeometryPair) => a.faceA-b.faceA || a.faceB-b.faceB;
// Keep the same lowest source IDs under either traversal, even when evidence
// exceeds the row cap. Sorting and trimming in batches bounds working memory.
function retain<T extends AdvancedGeometryPair>(rows: T[], row: T) {
  rows.push(row);
  if (rows.length === 2*maxGeometryIssues) rows.sort(pairOrder).length = maxGeometryIssues;
}
function finish<T extends AdvancedGeometryPair>(rows: T[]) {
  rows.sort(pairOrder);
  if (rows.length > maxGeometryIssues) rows.length = maxGeometryIssues;
}

export function diagnoseMeshGeometryAdvanced(
  input: SliceMesh, options: AdvancedGeometryOptions = {}, signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const {budget=100000,strategy="bvh",containment=true} = options;
  if (!Number.isSafeInteger(budget) || budget<1 || budget>maxGeometryPairs)
    throw Error("Invalid geometric pair budget");
  if (strategy !== "sweep" && strategy !== "bvh") throw Error("Invalid geometry strategy");
  if (typeof containment !== "boolean") throw Error("Invalid containment setting");
  const mesh = meshInput(input), {frame,eps,faces,list,ids} = prepareGeometry(mesh,signal);
  const triangles = faces.map(f => geometryTriangle(mesh,f.id));
  const counts = zeroCounts(), issues: AdvancedGeometryIssue[] = [], pairs: AdvancedGeometryPair[] = [];
  const conflicts = new Set<number>(), filter = new OrientationFilter(frame.scale,eps);
  let expectedAdjacency = 0, separated = 0;
  function classify(faceA: number,faceB: number,shared: number[],f: OrientationFilter) {
    const a = faces[faceA], b = faces[faceB];
    if (a.degenerate || b.degenerate) return "unresolved";
    if (shared.length === 3) return "coplanar-overlap";
    const relation = filteredPair(triangles[faceA],triangles[faceB],
      shared.map(i => triangles[faceA][a.vertices.indexOf(i)]),f);
    // Strict sidedness alone can describe a crossing whose common interval
    // is shorter than tolerance. A length check may veto, never create, it.
    if (relation === "crossing" && classifyTrianglePair(a.points,b.points,eps) !== "crossing")
      return "unresolved";
    return relation;
  }
  const traversal = visitGeometryPairs(faces,strategy,budget,eps,(faceA,faceB) => {
    const componentA = ids[faceA], componentB = ids[faceB];
    const sharedVertices = [...new Set(faces[faceA].vertices.filter(v => faces[faceB].vertices.includes(v)))]
      .sort((a,b) => a-b);
    const adjacency = (["none","vertex","edge","duplicate"] as const)[sharedVertices.length];
    const classification = classify(faceA,faceB,sharedVertices,filter);
    const pair = {id:faceA+"/"+faceB,faceA,faceB,componentA,componentB,sharedVertices,adjacency,classification};
    retain(pairs,pair);
    if (classification === "separated") { separated++; return; }
    if (classification === "expected") {
      expectedAdjacency++;
      if (componentA === componentB) return;
      // Two edge-connected components can still be pinched at one vertex.
    } else {
      counts[classification]++;
      list[componentA].counts[classification]++;
      if (componentB !== componentA) list[componentB].counts[classification]++;
      retain(issues,{...pair,classification});
    }
    conflicts.add(componentA);
    conflicts.add(componentB);
  },signal);
  finish(pairs);
  finish(issues);
  const issueCount = Object.values(counts).reduce((a,b) => a+b,0);
  const pairsTruncated = pairs.length < traversal.candidatePairs;

  // Audit a bounded deterministic prefix in source order. The exact column
  // refers to binary64 input rationals, not to an idealized source surface.
  const predicates: PredicateEvidence[] = [];
  let predicatesTruncated = pairsTruncated;
  for (const pair of pairs) {
    signal?.throwIfAborted();
    if (predicates.length === maxGeometryIssues) { predicatesTruncated = true; break; }
    let index = 0;
    const audit = new OrientationFilter(frame.scale,eps,(kind,filtered,exact) => {
      if (predicates.length === maxGeometryIssues) { predicatesTruncated = true; return; }
      predicates.push({id:pair.id+"#"+index++,pairId:pair.id,kind,filtered,exact});
    });
    classify(pair.faceA,pair.faceB,pair.sharedVertices,audit);
  }
  const probes = componentProbes(mesh,triangles,list,ids,conflicts,traversal.complete,
    containment,filter,maxGeometryIssues,signal);
  const degenerateFaces = faces.filter(f => f.degenerate).map(f => f.id);
  return {method:advancedGeometryMethod,predicateMethod,probeMethod,strategy,containment,
    meshChecksum:sha256Checksum(closedMeshBytes(mesh)),frame,tolerance:eps,budget,faceCount:faces.length,
    ...traversal,excludedAdjacency:0,expectedAdjacency,separated,degenerateFaces,counts,issueCount,
    issues,truncated:issues.length < issueCount,components:list,pairs,pairsTruncated,
    predicates,predicatesTruncated,...probes};
}
export type AdvancedGeometryReport = ReturnType<typeof diagnoseMeshGeometryAdvanced>;
