import {numericSvd,solveNumericLeastSquares} from "@math3d/core";
import {computeMeshDifferentialGeometry,MESH_CURVATURE_WARNING as flag} from "./meshDifferentialGeometry";
import type {SurfaceMeshData} from "./surfaceMesh";

const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([x,y,z]:number[],[a,b,c]:number[])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=(x:number[])=>{const d=Math.hypot(...x);return x.map(v=>v/d);};

// Constrained Monge fit through the central vertex. Only the frame and topology
// are shared with the angle-defect and cotangent estimates.
export function compareVertexCurvature(mesh:SurfaceMeshData,indices:readonly number[],lengthUnit:string){
  const count=mesh.positions.length/3,faces=mesh.indices;
  if(!faces||!lengthUnit.trim()||indices.length>512||indices.some(i=>!Number.isInteger(i)||i<0||i>=count))
    throw Error("Select up to 512 indexed mesh vertices and a length unit.");
  const field=computeMeshDifferentialGeometry(mesh);
  if(!field)throw Error("Mesh curvature unavailable.");
  const links=new Map(indices.map(i=>[i,new Set<number>()]));
  for(let f=0;f<faces.length;f+=3)for(let k=0;k<3;k++){
    const ring=links.get(faces[f+k]);
    if(ring)ring.add(faces[f+(k+1)%3]).add(faces[f+(k+2)%3]);
  }
  const pos=(i:number)=>Array.from(mesh.positions.subarray(i*3,i*3+3));
  const rows=indices.map(index=>{
    const neighbours=[...links.get(index)!].sort((a,b)=>a-b),mask=field.warningMask[index];
    const baseline=field.validMask[index]?{K:field.K[index],H:field.H[index]}:null;
    const base={index,neighbours,baseline,mask};
    const skip=(reason:string,condition:number|null=null)=>({...base,reason,fit:null,condition});
    if(mask&flag.BOUNDARY)return skip("open boundary");
    if(mask&(flag.NON_MANIFOLD|flag.INCONSISTENT_ORIENTATION|flag.DEGENERATE))return skip("invalid vertex link");
    if(neighbours.length<5||neighbours.length>27)return skip("one-ring size outside 5–27");
    const n=unit(Array.from(field.normals.subarray(index*3,index*3+3)));
    const u=unit(cross(n,Math.abs(n[0])<.8?[1,0,0]:[0,1,0])),v=cross(n,u);
    const origin=pos(index),points=neighbours.map(i=>pos(i).map((x,j)=>x-origin[j]));
    const scale=Math.max(...points.map(p=>Math.hypot(...p)));
    if(!(scale>0&&n.every(Number.isFinite)))return skip("invalid tangent frame");
    const A=points.map(p=>{
      const x=dot(p,u)/scale,y=dot(p,v)/scale;
      return [x,y,x*x/2,x*y,y*y/2];
    });
    const svd=numericSvd(A).decomposition,condition=svd?.conditionEstimate??null;
    if(!condition||condition>1e7)return skip("rank deficient or ill-conditioned",condition);
    const solution=solveNumericLeastSquares(A,points.map(p=>dot(p,n)/scale));
    if(solution.status!=="value"||!solution.solution)return skip(solution.reason,condition);
    const [p,q,a,b,c]=solution.solution,g=1+p*p+q*q;
    const K=(a*c-b*b)/(scale*scale*g*g),H=-((1+q*q)*a-2*p*q*b+(1+p*p)*c)/(2*scale*g**1.5);
    if(!Number.isFinite(K)||!Number.isFinite(H))return skip("non-finite fit",condition);
    return {...base,fit:{K,H},condition,reason:baseline?null:"baseline unavailable"};
  });
  return {method:"one-ring quadratic height fit",boundary:"exclude open boundary",units:{K:lengthUnit+"^-2",H:lengthUnit+"^-1"},
    rows,common:rows.filter(r=>r.fit&&r.baseline).length};
}
