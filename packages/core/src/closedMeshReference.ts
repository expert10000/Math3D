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
// JSON normally loses the IEEE-754 sign of zero. Preserve it for binary identity.
export function serializeMeshReferenceRequest(request:MeshReferenceRequest):string {
  const positions=request.mesh.positions.map(x=>Object.is(x,-0)?"-0.0":JSON.stringify(x)).join(",");
  return JSON.stringify({...request,mesh:{...request.mesh,positions:[]}}).replace('"positions":[]', '"positions":['+positions+']');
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

export type MeshComparisonQuantity = "signedVolume"|"sliceVolume"|"area"|"perimeter"|"contribution"|"cumulative";
export type MeshComparisonCell = {native:number|null;reference:number|null;absoluteDelta:number|null;relativeDelta:number|null;limit:number|null;status:"agreement"|"disagreement"|"missing"};
export type MeshComparisonTolerance = {absolute:number;relative:number};
export const defaultMeshTolerance:MeshComparisonTolerance={absolute:1e-9,relative:1e-8};
export function meshComparisonCell(native:number|null,reference:number|null,tolerance=defaultMeshTolerance):MeshComparisonCell {
  if(![tolerance.absolute,tolerance.relative].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error("Invalid comparison tolerance");
  if(native===null||reference===null||!finite(native)||!finite(reference))
    return {native,reference,absoluteDelta:null,relativeDelta:null,limit:null,status:"missing"};
  const absoluteDelta=Math.abs(native-reference),scale=Math.max(Math.abs(native),Math.abs(reference)),limit=tolerance.absolute+tolerance.relative*scale;
  return {native,reference,absoluteDelta,relativeDelta:scale===0?0:absoluteDelta/scale,limit,status:absoluteDelta<=limit?"agreement":"disagreement"};
}
function add(a:number|null,b:number|null) {return a===null||b===null||!finite(a+b)?null:a+b;}
function product(a:number|null,b:number) {return a===null||!finite(a*b)?null:a*b;}
export function compareMeshReference(report:ClosedMeshVolume,request:MeshReferenceRequest,receipt:unknown,tolerance=defaultMeshTolerance) {
  const reference=validateMeshReference(receipt,request);
  if(report.rows.length!==request.samples.length||report.rows.some((r,i)=>!sameSample(r,request.samples[i])))
    throw Error("Native report sampling plan changed");
  let nativeTotal:number|null=0,referenceTotal:number|null=0;
  const rows=report.rows.map((r,i)=>{
    const ext=reference.rows[i], contribution=product(ext.area,ext.width);
    nativeTotal=add(nativeTotal,r.contribution);referenceTotal=add(referenceTotal,contribution);
    return {...request.samples[i],area:meshComparisonCell(r.area,ext.area,tolerance),perimeter:meshComparisonCell(r.perimeter,ext.perimeter,tolerance),
      contribution:meshComparisonCell(r.contribution,contribution,tolerance),cumulative:meshComparisonCell(nativeTotal,referenceTotal,tolerance)};
  });
  const signedVolume=meshComparisonCell(report.shell.volume,reference.signedVolume,tolerance),sliceVolume=meshComparisonCell(report.volume,referenceTotal,tolerance);
  const cells=[signedVolume,sliceVolume,...rows.flatMap(r=>[r.area,r.perimeter,r.contribution,r.cumulative])];
  const counts={agreement:0,disagreement:0,missing:0};cells.forEach(c=>counts[c.status]++);
  return {reference,tolerance,signedVolume,sliceVolume,rows,counts};
}
export type MeshReferenceComparison=ReturnType<typeof compareMeshReference>;
