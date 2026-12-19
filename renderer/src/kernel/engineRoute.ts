import {canonicalJsonStringify} from "@math3d/core";
import {createMathRunRecord,readMathRunRecord,type MathRunRecord} from "./mathRunRecord";
import {executeMath} from "./mathRuntime";
import type {MathBridge} from "@math3d/core/mathExecution";
import type {Provider} from "@math3d/core/mathExecution";
import {engineExamples,matchesExample} from "./engineExamples";
import type {EngineTrial} from "./engineHealth";
import {parseOperation} from "./mathProviders";
import {previewMathRoute,providers,type Inventory,type Policy} from "./mathRuntime";

type Sample={job:string;ms:number;at:number};
type Series={version:string;failed:boolean;samples:Sample[]};
// Discovery and settings changes replace the inventory. No timings cross a host,
// session or discovery boundary, including through a portable project.
const histories=new WeakMap<Inventory,Map<string,Series>>();
const ttl=600_000;

function exampleRequest(index:number){
  const example=engineExamples[index];
  if(!example)throw Error("Unknown engine example");
  return parseOperation(example.text,example.method,example.domain);
}

export function rememberTrial(inventory:Inventory,provider:Provider,trial:EngineTrial,now=Date.now()){
  const runtime=inventory[provider];
  if(!engineExamples[trial.example]||!runtime?.available||runtime.version!==trial.version)return;
  const table=histories.get(inventory)??new Map<string,Series>();
  histories.set(inventory,table);
  const key=provider+":"+trial.example;
  const previous=table.get(key);
  const failed=!trial.passed||!matchesExample(trial.example,trial.result);
  const samples=previous?.version===runtime.version&&!failed?previous.samples.slice():[];
  if(!failed){
    if(!trial.job||!Number.isFinite(trial.elapsedMs)||trial.elapsedMs<0||samples.some(s=>s.job===trial.job))return;
    samples.push({job:trial.job,ms:trial.elapsedMs,at:now});
  }
  table.set(key,{failed,version:runtime.version,samples:samples.slice(-3)});
}

export function routeDecision(index:number,policy:Policy,inventory:Inventory,now=Date.now()){
  const request=exampleRequest(index);
  const filtered={...inventory};
  const timings=providers.map(provider=>{
    const row=histories.get(inventory)?.get(provider+":"+index);
    const runtime=inventory[provider];
    const current=runtime?.available&&runtime.version===row?.version?row:undefined;
    if(current?.failed&&runtime)filtered[provider]={...runtime,available:false,reason:"Reference failed. Retest this engine."};
    const values=(current?.samples??[]).filter(s=>s.at<=now&&now-s.at<=ttl).map(s=>s.ms).sort((a,b)=>a-b);
    return {provider,count:values.length,median:values.length===3?values[1]:null};
  });
  const plan=previewMathRoute(request,policy,filtered);
  const eligible=timings.filter(t=>plan.candidates.some(c=>c.provider===t.provider&&!c.reason));
  const timed=!plan.blocked&&policy.provider==="auto"&&eligible.length>1&&eligible.every(t=>t.median!==null);
  const selected=timed?eligible.slice().sort((a,b)=>a.median!-b.median!)[0].provider:policy.provider;
  const effective={...policy,provider:selected};
  return {request,filtered,timings,timed,effective,plan:previewMathRoute(request,effective,filtered)};
}

export type RouteTrace={id:string;engine:string;version:string;outcome:string};
export async function runExampleRoute(index:number,policy:Policy,inventory:Inventory,
    bridge:MathBridge|undefined,signal:AbortSignal,parent?:MathRunRecord,
    observe?:(attempts:RouteTrace[])=>void){
  signal.throwIfAborted();
  const decision=routeDecision(index,policy,inventory);
  const {request,filtered}=decision;
  let effective=decision.effective;
  const previous=parent&&readMathRunRecord(parent).run;
  if(previous){
    const job=previous.primary;
    const provider=job.backendId as Provider;
    if(canonicalJsonStringify(previous.request)!==canonicalJsonStringify(request)||
       previous.source.structuralHash!==job.evidence.inputHash||previous.verified===false||
       job.evidence.check.status!=="proven"||!matchesExample(index,job.output.value))
      throw Error("Stale or unverified reference. Start a new run.");
    if((policy.provider!=="auto"&&policy.provider!==provider&&!policy.fallback)||
       filtered[provider]?.version!==job.backendVersion||!filtered[provider]?.available)
      throw Error("Pinned engine or version unavailable. Start a new run.");
    effective={...policy,provider,fallback:false,verify:policy.verify||previous.policy.verify};
    const plan=previewMathRoute(request,effective,filtered);
    if(plan.blocked)throw Error(plan.blocked);
    if(previous.comparison&&(previous.comparison.backendId!==plan.comparison[1]||
        previous.comparison.backendVersion!==filtered[plan.comparison[1]]?.version))
      throw Error("Verification engine changed. Start a new run.");
  }
  const trace:RouteTrace[]=[];
  const run=await executeMath(request,effective,filtered,bridge,signal,undefined,(id,attempts)=>{
    for(const a of attempts)trace.push({id,engine:a.backendId,version:a.backendVersion,outcome:a.outcome});
    observe?.(trace.slice());
  });
  signal.throwIfAborted();
  for(const job of [run.primary,run.comparison]){
    if(job&&(!matchesExample(index,job.output.value)||job.evidence.check.status!=="proven")){
      rememberTrial(inventory,job.backendId as Provider,{example:index,version:job.backendVersion,
        passed:false,elapsedMs:run.elapsedMs,message:"Reference mismatch"});
      throw Error("Reference mismatch on "+job.backendId);
    }
  }
  if(previous&&(run.primary.jobId===previous.primary.jobId||
     run.primary.evidence.outputHash!==previous.primary.evidence.outputHash))throw Error("Replay mismatch");
  return {record:createMathRunRecord(run),parentJob:previous?.primary.jobId??null,
    selection:previous?"strict":decision.timed?"median":"policy",trace};
}
