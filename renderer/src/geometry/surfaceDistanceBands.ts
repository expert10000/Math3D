import {prepareContinuousSurfacePath} from "./continuousSurfacePath";
import {dijkstraDistancesAndPrev,reconstructPath} from "../math/selection/geodesicGraph";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
type Point=[number,number,number];
const distance=(a:number[],b:number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));
/** Sampled valid routes through face interiors. Not an exact continuous distance field. */
export function surfaceDistanceBands(mesh:SurfaceMeshData,source:Point,target:Point|null,detail:"balanced"|"fine"="balanced"){
  const prepared=prepareContinuousSurfacePath(mesh,source,target??source),{V,F}=prepared.request.mesh;
  const reduced=detail==="fine"&&F.length>12000,steps=detail==="fine"&&!reduced?4:2;
  const points=V.map(p=>[...p]),edgeNodes=new Map<string,number[]>(),faceNodes:number[][]=[];
  for(const face of F){
    const nodes=[...face];
    for(let i=0;i<3;i++){
      const a=Math.min(face[i],face[(i+1)%3]),b=Math.max(face[i],face[(i+1)%3]),key=`${a}:${b}`;
      let ids=edgeNodes.get(key);
      if(!ids){ids=[];for(let j=1;j<steps;j++){ids.push(points.length);points.push(V[a].map((v,k)=>v*(1-j/steps)+V[b][k]*j/steps));}edgeNodes.set(key,ids);}
      nodes.push(...ids);
    }
    nodes.push(points.length);points.push([0,1,2].map(k=>face.reduce((sum,id)=>sum+V[id][k]/3,0)));faceNodes.push(nodes);
  }
  const start=points.length;points.push(prepared.source.map((v,i)=>(v-prepared.origin[i])/prepared.scale));
  const end=target?points.length:null;if(target)points.push(prepared.target.map((v,i)=>(v-prepared.origin[i])/prepared.scale));
  const neighbors=points.map(()=>[] as number[]),weights=points.map(()=>[] as number[]);
  const connect=(a:number,b:number)=>{const length=distance(points[a],points[b]);neighbors[a].push(b);weights[a].push(length);neighbors[b].push(a);weights[b].push(length);};
  faceNodes.forEach(nodes=>{for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)connect(nodes[i],nodes[j]);});
  const sourceLocation=prepared.request.sources[0],targetLocation=prepared.request.target;
  // Share an edge/vertex source with every incident face, rather than restricting it to an arbitrary tie face.
  const attach=(id:number,location:typeof sourceLocation)=>{
    const support=F[location.face].filter((_,i)=>location.bary[i]>Number.EPSILON*32);
    F.forEach((face,i)=>{if(support.every(v=>face.includes(v)))for(const node of faceNodes[i])connect(id,node);});
  };
  attach(start,sourceLocation);if(end!==null){attach(end,targetLocation);if(sourceLocation.face===targetLocation.face)connect(start,end);}
  const {dist,prev}=dijkstraDistancesAndPrev({seedIndex:start,neighbors,weights});
  const finite=(v:number)=>Number.isFinite(v*prepared.scale)?v*prepared.scale:null;
  const path=end!==null?reconstructPath(prev,start,end).map(id=>points[id].map((v,i)=>prepared.origin[i]+v*prepared.scale) as Point):[];
  if(path.length===1)path.push([...path[0]]);
  return{values:prepared.vertexMap.map(id=>finite(dist[id])),source:prepared.source,target:target?prepared.target:null,path,
    length:end!==null?finite(dist[end]):null,reduced,nodes:points.length};
}
