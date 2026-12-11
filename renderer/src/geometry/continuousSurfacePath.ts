import {Triangle,Vector3} from "three";
import type {GeodesicSurfacePathRequest,GeodesicSurfacePathResponse,GeodesicSurfaceLocation} from "@math3d/core";
import type {GeometryEvidenceField} from "./evidenceLayers";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
type Point=[number,number,number];
type Request=Omit<GeodesicSurfacePathRequest,"jobId">;
type Face={triangle:Triangle;normal:Vector3;min:Point;max:Point};
export type PreparedContinuousPath={request:Request;origin:Point;scale:number;source:Point;target:Point;faces:Face[];vertexMap:number[]};
const tuple=(p:Vector3)=>p.toArray() as Point;
const distance=(a:readonly number[],b:readonly number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));

/** Prepare the actual display triangles, including boundary holes. Work happens in the evidence worker. */
export function prepareContinuousSurfaceSource(mesh:SurfaceMeshData,source:Point){
  const count=mesh.positions.length/3,raw=mesh.indices?Array.from(mesh.indices):Array.from({length:count},(_,i)=>i);
  if(!Number.isInteger(count)||!count||raw.length%3||raw.length>75000)throw new Error("Continuous paths support up to 25,000 display triangles. Use a smaller analysis tessellation.");
  if(!source.every(Number.isFinite)||!mesh.positions.every(Number.isFinite)||raw.some(i=>!Number.isInteger(i)||i<0||i>=count))throw new Error("Continuous paths require finite points and valid triangles.");
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<count;i++)for(let a=0;a<3;a++){min[a]=Math.min(min[a],mesh.positions[i*3+a]);max[a]=Math.max(max[a],mesh.positions[i*3+a]);}
  const scale=distance(min,max),origin=min.map((v,i)=>v/2+max[i]/2) as Point;
  if(!(scale>0&&Number.isFinite(scale)))throw new Error("Continuous paths require a nondegenerate surface.");
  const normalize=(p:readonly number[])=>p.map((v,i)=>(v-origin[i])/scale) as Point;
  const vertices:Point[]=[],map:number[]=[],buckets=new Map<string,number[]>(),epsilon=1e-10;
  for(let i=0;i<count;i++){
    const p=normalize(Array.from(mesh.positions.slice(i*3,i*3+3))),q=p.map(v=>Math.round(v/epsilon));let found=-1;
    search:for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(const id of buckets.get(`${q[0]+x},${q[1]+y},${q[2]+z}`)??[]){if(distance(p,vertices[id])<=epsilon){found=id;break search;}}
    if(found<0){found=vertices.length;vertices.push(p);const key=q.join(","),list=buckets.get(key)??[];list.push(found);buckets.set(key,list);}map.push(found);
  }
  const faces:Face[]=[],F:number[][]=[],edges=new Map<string,{count:number;balance:number}>(),links=new Map<number,[number,number][]>();
  for(let i=0;i<raw.length;i+=3){const ids=raw.slice(i,i+3).map(v=>map[v]);if(new Set(ids).size<3)continue;
    const [a,b,c]=ids.map(id=>new Vector3(...vertices[id])),normal=b.clone().sub(a).cross(c.clone().sub(a));
    if(normal.length()<1e-14)throw new Error("Continuous paths cannot qualify degenerate or extremely thin triangles.");
    normal.normalize();const triangle=new Triangle(a,b,c);
    faces.push({triangle,normal,min:[0,1,2].map(j=>Math.min(a.getComponent(j),b.getComponent(j),c.getComponent(j))) as Point,
      max:[0,1,2].map(j=>Math.max(a.getComponent(j),b.getComponent(j),c.getComponent(j))) as Point});F.push(ids);
    for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`,edge=edges.get(key)??{count:0,balance:0};edge.count++;edge.balance+=a<b?1:-1;edges.set(key,edge);
      const link=links.get(a)??[];link.push([b,ids[(j+2)%3]]);links.set(a,link);}
  }
  if(!faces.length||Array.from(edges.values()).some(e=>e.count>2||e.count===2&&e.balance!==0))throw new Error("Continuous paths need a consistently oriented manifold triangle surface; boundaries are allowed.");
  for(const link of links.values()){
    const adjacent=new Map<number,number[]>();for(const [a,b] of link){adjacent.set(a,[...(adjacent.get(a)??[]),b]);adjacent.set(b,[...(adjacent.get(b)??[]),a]);}
    const ends=Array.from(adjacent.values()).filter(v=>v.length===1).length;
    if((ends!==0&&ends!==2)||Array.from(adjacent.values()).some(v=>v.length>2))throw new Error("Continuous paths cannot cross a nonmanifold vertex.");
    const visited=new Set<number>(),queue=[adjacent.keys().next().value!];while(queue.length){const id=queue.pop()!;if(visited.has(id))continue;visited.add(id);queue.push(...adjacent.get(id)!);}
    if(visited.size!==adjacent.size)throw new Error("Continuous paths cannot cross disconnected vertex neighborhoods.");
  }
  const locate=(point:Point):{location:GeodesicSurfaceLocation;point:Point}=>{
    if(!point.every(Number.isFinite))throw new Error("Continuous paths require finite points and valid triangles.");
    const p=new Vector3(...normalize(point)),closest=new Vector3();let best=Infinity,index=-1,projected=new Vector3();
    faces.forEach((face,i)=>{face.triangle.closestPointToPoint(p,closest);const dist=closest.distanceToSquared(p);if(dist<best){best=dist;index=i;projected=closest.clone();}});
    if(index<0||Math.sqrt(best)>2e-6)throw new Error("A selected point no longer lies on this display surface. Pick it again.");
    const bary=faces[index].triangle.getBarycoord(projected,new Vector3());if(!bary)throw new Error("Could not qualify the selected triangle location.");
    const weights=bary.toArray().map(v=>Math.max(0,v)),sum=weights.reduce((a,b)=>a+b,0);
    return{location:{face:index,bary:weights.map(v=>v/sum) as Point,sourceKind:"selected-point"},point:tuple(projected).map((v,i)=>origin[i]+v*scale) as Point};
  };
  const start=locate(source);
  const preparedMesh={V:vertices,F};
  return {mesh:preparedMesh,origin,scale,source:start.point,location:start.location,vertexMap:map,
    target(point:Point):PreparedContinuousPath {
      const end=locate(point);
      return {request:{mesh:preparedMesh,sources:[start.location],target:end.location},origin,scale,
        source:start.point,target:end.point,faces,vertexMap:map};
    }};
}

export function prepareContinuousSurfacePath(mesh:SurfaceMeshData,source:Point,target:Point):PreparedContinuousPath{
  return prepareContinuousSurfaceSource(mesh,source).target(target);
}

function coversSegment(a:Point,b:Point,faces:Face[],budget:{checks:number}){
  const intervals:[number,number][]=[],lo=a.map((v,i)=>Math.min(v,b[i])),hi=a.map((v,i)=>Math.max(v,b[i])),epsilon=2e-8;
  const pa=new Vector3(...a),pb=new Vector3(...b);
  for(const face of faces){
    if(++budget.checks>10000000)throw new Error("Continuous path verification exceeded its workload limit. Use a smaller tessellation.");
    if(face.min.some((v,i)=>v>hi[i]+epsilon)||face.max.some((v,i)=>v<lo[i]-epsilon))continue;
    if(Math.abs(pa.clone().sub(face.triangle.a).dot(face.normal))>epsilon||Math.abs(pb.clone().sub(face.triangle.a).dot(face.normal))>epsilon)continue;
    const x=face.triangle.getBarycoord(pa,new Vector3()),y=face.triangle.getBarycoord(pb,new Vector3());if(!x||!y)continue;
    let start=0,end=1;
    for(let i=0;i<3;i++){const u=x.getComponent(i),v=y.getComponent(i),delta=v-u;
      if(Math.abs(delta)<Number.EPSILON){if(u<-epsilon||u>1+epsilon){end=-1;break;}}
      else{const lower=(-epsilon-u)/delta,upper=(1+epsilon-u)/delta;start=Math.max(start,Math.min(lower,upper));end=Math.min(end,Math.max(lower,upper));}}
    if(end>=start)intervals.push([start,end]);
  }
  intervals.sort((x,y)=>x[0]-y[0]);let covered=0;
  for(const [start,end] of intervals){if(start>covered+epsilon)return false;covered=Math.max(covered,end);if(covered>=1-epsilon)return true;}
  return false;
}

export function completeContinuousSurfacePath(field:GeometryEvidenceField,prepared:PreparedContinuousPath,response:GeodesicSurfacePathResponse):GeometryEvidenceField{
  const c=field.coloring!;
  const fail=(status:"unavailable"|"disconnected",message:string)=>({...field,coloring:{...c,...(status==="disconnected"?{path:[],pathLength:null}:{}),continuousPath:{status,message},notes:[...c.notes,message]},notes:[...field.notes,message]});
  if(!response.ok)return fail(response.disconnected?"disconnected":"unavailable",response.disconnected?"No continuous path connects these surface components.":`Continuous solver unavailable: ${response.error}. The displayed path remains a sampled surface-graph preview.`);
  try{
    if(response.method!=="cgal-surface-shortest-path"||response.sourceIndex!==0||!Number.isFinite(response.length)||response.length<0||!Array.isArray(response.polyline)||response.polyline.length<1||response.polyline.length>50000
      ||response.polyline.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))throw new Error("The continuous solver returned an invalid path.");
    const a=prepared.source.map((v,i)=>(v-prepared.origin[i])/prepared.scale),b=prepared.target.map((v,i)=>(v-prepared.origin[i])/prepared.scale);
    let points=response.polyline.map(p=>[...p] as Point);
    if(points.length===1)points.push([...points[0]]);
    if(distance(points[0],b)<2e-7&&distance(points.at(-1)!,a)<2e-7)points.reverse();
    if(distance(points[0],a)>2e-7||distance(points.at(-1)!,b)>2e-7)throw new Error("The continuous solver returned different endpoints.");
    const length=points.slice(1).reduce((sum,p,i)=>sum+distance(p,points[i]),0);
    if(Math.abs(length-response.length)>1e-7*Math.max(1,length)||response.length+1e-7<distance(a,b))throw new Error("The continuous path length is inconsistent with its polyline.");
    const budget={checks:0};for(let i=1;i<points.length;i++)if(!coversSegment(points[i-1],points[i],prepared.faces,budget))throw new Error("The continuous path leaves the display surface or crosses a missing region.");
    const path=points.map(p=>p.map((v,i)=>prepared.origin[i]+v*prepared.scale) as Point),worldLength=response.length*prepared.scale;
    if(!Number.isFinite(worldLength)||path.some(p=>!p.every(Number.isFinite)))throw new Error("The continuous path exceeds finite scene coordinates.");
    const message="Continuous shortest path on the actual triangle surface (CGAL, floating point). Trimmed-away faces and holes are respected; this is not an exact smooth-source geodesic. Distance bands retain their separately labeled sampled-graph approximation.";
    return{...field,coloring:{...c,path,pathLength:worldLength,chordLength:distance(prepared.source,prepared.target),
      markers:[{point:prepared.source,label:"Source (surface point)"},{point:prepared.target,label:"Destination (surface point)"}],continuousPath:{status:"ready",message},notes:[...c.notes,message]},notes:[...field.notes,message]};
  }catch(error){return fail("unavailable",`${error instanceof Error?error.message:String(error)} The displayed path remains a sampled surface-graph preview.`);}
}
