import { createHash, randomUUID } from "node:crypto";
import type { BigIntStats } from "node:fs";
import { open, stat, type FileHandle } from "node:fs/promises";
import { endianness } from "node:os";
import path from "node:path";
import { VOLUME_STREAM_REGION_EDGE, VOLUME_STREAM_SCALAR_BYTES, type VolumeStreamMetadata, type VolumeStreamRequest,
  type VolumeStreamRegion, type VolumeStreamSource, type VolumeStreamScalar } from "../../shared/volumeStreaming";

const MAX_HEADER = 64 * 1024, MAX_SIDECAR = 1024 * 1024;
const identity = [1,0,0,0,1,0,0,0,1];
type ActiveRead = { requestId:string; cancelled:boolean; done:Promise<void> };
type Source = { descriptor:VolumeStreamSource; file:FileHandle; path:string; stamp:string; sidecar:{path:string;stamp:string}|null; offset:number; active:ActiveRead|null; closing:boolean };
const stamp = (value:BigIntStats) => `${value.dev}:${value.ino}:${value.size}:${value.mtimeNs}:${value.ctimeNs}`;
const cancelled = () => Object.assign(new Error("Volume region load cancelled."),{name:"AbortError"});

async function exact(file:FileHandle, buffer:Buffer, position:number):Promise<number> {
  let offset=0;
  while(offset<buffer.length) {
    const result=await file.read(buffer,offset,buffer.length-offset,position+offset);
    if(!result.bytesRead)throw new Error("Volume source was truncated during reading.");
    offset+=result.bytesRead;
  }
  return offset;
}
async function smallJson(filePath:string):Promise<{value:Record<string,unknown>;stamp:string}> {
  const file=await open(filePath,"r");
  try {
    const before=await file.stat({bigint:true});
    if(before.size<2n || before.size>BigInt(MAX_SIDECAR))throw new Error("Volume JSON sidecar exceeds its 1 MiB metadata limit.");
    const bytes=Buffer.alloc(Number(before.size));await exact(file,bytes,0);
    if(stamp(before)!==stamp(await file.stat({bigint:true})))throw new Error("Volume metadata changed while opening.");
    const value:unknown=JSON.parse(bytes.toString("utf8"));
    if(!value || typeof value!=="object" || Array.isArray(value))throw new Error("Volume metadata must be an object.");
    return {value:value as Record<string,unknown>,stamp:stamp(before)};
  } finally {await file.close();}
}
function metadata(input:Record<string,unknown>):VolumeStreamMetadata {
  for(const [key,allowed] of Object.entries({centering:["point","cell"],byteOrder:["little-endian","big-endian"],missingValuePolicy:["none","nan","sentinel"]}))
    if(input[key]!=null&&!allowed.includes(String(input[key])))throw new Error(`Invalid Volume ${key}.`);
  const tuple=(key:string,count:number,fallback?:number[])=>{
    const value=input[key]??fallback;
    if(!Array.isArray(value)||value.length!==count||!value.every(v=>typeof v==="number"&&Number.isFinite(v)))throw new Error(`Invalid Volume ${key}.`);
    return [...value];
  };
  const scalarType=String(input.scalarType??"float32") as VolumeStreamScalar;
  if(!Object.prototype.hasOwnProperty.call(VOLUME_STREAM_SCALAR_BYTES,scalarType))throw new Error("Unsupported streamed Volume scalar type.");
  const result:VolumeStreamMetadata={dimensions:tuple("dimensions",3) as [number,number,number],spacing:tuple("spacing",3,[1,1,1]) as [number,number,number],
    origin:tuple("origin",3,[0,0,0]) as [number,number,number],direction:tuple("direction",9,identity) as VolumeStreamMetadata["direction"],
    scalarType,components:Number(input.components??1),centering:input.centering==="cell"?"cell":"point",
    byteOrder:input.byteOrder==="big-endian"?"big-endian":"little-endian",missingValuePolicy:input.missingValuePolicy==="sentinel"?"sentinel":input.missingValuePolicy==="nan"?"nan":"none",
    missingValueSentinel:typeof input.missingValueSentinel==="number"?input.missingValueSentinel:null,
    coordinateSystem:String(input.coordinateSystem??"world-cartesian"),positionUnits:String(input.positionUnits??"unit"),valueUnits:String(input.valueUnits??"unitless")};
  const d=result.direction,det=d[0]*(d[4]*d[8]-d[5]*d[7])-d[1]*(d[3]*d[8]-d[5]*d[6])+d[2]*(d[3]*d[7]-d[4]*d[6]);
  if(!result.dimensions.every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(result.components)||result.components<1||result.components>64||
      !result.spacing.every(n=>n!==0)||!Number.isFinite(det)||Math.abs(det)<1e-12||
      result.missingValuePolicy==="sentinel"&&!Number.isFinite(result.missingValueSentinel))throw new Error("Invalid streamed Volume layout, transform or missing-value policy.");
  return result;
}
async function npyHeader(file:FileHandle) {
  const prefix=Buffer.alloc(12);await exact(file,prefix,0);
  if(!prefix.subarray(0,6).equals(Buffer.from([0x93,78,85,77,80,89]))||![1,2].includes(prefix[6]))throw new Error("Unsupported NPY header.");
  const offset=prefix[6]===1?10:12, length=prefix[6]===1?prefix.readUInt16LE(8):prefix.readUInt32LE(8);
  if(length<1||length>MAX_HEADER)throw new Error("NPY header exceeds its 64 KiB metadata limit.");
  const bytes=Buffer.alloc(length);await exact(file,bytes,offset);const text=bytes.toString("ascii");
  const descr=text.match(/['"]descr['"]\s*:\s*['"]([^'"]+)['"]/u)?.[1];
  if(!/['"]fortran_order['"]\s*:\s*False/u.test(text))throw new Error("Only C-order uncompressed NPY volumes can be streamed.");
  const shape=text.match(/['"]shape['"]\s*:\s*\(([^)]*)\)/u)?.[1]?.split(",").map(v=>v.trim()).filter(Boolean).map(Number);
  const types:Record<string,VolumeStreamScalar>={f4:"float32",f8:"float64",i4:"int32",u4:"uint32",i2:"int16",u2:"uint16",i1:"int8",u1:"uint8"};
  if(!descr||!/^([<>|=])([fiu][1248])$/u.test(descr)||!types[descr.slice(1)]||descr[0]==="|"&&!descr.endsWith("1")||!shape||![3,4].includes(shape.length)||!shape.every(n=>Number.isSafeInteger(n)&&n>0))throw new Error("Unsupported NPY dtype or shape; use (z,y,x[,components]).");
  return {offset:offset+length,core:{dimensions:[shape[2],shape[1],shape[0]],components:shape[3]??1,scalarType:types[descr.slice(1)],
    byteOrder:descr[0]===">"?"big-endian":descr[0]==="="&&endianness()==="BE"?"big-endian":"little-endian"}};
}

/** Native-dialog capabilities; renderer requests contain opaque IDs, never paths. */
export class VolumeStreamStore {
  private readonly sources=new Map<number,Source>();
  private readonly opening=new Set<number>();
  async open(owner:number,files:string[]):Promise<VolumeStreamSource> {
    if(this.opening.has(owner))throw new Error("A Volume source is already opening in this window.");
    const primary=files.find(file=>[".raw",".npy"].includes(path.extname(file).toLowerCase()));
    if(!primary)throw new Error("Streamed reading supports RAW + JSON and uncompressed C-order NPY.");
    this.opening.add(owner);
    let file:FileHandle|undefined,retained=false;
    try {
      file=await open(primary,"r");
      const before=await file.stat({bigint:true});if(!before.isFile())throw new Error("Expected a regular Volume file.");
      const format=path.extname(primary).toLowerCase()===".raw"?"raw":"npy";
      const stem=primary.slice(0,-path.extname(primary).length);
      const supplied=files.find(candidate=>[`${stem}.json`,`${primary}.json`].some(expected=>path.resolve(expected).toLowerCase()===path.resolve(candidate).toLowerCase()));
      let sidecar:Record<string,unknown>|null=null;
      let sidecarIdentity:{path:string;stamp:string}|null=null;
      const readSidecar=async(candidate:string)=>{const result=await smallJson(candidate);sidecarIdentity={path:candidate,stamp:result.stamp};return result.value;};
      if(supplied)sidecar=await readSidecar(supplied);
      else for(const candidate of [`${stem}.json`,`${primary}.json`]) {
        try {sidecar=await readSidecar(candidate);break;} catch(error) {if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;}
      }
      if(format==="raw"&&!sidecar)throw new Error("RAW streaming requires an explicit JSON metadata sidecar.");
      const header=format==="npy"?await npyHeader(file):null;
      if(header&&sidecar)for(const key of ["dimensions","components","scalarType","byteOrder"] as const)
        if(!(key==="byteOrder"&&VOLUME_STREAM_SCALAR_BYTES[header.core.scalarType]===1)&&
            sidecar[key]!=null&&JSON.stringify(sidecar[key])!==JSON.stringify(header.core[key]))throw new Error(`NPY sidecar ${key} conflicts with its header.`);
      const spatial=metadata({...sidecar,...header?.core});
      const offset=header?.offset??0,expected=spatial.dimensions.reduce((p,n)=>p*n,1)*spatial.components*VOLUME_STREAM_SCALAR_BYTES[spatial.scalarType];
      if(!Number.isSafeInteger(expected)||!Number.isSafeInteger(offset+expected)||before.size!==BigInt(offset+expected))throw new Error("Volume payload size does not match its declared layout.");
      if(stamp(before)!==stamp(await file.stat({bigint:true}))||stamp(before)!==stamp(await stat(primary,{bigint:true})))throw new Error("Volume source changed while opening.");
      // Stable file-generation identity, not a cryptographic receipt of payload contents.
      const versionToken=createHash("sha256").update(JSON.stringify([path.basename(primary),format,stamp(before),spatial])).digest("hex");
      const descriptor:VolumeStreamSource={id:randomUUID(),fileName:path.basename(primary),format,byteLength:Number(before.size),metadata:spatial,versionToken};
      await this.closeOwner(owner);
      this.sources.set(owner,{descriptor,file,path:primary,stamp:stamp(before),sidecar:sidecarIdentity,offset,active:null,closing:false});retained=true;
      return structuredClone(descriptor);
    } finally {this.opening.delete(owner);if(!retained)await file?.close();}
  }
  private source(owner:number,id:string) {
    const source=this.sources.get(owner);
    if(!source||source.descriptor.id!==id||source.closing)throw new Error("Volume file session is closed or belongs to another window.");
    return source;
  }
  cancel(owner:number,sourceId:string,requestId:string) {
    const source=this.source(owner,sourceId);if(source.active?.requestId===requestId)source.active.cancelled=true;
  }
  async close(owner:number,id:string) {const source=this.source(owner,id);await this.release(owner,source);}
  async closeOwner(owner:number) {const source=this.sources.get(owner);if(source)await this.release(owner,source);}
  private async release(owner:number,source:Source) {
    source.closing=true;if(source.active)source.active.cancelled=true;
    await source.active?.done;
    if(this.sources.get(owner)===source)this.sources.delete(owner);
    await source.file.close();
  }
  async read(owner:number,request:VolumeStreamRequest):Promise<VolumeStreamRegion> {
    const source=this.source(owner,request.sourceId),m=source.descriptor.metadata;
    if(source.active)throw new Error("A Volume region read is already running in this window.");
    if(!request.requestId||request.requestId.length>128||!Number.isSafeInteger(request.component)||request.component<0||request.component>=m.components||
        !Array.isArray(request.origin)||!Array.isArray(request.size)||request.origin.length!==3||request.size.length!==3||
        !request.size.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=VOLUME_STREAM_REGION_EDGE&&Number.isSafeInteger(request.origin[i])&&request.origin[i]>=0&&request.origin[i]+n<=m.dimensions[i]))
      throw new Error("Volume region must fit the source and be at most 128 samples per axis.");
    let done!:()=>void;const active:ActiveRead={requestId:request.requestId,cancelled:false,done:new Promise<void>(resolve=>{done=resolve;})};source.active=active;
    const checkpoint=()=>{if(active.cancelled||source.closing)throw cancelled();};
    try {
      checkpoint();await this.verify(source);checkpoint();
      const [sx,sy,sz]=request.size,[ox,oy,oz]=request.origin,[nx,ny]=m.dimensions,bpe=VOLUME_STREAM_SCALAR_BYTES[m.scalarType];
      const values=["float64","uint32","int32"].includes(m.scalarType)?new Float64Array(sx*sy*sz):new Float32Array(sx*sy*sz);
      const row=Buffer.alloc(sx*m.components*bpe),view=new DataView(row.buffer,row.byteOffset,row.byteLength),little=m.byteOrder==="little-endian";
      let bytesRead=0,index=0;
      const sample=(p:number)=>m.scalarType==="float64"?view.getFloat64(p,little):m.scalarType==="float32"?view.getFloat32(p,little):m.scalarType==="int32"?view.getInt32(p,little):
        m.scalarType==="uint32"?view.getUint32(p,little):m.scalarType==="int16"?view.getInt16(p,little):m.scalarType==="uint16"?view.getUint16(p,little):m.scalarType==="int8"?view.getInt8(p):view.getUint8(p);
      for(let z=0;z<sz;z++)for(let y=0;y<sy;y++) {
        checkpoint();const position=source.offset+((ox+nx*((oy+y)+ny*(oz+z)))*m.components*bpe);
        bytesRead+=await exact(source.file,row,position);checkpoint();
        for(let x=0;x<sx;x++){const value=sample((x*m.components+request.component)*bpe);values[index++]=m.missingValuePolicy==="sentinel"&&value===m.missingValueSentinel?NaN:value;}
      }
      await this.verify(source);checkpoint();
      return {...request,origin:[...request.origin],size:[...request.size],values,bytesRead,maxReadBytes:row.byteLength,sourceBytes:source.descriptor.byteLength};
    } finally {source.active=null;done();}
  }
  private async verify(source:Source) {
    if(stamp(await source.file.stat({bigint:true}))!==source.stamp||stamp(await stat(source.path,{bigint:true}))!==source.stamp)throw new Error("Volume source changed or was replaced. Reopen it before reading more regions.");
    if(source.sidecar&&stamp(await stat(source.sidecar.path,{bigint:true}))!==source.sidecar.stamp)throw new Error("Volume metadata changed. Reopen the source before reading more regions.");
  }
}
