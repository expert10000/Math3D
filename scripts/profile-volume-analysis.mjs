import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "renderer/package.json"));
const { build } = require("esbuild");
const args = process.argv.slice(2);
let dimension = 128, samples = 3, reference = null, compare = null, jitless = false;
let output = path.join(root, "output/volume-performance/full-analysis.json");
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--dimension") dimension = Number(args[++i]);
  else if (args[i] === "--samples") samples = Number(args[++i]);
  else if (args[i] === "--output" && args[i+1]) output = path.resolve(args[++i]);
  else if (args[i] === "--reference" && args[i+1]) reference = args[++i];
  else if (args[i] === "--compare" && args[i+1]) compare = path.resolve(args[++i]);
  else if (args[i] === "--jitless") jitless = true;
  else throw new Error("Use --dimension 32|64|128, --samples 1..10, --output <file.json>, --reference <commit hash>, --compare <baseline.json>, --jitless.");
}
assert([32,64,128].includes(dimension) && Number.isInteger(samples) && samples >= 1 && samples <= 10);
assert(reference == null || /^[0-9a-f]{7,40}$/.test(reference), "Use a commit hash for --reference.");
const analysisPath = "renderer/src/volume/analysis.ts";
const analysisSource = (reference == null ? await readFile(path.join(root,analysisPath),"utf8")
  : execFileSync("git",["show",`${reference}:${analysisPath}`],{cwd:root,encoding:"utf8",windowsHide:true})).replace(/\r\n/g,"\n");
const temporary = await mkdtemp(path.join(os.tmpdir(), "math3d-volume-analysis-profile-"));
try {
  const bundle = path.join(temporary, "profile.mjs");
  await build({ stdin: { resolveDir: root, loader: "ts", contents: `
    import assert from 'node:assert/strict';
    import {createHash} from 'node:crypto';
    import {runVolumeAnalysis} from './renderer/src/volume/analysis';
    import {adaptDenseGridVolume} from './renderer/src/volume/infrastructure';
    import {VolumeTypedArrayStore} from './renderer/src/volume/typedArrayStore';
    import {assertVolumeAnalysisMemory} from './renderer/src/volume/analysisWorker';
    const n=${dimension}, samples=${samples};
    // Same sampled sphere expression, including Float32 storage, in every run.
    const scalars=new Float32Array(n**3), step=2/(n-1);
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)
      scalars[x+n*(y+n*z)]=Math.hypot(-1+x*step,-1+y*step,-1+z*step)-.65;
    const grid={dims:[n,n,n] as [number,number,number],origin:[-1,-1,-1] as [number,number,number],spacing:[step,step,step] as [number,number,number],scalars};
    const volume=adaptDenseGridVolume({id:'full-analysis-profile',label:'Sphere',sourceLabel:'Sphere',dataset:{kind:'volume',grid},grid,tracker:new Map(),now:1});
    const input={volume,grid,threshold:.5,isoValue:.5,now:1};
    assertVolumeAnalysisMemory(input);
    const hash=(a:ArrayBufferView)=>createHash('sha256').update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
    const sourceHash=hash(scalars), observations=[];
    for(let pass=0;pass<samples;pass++){
      global.gc?.();
      const store=new VolumeTypedArrayStore(), phases:Record<string,number>={};
      const started=performance.now();let phase='preparation',phaseStart=started;
      const summary=runVolumeAnalysis({...input,store,onProgress:(_,next)=>{
        const now=performance.now();phases[phase]=now-phaseStart;phase=next;phaseStart=now;
      }});
      const ended=performance.now();phases[phase]=ended-phaseStart;
      assert.equal(summary.statistics.finiteCount,n**3);assert.equal(summary.statistics.missingCount,0);
      assert.equal(summary.region.components.length,1);assert.equal(summary.criticalPoints.length,0);
      assert.equal(hash(scalars),sourceHash);
      const fields=Object.fromEntries(Object.entries(summary.derivatives).filter(([,ref])=>typeof ref==='object'&&'handle' in ref).map(([name,ref])=>[name,hash(store.get(ref)!)]));
      fields.regionMask=hash(store.get(summary.region.mask)!);fields.regionLabels=hash(store.get(summary.region.labels)!);
      const {mask,labels,...region}=summary.region;
      observations.push({wallTimeMs:ended-started,phases,fieldHashes:fields,statistics:summary.statistics,iso:summary.iso,
        region,criticalPoints:summary.criticalPoints,
        validSamples:store.get(summary.derivatives.validMask)!.reduce((sum,value)=>sum+value,0),
        boundArrayBytes:store.summary().byteLength});
      store.clear();
    }
    process.stdout.write(JSON.stringify({dimensions:grid.dims,sourceHash,observations,peakProcessRssBytes:process.resourceUsage().maxRSS*1024}));
  ` },
    bundle:true,platform:"node",format:"esm",outfile:bundle,nodePaths:[path.join(root,"renderer/node_modules")],logLevel:"silent",
    plugins:[{name:"profile-analysis-source",setup(builder){
      builder.onLoad({filter:/[\\/]volume[\\/]analysis\.ts$/},()=>({contents:analysisSource,loader:"ts",resolveDir:path.join(root,"renderer/src/volume")}));
    }}] });
  const measurement = await new Promise((resolve,reject) => {
    const nodeArgs=["--expose-gc","--max-old-space-size=512"];
    if (jitless) nodeArgs.push("--jitless");
    const child=spawn(process.execPath,[...nodeArgs,bundle],{cwd:root,windowsHide:true,env:{...process.env,NODE_OPTIONS:""},stdio:["ignore","pipe","pipe"]});
    let stdout="",stderr="";
    const timer=setTimeout(()=>{child.kill();reject(new Error("Full analysis profile exceeded ten minutes."));},600000);
    child.stdout.on("data",data=>{stdout+=data;});child.stderr.on("data",data=>{stderr+=data;});
    child.once("error",error=>{clearTimeout(timer);reject(error);});
    child.once("close",code=>{clearTimeout(timer);if(code!==0)reject(new Error(stderr));else{try{resolve(JSON.parse(stdout));}catch(error){reject(error);}}});
  });
  const sourceHashes={[analysisPath]:createHash("sha256").update(analysisSource).digest("hex"),
    "scripts/profile-volume-analysis.mjs":createHash("sha256").update((await readFile(fileURLToPath(import.meta.url),"utf8")).replace(/\r\n/g,"\n")).digest("hex")};
  const report={createdAt:new Date().toISOString(),runtime:{node:process.version,v8:process.versions.v8,platform:process.platform,cpu:os.cpus()[0]?.model},
    method:{operation:"production runVolumeAnalysis",analysisReference:reference??"working tree",fixture:"sampled Float32 sphere; threshold and iso .5",samples,jitless,
      cold:"first call in a fresh child process",warm:"subsequent calls; GC before each call",memory:"lifetime process maxRSS; runtime, source, fields and scratch included; not incremental/GPU memory",systemLoad:"uncontrolled"},sourceHashes,...measurement};
  if (compare) {
    const baseline=JSON.parse(await readFile(compare,"utf8"));
    assert.deepEqual(report.dimensions,baseline.dimensions);assert.equal(report.sourceHash,baseline.sourceHash);
    assert(baseline.observations?.length>0,"Baseline must contain observations.");
    const keys=["fieldHashes","statistics","iso","region","criticalPoints","validSamples","boundArrayBytes"];
    for (const observation of [...baseline.observations,...report.observations])
      for (const key of keys) assert.deepEqual(observation[key],baseline.observations[0][key],`Numerical mismatch: ${key}`);
    const median=values=>{const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;};
    report.comparison={baselineFile:path.basename(compare),scientificOutputsIdentical:true,
      coldSpeedup:baseline.observations[0].wallTimeMs/report.observations[0].wallTimeMs,
      warmMedianSpeedup:baseline.observations.length>1&&report.observations.length>1
        ? median(baseline.observations.slice(1).map(o=>o.wallTimeMs))/median(report.observations.slice(1).map(o=>o.wallTimeMs)) : null};
  }
  await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({output,wallTimeMs:report.observations.map(o=>o.wallTimeMs),phases:report.observations.map(o=>o.phases),peakProcessRssBytes:report.peakProcessRssBytes,comparison:report.comparison},null,2));
} finally {
  assert.equal(path.dirname(temporary),os.tmpdir());assert(path.basename(temporary).startsWith("math3d-volume-analysis-profile-"));
  await rm(temporary,{recursive:true,force:true});
}
