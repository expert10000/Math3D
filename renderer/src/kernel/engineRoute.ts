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
