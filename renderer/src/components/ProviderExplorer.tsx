import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { compareProviders } from "../kernel/providerComparison";
import { providers } from "../kernel/mathRuntime";
import { runtimeSnapshot, subscribeRuntime, scanRuntimes } from "../kernel/mathPreferences";
import { parseOperation } from "../kernel/mathProviders";
import { matrixMethod, type Method, type Provider } from "../../../src/shared/mathExecution";
import { MathCheck } from "./MathCheck";

export function ProviderExplorer() {
  const {policy,inventory,scanning}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [text,setText]=useState("x^3 - x"), [matrix,setMatrix]=useState("1 2; 3 4");
  const [method,setMethod]=useState<Method>("differentiate");
  const [selected,setSelected]=useState<Provider[]>(providers);
  const [positive,setPositive]=useState(false);
  const [rows,setRows]=useState<Awaited<ReturnType<typeof compareProviders>>>();
  const [status,setStatus]=useState("");
  const ref=useRef<AbortController|null>(null);
  const bridge=typeof window==="undefined"?undefined:window.mathExecution;
  useEffect(()=>{setRows(undefined);setStatus("");return ()=>ref.current?.abort();},[policy,inventory]);
  async function run() {
    const job=new AbortController(); ref.current=job;
    setStatus("Running"); setRows(undefined);
    try {
      const input=parseOperation(matrixMethod(method)?matrix:text,method,positive?"positive":"real");
      const data=await compareProviders(input,policy,inventory,bridge,job.signal,selected);
      if(job.signal.aborted)return;
      setRows(data);
      const completed=data.filter(row=>row.run);
      setStatus(completed.length<2?"Independent comparison unavailable": "Compared against "+completed[0].provider);
    } catch(e){setStatus(job.signal.aborted?"Cancelled":(e as Error).message);}
    finally {if(ref.current===job)ref.current=null;}
  }
  const busy=status==="Running";
  return <section aria-label="Provider comparison">
    <h3>Compare engines</h3>
    <p>One job per selected engine, with no fallback. Offline, licensing and precision filters apply.</p>
    <button type="button" disabled={!bridge||busy||scanning} onClick={()=>bridge && void scanRuntimes(bridge)}>
      {scanning?"Discovering…":"Discover runtimes"}</button>
    <fieldset disabled={busy||scanning} onChange={()=>{setRows(undefined);setStatus("");}}>
      <legend>Shared input</legend>
      <div className="architecture-nav-actions">
        <select aria-label="Comparison method" value={method} onChange={e=>setMethod(e.target.value as Method)}>
          {["differentiate","simplify","expand","integrate","factor","rationalRoots","limit","derivativeGcd","quadrature","rank","inverse","determinant"].map(m=><option key={m}>{m}</option>)}
        </select>
        <input aria-label="Comparison input" value={matrixMethod(method)?matrix:text} maxLength={2048}
          onChange={e=>(matrixMethod(method)?setMatrix:setText)(e.target.value)}/>
        {!matrixMethod(method)&&<label><input type="checkbox" checked={positive} onChange={e=>setPositive(e.target.checked)}/> Positive x</label>}
      </div>
      <div className="architecture-nav-actions">{providers.map(p=><label key={p}>
        <input type="checkbox" checked={selected.includes(p)} onChange={e=>setSelected(e.target.checked?[...selected,p]:selected.filter(s=>s!==p))}/>
        {p} · {inventory[p]?.version || inventory[p]?.reason || "unavailable"}
      </label>)}</div>
      <button type="button" disabled={selected.length<2} onClick={()=>void run()}>Compare selected engines</button>
    </fieldset>
    {busy&&<button type="button" onClick={()=>ref.current?.abort()}>Cancel comparison</button>}
    <p role="status">{status}</p>
    <div className="math-comparison">{rows?.map(({provider,run,result,comparison})=><article key={provider}>
      <h4>{provider} {run?.primary.backendVersion}</h4>
      {run&&<><p>{run.elapsedMs} ms · {run.primary.output.precision}</p>
        <pre className="architecture-json">{JSON.stringify(run.primary.output.value,null,2)}</pre></>}
      <MathCheck result={result}/>
      {comparison&&<MathCheck result={comparison}/>}
      {run&&<details><summary>Job receipt</summary><pre className="architecture-json">{JSON.stringify(run,null,2)}</pre></details>}
    </article>)}</div>
    {rows&&<a download="math3d-comparison.json" href={"data:application/json,"+encodeURIComponent(JSON.stringify(rows))}>Export comparison evidence</a>}
  </section>;
}
