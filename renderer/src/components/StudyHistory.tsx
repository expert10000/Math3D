import {useState,useSyncExternalStore} from "react";
import {studySnapshot,subscribeStudies,clearStudies} from "../kernel/studyHistory";
import type {Snapshot} from "../kernel/kernelLab";

export function StudyHistory({saved,expanded}:{saved:Snapshot[];expanded?:boolean}){
  const entries=useSyncExternalStore(subscribeStudies,studySnapshot,studySnapshot);
  const [query,setQuery]=useState("");
  const all=[...entries,...saved.filter(s=>!entries.some(e=>e.result.includes(s.run.primary.jobId))).map(({input,run})=>({
    id:run.primary.jobId,time:run.startedAt,operation:"Saved · "+input.method,engine:run.primary.backendId,
    status:run.primary.evidence.check.status,input:JSON.stringify(input,null,2),result:JSON.stringify(run.primary.output,null,2)
  }))].sort((a,b)=>b.time-a.time);
  const filtered=all.filter(e=>[e.operation,e.engine,e.status,e.input].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function download(){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify(filtered,null,2)],{type:"application/json"}));
    a.download="math3d-computation-history.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  return <details open={expanded} className="lab-card native-study"><summary>Computation history ({all.length})</summary>
    <p>Up to 50 recent results in this tab, plus saved Kernel Lab runs. Large results show summaries.</p>
    <label>Filter history<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <div className="architecture-nav-actions">
      <button type="button" onClick={download} disabled={!filtered.length}>Export filtered JSON</button>
      <button type="button" onClick={clearStudies} disabled={!entries.length}>Clear session only</button>
    </div>
    {!filtered.length&&<p>No matching calculations.</p>}
    <div className="ledger">{filtered.map(e=><details key={e.id}>
      <summary>{e.operation} · {e.engine} · {e.status}</summary>
      <small>{new Date(e.time).toLocaleString()}</small>
      <h4>Input</h4><pre>{e.input}</pre><h4>Result</h4><pre>{e.result}</pre>
    </details>)}</div>
  </details>;
}
