import {encodeMeshBuffers,sha256Checksum} from "@math3d/core";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import {decodeComparisonMesh} from "./comparisonCheckpoint";

const STORE="repair-meshes";
export const MAX_REPAIR_ARCHIVE_BYTES=32*1024*1024;
export type RepairArchiveRef={version:1;checksum:string;byteLength:number};
export function readRepairArchiveRef(raw:unknown) {
  const ref=raw as RepairArchiveRef|null;
  if (!ref || ref.version!==1 || typeof ref.checksum!=="string" || !/^sha256:[a-f0-9]{64}$/.test(ref.checksum) ||
      !Number.isSafeInteger(ref.byteLength) || ref.byteLength<24 || ref.byteLength>MAX_REPAIR_ARCHIVE_BYTES)
    throw Error("Invalid repair archive reference.");
  return {version:1 as const,checksum:ref.checksum,byteLength:ref.byteLength};
}
const describe=(bytes:Uint8Array)=>readRepairArchiveRef({version:1,checksum:sha256Checksum(bytes),byteLength:bytes.length});
export function repairArchiveBytes(mesh:SurfaceMeshData) {
  const bytes=encodeMeshBuffers(mesh);
  if(bytes.length>MAX_REPAIR_ARCHIVE_BYTES)throw Error("Historical mesh exceeds the 32 MiB repair archive limit.");
  return bytes;
}
export function recoverRepairArchive(bytes:Uint8Array,fingerprint:string,face:number,expected?:RepairArchiveRef) {
  if(bytes.length>MAX_REPAIR_ARCHIVE_BYTES || bytes.length<24)throw Error("Invalid repair archive size.");
  if(expected && (expected.byteLength!==bytes.length || sha256Checksum(bytes)!==expected.checksum))
    throw Error("Repair archive checksum differs from the Project reference.");
  return decodeComparisonMesh(bytes,"Before repair",fingerprint,face);
}
const open=()=>new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open("math3d.repair-archive.v1",1);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error("Repair archive is blocked by another window."));
});
export async function storeRepairArchive(bytes:Uint8Array) {
  const ref=describe(bytes);
  const db=await open();
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(STORE,"readwrite");
      tx.objectStore(STORE).put(bytes,ref.checksum);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??Error("Repair archive write aborted."));
      tx.onerror=()=>reject(tx.error);
    });
    return ref;
  }finally{db.close();}
}
export async function loadRepairArchive(ref:RepairArchiveRef,fingerprint:string,face:number) {
  const db=await open();
  try{
    const bytes=await new Promise<Uint8Array|undefined>((resolve,reject)=>{
      const request=db.transaction(STORE).objectStore(STORE).get(ref.checksum);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    if(!bytes)throw Error("Import the Project’s portable repair archive to restore its historical mesh.");
    return recoverRepairArchive(bytes,fingerprint,face,ref);
  }finally{db.close();}
}
