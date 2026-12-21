import { closedMeshVolume, meshInput, type ClosedMeshVolume, type MeshInput } from "../../../packages/core/src/closedMesh";
import { sha256Checksum } from "../../../packages/core/src/documentIdentity";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
import { profileMetrics, type ProfileMetric } from "./profileMetrics";
export const maxClosedArchiveBytes = 2500000;
const method = "math3d.closed-mesh-volume/1";
export type ClosedMeshView = { mesh:MeshInput; report:ClosedMeshVolume; index:number; metric:ProfileMetric };
// Fixed little-endian numeric bytes: two counts, Float64 coordinates, Uint32 indices.
export function closedMeshBytes(mesh:SliceMesh) {
  const {positions:p,indices:f}=meshInput(mesh), bytes=new Uint8Array(8+8*p.length+4*f.length), view=new DataView(bytes.buffer);
  view.setUint32(0,p.length,true); view.setUint32(4,f.length,true);
  p.forEach((v,i)=>view.setFloat64(8+8*i,v,true));
  f.forEach((v,i)=>view.setUint32(8+8*p.length+4*i,v,true));
  return bytes;
}
export function readClosedMeshBytes(bytes:Uint8Array) {
  if(bytes.length<8 || bytes.length>360008) throw Error("Invalid mesh byte length");
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), p=v.getUint32(0,true), f=v.getUint32(4,true);
  if(p>30000 || f>30000 || bytes.length!==8+8*p+4*f) throw Error("Invalid mesh byte counts");
  return meshInput({positions:Array.from({length:p},(_,i)=>v.getFloat64(8+8*i,true)),indices:Array.from({length:f},(_,i)=>v.getUint32(8+8*p+4*i,true))});
}
function base64(bytes:Uint8Array) {
  let raw="";
  for(let i=0;i<bytes.length;i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw);
}
export function saveClosedMesh(v:ClosedMeshView) {
  const bytes=closedMeshBytes(v.mesh);
  return JSON.stringify({method,mesh:{encoding:"f64-u32-le/1",bytes:base64(bytes),checksum:sha256Checksum(bytes)},report:v.report,index:v.index,metric:v.metric});
}
export function replayClosedMesh(raw:string,locked?:SliceMesh):ClosedMeshView {
  if(typeof raw!=="string"||raw.length>maxClosedArchiveBytes) throw Error("Oversized mesh archive");
  const v=JSON.parse(raw);
  if(v?.method!==method||v.mesh?.encoding!=="f64-u32-le/1"||typeof v.mesh.bytes!=="string"||v.mesh.bytes.length>480012)
    throw Error("Unsupported mesh archive");
  const bytes=Uint8Array.from(atob(v.mesh.bytes),c=>c.charCodeAt(0));
  const checksum=sha256Checksum(bytes);
  if(checksum!==v.mesh.checksum) throw Error("Mesh bytes failed checksum");
  if(locked && sha256Checksum(closedMeshBytes(locked))!==checksum) throw Error("Archive does not describe the live mesh");
  const mesh=readClosedMeshBytes(bytes), {normal,slabs}=v.report??{};
  if(!Array.isArray(normal)||normal.length!==3||!normal.every(Number.isFinite)||![16,32,64].includes(slabs)||
    !Number.isSafeInteger(v.index)||v.index<0||typeof v.metric!=="string"||!Object.hasOwn(profileMetrics,v.metric))
    throw Error("Invalid mesh archive recipe or selection");
  const report=closedMeshVolume(mesh,normal as SectionVector,slabs);
  if(v.index>=Math.max(1,report.rows.length)||JSON.stringify(report)!==JSON.stringify(v.report))
    throw Error("Saved mesh measurements differ from replay");
  return {mesh,report,index:v.index,metric:v.metric};
}
export function parseClosedMesh(raw:string) {
  if(raw.length>maxClosedArchiveBytes) throw Error("Oversized mesh input");
  const v=JSON.parse(raw);
  if(!Array.isArray(v?.positions)||!Array.isArray(v?.indices)) throw Error("Supply flat positions and indices arrays");
  return meshInput(v);
}
