import {spawn,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,rm,writeFile,rename} from "node:fs/promises";
import {createRequire} from "node:module";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const require = createRequire(path.join(root,"renderer/package.json"));
const {build} = require("esbuild");
const args = process.argv.slice(2);
let dimensions = [128,256], passes = 5, budgetOverrideMs = null, output = path.join(root,"output/volume-performance/latest.json");
for(let i=0;i<args.length;i++) {
  const option = args[i];
  if(option === "--dimension") dimensions = [Number(args[++i])];
  else if(option === "--samples") passes = Number(args[++i]);
  else if(option === "--budget-ms") budgetOverrideMs = Number(args[++i]);
  else if(option === "--output") { if(!args[i+1]) throw new Error("--output requires a path."); output=path.resolve(args[++i]); }
  else if(option === "--help") { console.log("Profile real 128³/256³ Volume statistics in isolated Node processes. Options: --dimension 128|256 --samples 3..20 --budget-ms <positive override> --output <report.json>"); process.exit(0); }
  else throw new Error(`Unknown Volume profile option: ${option}`);
}
if(!dimensions.every(n=>[128,256].includes(n)) || !Number.isInteger(passes) || passes<3 || passes>20 ||
  budgetOverrideMs != null && (!Number.isFinite(budgetOverrideMs) || budgetOverrideMs<=0))
  throw new Error("Use dimensions 128 or 256, 3..20 warm samples and a positive time budget.");
const git = (...command) => {
  const result=spawnSync("git",command,{cwd:root,encoding:"utf8",windowsHide:true});
  if(result.status!==0) throw new Error(result.stderr || "Git metadata unavailable.");
  return result.stdout.trim();
};
const sourceHashes = {};
for(const file of ["renderer/src/volume/analysis.ts","renderer/src/volume/regression.ts","scripts/volume-profile-child.ts","scripts/profile-volume-v1.mjs"])
  sourceHashes[file] = createHash("sha256").update(await readFile(path.join(root,file))).digest("hex");
const temporary = await mkdtemp(path.join(os.tmpdir(),"math3d-volume-profile-"));
const bundle = path.join(temporary,"profile-child.mjs");
const cases=[];
try {
  await build({entryPoints:[path.join(root,"scripts/volume-profile-child.ts")],bundle:true,platform:"node",format:"esm",outfile:bundle,
    nodePaths:[path.join(root,"renderer/node_modules")],logLevel:"silent"});
  for(const dimension of dimensions) {
    console.log(`[volume] Profiling actual ${dimension}³ statistics (${passes} warm samples)…`);
    const result = await new Promise((resolve,reject) => {
      const child=spawn(process.execPath,["--expose-gc","--max-old-space-size=512",bundle,String(dimension),String(passes),String(budgetOverrideMs ?? "")],
        {cwd:root,windowsHide:true,env:{...process.env,NODE_OPTIONS:""},stdio:["ignore","pipe","pipe"]});
      let stdout="",stderr="",timedOut=false;
      const timer=setTimeout(()=>{timedOut=true;child.kill();},180000);
      child.stdout.on("data",chunk=>{stdout+=chunk;}); child.stderr.on("data",chunk=>{stderr+=chunk;});
      child.once("error",error=>{clearTimeout(timer);reject(error);});
      child.once("close",(code,signal)=>{
        clearTimeout(timer);
        if(timedOut || code!==0) return resolve({fixture:`stress-${dimension}`,dimensions:[dimension,dimension,dimension],failed:true,
          error:timedOut ? "Profile child exceeded 180 seconds." : `Child exited ${code ?? signal}: ${stderr.slice(-4000)}`});
        try { resolve(JSON.parse(stdout)); } catch { reject(new Error(`Profile child returned invalid evidence: ${stdout.slice(0,200)}`)); }
      });
    });
    cases.push(result);
    console.log(result.failed ? `[volume] ${dimension}³ failed: ${result.error}` :
      `[volume] ${dimension}³ p95 ${result.profile.p95Ms.toFixed(1)} ms; measured process peak RSS ${(result.profile.peakWorkingSetBytes/1048576).toFixed(1)} MiB; ${result.profile.passed ? "PASS" : "FAIL"}`);
  }
  const report={schemaVersion:1,createdAt:new Date().toISOString(),git:{revision:git("rev-parse","HEAD"),dirty:!!git("status","--porcelain","--untracked-files=no"),sourceHashes},
    runtime:{node:process.version,v8:process.versions.v8,platform:process.platform,arch:process.arch,cpuModel:os.cpus()[0]?.model ?? "unknown",logicalCpuCount:os.cpus().length,totalMemoryBytes:os.totalmem()},
    method:{backend:"Node CPU; production computeVolumeStatistics",warmSamples:passes,budgetOverrideMs,heapLimitMiB:512,children:"one fresh child process per dimension, run sequentially",
      cold:"First statistics invocation after fixture creation; not disk/GPU cold cache",warm:"Subsequent invocations, GC before each timing",
      memory:"OS process lifetime maxRSS in KiB × 1024: includes runtime, fixture, temporary arrays and all passes; not incremental operation/GPU memory",systemLoad:"Other applications are not controlled"},
    cases,passed:cases.every(result=>!result.failed && result.profile.passed)};
  await mkdir(path.dirname(output),{recursive:true});
  const staged=path.join(path.dirname(output),`.${path.basename(output)}.${process.pid}.tmp`);
  await writeFile(staged,JSON.stringify(report,null,2)+"\n"); await rename(staged,output);
  console.log(`[volume] Evidence: ${output}`);
  if(!report.passed) process.exitCode=1;
} finally {
  const resolved=path.resolve(temporary);
  if(path.dirname(resolved)!==path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("math3d-volume-profile-"))
    throw new Error("Refusing to remove an unexpected profile temporary directory.");
  await rm(resolved,{recursive:true,force:true});
}
