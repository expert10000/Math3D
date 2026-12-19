import {atlasTorus,torusStudy} from "./mathTorus";
import { createStableDocumentId, structuralHash } from "@math3d/core";
import { type MathBridge, type Provider, type Request } from "@math3d/core/mathExecution";
import { parseOperation } from "./mathProviders";
import { defaults, executeMath, local, previewMathRoute, providers, type Inventory, type Policy } from "./mathRuntime";
import { numericCheck, type Check } from "./mathVerification";
import { curvature } from "./mathSurface";
import { plotData, resultFormula } from "./kernelLab";
import type { Run } from "./providerComparison";

export const commands=["let","define","differentiate","solve","evaluate","integrate","quadrature","atlas","curvature","verify","plot","show"] as const;
export type Step={id:string;op:typeof commands[number];input:string};
export type Journey={version:1;revision:number;domain:Request["domain"];policy:Policy;steps:Step[];outputs:string[]};
export const examples={
  algebra:"let f = x^3 - 3*x + 1\nd = differentiate f\nproof = verify d\nroots = solve d\ncurve = plot d\nresult = show d",
  torus:"K = atlas 3,1\nreference = verify K\nresult = show K",
};
const identifier=/^[A-Za-z][A-Za-z0-9_]{0,31}$/;
const literal=(s:Step)=>s.op==="let"||s.op==="define";
function fields(value:unknown,keys:string[]){
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==keys.length||
    !keys.every(k=>Object.hasOwn(value,k)))throw Error("Invalid journey fields");
}
export function validateJourney(value:unknown):Journey{
  fields(value,["version","revision","domain","policy","steps","outputs"]);
  const j=value as Journey;
  fields(j.policy,Object.keys(defaults));
  if(j.version!==1||!Number.isSafeInteger(j.revision)||j.revision<1||!["real","positive"].includes(j.domain)||
    !providers.includes(j.policy.provider as Provider)||j.policy.fallback||
    Object.entries(j.policy).some(([k,v])=>k!=="provider"&&typeof v!=="boolean")||
    !Array.isArray(j.steps)||!j.steps.length||j.steps.length>32)throw Error("Expected a pinned journey with 1–32 steps");
  const ids=new Set<string>();
  for(const s of j.steps){
    fields(s,["id","op","input"]);
    if(typeof s.id!=="string"||!identifier.test(s.id)||ids.has(s.id)||!commands.includes(s.op)||
      typeof s.input!=="string"||!s.input.trim()||s.input.length>2048)throw Error("Invalid or duplicate step");
    if(literal(s)){
      if(!/^[0-9x+*/^().\s-]+$/.test(s.input))throw Error("Expected a polynomial in x");
      parseOperation(s.input,"simplify",j.domain);
    }else if(s.op==="atlas"||s.op==="curvature"){
      if(s.op==="atlas")atlasTorus(s.input);
      if((s.op==="curvature"&&s.input!=="torus")||j.policy.provider!=="native"||j.policy.exact||j.policy.highPrecision||j.policy.verify)
        throw Error("Torus curvature requires Native binary64 with a local analytic check");
    }else if(!ids.has(s.input))throw Error("Missing, cyclic or forward reference at "+s.id);
    ids.add(s.id);
  }
  if(!Array.isArray(j.outputs)||!j.outputs.length||j.outputs.length>j.steps.length||
    new Set(j.outputs).size!==j.outputs.length||!j.outputs.every(id=>ids.has(id)))throw Error("Invalid output reference");
  return j;
}
export function parseJourney(text:string,policy:Policy={...defaults,provider:"native"},domain:Journey["domain"]="real",revision=1){
  if(text.length>80000)throw Error("Journey too large");
  if(text.trimStart().startsWith("{"))return validateJourney(JSON.parse(text));
  const steps=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
    const declaration=/^(let|define) (\w+)\s*=\s*(.+)$/.exec(line);
    if(declaration)return {id:declaration[2],op:declaration[1],input:declaration[3]};
    const command=/^(\w+)\s*=\s*([a-z]+) +([\w.,]+)$/.exec(line);
    if(!command||["let","define"].includes(command[2]))throw Error("Invalid command "+line.slice(0,40));
    return {id:command[1],op:command[2],input:command[3]};
  });
  const outputs=steps.filter(s=>["show","plot","verify"].includes(s.op)).map(s=>s.id);
  return validateJourney({version:1,revision,policy,domain,steps,outputs:outputs.length?outputs:[steps.at(-1)?.id]});
}
type RecordEntry={id:string;value:unknown;formula?:string;check?:Check;run?:Run;plot?:ReturnType<typeof plotData>};
export type Manifest={version:1;sourceHash:string;backend:Provider;backendVersion:string;results:{id:string;hash:string;comparison:string|null}[]};
export type Receipt={journey:Journey;manifest:Manifest;records:RecordEntry[]};
type Options={inventory?:Inventory;bridge?:MathBridge;signal?:AbortSignal;current?:()=>string|null;replay?:Manifest};
export async function runJourney(input:Journey,options:Options={}):Promise<Receipt>{
  const journey=structuredClone(validateJourney(input));
  const {policy,domain,steps,revision}=journey;
  const backend=policy.provider as Provider;
  const {inventory=local,bridge,signal=new AbortController().signal,replay,current}=options;
  const runtime=inventory[backend];
  if(!runtime?.available||!runtime.version||backend!=="native"&&!bridge)throw Error("Pinned backend unavailable");
  const sourceHash=structuralHash(journey);
  const source={documentId:createStableDocumentId("journey",sourceHash),revision,generation:revision,structuralHash:sourceHash};
  const fresh=()=>current?current()===sourceHash:structuralHash(input)===sourceHash;
  function checkpoint(){
    signal.throwIfAborted();
    if(!fresh())throw Error("Stale journey source");
  }
  const manifest:Manifest={version:1,sourceHash,backend,backendVersion:runtime.version,results:[]};
  if(replay&&(replay.version!==1||replay.sourceHash!==sourceHash||replay.backend!==backend||
    replay.backendVersion!==runtime.version||replay.results.length!==steps.length))throw Error("Replay source or backend version mismatch");
  if(replay)replay.results.forEach((pin,i)=>{
    if(pin.id!==steps[i].id||pin.comparison!==null&&!providers.some(p=>
      inventory[p]?.available&&pin.comparison===p+"@"+inventory[p]?.version))
      throw Error("Replay step or comparison version mismatch");
  });
  const records=new Map<string,RecordEntry>();
  for(const s of steps){
    // Allow host cancellation and source edits between synchronous Native steps.
    if(records.size)await new Promise<void>(resolve=>setTimeout(resolve,0));
    checkpoint();
    const previous=records.get(s.input);
    let entry:RecordEntry;
    if(literal(s))entry={id:s.id,value:s.input,formula:s.input};
    else if(s.op==="atlas"){
      const value=await torusStudy(s.input,signal);
      entry={id:s.id,value,check:numericCheck(value.integral.areaRelativeError,0,1e-8,"Atlas K, H, mesh replay and torus area")};
    }else if(s.op==="curvature"){
      const value=curvature("torus");
      entry={id:s.id,value,check:numericCheck(value,1/12,1e-10,"K(0,0) for R=4, r=2")};
    }else if(!previous)throw Error("Missing input");
    else if(s.op==="show")entry={id:s.id,value:previous.value,check:previous.check,formula:previous.formula};
    else if(s.op==="verify"){
      if(!previous.check||!["proven","certified","numerical-agreement"].includes(previous.check.status))
        throw Error("No successful check for "+s.input);
      entry={id:s.id,value:previous.check.status,check:previous.check};
    }else{
      if(!previous.formula)throw Error("Expected scalar formula at "+s.id);
      if(s.op==="plot"){
        const plot=plotData(previous.formula,domain);
        if(!plot)throw Error("Cannot plot "+s.input);
        entry={id:s.id,value:previous.formula,plot};
      }else{
        const method=s.op==="solve"?"rationalRoots":s.op==="evaluate"?"simplify":s.op;
        if(method==="let"||method==="define")throw Error("Invalid declaration");
        const request=parseOperation(previous.formula,method,domain);
        if(replay&&policy.verify){
          const other=previewMathRoute(request,policy,inventory).comparison.find(p=>p!==backend);
          if(!other||replay.results[records.size].comparison!==other+"@"+inventory[other]?.version)
            throw Error("Replay comparison provider changed");
        }
        const run=await executeMath(request,policy,inventory,bridge,signal,{source,current:()=>fresh()?source:null});
        if(run.verified===false||run.comparison?.evidence.check.status==="discrepant")throw Error("Provider disagreement");
        entry={id:s.id,value:run.primary.output.value,formula:resultFormula(run)??undefined,check:run.primary.evidence.check,run};
      }
    }
    checkpoint();
    if(entry.check?.status==="discrepant")throw Error("Discrepant result at "+s.id);
    const other=entry.run?.comparison;
    const result={id:s.id,hash:structuralHash([entry.value,entry.check?.status??null,entry.plot??null]),
      comparison:other?other.backendId+"@"+other.backendVersion:null};
    if(replay&&structuralHash(replay.results[records.size])!==structuralHash(result))throw Error("Replay mismatch at "+s.id);
    manifest.results.push(result);
    records.set(s.id,entry);
  }
  return {journey,manifest,records:[...records.values()]};
}
