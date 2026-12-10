import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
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
