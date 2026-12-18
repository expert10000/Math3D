import React,{useEffect,useRef,useState,useSyncExternalStore} from "react";
import {capabilities,matrixMethod,type Method,type Provider} from "@math3d/core/mathExecution";
import {runtimeSnapshot,subscribeRuntime} from "../kernel/mathPreferences";
import {executeMath,providers} from "../kernel/mathRuntime";
import {exportMathRunProject,openMathRunProject} from "../kernel/mathRunProject";
import {createMathRunRecord,type MathRunRecord} from "../kernel/mathRunRecord";
import {parseOperation} from "../kernel/mathProviders";
import {unavailable} from "../kernel/providerComparison";

const methods=[...new Set(Object.values(capabilities).flat())].sort();
export function CapabilityExplorer(){
  const {policy,inventory}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [method,setMethod]=useState<Method>("differentiate"),[text,setText]=useState("x^3 - 3*x + 1");
  const [provider,setProvider]=useState<Provider>("native");
  const [result,setResult]=useState("");
  const [record,setRecord]=useState<MathRunRecord>();
  const job=useRef<AbortController|null>(null);
  useEffect(()=>{setResult("");setRecord(undefined);return ()=>job.current?.abort();},[text,method,provider,policy,inventory]);
  const pinned={...policy,provider,fallback:false};
  const parsed=(()=>{
    try{return {request:parseOperation(text,method,"real")};}catch(e){return {error:String(e)};}
  })();
  const request=parsed.request;
  function saveStudy(){
    if(!record)return;
    try{
      const link=document.createElement("a");
      link.download="kernel-study.math3d.json";
      link.href=URL.createObjectURL(new Blob([exportMathRunProject(record)],{type:"application/json"}));
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    }catch(error){setResult(String(error));}
  }
  async function openStudy(file:File){
    job.current?.abort();setRecord(undefined);
    try{
      if(file.size>1048576)throw Error("Kernel study exceeds 1 MiB");
      const data=openMathRunProject(await file.text());
      if(data.kind==="run")setRecord(data.record);
      setResult("Offline inspection · saved data only\n"+JSON.stringify(data,null,2));
    }catch(error){setResult(String(error));}
  }
  async function inspectValues(file:File){
    job.current?.abort();setRecord(undefined);
    try {
      if(file.size>262144)throw Error("Comparison receipt too large.");
      const {compareWolframValues}=await import("../kernel/wolframComparison");
      const data=JSON.parse(await file.text());
      const comparison=data?.name==="surface-forms"?
        (await import("../kernel/wolframSurfaceForms")).compareSurfaceForms(data?.result?.data):
        compareWolframValues(data?.result?.envelope??data);
      setResult("Local comparison passed. File provenance is unverified.\n"+JSON.stringify(comparison,null,2));
    } catch(error) { setResult(String(error)); }
  }
  async function downloadInventory(){
    try {
      const {operationCoverage}=await import("../kernel/operationCoverage");
      const data=JSON.stringify(operationCoverage(),null,2);
      const link=document.createElement("a");
      link.download="operation-coverage.json";
      link.href=URL.createObjectURL(new Blob([data],{type:"application/json"}));
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    } catch(error) { setResult(String(error)); }
  }
  async function run(){
    if(!request)return;
    job.current?.abort();
    const c=new AbortController();job.current=c;setRecord(undefined);setResult("Running…");
    try{
      const data=await executeMath(request,pinned,inventory,window.mathExecution,c.signal);
      if(!c.signal.aborted){
        const next=createMathRunRecord(data);
        setRecord(next);setResult(JSON.stringify(next,null,2));
      }
    }catch(e){if(job.current===c)setResult(c.signal.aborted?"Cancelled":String(e));}
  }
  return <section className="kernel-lab" aria-label="API and CLI explorer">
    <article className="lab-card"><h3>Operation capabilities</h3>
      <button type="button" onClick={()=>void downloadInventory()}>Export operation coverage</button>
      <button type="button" disabled={!record} onClick={saveStudy}>Export kernel study</button>
      <label>Inspect saved study or operation<input type="file" accept=".json" onChange={e=>{
        const file=e.target.files?.[0];if(file)void openStudy(file);
      }}/></label>
      <label>Check Wolfram exact-values.json or surface-forms.json against Native<input type="file" accept=".json" onChange={e=>{
        const file=e.target.files?.[0];if(file)void inspectValues(file);
      }}/></label>
      <label>Method<select value={method} onChange={e=>{
        const m=e.target.value as Method;setMethod(m);
        if(matrixMethod(method)!==matrixMethod(m))setText(matrixMethod(m)?"2 1;1 3":"x^2-1");
      }}>{methods.map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Real input<input value={text} maxLength={2048} onChange={e=>setText(e.target.value)}/></label>
      {providers.map(p=><p key={p}><button type="button" aria-pressed={p===provider} onClick={()=>setProvider(p)}>{p}</button>
        {" · "}{request?unavailable(p,request,policy,inventory)??"Available · "+inventory[p]?.version:parsed.error}</p>)}
      <button type="button" disabled={!request||!!unavailable(provider,request,policy,inventory)} onClick={()=>void run()}>Run API request</button>
      <button type="button" onClick={()=>job.current?.abort()}>Cancel request</button>
    </article>
    <article className="lab-card"><h3>Typed request</h3>
      {request&&<><pre className="architecture-json">{JSON.stringify({request,policy:pinned},null,2)}</pre>
        <a download="operation.json" href={"data:application/json,"+encodeURIComponent(JSON.stringify({request,policy:pinned}))}>operation.json</a>
        <p>After npm run build:math</p><code>node output/math/journey.cjs operation operation.json</code>
        <p>API</p><code>executeMath(request, policy, inventory, bridge, signal)</code></>}
      <pre className="architecture-json" role="status">{result}</pre>
    </article>
  </section>;
}
