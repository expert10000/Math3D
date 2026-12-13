import { createHash, randomUUID } from "node:crypto";
import type { BigIntStats } from "node:fs";
import { open, stat, type FileHandle } from "node:fs/promises";
import { endianness } from "node:os";
import path from "node:path";
import { VOLUME_STREAM_MAX_THRESHOLDS, VOLUME_STREAM_REGION_EDGE, VOLUME_STREAM_SCALAR_BYTES, type VolumeStreamMetadata, type VolumeStreamRequest,
  type VolumeStreamRegion, type VolumeStreamSource, type VolumeStreamScalar, type VolumeStreamOperation, type VolumeStreamTriple,
  type VolumeStreamScan, type VolumeStreamScanProgress, type VolumeStreamScanRequest, type VolumeStreamThresholdRegion,
  type VolumeStreamTileRanking } from "../../shared/volumeStreaming";

const MAX_HEADER = 64 * 1024, MAX_SIDECAR = 1024 * 1024;
const MAX_SCAN_CHUNK_BYTES = 1024 * 1024;
const RANK_TILE_EDGE = 64, MAX_RANK_TILES = 65_536, MAX_RANK_RESULTS = 8;
const identity = [1,0,0,0,1,0,0,0,1];
type ActiveRead = { requestId:string; cancelled:boolean; done:Promise<void> };
type Source = { descriptor:VolumeStreamSource; file:FileHandle; path:string; stamp:string; sidecar:{path:string;stamp:string}|null; offset:number; active:ActiveRead|null; closing:boolean };
type MatchBucket = { min: VolumeStreamTriple; max: VolumeStreamTriple; first: number };
const tileAxisCount = (length: number) => Math.ceil(length / RANK_TILE_EDGE);
const stamp = (value:BigIntStats) => `${value.dev}:${value.ino}:${value.size}:${value.mtimeNs}:${value.ctimeNs}`;
const missingSide = -2;
const oppositeSides = (a: number, b: number) => (a === 1 && b === -1) || (a === -1 && b === 1);
const isoSide = (value: number, level: number, sentinel: number | null) =>
  !Number.isFinite(value) || value === sentinel ? missingSide : value < level ? -1 : value > level ? 1 : 0;

function rankMatches(counters: Uint32Array, dimensions: VolumeStreamTriple): VolumeStreamTileRanking {
  const [tileNx, tileNy] = dimensions.map(tileAxisCount);
  const leaders: { index: number; aboveCount: number }[] = [];
  let matchingTileCount = 0;
  for (let index = 0; index < counters.length; index++) {
    const aboveCount = counters[index];
    if (!aboveCount) continue;
    matchingTileCount++;
    // Visit tiles in file order and keep that order for equal counts.
    const before = leaders.findIndex(tile => tile.aboveCount < aboveCount);
    if (before >= 0) leaders.splice(before, 0, { index, aboveCount });
    else if (leaders.length < MAX_RANK_RESULTS) leaders.push({ index, aboveCount });
    if (leaders.length > MAX_RANK_RESULTS) leaders.pop();
  }
  const tiles = leaders.map(({ index, aboveCount }) => {
    const origin: VolumeStreamTriple = [
      index % tileNx * RANK_TILE_EDGE,
      Math.floor(index / tileNx) % tileNy * RANK_TILE_EDGE,
      Math.floor(index / (tileNx * tileNy)) * RANK_TILE_EDGE,
    ];
    const size = origin.map((start, axis) => Math.min(RANK_TILE_EDGE, dimensions[axis] - start)) as VolumeStreamTriple;
    return { origin, size, aboveCount };
  });
  return { matchingTileCount, counterBytes: counters.byteLength, tiles };
}

function scalarReader(buffer: Buffer, metadata: VolumeStreamMetadata): (offset: number) => number {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const little = metadata.byteOrder === "little-endian";
  switch (metadata.scalarType) {
    case "float64": return offset => view.getFloat64(offset, little);
    case "float32": return offset => view.getFloat32(offset, little);
    case "int32": return offset => view.getInt32(offset, little);
    case "uint32": return offset => view.getUint32(offset, little);
    case "int16": return offset => view.getInt16(offset, little);
    case "uint16": return offset => view.getUint16(offset, little);
    case "int8": return offset => view.getInt8(offset);
    case "uint8": return offset => view.getUint8(offset);
  }
}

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
      const descriptor:VolumeStreamSource={id:randomUUID(),fileName:path.basename(primary),format,byteLength:Number(before.size),metadata:spatial,versionToken,
        maxScanThresholds:VOLUME_STREAM_MAX_THRESHOLDS,
        tileRanking:{edge:RANK_TILE_EDGE, tileCount:spatial.dimensions.map(tileAxisCount).reduce((a,b)=>a*b,1),
          maxTiles:MAX_RANK_TILES, maxResults:MAX_RANK_RESULTS}};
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
  private validOperation(request: VolumeStreamOperation, metadata: VolumeStreamMetadata): boolean {
    return typeof request.requestId === "string" && request.requestId.length > 0 && request.requestId.length <= 128 &&
      Number.isSafeInteger(request.component) && request.component >= 0 && request.component < metadata.components;
  }
  private async runRead<T>(source: Source, requestId: string, operation: string, read: (checkpoint: () => void) => Promise<T>): Promise<T> {
    if (source.active) throw new Error("A Volume file operation is already running in this window.");
    let done!: () => void;
    const active: ActiveRead = { requestId, cancelled: false, done: new Promise<void>(resolve => { done = resolve; }) };
    source.active = active;
    const checkpoint = () => {
      if (active.cancelled || source.closing) throw Object.assign(new Error(`${operation} cancelled.`), { name: "AbortError" });
    };
    try {
      await this.verify(source);
      checkpoint();
      const result = await read(checkpoint);
      checkpoint();
      await this.verify(source);
      checkpoint();
      return result;
    } finally {
      source.active = null;
      done();
    }
  }

  async read(owner:number,request:VolumeStreamRequest):Promise<VolumeStreamRegion> {
    const source=this.source(owner,request.sourceId),m=source.descriptor.metadata;
    if(!this.validOperation(request, m) || !Array.isArray(request.origin)||!Array.isArray(request.size)||request.origin.length!==3||request.size.length!==3||
        !request.size.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=VOLUME_STREAM_REGION_EDGE&&Number.isSafeInteger(request.origin[i])&&request.origin[i]>=0&&request.origin[i]+n<=m.dimensions[i]))
      throw new Error("Volume region must fit the source and be at most 128 samples per axis.");
    return this.runRead(source, request.requestId, "Volume region load", async checkpoint => {
      const [sx,sy,sz]=request.size,[ox,oy,oz]=request.origin,[nx,ny]=m.dimensions,bpe=VOLUME_STREAM_SCALAR_BYTES[m.scalarType];
      const values=["float64","uint32","int32"].includes(m.scalarType)?new Float64Array(sx*sy*sz):new Float32Array(sx*sy*sz);
      const row=Buffer.alloc(sx*m.components*bpe),sample=scalarReader(row,m);
      let bytesRead=0,index=0;
      for(let z=0;z<sz;z++)for(let y=0;y<sy;y++) {
        checkpoint();const position=source.offset+((ox+nx*((oy+y)+ny*(oz+z)))*m.components*bpe);
        bytesRead+=await exact(source.file,row,position);checkpoint();
        for(let x=0;x<sx;x++){const value=sample((x*m.components+request.component)*bpe);values[index++]=m.missingValuePolicy==="sentinel"&&value===m.missingValueSentinel?NaN:value;}
      }
      return {...request,origin:[...request.origin],size:[...request.size],values,bytesRead,maxReadBytes:row.byteLength,sourceBytes:source.descriptor.byteLength};
    });
  }

  async scan(owner: number, request: VolumeStreamScanRequest, onProgress?: (progress: VolumeStreamScanProgress) => void): Promise<VolumeStreamScan> {
    const { sourceId, requestId, component, thresholds, locateMatches, rankTiles, countIsoEdges, measureThresholdRegion } = request;
    const source = this.source(owner, sourceId);
    const { metadata, versionToken, byteLength, maxScanThresholds, tileRanking } = source.descriptor;
    if (!this.validOperation(request, metadata)) throw new Error("Invalid Volume scan request or source component.");
    if (locateMatches !== undefined && typeof locateMatches !== "boolean") throw new Error("Invalid Volume match location option.");
    if (rankTiles !== undefined && typeof rankTiles !== "boolean") throw new Error("Invalid Volume tile ranking option.");
    if (countIsoEdges !== undefined && typeof countIsoEdges !== "boolean") throw new Error("Invalid Volume iso crossing option.");
    if (measureThresholdRegion !== undefined && typeof measureThresholdRegion !== "boolean")
      throw new Error("Invalid Volume threshold region option.");
    if (!Array.isArray(thresholds) || thresholds.length < 1 || thresholds.length > maxScanThresholds ||
        !Array.from(thresholds).every(Number.isFinite) || new Set(thresholds).size !== thresholds.length)
      throw new Error(`Whole-file Volume scan requires 1–${maxScanThresholds} distinct finite thresholds.`);
    if (rankTiles && thresholds.length !== 1) throw new Error("Volume tile ranking requires one threshold.");
    if (countIsoEdges && thresholds.length !== 1) throw new Error("Volume iso crossings require one threshold.");
    if (measureThresholdRegion && (thresholds.length !== 1 || metadata.centering !== "cell"))
      throw new Error("Whole-file threshold regions require one threshold on a cell-centered Volume.");
    if (rankTiles && tileRanking.tileCount > tileRanking.maxTiles)
      throw new Error(`Volume tile ranking supports up to ${tileRanking.maxTiles.toLocaleString()} tiles.`);
    const ordered = thresholds.map((threshold, index) => ({ threshold, index })).sort((a, b) => a.threshold - b.threshold);
    const levels = ordered.map(({ threshold }) => threshold);
    return this.runRead(source, requestId, "Whole-file Volume scan", async checkpoint => {
      const scalarBytes = VOLUME_STREAM_SCALAR_BYTES[metadata.scalarType];
      const tupleBytes = metadata.components * scalarBytes, componentOffset = component * scalarBytes;
      const payloadBytes = byteLength - source.offset;
      const maxReadBytes = Math.min(payloadBytes, Math.floor(MAX_SCAN_CHUNK_BYTES / tupleBytes) * tupleBytes);
      const buffer = Buffer.alloc(maxReadBytes), sample = scalarReader(buffer, metadata);
      const sentinel = metadata.missingValuePolicy === "sentinel" ? metadata.missingValueSentinel : null;
      let bytesRead = 0, lastProgress = -Infinity;
      let missingCount = 0, finiteCount = 0;
      // Use Number counters so a file can contain more than 2^32 samples.
      const between = new Float64Array(levels.length + 1), equal = new Float64Array(levels.length);
      const matchBuckets: (MatchBucket | undefined)[] | null = locateMatches ? new Array(levels.length) : null;
      const tileCounts = rankTiles ? new Uint32Array(tileRanking.tileCount) : null;
      const [nx, ny, nz] = metadata.dimensions, plane = nx * ny;
      const tileNx = tileAxisCount(nx), tileNy = tileAxisCount(ny);
      const neighbor = (countIsoEdges || measureThresholdRegion) && (ny > 1 || nz > 1) ? Buffer.alloc(maxReadBytes) : null;
      const axisCounts: VolumeStreamTriple = [0, 0, 0];
      const faceCounts: VolumeStreamThresholdRegion["faceCounts"] | null = measureThresholdRegion
        ? { known: [0, 0, 0], missing: [0, 0, 0], exterior: [0, 0, 0] } : null;
      const countInterface = (axis: 0 | 1 | 2, a: number, b: number) => {
        if (countIsoEdges && oppositeSides(a, b)) axisCounts[axis]++;
        if (faceCounts && ((a === 1) !== (b === 1))) {
          const adjacent = a === missingSide || b === missingSide ? faceCounts.missing : faceCounts.known;
          adjacent[axis]++;
        }
      };
      let neighborBytesRead = 0, previousSide = 0;
      const countShiftedEdges = neighbor && (() => {
        const readNeighbor = scalarReader(neighbor, metadata);
        const tupleCount = payloadBytes / tupleBytes;
        return async (firstTuple: number, chunkBytes: number, axis: 1 | 2, stride: number) => {
          const length = Math.min(chunkBytes / tupleBytes, tupleCount - firstTuple - stride);
          if (length <= 0) return;
          checkpoint();
          const shiftedBytes = length * tupleBytes;
          await exact(source.file, neighbor.subarray(0, shiftedBytes), source.offset + (firstTuple + stride) * tupleBytes);
          checkpoint();
          neighborBytesRead += shiftedBytes;
          for (let i = 0; i < length; i++) {
            if (axis === 1 && Math.floor((firstTuple + i) / nx) % ny === ny - 1) continue;
            const offset = i * tupleBytes + componentOffset;
            const side = isoSide(sample(offset), levels[0], sentinel);
            if (!faceCounts && side !== -1 && side !== 1) continue;
            countInterface(axis, side, isoSide(readNeighbor(offset), levels[0], sentinel));
          }
        };
      })();
      let minimum = Infinity, maximum = -Infinity;
      while (bytesRead < payloadBytes) {
        checkpoint();
        const chunkBytes = Math.min(maxReadBytes, payloadBytes - bytesRead);
        await exact(source.file, buffer.subarray(0, chunkBytes), source.offset + bytesRead);
        checkpoint();
        const firstTuple = bytesRead / tupleBytes;
        for (let offset = componentOffset; offset < chunkBytes; offset += tupleBytes) {
          const value = sample(offset);
          if (faceCounts || (countIsoEdges && nx > 1)) {
            const side = isoSide(value, levels[0], sentinel);
            const interfacePossible = faceCounts ? side !== previousSide : oppositeSides(side, previousSide);
            if (interfacePossible || (faceCounts && side === 1)) {
              const index = firstTuple + (offset - componentOffset) / tupleBytes;
              const x = index % nx;
              // Carry the previous X sample across chunks, but never across rows.
              if (x > 0 && interfacePossible) countInterface(0, previousSide, side);
              if (faceCounts && side === 1) {
                const y = Math.floor(index / nx) % ny, z = Math.floor(index / plane);
                faceCounts.exterior[0] += Number(x === 0) + Number(x === nx - 1);
                faceCounts.exterior[1] += Number(y === 0) + Number(y === ny - 1);
                faceCounts.exterior[2] += Number(z === 0) + Number(z === nz - 1);
              }
            }
            previousSide = side;
          }
          if (!Number.isFinite(value) || value === sentinel) {
            missingCount++;
            continue;
          }
          minimum = Math.min(minimum, value);
          maximum = Math.max(maximum, value);
          finiteCount++;
          // Each value adds to exactly one equality or interval bucket.
          let lo = 0, hi = levels.length;
          while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (levels[mid] < value) lo = mid + 1;
            else hi = mid;
          }
          if (levels[lo] === value) equal[lo]++;
          else between[lo]++;
          if (lo > 0 && (matchBuckets || tileCounts)) {
            const index = firstTuple + (offset - componentOffset) / tupleBytes;
            const x = index % nx, y = Math.floor(index / nx) % ny, z = Math.floor(index / plane);
            if (tileCounts) {
              const tile = Math.floor(x / RANK_TILE_EDGE) + tileNx *
                (Math.floor(y / RANK_TILE_EDGE) + tileNy * Math.floor(z / RANK_TILE_EDGE));
              tileCounts[tile]++;
            }
            if (matchBuckets) {
              // Record the sample once, at the highest threshold it strictly exceeds.
              const bucket = matchBuckets[lo - 1];
              if (bucket) {
                const { min, max } = bucket;
                min[0] = Math.min(min[0], x); max[0] = Math.max(max[0], x);
                min[1] = Math.min(min[1], y); max[1] = Math.max(max[1], y);
                min[2] = Math.min(min[2], z); max[2] = Math.max(max[2], z);
              } else {
                matchBuckets[lo - 1] = { min: [x, y, z], max: [x, y, z], first: index };
              }
            }
          }
        }
        if (countShiftedEdges) {
          if (ny > 1) await countShiftedEdges(firstTuple, chunkBytes, 1, nx);
          if (nz > 1) await countShiftedEdges(firstTuple, chunkBytes, 2, plane);
        }
        bytesRead += chunkBytes;
        if (onProgress && performance.now() - lastProgress >= 100 && bytesRead < payloadBytes) {
          lastProgress = performance.now();
          onProgress({ sourceId, requestId, bytesRead, payloadBytes });
        }
      }
      // Recover the strict counts and keep the order entered in the inspector.
      const counts: VolumeStreamScan["counts"] = [];
      let belowCount = 0;
      for (let i = 0; i < ordered.length; i++) {
        belowCount += between[i];
        const { threshold, index } = ordered[i];
        const equalCount = equal[i];
        counts[index] = { threshold, belowCount, equalCount, aboveCount: finiteCount - belowCount - equalCount };
        belowCount += equalCount;
      }
      if (matchBuckets) {
        const min: VolumeStreamTriple = [Infinity, Infinity, Infinity];
        const max: VolumeStreamTriple = [-Infinity, -Infinity, -Infinity];
        let first = Infinity;
        // Every match at a higher threshold also exceeds each lower threshold.
        for (let i = ordered.length - 1; i >= 0; i--) {
          const bucket = matchBuckets[i];
          if (bucket) {
            first = Math.min(first, bucket.first);
            for (let axis = 0; axis < 3; axis++) {
              min[axis] = Math.min(min[axis], bucket.min[axis]);
              max[axis] = Math.max(max[axis], bucket.max[axis]);
            }
          }
          counts[ordered[i].index].aboveBounds = first === Infinity ? null : {
            min: [...min], max: [...max],
            first: [first % nx, Math.floor(first / nx) % ny, Math.floor(first / plane)],
          };
        }
      }
      const crossingEdgeCount = axisCounts[0] + axisCounts[1] + axisCounts[2];
      if (!Number.isSafeInteger(crossingEdgeCount) || !Number.isSafeInteger(bytesRead + neighborBytesRead) ||
          (faceCounts && !Object.values(faceCounts).every(counts => counts.every(Number.isSafeInteger))))
        throw new Error("Volume scan exceeded the exact integer range.");
      const scratchBytes = buffer.byteLength + (neighbor?.byteLength ?? 0);
      return {
        sourceId, requestId, component, versionToken, finiteCount, missingCount,
        minimum: finiteCount ? minimum : null, maximum: finiteCount ? maximum : null,
        counts, bytesRead: bytesRead + neighborBytesRead, maxReadBytes,
        ...(tileCounts ? { tileRanking: rankMatches(tileCounts, metadata.dimensions) } : {}),
        ...(countIsoEdges ? { isoCrossings: {
          axisCounts, crossingEdgeCount, neighborBytesRead, scratchBytes,
        } } : {}),
        ...(faceCounts ? { thresholdRegion: { faceCounts, neighborBytesRead, scratchBytes } } : {}),
      };
    });
  }
  private async verify(source:Source) {
    if(stamp(await source.file.stat({bigint:true}))!==source.stamp||stamp(await stat(source.path,{bigint:true}))!==source.stamp)throw new Error("Volume source changed or was replaced. Reopen it before reading more regions.");
    if(source.sidecar&&stamp(await stat(source.sidecar.path,{bigint:true}))!==source.sidecar.stamp)throw new Error("Volume metadata changed. Reopen the source before reading more regions.");
  }
}
