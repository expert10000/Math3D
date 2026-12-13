import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {utimesSync} from "node:fs";
import {mkdtemp,open,readFile,writeFile,mkdir,rm,utimes} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {VolumeStreamStore}=require("../dist/main/volume/streamSource.js");
const root=await mkdtemp(path.join(os.tmpdir(),"math3d-volume-stream-")),checks=[];
const types={float32:[4,"setFloat32"],float64:[8,"setFloat64"],int32:[4,"setInt32"],uint32:[4,"setUint32"],int16:[2,"setInt16"],uint16:[2,"setUint16"],int8:[1,"setInt8"],uint8:[1,"setUint8"]};
const spatial={dimensions:[5,4,3],origin:[2,3,4],spacing:[.5,2,3],direction:[0,-1,0,1,0,0,0,0,1],components:3,
  centering:"cell",coordinateSystem:"lab",positionUnits:"mm",valueUnits:"K",missingValuePolicy:"sentinel",byteOrder:"little-endian"};
const request=(source,extra={})=>({sourceId:source.id,requestId:"test",origin:[1,1,1],size:[3,2,2],component:1,...extra});
const scanRequest=(source,extra={})=>({sourceId:source.id,requestId:"scan",component:1,thresholds:[0],...extra});
const run=async(name,fn)=>{try{const details=await fn();checks.push({name,passed:true,...details});console.log(`PASS ${name}`);}catch(error){checks.push({name,passed:false,error:String(error)});console.error(`FAIL ${name}: ${error.stack}`);}};
async function fixture(name,scalarType="float64",byteOrder="little-endian",format="raw") {
  const [width,setter]=types[scalarType],sentinel=scalarType.startsWith("u")?255:-99;
  const metadata={...spatial,scalarType,byteOrder,missingValueSentinel:sentinel};
  const bytes=new Uint8Array(60*3*width),view=new DataView(bytes.buffer),values=[];
  for(let i=0;i<60;i++)for(let c=0;c<3;c++) {
    const value=i===26&&c===1?sentinel:scalarType==="uint32"?16777217+i+c:scalarType==="int32"?-16777217+i+c:scalarType.startsWith("float")?i*2+c+.125:scalarType.startsWith("u")?i*2+c:-i+c;
    view[setter]((i*3+c)*width,value,byteOrder==="little-endian");values.push(value);
  }
  const primary=path.join(root,`${name}.${format}`),sidecar=path.join(root,`${name}.json`);
  if(format==="npy") {
    const dtype=`${width===1?"|":byteOrder==="little-endian"?"<":">"}${scalarType.startsWith("float")?"f":scalarType.startsWith("uint")?"u":"i"}${width}`;
    let header=`{'descr': '${dtype}', 'fortran_order': False, 'shape': (3, 4, 5, 3), }`;
    header+=" ".repeat((16-((10+header.length+1)%16))%16)+"\n";
    const prefix=Buffer.from([0x93,78,85,77,80,89,1,0,header.length&255,header.length>>8]);await writeFile(primary,Buffer.concat([prefix,Buffer.from(header),bytes]));
  } else await writeFile(primary,bytes);
  await writeFile(sidecar,JSON.stringify(metadata));return {primary,sidecar,values,metadata,width};
}
function denseIsoCounts(samples, dimensions, level, sentinel) {
  const [nx,ny,nz]=dimensions, plane=nx*ny, counts=[0,0,0];
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++) {
    const index=x+nx*y+plane*z, value=samples[index];
    if(!Number.isFinite(value)||value===sentinel)continue;
    for (const [axis, exists, shift] of [[0,x+1<nx,1],[1,y+1<ny,nx],[2,z+1<nz,plane]]) {
      if(!exists)continue;
      const next=samples[index+shift];
      if(Number.isFinite(next)&&next!==sentinel&&Math.min(value,next)<level&&level<Math.max(value,next))counts[axis]++;
    }
  }
  return counts;
}

function denseThresholdRegionFaces(samples, dimensions, level, sentinel) {
  const [nx,ny,nz]=dimensions, strides=[1,nx,nx*ny];
  const faces={known:[0,0,0],missing:[0,0,0],exterior:[0,0,0]};
  const missing=value=>!Number.isFinite(value)||value===sentinel;
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++) {
    const index=x+nx*(y+ny*z), value=samples[index];
    if(missing(value)||value<=level)continue;
    const coordinates=[x,y,z];
    for(let axis=0;axis<3;axis++)for(const step of [-1,1]) {
      const position=coordinates[axis]+step;
      if(position<0||position>=dimensions[axis])faces.exterior[axis]++;
      else {
        const neighbor=samples[index+step*strides[axis]];
        if(missing(neighbor))faces.missing[axis]++;
        else if(neighbor<=level)faces.known[axis]++;
      }
    }
  }
  return faces;
}

async function verifyFixtureScan(store, source, file) {
  const values = file.values.filter((value,index) => index%3 === 1 && value !== file.metadata.missingValueSentinel);
  const thresholds = [file.values[16], Math.min(...values) - 1, Math.max(...values) + 1];
  const result = await store.scan(1, scanRequest(source, {thresholds}));
  assert.equal(result.versionToken, source.versionToken);
  assert.deepEqual([result.finiteCount,result.missingCount,result.minimum,result.maximum],
    [values.length,60-values.length,Math.min(...values),Math.max(...values)]);
  assert.deepEqual(result.counts, thresholds.map(threshold => ({
    threshold,
    belowCount: values.filter(value => value < threshold).length,
    equalCount: values.filter(value => value === threshold).length,
    aboveCount: values.filter(value => value > threshold).length,
  })));
  assert.equal(result.bytesRead, 60*3*file.width);
  assert(!Object.values(result).some(ArrayBuffer.isView));

  const located = await store.scan(1, scanRequest(source, {thresholds,locateMatches:true}));
  const [nx, ny] = file.metadata.dimensions;
  assert.deepEqual(located.counts, result.counts.map(row => {
    const hits = [];
    for (let index = 0; index < 60; index++) {
      const sample = file.values[index * 3 + 1];
      if (sample !== file.metadata.missingValueSentinel && sample > row.threshold)
        hits.push([index % nx, Math.floor(index / nx) % ny, Math.floor(index / (nx * ny))]);
    }
    return {...row,aboveBounds:hits.length ? {
      min: [0,1,2].map(axis=>Math.min(...hits.map(hit=>hit[axis]))),
      max: [0,1,2].map(axis=>Math.max(...hits.map(hit=>hit[axis]))),
      first: hits[0],
    } : null};
  }));
  assert.equal(located.bytesRead, result.bytesRead);
  assert.equal(located.maxReadBytes, result.maxReadBytes);
  assert(!Object.values(located).some(ArrayBuffer.isView));
  const rank = await store.scan(1, scanRequest(source, { thresholds:[thresholds[0]], locateMatches:true, rankTiles:true,countIsoEdges:true }));
  assert.deepEqual(rank.counts,[located.counts[0]]);
  const { aboveCount } = result.counts[0];
  assert.deepEqual(rank.tileRanking,{
    matchingTileCount:aboveCount ? 1 : 0, counterBytes:4,
    tiles:aboveCount ? [{origin:[0,0,0],size:file.metadata.dimensions,aboveCount}] : [],
  });
  const reference=denseIsoCounts(file.values.filter((_,index)=>index%3===1),file.metadata.dimensions,thresholds[0],file.metadata.missingValueSentinel);
  assert.deepEqual(rank.isoCrossings.axisCounts,reference);
  assert.equal(rank.isoCrossings.crossingEdgeCount,reference.reduce((a,b)=>a+b,0));
  assert.equal(rank.bytesRead,result.bytesRead+rank.isoCrossings.neighborBytesRead);
  assert(rank.bytesRead<=3*result.bytesRead);
}

async function scanFixture() {
  const primary = path.join(root,"whole.raw"), sidecar = path.join(root,"whole.json");
  const dimensions = [257,128,128], count = dimensions.reduce((a,b)=>a*b,1), base = 2**40;
  const chunkTuples = 65536, tupleBytes = 16, chunk = Buffer.alloc(chunkTuples*tupleBytes);
  const file = await open(primary,"w");
  try {
    for(let i=0;i<chunkTuples;i++){
      chunk.writeDoubleBE(2*base, i*tupleBytes);
      chunk.writeDoubleBE([base-.5,base,base+.75,-99][i%4], i*tupleBytes+8);
    }
    for (let offset=0;offset<count;offset+=chunkTuples) {
      await file.writeFile(chunk.subarray(0,Math.min(chunkTuples,count-offset)*tupleBytes));
    }
    const value=Buffer.alloc(8);
    value.writeDoubleBE(Number.POSITIVE_INFINITY);
    await file.write(value,0,8,chunkTuples*tupleBytes+8);
    value.writeDoubleBE(base+99.5);
    await file.write(value,0,8,count*tupleBytes-8);
  } finally { await file.close(); }
  await writeFile(sidecar,JSON.stringify({...spatial,dimensions,scalarType:"float64",components:2,byteOrder:"big-endian",missingValueSentinel:-99}));
  return {primary,sidecar,count,base,bytes:count*tupleBytes};
}

try {
  for(const type of Object.keys(types))for(const order of ["little-endian","big-endian"])await run(`${type} ${order} region/component/sentinel`,async()=>{
    const file=await fixture(`${type}-${order}`,type,order),store=new VolumeStreamStore();
    try {
      const source=await store.open(1,[file.primary,file.sidecar]),region=await store.read(1,request(source));
      let n=0;for(let z=1;z<3;z++)for(let y=1;y<3;y++)for(let x=1;x<4;x++) {
        const value=file.values[(x+5*(y+4*z))*3+1];if(value===file.metadata.missingValueSentinel)assert(Number.isNaN(region.values[n++]));else assert.equal(region.values[n++],value);
      }
      assert.equal(region.maxReadBytes,3*3*file.width);assert.equal(region.bytesRead,3*2*2*3*file.width);
      assert.deepEqual(source.metadata.origin,[2,3,4]);assert(!JSON.stringify(source).includes(root));
      await verifyFixtureScan(store, source, file);
    } finally {await store.closeOwner(1);}
  });
  await run("NPY bounded header, offset and endian decoding",async()=>{
    const file=await fixture("npy","float64","big-endian","npy"),store=new VolumeStreamStore();
    try{const source=await store.open(1,[file.primary]);assert.equal(source.format,"npy");assert(Number.isNaN((await store.read(1,request(source))).values[0]));}finally{await store.closeOwner(1);}
  });
  for(const type of Object.keys(types))for(const order of ["little-endian","big-endian"])await run(`NPY ${type} ${order}`,async()=>{
    const file=await fixture(`npy-${type}-${order}`,type,order,"npy"),store=new VolumeStreamStore();
    try {const source=await store.open(1,[file.primary]),region=await store.read(1,request(source));assert(Number.isNaN(region.values[0]));
      assert.equal(region.values[1],file.values[(2+5*(1+4))*3+1]);assert.equal(region.maxReadBytes,3*3*file.width);
      await verifyFixtureScan(store, source, file);
    } finally {await store.closeOwner(1);}
  });
  await run("owner isolation, bounds and atomic failed replacement",async()=>{
    const file=await fixture("guards"),store=new VolumeStreamStore();
    try {
      const source=await store.open(1,[file.primary]);
      await assert.rejects(store.read(2,request(source)),/another window/);
      for(const extra of [{component:3},{component:.5},{origin:[-1,0,0]},{size:[129,1,1]},{origin:[4,0,0],size:[2,1,1]}])await assert.rejects(store.read(1,request(source,extra)),/region/);
      await assert.rejects(store.open(1,[path.join(root,"missing.raw")]));assert.equal((await store.read(1,request(source))).values.length,12);
      await store.close(1,source.id);await assert.rejects(store.read(1,request(source)),/closed/);
    } finally {await store.closeOwner(1);}
  });
  await run("reopening retains generation identity but replaces the window capability",async()=>{
    const file=await fixture("reopen"),store=new VolumeStreamStore();
    try {const first=await store.open(1,[file.primary]),second=await store.open(1,[file.primary]);assert.notEqual(first.id,second.id);assert.equal(first.versionToken,second.versionToken);
      await assert.rejects(store.read(1,request(first)),/closed/);assert.equal((await store.read(1,request(second))).values.length,12);
    } finally {await store.closeOwner(1);}
  });
  await run("unsupported NPY order/dtype and oversized headers rejected before payload allocation",async()=>{
    const file=await fixture("bad-npy","float64","little-endian","npy"),original=await readFile(file.primary),store=new VolumeStreamStore();
    try {
      for(const [from,to] of [["False","True "],["<f8","<i8"],["<f8","|f8"]]) {
        const changed=Buffer.from(original);const at=changed.indexOf(from);assert(at>=0);changed.write(to,at,"ascii");await writeFile(file.primary,changed);
        await assert.rejects(store.open(1,[file.primary]),/NPY|C-order/);
      }
      const oversized=Buffer.from([0x93,78,85,77,80,89,2,0,0,0,0,0]);oversized.writeUInt32LE(128*1024,8);await writeFile(file.primary,oversized);
      await assert.rejects(store.open(1,[file.primary]),/64 KiB/);
    } finally {await store.closeOwner(1);}
  });
  await run("cancellation, concurrent-read refusal and retry",async()=>{
    const file=await fixture("cancel"),store=new VolumeStreamStore();
    try {
      const source=await store.open(1,[file.primary]),pending=store.read(1,request(source));
      await assert.rejects(store.read(1,request(source,{requestId:"duplicate"})),/already running/);
      store.cancel(1,source.id,"test");await assert.rejects(pending,/cancelled/);
      assert.equal((await store.read(1,request(source,{requestId:"retry"}))).values.length,12);
    } finally {await store.closeOwner(1);}
  });
  await run("source and metadata edits withhold subsequent regions",async()=>{
    for(const which of ["primary","sidecar"]) {
      const file=await fixture(`changed-${which}`),store=new VolumeStreamStore();
      try {const source=await store.open(1,[file.primary]);await utimes(file[which],new Date(),new Date(Date.now()+2000));await assert.rejects(store.read(1,request(source)),/changed/);}finally{await store.closeOwner(1);}
    }
  });
  const whole = await scanFixture();
  await run("threshold region distinguishes known and missing faces across a read and tile seam", async () => {
    const dimensions=[192,128,4], count=192*128*4, tupleBytes=16;
    const firstHit=65_535, secondHit=65_536, neighbor=firstHit+192;
    const bytes=Buffer.alloc(count*tupleBytes);
    for(let i=0;i<count;i++) bytes.writeDoubleBE(500,i*tupleBytes);
    for(const i of [firstHit,secondHit]) bytes.writeDoubleBE(5,i*tupleBytes+8);
    bytes.writeDoubleBE(1,neighbor*tupleBytes+8);
    const primary=path.join(root,"threshold-region.raw"), sidecar=path.join(root,"threshold-region.json");
    const store=new VolumeStreamStore();
    await writeFile(sidecar,JSON.stringify({...spatial,dimensions,components:2,scalarType:"float64",byteOrder:"big-endian",
      origin:[10,20,30],spacing:[-1,2,3],direction:[2,1,0,0,1,0,0,0,1],missingValueSentinel:99}));
    try {
      for (const [value,known,missing] of [[1,[2,4,4],[0,0,0]],[99,[2,3,4],[0,1,0]],[NaN,[2,3,4],[0,1,0]]]) {
        bytes.writeDoubleBE(value,neighbor*tupleBytes+8);
        await writeFile(primary,bytes);
        const source=await store.open(1,[primary,sidecar]);
        const result=await store.scan(1,scanRequest(source,{thresholds:[1],rankTiles:true,countIsoEdges:true,measureThresholdRegion:true}));
        assert.equal(result.counts[0].aboveCount,2);
        assert.equal(result.counts[0].equalCount, value === 1 ? 1 : 0);
        assert.equal(result.missingCount, value === 1 ? 0 : 1);
        assert.deepEqual(result.tileRanking.tiles.map(tile=>tile.aboveCount),[1,1]);
        assert.deepEqual(result.thresholdRegion.faceCounts,{known,missing,exterior:[0,0,0]});
        assert.deepEqual(result.isoCrossings.axisCounts,[2,3,4]);
        const neighborBytesRead=(2*count-192-192*128)*tupleBytes;
        assert.equal(result.bytesRead,bytes.length+neighborBytesRead);
        assert.equal(result.thresholdRegion.neighborBytesRead,neighborBytesRead);
        assert.equal(result.thresholdRegion.scratchBytes,2*1024*1024);
        assert.equal(result.maxReadBytes,1024*1024);
        assert(result.bytesRead<=3*bytes.length);
        assert(!Object.values(result).some(ArrayBuffer.isView));
        await store.close(1,source.id);
      }
    } finally { await store.closeOwner(1); }
  });
  await run("cell-centered NPY measures file-exterior faces including singleton axes", async () => {
    const primary=path.join(root,"threshold-edge.npy"), sidecar=path.join(root,"threshold-edge.json"), store=new VolumeStreamStore();
    let header="{'descr': '<f8', 'fortran_order': False, 'shape': (1, 1, 2), }";
    header+=" ".repeat((16-((10+header.length+1)%16))%16)+"\n";
    const prefix=Buffer.from([0x93,78,85,77,80,89,1,0,header.length&255,header.length>>8]);
    const payload=Buffer.alloc(16);
    payload.writeDoubleLE(5,0);
    payload.writeDoubleLE(1,8);
    await writeFile(primary,Buffer.concat([prefix,Buffer.from(header),payload]));
    const scan={component:0,thresholds:[1],measureThresholdRegion:true};
    try {
      const points=await store.open(1,[primary]);
      await assert.rejects(store.scan(1,scanRequest(points,scan)),/cell-centered/);
      await writeFile(sidecar,JSON.stringify({dimensions:[2,1,1],scalarType:"float64",centering:"cell"}));
      const cells=await store.open(1,[primary,sidecar]);
      const result=await store.scan(1,scanRequest(cells,scan));
      assert.equal(result.counts[0].aboveCount,1);
      assert.equal(result.bytesRead,payload.length);
      assert.deepEqual(result.thresholdRegion,{
        faceCounts:{known:[1,0,0],missing:[0,0,0],exterior:[1,2,2]},
        neighborBytesRead:0,scratchBytes:payload.length,
      });
    } finally { await store.closeOwner(1); }
  });
  await run("Float64 iso counts and threshold faces match dense reference across partial chunks", async () => {
    const dimensions=[257,129,5], count=dimensions.reduce((a,b)=>a*b,1);
    const values=[-1e-200,3e-200,0,99,NaN,-Infinity,2,-3];
    const samples=Float64Array.from({length:count},(_,i)=>values[(i*7+Math.floor(i/17))%values.length]);
    samples[65_535]=-1e-200;samples[65_536]=3e-200;
    const bytes=Buffer.alloc(count*16);
    for(let i=0;i<count;i++) {
      bytes.writeDoubleBE(500,16*i);
      bytes.writeDoubleBE(samples[i],16*i+8);
    }
    const primary=path.join(root,"iso.raw"), sidecar=path.join(root,"iso.json"), store=new VolumeStreamStore();
    await writeFile(primary,bytes);
    await writeFile(sidecar,JSON.stringify({...spatial,dimensions,scalarType:"float64",components:2,
      byteOrder:"big-endian",missingValueSentinel:99}));
    try {
      const source=await store.open(1,[primary,sidecar]);
      const result=await store.scan(1,scanRequest(source,{thresholds:[0],countIsoEdges:true,measureThresholdRegion:true}));
      const expected=denseIsoCounts(samples,dimensions,0,99);
      assert(expected.every(value=>value>0));
      assert.deepEqual(result.isoCrossings.axisCounts,expected);
      assert.equal(result.isoCrossings.crossingEdgeCount,expected.reduce((a,b)=>a+b,0));
      const faces=denseThresholdRegionFaces(samples,dimensions,0,99);
      assert(Object.values(faces).every(group=>group.every(count=>count>0)));
      assert.deepEqual(result.thresholdRegion.faceCounts,faces);
      assert.equal(result.bytesRead,bytes.length+result.isoCrossings.neighborBytesRead);
      assert(result.bytesRead<=3*bytes.length);
      assert.equal(result.maxReadBytes,1024*1024);
      assert.equal(result.isoCrossings.scratchBytes,2*1024*1024);
      assert(!Object.values(result).some(ArrayBuffer.isView));
    } finally { await store.closeOwner(1); }
  });
  await run("ranked scan enforces the counter cap and returns only stable leaders", async () => {
    const store = new VolumeStreamStore(), primary=path.join(root,"tile-cap.raw"), sidecar=path.join(root,"tile-cap.json");
    const edge=64, limit=65_536;
    try {
      for (const nx of [edge*limit+1,edge*limit]) {
        await writeFile(primary,Buffer.alloc(nx));
        await writeFile(sidecar,JSON.stringify({dimensions:[nx,1,1],components:1,scalarType:"uint8"}));
        const source = await store.open(1,[primary,sidecar]);
        const options = {component:0,thresholds:[-1],rankTiles:true};
        if (nx > edge*limit) {
          await assert.rejects(store.scan(1,scanRequest(source,options)),/ranking supports up to/);
          const ordinary = await store.scan(1,scanRequest(source,{...options,rankTiles:false}));
          assert.equal(ordinary.counts[0].aboveCount,nx);
          assert.equal(ordinary.tileRanking,undefined);
        } else {
          const result = await store.scan(1,scanRequest(source,options));
          assert.equal(result.bytesRead,nx);
          assert.equal(result.maxReadBytes,1024*1024);
          assert.equal(result.counts[0].aboveCount,nx);
          assert.deepEqual(result.tileRanking,{
            matchingTileCount:limit,counterBytes:256*1024,
            tiles:Array.from({length:8},(_,i)=>({origin:[i*edge,0,0],size:[edge,1,1],aboveCount:edge})),
          });
        }
        await store.closeOwner(1);
      }
    } finally { await store.closeOwner(1); }
  });
  await run("localized scan reaches the final tuple across aligned payload chunks", async () => {
    const store = new VolumeStreamStore();
    try {
      const source = await store.open(1,[whole.primary,whole.sidecar]);
      const thresholds = [whole.base+99.5,whole.base+10];
      const result = await store.scan(1,scanRequest(source,{thresholds,locateMatches:true}));
      const last = [256,127,127];
      assert.deepEqual(result.counts.map(row=>[row.aboveCount,row.aboveBounds]),
        [[0,null],[1,{min:last,max:last,first:last}]]);
      assert.equal(result.bytesRead,whole.bytes);
      assert.equal(result.maxReadBytes,1024*1024);
      assert(!Object.values(result).some(ArrayBuffer.isView));
    } finally { await store.closeOwner(1); }
  });
  await run("64 MiB batch matches three single scans with one payload pass", async () => {
    const store = new VolumeStreamStore();
    try {
      const source = await store.open(1,[whole.primary]), progress=[];
      const thresholds = [whole.base + .75, whole.base - .5, whole.base];
      const started = performance.now();
      const result = await store.scan(1,scanRequest(source,{thresholds}),value=>progress.push(value));
      const batchDurationMs = performance.now() - started;
      const group = whole.count/4;
      assert.equal(result.bytesRead,whole.bytes);
      assert.equal(result.maxReadBytes,1024*1024);
      assert.equal(result.versionToken,source.versionToken);
      assert.deepEqual([result.finiteCount,result.missingCount],[3*group,group]);
      assert.deepEqual([result.minimum,result.maximum],[whole.base-.5,whole.base+99.5]);
      assert.deepEqual(result.counts, [
        {threshold: thresholds[0], belowCount: 2*group-1, equalCount: group, aboveCount: 1},
        {threshold: thresholds[1], belowCount: 0, equalCount: group-1, aboveCount: 2*group+1},
        {threshold: thresholds[2], belowCount: group-1, equalCount: group, aboveCount: group+1},
      ]);
      const singleStarted = performance.now();
      let singleBytes = 0;
      for (const [index, threshold] of thresholds.entries()) {
        const single = await store.scan(1,scanRequest(source,{thresholds:[threshold]}));
        assert.deepEqual(single.counts, [result.counts[index]]);
        singleBytes += single.bytesRead;
      }
      const singlesDurationMs = performance.now() - singleStarted;
      assert.equal(singleBytes, 3 * result.bytesRead);
      assert(progress.length>0);
      assert(progress.every((value,index)=>value.bytesRead>0 && value.bytesRead<whole.bytes &&
        value.payloadBytes===whole.bytes && value.requestId==="scan" && value.sourceId===source.id &&
        (index===0 || value.bytesRead>progress[index-1].bytesRead)));
      assert(!Object.values(result).some(ArrayBuffer.isView));
      return {payloadBytes:result.bytesRead,singleBytes,maxReadBytes:result.maxReadBytes,voxelBytesReturned:0,
        batchDurationMs,singlesDurationMs,finiteCount:result.finiteCount,missingCount:result.missingCount};
    } finally { await store.closeOwner(1); }
  });
  await run("scan guards, active cancellation, retry and close",async()=>{
    const store=new VolumeStreamStore();
    try {
      const source=await store.open(1,[whole.primary]);
      await assert.rejects(store.scan(2,scanRequest(source)),/another window/);
      assert.equal(source.maxScanThresholds, 16);
      for(const thresholds of [[],[NaN],[Infinity],["0"],[0,-0],new Array(1),Array.from({length:source.maxScanThresholds+1},(_,i)=>i)]) {
        await assert.rejects(store.scan(1,scanRequest(source,{thresholds})),/distinct finite thresholds/);
      }
      await assert.rejects(store.scan(1,scanRequest(source,{component:3})),/source component/);
      await assert.rejects(store.scan(1,scanRequest(source,{locateMatches:"true"})),/location option/);
      await assert.rejects(store.scan(1,scanRequest(source,{thresholds:[0,1],rankTiles:true})),/requires one threshold/);
      await assert.rejects(store.scan(1,scanRequest(source,{thresholds:[0,1],countIsoEdges:true})),/require one threshold/);
      await assert.rejects(store.scan(1,scanRequest(source,{thresholds:[0,1],measureThresholdRegion:true})),/require one threshold/);
      let cancelledAt=0;
      const pending=store.scan(1,scanRequest(source,{thresholds:[0],measureThresholdRegion:true}),progress=>{
        cancelledAt=progress.bytesRead;store.cancel(1,source.id,progress.requestId);
      });
      await assert.rejects(store.read(1,request(source)),/already running/);
      await assert.rejects(store.scan(1,scanRequest(source,{requestId:"duplicate"})),/already running/);
      await assert.rejects(pending,{name:"AbortError"});
      assert(cancelledAt>0&&cancelledAt<whole.bytes);
      assert.equal((await store.read(1,request(source))).values.length,12);
      let closing;
      await assert.rejects(store.scan(1,scanRequest(source),()=>{closing=store.close(1,source.id);}),{name:"AbortError"});
      await closing;
      await assert.rejects(store.scan(1,scanRequest(source)),/closed/);
    } finally {await store.closeOwner(1);}
  });
  await run("mid-scan source or metadata changes withhold the result", async () => {
    const store=new VolumeStreamStore();
    try {
      for(const which of ["primary","sidecar"]){
        const source=await store.open(1,[whole.primary]);
        let modified=false;
        await assert.rejects(store.scan(1,scanRequest(source,{thresholds:[0],locateMatches:true,rankTiles:true,countIsoEdges:true,
          measureThresholdRegion:true}),()=>{
          if(modified)return;
          modified=true;
          utimesSync(whole[which],new Date(),new Date(Date.now()+2000));
        }), /changed/);
        assert(modified);
      }
    } finally {await store.closeOwner(1);}
  });
  await run("an entirely missing component has no finite range", async () => {
    const file = await fixture("missing-scan"), store = new VolumeStreamStore();
    const bytes = Buffer.alloc(60 * 3 * 8);
    for (let i = 0; i < 60; i++) bytes.writeDoubleLE(i % 2 ? NaN : -99, (i * 3 + 1) * 8);
    await writeFile(file.primary, bytes);
    try {
      const source = await store.open(1, [file.primary]);
      const thresholds = Array.from({length:16},(_,i)=>16-i);
      const { finiteCount, missingCount, minimum, maximum, counts } = await store.scan(1, scanRequest(source,{thresholds,locateMatches:true}));
      assert.deepEqual([finiteCount, missingCount, minimum, maximum], [0, 60, null, null]);
      assert.deepEqual(counts, thresholds.map(threshold => ({threshold,belowCount:0,equalCount:0,aboveCount:0,aboveBounds:null})));
    } finally { await store.closeOwner(1); }
  });
  await run("invalid/truncated layouts and oversized metadata refused",async()=>{
    const file=await fixture("invalid"),store=new VolumeStreamStore();
    try {
      await writeFile(file.sidecar,JSON.stringify({...file.metadata,dimensions:[1.5,4,3]}));await assert.rejects(store.open(1,[file.primary]),/Invalid/);
      await writeFile(file.sidecar,JSON.stringify({...file.metadata,dimensions:[500,4,3]}));await assert.rejects(store.open(1,[file.primary]),/size/);
      await writeFile(file.sidecar,Buffer.alloc(1024*1024+1,32));await assert.rejects(store.open(1,[file.primary]),/metadata limit/);
    } finally {await store.closeOwner(1);}
  });
  await run("8 GiB sparse RAW seeks beyond 32-bit offsets with an 8-byte read",async()=>{
    const primary=path.join(root,"sparse.raw"),sidecar=path.join(root,"sparse.json");await writeFile(primary,new Uint8Array());
    if(process.platform==="win32") {
      try{execFileSync("fsutil.exe",["sparse","setflag",primary],{windowsHide:true,stdio:"pipe"});}
      catch{return {skipped:true,reason:"Sparse-file marking unavailable; large fixture was not allocated."};}
    }
    const file=await open(primary,"r+"),size=1024**3*8;
    try{await file.truncate(size);const bytes=Buffer.alloc(8);bytes.writeDoubleLE(42.125);await file.write(bytes,0,8,size-8);}finally{await file.close();}
    await writeFile(sidecar,JSON.stringify({...spatial,dimensions:[1024,1024,1024],scalarType:"float64",components:1,missingValuePolicy:"none"}));
    const store=new VolumeStreamStore(),baseline=process.memoryUsage().rss;
    try {
      const source=await store.open(1,[primary]),region=await store.read(1,request(source,{origin:[1023,1023,1023],size:[1,1,1],component:0}));
      assert.equal(source.byteLength,8*1024**3);assert.equal(region.values[0],42.125);assert.equal(region.bytesRead,8);assert.equal(region.maxReadBytes,8);
      const rssIncreaseBytes=Math.max(0,process.memoryUsage().rss-baseline);assert(rssIncreaseBytes<128*1024*1024);
      return {sourceBytes:source.byteLength,bytesRead:region.bytesRead,maxReadBytes:region.maxReadBytes,outputBytes:region.values.byteLength,rssIncreaseBytes};
    } finally {await store.closeOwner(1);}
  });
} finally {
  const resolved=path.resolve(root);
  if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith("math3d-volume-stream-"))throw new Error("Unsafe streaming fixture cleanup path.");
  await rm(resolved,{recursive:true,force:true});
}
const report={createdAt:new Date().toISOString(),node:process.version,platform:process.platform,checks,passed:checks.every(check=>check.passed),peakProcessRssBytes:process.resourceUsage().maxRSS*1024};
await mkdir("output/volume-streaming",{recursive:true});await writeFile("output/volume-streaming/provider-check.json",JSON.stringify(report,null,2)+"\n");
if(!report.passed)process.exitCode=1;
