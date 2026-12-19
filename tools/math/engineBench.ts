import {EventEmitter} from "node:events";
import {randomUUID} from "node:crypto";
import {arch,cpus,platform,release} from "node:os";
import {resolve} from "node:path";
import {invokeWorker} from "../../src/main/ipc/mathWorker";
import {validRequest,type Provider,type Request} from "../../packages/core/src/mathExecution";
import {nativeOperation,normalizeOutput,parseOperation} from "../../renderer/src/kernel/mathProviders";
import {defaults,local,providers} from "../../renderer/src/kernel/mathRuntime";
import {verifyMath} from "../../renderer/src/kernel/mathVerification";
import {engineExamples,matchesExample} from "../../renderer/src/kernel/engineExamples";

type Dispatch=(p:Provider,input:Request|{method:"probe"})=>Promise<unknown>;
function worker():Dispatch{
  const owner=Object.assign(new EventEmitter(),{id:0});
  return (provider,input)=>invokeWorker(owner,resolve(__dirname,"../.."),false,provider,randomUUID(),
    input,true,{...defaults,provider,offline:provider!=="wolfram"},input.method!=="probe");
}
export async function engineBench(names:string[],count:number,allowWolfram:boolean,dispatch=worker()){
  if(!Number.isInteger(count)||count<1||count>20||!names.length||new Set(names).size!==names.length||
    names.some(p=>!providers.includes(p as Provider)))throw Error("Choose distinct engines and 1–20 trials.");
  const engines=[];
  for(const provider of names as Provider[]){
    const inProcess=provider==="native";
    const start=performance.now();
    let version:unknown;
    try{
      if(provider==="wolfram"&&!allowWolfram)throw Error("Wolfram needs --allow-wolfram");
      version=inProcess?local.native!.version:await dispatch(provider,{method:"probe"});
      if(typeof version!=="string"||!version.trim()||version.length>80)throw Error("Invalid engine version");
    }catch(error){
      engines.push({provider,status:"unavailable",reason:String(error),probeMs:performance.now()-start,trials:[]});
      continue;
    }
    const probeMs=inProcess?null:performance.now()-start;
    const trials=[];
    for(const [index,example] of engineExamples.entries())for(let trial=1;trial<=count;trial++){
      const before=performance.now();
      const base={method:example.method,trial};
      try{
        const request=parseOperation(example.text,example.method,example.domain);
        if(!validRequest(provider,request))throw Error("Ineligible input");
        const translated=performance.now();
        const sample=inProcess?{value:nativeOperation(request),solveMs:performance.now()-translated}:
          await dispatch(provider,request) as {value:unknown;solveMs:number};
        const returned=performance.now();
        if(!Number.isFinite(sample?.solveMs)||sample.solveMs<0||sample.solveMs>returned-translated+1)
          throw Error("Invalid worker timing");
        const output=normalizeOutput(request,sample.value);
        const normalized=performance.now();
        const check=verifyMath(request,output);
        const match=matchesExample(index,output.value)&&check.status==="proven";
        const done=performance.now();
        trials.push({...base,status:match?"pass":"mismatch",actual:output.value,check,
          translateMs:translated-before,solveMs:sample.solveMs,normalizeMs:normalized-returned,
          startupAndTransportMs:inProcess?0:Math.max(0,returned-translated-sample.solveMs),
          verifyMs:done-normalized,totalMs:done-before});
      }catch(error){trials.push({...base,status:"failure",reason:String(error),totalMs:performance.now()-before});}
    }
    engines.push({provider,version,probeMs,process:inProcess?"in-process":"fresh worker per trial",
      status:trials.every(t=>t.status==="pass")?"pass":"failure",trials});
  }
  return {schema:"math3d.engine-bench/1",at:new Date().toISOString(),host:{platform:platform(),release:release(),
    arch:arch(),cpu:cpus()[0]?.model,node:process.version},count,examples:engineExamples,engines};
}
