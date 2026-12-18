import {canonicalJsonStringify as json,isScientificSourceGeneration,requireBoundedMathData,structuralHash} from "@math3d/core";
import {validRequest,type Provider} from "@math3d/core/mathExecution";
import type {Run} from "./providerComparison";
import {defaults,previewMathRoute,providers,type Inventory} from "./mathRuntime";

export type RunContext={order?:string[];units?:Record<string,string>;assumptions?:string[];colour?:string};
function contextOf(context:RunContext) {
  const {order=["x"],units={},assumptions=[]}=context;
  if(!Array.isArray(order)||order.length>12||!order.length||new Set(order).size!==order.length||
    order.some(x=>typeof x!=="string"||!/^[a-zA-Z]\w{0,31}$/.test(x))||
    !units||typeof units!=="object"||Array.isArray(units)||
    Object.entries(units).some(([x,u])=>!order.includes(x)||typeof u!=="string"||!u.length||u.length>64)||
    !Array.isArray(assumptions)||assumptions.length>32||
    assumptions.some(a=>typeof a!=="string"||!a.trim()||a.length>128))throw Error("Invalid mathematical context");
  return {order,units,assumptions};
}

/** Execution identity excludes display preferences, job IDs and clocks. */
export function mathReuseHash(run:Run,context:RunContext={}) {
  const {source,request,policy,plan}=run;
  return structuralHash({version:1,source,request,policy,plan,context:contextOf(context)});
}
export function checkOperationDefinition(request:Run["request"],policy:Run["policy"]) {
  if(!policy||json(Object.keys(policy).sort())!==json(Object.keys(defaults).sort())||
    !["auto",...providers].includes(policy.provider)||
    Object.entries(policy).some(([k,v])=>k!=="provider"&&typeof v!=="boolean")||
    !providers.some(p=>validRequest(p,request)))throw Error("Invalid operation definition");
}
function checkRun(run:Run){
  const {source,request,policy,plan,primary,comparison,startedAt,elapsedMs}=run;
  checkOperationDefinition(request,policy);
  if(!isScientificSourceGeneration(source)||!Number.isSafeInteger(startedAt)||startedAt<0||
    !Number.isSafeInteger(elapsedMs)||elapsedMs<0||!plan||plan.version!==1||plan.blocked||
    !Array.isArray(plan.candidates)||plan.candidates.length!==providers.length)throw Error("Invalid run metadata");
  const inventory:Inventory={};
  for(const [index,c] of plan.candidates.entries()){
    if(c.provider!==providers[index]||typeof c.version!=="string"||c.version.length>80||
      !(c.reason===null||typeof c.reason==="string"))throw Error("Invalid recorded candidate");
    inventory[c.provider]={available:!c.reason,version:c.version,reason:c.reason??undefined};
  }
  if(json(previewMathRoute(request,policy,inventory))!==json(plan))throw Error("Altered route plan");
  if(!!comparison!==policy.verify||comparison&&
     (comparison.backendId===primary.backendId||comparison.jobId===primary.jobId))throw Error("Invalid comparison");
  for(const job of [primary,...(comparison?[comparison]:[])]) {
    const allowed=job===primary?plan.order:plan.comparison.filter(p=>!primary.attempts.some(a=>a.backendId===p)).slice(0,1);
    const {attempts,backendId,backendVersion,jobId,evidence,output}=job;
    if(!Array.isArray(attempts)||!attempts.length||attempts.length>8||!allowed.includes(backendId as Provider)||
       !backendVersion||backendVersion!==inventory[backendId as Provider]?.version||
       typeof jobId!=="string"||!jobId.startsWith("job-")||jobId!==evidence.jobId||
       evidence.inputHash!==structuralHash(request)||evidence.outputHash!==structuralHash(output)||
       evidence.check.schemaVersion!==1||typeof evidence.check.rule!=="string"||
       !["proven","certified","numerical-agreement","discrepant","inconclusive","unchecked","unavailable"].includes(evidence.check.status))
      throw Error("Run output or evidence mismatch");
    for(const [i,a] of attempts.entries()){
      const last=i===attempts.length-1;
      if(!allowed.includes(a.backendId as Provider)||inventory[a.backendId as Provider]?.version!==a.backendVersion||
         !Number.isInteger(a.attempt)||a.attempt<1||a.attempt>plan.attemptLimit||
         (last?a.outcome!=="succeeded"||a.backendId!==backendId:
           !policy.fallback||a.outcome!=="transport-unavailable"||!a.retryable))throw Error("Invalid recorded attempt");
    }
  }
}

export function createMathRunRecord(input:Run,context:RunContext={}) {
  requireBoundedMathData(input);
  const run:Run=JSON.parse(json(input));
  checkRun(run);
  const semantics=contextOf(context);
  const body={version:1 as const,run,context:JSON.parse(json(semantics)) as typeof semantics,
    reuseHash:mathReuseHash(run,semantics)};
  requireBoundedMathData(body);
  return {...body,contentHash:structuralHash(body)};
}
export type MathRunRecord=ReturnType<typeof createMathRunRecord>;
export function readMathRunRecord(input:unknown) {
  requireBoundedMathData(input);
  const data=input as MathRunRecord;
  if(data.version!==1)throw Error("Unsupported run version");
  const checked=createMathRunRecord(data.run,data.context);
  if(json(checked)!==json(data))throw Error("Run integrity mismatch");
  return checked;
}
