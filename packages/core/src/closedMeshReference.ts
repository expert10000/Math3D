import { closedMeshVolume, meshInput, type ClosedMeshVolume, type MeshInput } from "./closedMesh";
import { sha256Checksum, structuralHash } from "./documentIdentity";
import type { SectionVector } from "./obliqueSection";
import type { SliceMesh } from "./planeSlice";
export const meshReferenceMethod = "math3d.closed-mesh-reference/1";
export const providerNames = ["sage","wolfram","python"] as const;
export type MeshReferenceProvider = typeof providerNames[number];
export type MeshSample = {distance:number;upper:number;width:number};
export type MeshReferenceRequest = {method:typeof meshReferenceMethod;mesh:MeshInput;meshChecksum:string;planId:string;origin:SectionVector;direction:SectionVector;samples:MeshSample[]};
export type MeshReferenceRow = MeshSample & {area:number|null;perimeter:number|null};
export type MeshReferenceReceipt = {method:typeof meshReferenceMethod;provider:MeshReferenceProvider;version:string;meshChecksum:string;planId:string;algorithm:"oriented-edge-integral/1";signedVolume:number|null;rows:MeshReferenceRow[]};
// The same fixed little-endian resource representation as mesh volume archives.
export function closedMeshBytes(mesh:SliceMesh) {
  const {positions:p,indices:f}=meshInput(mesh), bytes=new Uint8Array(8+8*p.length+4*f.length), view=new DataView(bytes.buffer);
  view.setUint32(0,p.length,true); view.setUint32(4,f.length,true);
  p.forEach((v,i)=>view.setFloat64(8+8*i,v,true));
  f.forEach((v,i)=>view.setUint32(8+8*p.length+4*i,v,true));
  return bytes;
}
export function meshReferenceRequest(mesh:SliceMesh, report:ClosedMeshVolume):MeshReferenceRequest {
  if(report.shell.volume===null||report.rows.length!==report.slabs||![16,32,64].includes(report.slabs))
    throw Error("Reference comparison needs a valid oriented shell and a complete sampling plan");
  const input=meshInput(mesh),meshChecksum=sha256Checksum(closedMeshBytes(input));
  const plan={meshChecksum,origin:report.origin,direction:report.direction,samples:report.rows.map(({distance,upper,width})=>({distance,upper,width}))};
  return {method:meshReferenceMethod,mesh:input,...plan,planId:structuralHash(plan)};
}
function nonnegative(x:unknown):x is number|null {return x===null||(typeof x==="number"&&Number.isFinite(x)&&x>=0);}
function finite(x:unknown):x is number {return typeof x==="number"&&Number.isFinite(x);}
function sameSample(x:unknown,y:MeshSample):boolean {
  const a=x as MeshSample;
  return !!a&&["distance","upper","width"].every(k=>{
    const v=a[k as keyof MeshSample],w=y[k as keyof MeshSample];
    return finite(v)&& Math.abs(v-w)<=8*Number.EPSILON*Math.max(1,Math.abs(w));
  })&&a.width>0;
}
export function validateMeshReference(raw:unknown,request:MeshReferenceRequest):MeshReferenceReceipt {
  const v=raw as MeshReferenceReceipt;
  if(!v||v.method!==meshReferenceMethod||!providerNames.includes(v.provider)||typeof v.version!=="string"||!v.version.trim()||v.version.length>100||
    v.algorithm!=="oriented-edge-integral/1"||v.meshChecksum!==request.meshChecksum||v.planId!==request.planId||
    !(v.signedVolume===null||finite(v.signedVolume))||!Array.isArray(v.rows)||v.rows.length!==request.samples.length)
    throw Error("Reference identity, provider metadata or sampling plan does not match");
  const rows=v.rows.map((r,i)=>{
    if(!sameSample(r,request.samples[i])||!nonnegative(r.area)||!nonnegative(r.perimeter))
      throw Error("Invalid reference sample "+(i+1));
    return {...request.samples[i],area:r.area,perimeter:r.perimeter};
  });
  return {method:meshReferenceMethod,provider:v.provider,version:v.version,algorithm:v.algorithm,meshChecksum:v.meshChecksum,planId:v.planId,signedVolume:v.signedVolume,rows};
}
export function nativeMeshConvergence(mesh:SliceMesh,normal:SectionVector,signal?:AbortSignal) {
  return [16,32,64].map(slabs=>{
    signal?.throwIfAborted();
    const r=closedMeshVolume(mesh,normal,slabs,signal);
    return {slabs,signedVolume:r.shell.volume,sliceVolume:r.volume,difference:r.difference,relativeDifference:r.relativeDifference};
  });
}
