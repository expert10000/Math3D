import {routeDecision,runExampleRoute,type RouteTrace} from "../kernel/engineRoute";
import {useEffect,useState,useSyncExternalStore} from "react";
import {capabilities,supported,type Method} from "@math3d/core/mathExecution";
import {type LabInput} from "../kernel/kernelLab";
import {engineExamples} from "../kernel/engineExamples";
import {engineHealth} from "../kernel/engineHealth";
import {parseOperation} from "../kernel/mathProviders";
import {previewMathRoute,providers} from "../kernel/mathRuntime";
import {runtimeSnapshot,subscribeRuntime,scanRuntimes,testEngines,cancelEngineTests,cancelScan} from "../kernel/mathPreferences";
import {EngineStatus} from "./EngineStatus";

const methods=Array.from(new Set<Method>(Object.values(capabilities).flat())).sort();
export function ArchitectureEngines({open,openSpectral}:{open:(example:LabInput)=>void;openSpectral?:()=>void}){
  const {inventory,policy,testing,trials,scanning,torus}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [index,select]=useState(0);
  const [query,filter]=useState("");
  const {text,domain,method,algorithm,expected}=engineExamples[index];
  const request=parseOperation(text,method,domain);
  const plan=previewMathRoute(request,policy,inventory);
  const bridge=typeof window==="undefined"?undefined:window.mathExecution;
  const [routing,setRouting]=useState(false);
  const busy=scanning||testing||routing;
  return <section className="arch-engines" aria-label="Live mathematical engines">
    <article>
      <h3>Execution path</h3>
      <label>Demonstration <select value={index} disabled={busy} onChange={e=>select(Number(e.target.value))}>
        {engineExamples.map((item,i)=><option key={item.method} value={i}>{item.method} · {item.text}</option>)}
      </select></label>
      <ol className="arch-engine-path">
        <li>Parse <code>{text}</code><br/><small>{JSON.stringify(request.rows)}</small></li>
        <li>{plan.mode} · {plan.arithmetic}<br/>{plan.blocked??plan.order.join(" → ")}</li>
        <li>{algorithm}<br/><small>{plan.comparison.length?"Check with "+plan.comparison.filter(p=>p!==plan.order[0]).join(" or "):"Local identity check"}</small></li>
        <li>Expected result<br/><code>{JSON.stringify(expected)}</code></li>
      </ol>
      <div className="architecture-nav-actions">
        <button type="button" onClick={()=>open({method,domain,text})}>Open example in Kernel Lab</button>
        <button type="button" disabled={busy} onClick={()=>void testEngines(index,bridge)}>Compare available engines</button>
        {testing&&<button type="button" onClick={cancelEngineTests}>Cancel comparison</button>}
      </div>
      <ReferenceRoute key={index} index={index} busy={busy} setRouting={setRouting}/>
      <p>Each diagnostic pins one eligible provider, disables fallback and checks the same exact reference. Elapsed time includes dispatch and verification.</p>
      <div className="arch-engine-scroll">
        <table aria-label="Performance and accuracy">
          <thead><tr>{["Provider","Eligibility","Elapsed","Observed","Accuracy"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{plan.candidates.map(c=>{
            const last=trials[c.provider],trial=last?.example===index?last:undefined;
            return <tr key={c.provider}>
              <th>{c.provider} {c.version}</th><td>{c.reason??"Eligible"}</td>
              <td>{trial?trial.elapsedMs.toFixed(2)+" ms":"—"}</td>
              <td><code>{trial?.result!==undefined?JSON.stringify(trial.result):"—"}</code></td>
              <td>{trial?<details><summary>{trial.message}</summary>{trial.rule}<br/>{trial.job}</details>:"Untested"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {openSpectral&&<p>Native spectral path · Hermitian input → Jacobi rotations → eigenbasis → propagation → independent scaling and squaring.{" "}
        <button type="button" onClick={openSpectral}>Open Spectral in Kernel Lab</button></p>}
    </article>
    <article>
      <h3>Runtime diagnostics</h3>
      <button type="button" disabled={busy||!bridge} onClick={()=>bridge&&void scanRuntimes(bridge)}>Discover runtimes</button>
      {scanning&&<button type="button" onClick={cancelScan}>Cancel discovery</button>}
      <p>{bridge?"Discovery respects the policy set in Runtime Manager.":"This browser has Native execution only."}</p>
      <EngineStatus/>
    </article>
    <article className="arch-engine-matrix">
      <h3>Live capability matrix</h3>
      <label>Filter operations <input type="search" value={query} onChange={e=>filter(e.target.value)}/></label>
      <p>Ready means the engine answered discovery and declares the method. Shape and domain checks still apply to individual inputs.</p>
      <div className="arch-engine-scroll">
        <table aria-label="Live provider capabilities">
          <thead><tr><th>Operation</th>{providers.map(p=><th key={p}>{p}</th>)}</tr></thead>
          <tbody>{methods.filter(m=>m.toLowerCase().includes(query.trim().toLowerCase())).map(m=>
            <tr key={m}><th>{m}</th>{providers.map(p=>{
              const health=engineHealth(p,policy,inventory[p],trials[p],torus);
              const active=trials[p];
              const tested=active&&engineExamples[active.example].method===m;
              return <td key={p} title={health.detail}>{!supported(p,m)?"—":!health.permitted?"Blocked":
                !health.ready?inventory[p]?"Unavailable":"Unchecked":tested?health.tested:"Ready"}</td>;
            })}</tr>)}</tbody>
        </table>
      </div>
    </article>
  </section>;
}

function ReferenceRoute({index,busy,setRouting}:{index:number;busy:boolean;setRouting:(active:boolean)=>void}){
  const {inventory,policy}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [task,setTask]=useState<AbortController>();
  const [last,save]=useState<Awaited<ReturnType<typeof runExampleRoute>>>();
  const [trace,show]=useState<RouteTrace[]>([]);
  const [error,warn]=useState("");
  useEffect(()=>{
    if(!task)return;
    const unsubscribe=subscribeRuntime(()=>{
      const now=runtimeSnapshot();
      if(inventory!==now.inventory||policy!==now.policy||now.scanning||now.testing)task.abort();
    });
    return ()=>{unsubscribe();task.abort();};
  },[task,inventory,policy]);
  const {timed,plan,timings}=routeDecision(index,policy,inventory);
  async function start(strict:boolean){
    const controller=new AbortController();
    setTask(controller);setRouting(true);warn("");show([]);
    try{
      const result=await runExampleRoute(index,policy,inventory,window.mathExecution,controller.signal,
        strict?last?.record:undefined,show);
      controller.signal.throwIfAborted();
      save(result);
    }catch(e){warn(controller.signal.aborted?"Route cancelled":String(e));}
    finally{setTask(undefined);setRouting(false);}
  }
  const run=last?.record.run;
  return <section aria-label="Reference routing" style={{overflowWrap:"anywhere"}}>
    <h4>New run or strict replay</h4>
    <p>Auto uses the lowest median after three successful comparisons per eligible engine in ten minutes.
      Discovery and policy changes reset the samples.</p>
    <p>{timings.filter(t=>inventory[t.provider]?.available).map(t=>
      t.provider+" "+t.count+"/3"+(t.median===null?"":" · "+t.median.toFixed(2)+" ms")).join(" / ")}</p>
    <p>New route · {timed?"Measured median":"Policy order"} · {plan.blocked??plan.order.join(" → ")}</p>
    <div className="architecture-nav-actions">
      <button type="button" disabled={busy||!!plan.blocked} onClick={()=>void start(false)}>Run new route</button>
      <button type="button" disabled={busy||!last} onClick={()=>void start(true)}>Replay pinned</button>
      {task&&<button type="button" onClick={()=>task.abort()}>Cancel route</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {trace.length>0&&<ol aria-label="Latest attempts">{trace.map((t,i)=>
      <li key={i}>{t.engine} {t.version} · {t.outcome} · {t.id}</li>)}</ol>}
    {run&&<p role="status">Last verified · {last.selection} · final engine {run.primary.backendId} {run.primary.backendVersion}
      {" · "}{JSON.stringify(run.primary.output.value)} · {run.primary.jobId}
      {run.fallback&&" · "+run.fallback}{last.parentJob&&" · replay of "+last.parentJob}</p>}
  </section>;
}
