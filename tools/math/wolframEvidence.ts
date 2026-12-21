import {rememberTrial,routeDecision,runExampleRoute} from "../../renderer/src/kernel/engineRoute";
import {compareReference,type ReferenceKind} from "../../renderer/src/kernel/wolframSpectral";
import {benchmarkWorker} from "./benchmarkWorker";
import {engineHealth} from "../../renderer/src/kernel/engineHealth";
import {engineBench} from "./engineBench";
import {pinJourney,openPinnedJourney} from "../../renderer/src/kernel/journeyPins";
import {parseJourney,runJourney} from "../../renderer/src/kernel/mathJourney";
import {local,defaults} from "../../renderer/src/kernel/mathRuntime";
import type {MathBridge} from "../../packages/core/src/mathExecution";
import {compareQuantum} from "../../renderer/src/kernel/wolframQuantum";
import {compareProfile,independentProfiles} from "../../renderer/src/kernel/wolframProfiles";
import {compareEvolution} from "../../renderer/src/kernel/wolframEvolution";
import {compareNativeNumerics} from "../../renderer/src/kernel/wolframNumerical";
import {compareFactorDomains} from "../../renderer/src/kernel/wolframFactorDomains";
import {sageFactorDomains} from "./sageFactorDomains";
import {verifyTorusChain} from "../../renderer/src/kernel/wolframTopology";
import {compareWolframSolids} from "../../renderer/src/kernel/wolframSolid";
import {geometryWire} from "./wolframGeometry";
import {verifyWolframField,fieldTransfers} from "../../renderer/src/kernel/wolframField";
import {exportTorusStudy,openTorusStudy} from "../../renderer/src/projects/torusStudyProject";
import {createTorusSource} from "../../renderer/src/journeys/scientificComputationTorus";
import {editTorusRadii,type WolframTorusRecord} from "../../renderer/src/journeys/runWolframTorus";
import {alignTorusRings} from "../../renderer/src/kernel/wolframTorusAlignment";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compareWolframValues } from "../../renderer/src/kernel/wolframComparison";
import { runWolframExactValues, findWolframScript, probeWolframKernel, runWolframQualification, runWolframTorus } from "../../src/main/wolfram/torusRunner";
import {qualifyPatches} from "./wolframPatches";
import {wolframDispatchHistory} from "../../src/main/wolfram/dispatch";
import { checkWolframIsolation } from "./wolframIsolation";
import { wolframEnvironment } from "../../src/main/wolfram/localProcess";
import { invokeWorker } from "../../src/main/ipc/mathWorker";
import {verifyMath} from "../../renderer/src/kernel/mathVerification";
import { normalizeOutput,parseOperation } from "../../renderer/src/kernel/mathProviders";
import { TORUS_SAMPLE_COUNT } from "../../packages/core/src/wolframTorusContract";
import type { Request } from "../../packages/core/src/mathExecution";

const references:ReferenceKind[]=[];
if(process.argv.includes("--spectral"))references.push("spectral");
if(process.argv.includes("--density"))references.push("density");
if(process.argv.includes("--channels"))references.push("channels");
if(process.argv.includes("--bell"))references.push("bell");
if(process.argv.includes("--gates"))references.push("gates");
if(process.argv.includes("--teleportation"))references.push("teleportation");
if(process.argv.includes("--surfaceplots"))references.push("surfaceplots");
if(process.argv.includes("--surfaceatlas"))references.push("surfaceatlas");
if(process.argv.includes("--graphplots"))references.push("graphplots");
if(process.argv.includes("--curveinvariants"))references.push("curveinvariants");
if(process.argv.includes("--graphcontrols"))references.push("graphcontrols");
if(process.argv.includes("--solids3d"))references.push("solids3d");
if(process.argv.includes("--transforms3d"))references.push("transforms3d");
if(process.argv.includes("--derivatives"))references.push("derivatives");
if(process.argv.includes("--polynomials"))references.push("polynomials");
if(process.argv.includes("--rationals"))references.push("rationals");
if(process.argv.includes("--reductions"))references.push("reductions");
if(process.argv.includes("--scenebounds"))references.push("scenebounds");
if(process.argv.includes("--graphidentity"))references.push("graphidentity");
if(process.argv.includes("--editreplay"))references.push("editreplay");
if(process.argv.includes("--journeyroots"))references.push("journeyroots");
if(process.argv.includes("--boxmetrics"))references.push("boxmetrics");
if(process.argv.includes("--programplots"))references.push("programplots");
if(process.argv.includes("--definitions"))references.push("definitions");
if(process.argv.includes("--sessionplots"))references.push("sessionplots");
const routing=process.argv.includes("--routing");
const engines=process.argv.includes("--engines");
const pinned=process.argv.includes("--pinned-journey");
const quantum=process.argv.includes("--quantum");
const profiles=process.argv.includes("--profiles");
const selectedProfiles=independentProfiles.filter(name=>profiles||process.argv.includes("--"+name));
const evolution=profiles||process.argv.includes("--evolution");
const numerics=process.argv.includes("--numerics");
const algebra=process.argv.includes("--algebra");
const topology=algebra||process.argv.includes("--topology");
const geometry=topology||process.argv.includes("--geometry");
const families=geometry||process.argv.includes("--families");
const study=families||process.argv.includes("--study");
const patches=study||process.argv.includes("--patches");
const extended=patches||process.argv.includes("--extended");
const scope=(algebra?"D-02–14":topology?"D-02–13":geometry?"D-02–12":families?"D-02–10":study?"D-02–08":patches?"D-02–06":extended?"D-02–04":"D-02")+(evolution?" + D-15":"")+(selectedProfiles.length?" + D-16 ["+selectedProfiles.join(", ")+"]":"")+(quantum?" + D-17":"")+(pinned?" + D-18":"")+(engines?" + D-19–20":"")+(references.includes("spectral")?" + D-21":"")+(references.includes("density")?" + D-22":"")+(routing?" + D-23–24":"")+
  (references.includes("channels")?" + D-26":"")+(references.includes("bell")?" + D-27":"")+
  (references.includes("gates")?" + D-28":"")+(references.includes("teleportation")?" + D-29":"")+
  (references.includes("surfaceplots")?" + D-30":"")+(references.includes("surfaceatlas")?" + D-31":"")+
  (references.includes("graphplots")?" + D-32":"")+(references.includes("graphcontrols")?" + D-33":"")+
  (references.includes("solids3d")?" + D-34":"")+(references.includes("transforms3d")?" + D-35":"")+
  (references.includes("derivatives")?" + D-36":"")+(references.includes("polynomials")?" + D-37":"")+
  (references.includes("rationals")?" + D-38":"")+
  (references.includes("reductions")?" + D-39":"")+
  (references.includes("definitions")?" + D-40":"")+
  (references.includes("sessionplots")?" + D-41":"")+
  (references.includes("boxmetrics")?" + D-42":"")+
  (references.includes("programplots")?" + D-43":"")+
  (references.includes("scenebounds")?" + D-44":"")+
  (references.includes("journeyroots")?" + D-45":"")+
  (references.includes("graphidentity")?" + D-46":"")+
  (references.includes("editreplay")?" + D-47":"");
const root = path.resolve(__dirname, "../..");
const runId = randomUUID();
const directory = path.join(root,"output","wolfram-d02",runId);
const owner = Object.assign(new EventEmitter(), {id: 0});
const controller = new AbortController();
const stop = () => { controller.abort(); owner.emit("destroyed"); };
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

async function qualify() {
  if(algebra&&!process.argv.includes("--allow-sage"))throw Error("D-14 also requires --allow-sage.");
  const script = findWolframScript();
  if (!script) {
    if (process.env.MATH3D_WOLFRAMSCRIPT?.trim())
      throw Error("MATH3D_WOLFRAMSCRIPT must point to an existing absolute executable path. Check the override or clear it to enable discovery.");
    throw Error("WolframScript unavailable. Set MATH3D_WOLFRAMSCRIPT to the full path of " +
      (process.platform === "win32" ? "wolframscript.exe in the Wolfram installation folder." : "wolframscript."));
  }
  if (process.env.MATH3D_ALLOW_WOLFRAM !== "1" && !process.argv.includes("--allow-wolfram"))
    throw Error("Local development execution requires --allow-wolfram.");
  const permission={provider:"wolfram",offline:false,openSource:false,verify:false,fallback:false};
  const commit = execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8",timeout:5000}).trim();
  const sha256 = (file:string) => createHash("sha256").update(readFileSync(file)).digest("hex");
  const scripts = Object.fromEntries([...references.map(k=>k+".wls"),...(quantum?["quantum.wls"]:[]),...selectedProfiles.map(name=>name+".wls"),...(evolution?["oscillator.wls","heat.wls"]:[]),...(numerics?["numerical-reference.wls"]:[]),...(algebra?["factor-domains.wls"]:[]),...(topology?["chain-matrices.wls"]:[]),...(geometry?["field-transfer.wls","solid-measures.wls"]:[]),"qualification.wls","torus-curvature.wls","math-execution.wls",...(extended?["exact-values.wls","isolation.wls"]:[]),...(patches?["surface-forms.wls"]:[])]
    .map(name => [name,sha256(path.join(root,"wolfram",name))]));
  const adapterVersion = execFileSync(script,["--version"],{encoding:"utf8",timeout:10000,
    windowsHide:true,maxBuffer:8192,stdio:["ignore","pipe","pipe"]}).trim();
  if (!/\d+\.\d+/.test(adapterVersion) || adapterVersion.length > 512) throw Error("Invalid WolframScript version.");
  const {local:[,kernel],fingerprint}=wolframEnvironment(script);
  console.log(adapterVersion);
  console.log(kernel ? "Using local kernel " + kernel : "Using WolframScript local kernel discovery");
  mkdirSync(directory,{recursive:true});
  const signal = controller.signal;
  const receipts: string[] = [];
  async function check<T>(name:string, run:()=>Promise<T>) {
    signal.throwIfAborted();
    const started = Date.now();
    console.log("RUN",name);
    const result = await run().catch(error => {
      const reason = error instanceof Error ? error.message : "Local execution failed";
      throw Error(`${name} after ${Date.now()-started} ms. ${reason}`);
    });
    signal.throwIfAborted();
    if(!script || wolframEnvironment(script).fingerprint!==fingerprint || findWolframScript()!==script)
      throw Error("Wolfram environment changed during qualification.");
    const receipt = {schemaVersion:1,fingerprint, runId, name, commit, scope:"local-development", script, adapterVersion,
      scripts, bundleSha256:sha256(__filename), startedAt:new Date(started).toISOString(), elapsedMs:Date.now()-started, result};
    writeFileSync(path.join(directory,name+".json"),JSON.stringify(receipt,null,2)+"\n",{flag:"wx"});
    receipts.push(name);
    console.log("PASS",name);
    return result;
  }
  await check("probe",async()=>{
    const probe = await probeWolframKernel(script,root,signal,true);
    if (!probe.available) throw Error(probe.message);
    return probe;
  });
  let version = "", numericVersion = "";
  await check("exact",async()=>{
    const smoke = await runWolframQualification(script,root,signal);
    version = smoke.kernelVersion;
    numericVersion = version.match(/\d+\.\d+(?:\.\d+){0,2}/)?.[0] ?? "";
    if (!numericVersion) throw Error("Kernel did not report a numeric version.");
    return smoke;
  });
  const records:WolframTorusRecord[]=[];
  for (const minor of [1,2]) await check("torus-3-"+minor,async()=>{
    const input = {major:3,minor,sampleCount:TORUS_SAMPLE_COUNT};
    const started=Date.now();
    const reply = await runWolframTorus(script,path.join(root,"wolfram","torus-curvature.wls"),input,signal,true);
    if (!reply.ok) throw Error(reply.message);
    if (numericVersion !== reply.result.version) throw Error("Torus kernel version mismatch.");
    records.unshift({schemaVersion:1,source:createTorusSource(input,minor).identity,result:reply.result,
      runId:randomUUID(),completedAt:new Date().toISOString(),durationMs:Date.now()-started});
    return study?records[0]:reply.result;
  });
  await check("portable",async()=>{
    const workerVersion = await invokeWorker(owner,root,false,"wolfram",randomUUID(),{method:"probe"},true,permission);
    if (typeof workerVersion !== "string" || numericVersion !== workerVersion)
      throw Error("Portable kernel version mismatch.");
    const request: Request = {domain:"real",method:"integrate",rows:[["0","0","1"]]};
    const raw = await invokeWorker(owner,root,false,"wolfram",randomUUID(),request,true,permission);
    const output = normalizeOutput(request,raw);
    if (JSON.stringify(output.value) !== '["0","0","0","1/3"]') throw Error("Portable integral mismatch.");
    return {workerVersion,request,output};
  });
  if(extended) {
    await check("exact-values",async()=>compareWolframValues(await runWolframExactValues(script,root,signal)));
    await check("isolation",()=>checkWolframIsolation(script,root,signal));
    await check("portable-recovery",async()=>{
      const request:Request={method:"differentiate",domain:"real",rows:[["1","-4","0","1"]]};
      const output=normalizeOutput(request,await invokeWorker(owner,root,false,"wolfram",randomUUID(),request,true,permission));
      if(JSON.stringify(output.value)!=='["-4","0","3"]')throw Error("Portable derivative mismatch after cancellation.");
      return {request,output};
    });
  }
  if(patches){
    const number=(flag:string,fallback:number)=>{
      const option=process.argv.find(arg=>arg.startsWith(flag+"="));
      return option===undefined?fallback:Number(option.slice(flag.length+1));
    };
    const radius=number("--patch-radius",3),tube=number("--patch-tube",1);
    await check("surface-forms",async()=>{
      const result=await qualifyPatches(script,root,permission,signal,radius,tube);
      for(const row of result.checks)console.log("CHECK",row.patch,row.entries,"entries",row.maxRelativeError);
      return result;
    });
  }
  if(study){
    await check("ring-alignment",async()=>records.map(record=>({runId:record.runId,...alignTorusRings(record.result)})));
    await check("linked-project",async()=>{
      const source=createTorusSource(records[0].result.input,2);
      const edit=editTorusRadii({source,records},records[1].result.input);
      if(edit.current.source.identity.revision!==3)throw Error("Radius edit failed.");
      const file=path.join(directory,"torus.math3d.json");
      writeFileSync(file,exportTorusStudy(edit.undo),{flag:"wx"});
      const reopened=openTorusStudy(readFileSync(file,"utf8"));
      if(reopened.strictReplay!=="blocked"||reopened.investigation.records.length!==2||
        reopened.investigation.records.some((r,i)=>r.runId!==records[i].runId))throw Error("Offline recovery failed.");
      return {file:path.basename(file),sha256:sha256(file),project:reopened.project.identity,
        revisions:records.map(r=>r.source),strictReplay:reopened.strictReplay,checks:reopened.alignment.checks};
    });
  }
  if(families){
    const examples=[
      ["real-roots","x^2-2","solve","real"],["positive-roots","x^2-2","solve","positive"],
      ["repeated-root","x^2","solve","real"],["linear-cases","a*x=b","linearCases","real"],
      ["exact-integral","x^2","integral01","real"],["row-reduction","1 2;2 4","rowReduce","real"],
      ["inverse-product","2 1;1 2","inverse","real"]
    ] as const;
    for(const [name,text,method,domain] of examples)await check(name,async()=>{
      const request=parseOperation(text,method,domain),jobId=randomUUID();
      const raw=await invokeWorker(owner,root,false,"wolfram",jobId,request,true,permission);
      const output=normalizeOutput(request,raw),proof=verifyMath(request,output);
      if(proof.status!=="proven"||(method==="solve"&&output.kind!=="solution-set"))
        throw Error("Exact family verification failed.");
      return {jobId,request,output,proof};
    });
  }
  if(geometry){
    await check("field-transfer",async()=>verifyWolframField(await geometryWire(script,root,permission,signal,"field")));
    const record=JSON.parse(readFileSync(path.join(directory,"field-transfer.json"),"utf8"));
    const drafts=fieldTransfers(record.result.wire);
    await check("graph-domain",async()=>({derivative:drafts.derivative,divergence:drafts.divergence}));
    await check("field-explorer",async()=>({gradient:drafts.gradient.source.field,curl:drafts.curl.source.field}));
    await check("solid-measures",async()=>compareWolframSolids(await geometryWire(script,root,permission,signal,"solid")));
    await check("mesh-volumes",async()=>{
      const saved=JSON.parse(readFileSync(path.join(directory,"solid-measures.json"),"utf8")).result;
      const verified=compareWolframSolids(saved.wire);
      if(JSON.stringify(saved)!==JSON.stringify(verified))throw Error("Solid receipt changed.");
      for(const s of [verified.sphere,verified.torus])
        console.log("CHECK",s.shape,s.exact,s.unit,s.meshes[2].faces,"faces · relative error",s.meshes[2].relativeError);
      return [verified.sphere.meshes,verified.torus.meshes];
    });
  }
  if(topology)await check("torus-chain",async()=>verifyTorusChain(await geometryWire(script,root,permission,signal,"chain")));
  if(numerics)await check("numerical-reference",async()=>{
    const result=compareNativeNumerics(await geometryWire(script,root,permission,signal,"numeric"));
    if(!result.passes)throw Error("Numerical reference disagrees with Native.");
    return result;
  });
  if(algebra)await check("factor-domains",async()=>{
    const wolfram=await geometryWire(script,root,permission,signal,"factor");
    const sage=await sageFactorDomains(root,signal);
    return {...compareFactorDomains(wolfram,sage),sageScript:sha256(path.join(root,"services","math-execution","sage_factor_domains.py"))};
  });
  if(evolution)for(const kind of ["oscillator","heat"] as const)await check(kind,async()=>{
    const result=compareEvolution(kind,await geometryWire(script,root,permission,signal,kind));
    if(!result.passes)throw Error(kind+" evolution comparison failed.");
    console.log("CHECK",kind,result.rows.length,"samples · max error",Math.max(...result.rows.map(r=>r.error)));
    return result;
  });
  for(const kind of selectedProfiles)await check(kind,async()=>{
    const result=compareProfile(kind,await geometryWire(script,root,permission,signal,kind));
    if(!result.passes)throw Error(kind+" independent comparison failed.");
    console.log("CHECK",kind,result.rows.length,"entries · max error",Math.max(...result.rows.map(r=>r.error)));
    return result;
  });
  if(quantum)await check("quantum",async()=>{
    const result=compareQuantum(await geometryWire(script,root,permission,signal,"quantum"));
    if(!result.passes)throw Error("Pauli X spectrum, amplitudes or transition probabilities disagree.");
    console.log("CHECK Pauli X",result.wire.energies,result.wire.states.length,"states");
    return result;
  });
  if(pinned)await check("pinned-journey",async()=>{
    const inventory={...local,wolfram:{available:true,version:numericVersion}};
    const bridge:MathBridge={
      probe:async()=>inventory.wolfram,
      run:async(p,id,request)=>{
        signal.throwIfAborted();
        if(p!=="wolfram")throw Error("Unexpected journey provider");
        return invokeWorker(owner,root,false,p,id,request,true,permission);
      },
      cancel:async()=>{owner.emit("destroyed");},
    };
    const journey=parseJourney("let f = x^2\nprimitive = integrate f",
      {...defaults,provider:"wolfram",offline:false,exact:true});
    const result=await runJourney(journey,{inventory,bridge,signal});
    if(JSON.stringify(result.records[1].value)!=='["0","0","0","1/3"]')throw Error("Wrong pinned primitive");
    const save=(name:string,raw:string)=>{
      const file=path.join(directory,name+".math3d.project.json");
      writeFileSync(file,raw,{flag:"wx"});
      return openPinnedJourney(readFileSync(file,"utf8"));
    };
    const first=save("journey",pinJourney(result).raw);
    const replay=await runJourney(first.journey,{inventory,bridge,signal,replay:first.manifest});
    const child=save("journey-replay",pinJourney(replay,first.id).raw);
    if(child.parent!==first.id||child.id===first.id||
       result.records[1].run?.primary.jobId===replay.records[1].run?.primary.jobId)throw Error("Missing replay lineage");
    return {parent:first.id,id:child.id,manifest:child.manifest};
  });
  if(engines){
    const measured=await check("engine-bench",async()=>{
      const report=await engineBench(["native","wolfram"],1,true,benchmarkWorker(owner,signal));
      if(report.engines.some(row=>row.status!=="pass")||report.engines[1].version!==numericVersion){
        writeFileSync(path.join(directory,"engine-failures.json"),JSON.stringify(report,null,2),{flag:"wx"});
        throw Error("Provider benchmark failed. Inspect engine-failures.json.");
      }
      return report;
    });
    await check("engine-readiness",async()=>{
      const runtime={version:numericVersion,available:true};
      const trial=measured.engines[1].trials[0];
      const health=engineHealth("wolfram",{...defaults,offline:false},runtime,
        {version:numericVersion,example:0,passed:trial.status==="pass",elapsedMs:trial.totalMs,message:trial.status});
      const offline=engineHealth("wolfram",defaults,runtime);
      if(!health.ready||health.tested!=="Verified"||offline.ready||offline.permitted)
        throw Error("Inconsistent Wolfram diagnostics.");
      return {health,offline,version:numericVersion};
    });
  }
  if(routing){
    const inventory={...local,wolfram:{available:true,version:numericVersion}};
    const policy={...defaults,offline:false,exact:true};
    const bridge:MathBridge={
      probe:async()=>inventory.wolfram,
      run:async(p,id,request)=>{
        signal.throwIfAborted();
        if(p!=="wolfram")throw Error("Unexpected route provider");
        return invokeWorker(owner,root,false,p,id,request,true,permission);
      },
      cancel:async()=>{owner.emit("destroyed");},
    };
    const evidence=await check("validated-routing",async()=>{
      const trials=[];
      for(let i=0;i<3;i++)for(const provider of ["native","wolfram"] as const){
        const start=performance.now();
        const {record}=await runExampleRoute(0,{...policy,provider},inventory,bridge,signal);
        const elapsedMs=performance.now()-start;
        const job=record.run.primary;
        if(job.backendId!==provider)throw Error("Unexpected trial engine");
        rememberTrial(inventory,provider,{example:0,version:job.backendVersion,
          elapsedMs,passed:true,result:job.output.value,job:job.jobId,message:"Exact match"});
        trials.push({record,elapsedMs});
      }
      const decision=routeDecision(0,policy,inventory);
      if(!decision.timed||new Set(trials.map(t=>t.record.run.primary.jobId)).size!==6)
        throw Error("Incomplete validated timings");
      return {trials,timings:decision.timings,order:decision.plan.order};
    });
    await check("strict-replay",async()=>{
      const original=evidence.trials[5].record;
      const replay=await runExampleRoute(0,policy,inventory,bridge,signal,original);
      const fresh=await runExampleRoute(0,policy,inventory,bridge,signal);
      if(replay.record.run.primary.backendId!=="wolfram"||replay.parentJob!==original.run.primary.jobId||
         replay.trace.length!==1||fresh.selection!=="median"||fresh.record.run.primary.backendId!==evidence.order[0]||
         fresh.record.run.primary.jobId===replay.record.run.primary.jobId)throw Error("Route identity mismatch");
      return {replay,fresh};
    });
  }
  for(const kind of references)await check(kind,async()=>{
    const result=compareReference(kind,await geometryWire(script,root,permission,signal,kind));
    if(kind==="curveinvariants")Object.assign(result,{kernelVersion:version,requestSha256:sha256(path.join(root,"wolfram","curveinvariants.wls")),assumptions:"real t, radians, increasing, XYZ right-handed",comparison:"numerical binary64 against 40 digit evaluation"});
    console.log("CHECK",kind,result.count,"entries · max error",result.maxError);
    if(!result.passes){
      writeFileSync(path.join(directory,kind+"-mismatch.json"),JSON.stringify({commit,runId,result},null,2),{flag:"wx"});
      throw Error("Native and Wolfram disagree. Inspect "+kind+"-mismatch.json.");
    }
    return result;
  });
  writeFileSync(path.join(directory,"complete.json"),JSON.stringify({runId,commit,fingerprint,adapterVersion,kernelVersion:version,receipts,dispatch:wolframDispatchHistory()},null,2)+"\n",{flag:"wx"});
  console.log(scope+" receipts",directory);
}
qualify().catch(error=>{
  console.error(scope+" incomplete",error instanceof Error ? error.message : "Local execution failed.");
  process.exitCode = 1;
});
