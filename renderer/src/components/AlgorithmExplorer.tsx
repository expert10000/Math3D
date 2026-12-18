import { MathExpressionEditor } from "./MathExpressionEditor";
import React, { useState } from "react";
import type { MathematicalDerivation } from "@math3d/core";
import { algorithms, replay, stageText, traceAlgorithm, type Algorithm } from "../kernel/algorithmTrace";

export function TraceInspector({trace}:{trace:MathematicalDerivation}) {
  const [index,setIndex]=useState(0);
  const [message,setMessage]=useState("");
  const step=trace.steps[index];
  return <section aria-label="Recorded native steps">
    <p>Native status · {trace.nativeStatus} · {trace.coverage} trace · {trace.steps.length} steps</p>
    {!trace.conditionsIncluded && <p role="alert">Conditions omitted by the trace budget.</p>}
    {!!trace.conditions.length && <details open><summary>Conditions</summary>
      <pre className="architecture-json">{JSON.stringify(trace.conditions,null,2)}</pre></details>}
    {step ? <>
      <div className="architecture-nav-actions">
        <button type="button" disabled={!index} onClick={()=>setIndex(index-1)}>Previous step</button>
        <select aria-label="Recorded rule" value={index} onChange={e=>setIndex(Number(e.target.value))}>
          {trace.steps.map((s,i)=><option value={i} key={i}>{i+1} · {s.ruleId}</option>)}
        </select>
        <button type="button" disabled={index>=trace.steps.length-1} onClick={()=>setIndex(index+1)}>Next step</button>
      </div>
      <div aria-live="polite">
        <h4>{step.ruleId} · {step.checkStatus}</h4>
        <p>{step.explanation}</p>
        <strong>Before</strong><pre className="architecture-json">{stageText(step.before)}</pre>
        <strong>After</strong><pre className="architecture-json">{stageText(step.after)}</pre>
      </div>
      <details><summary>Rule details and hashes</summary><pre className="architecture-json">{JSON.stringify(step,null,2)}</pre></details>
    </> : <p>No intermediate rule applications recorded.</p>}
    <details><summary>Native output</summary><pre className="architecture-json">{trace.resultIncluded ? JSON.stringify(trace.result,null,2) : "Omitted by budget"}</pre></details>
    <button type="button" onClick={()=>setMessage(replay(trace))}>Replay trace</button>
    <p role="status">{message}</p>
    <small>Replay tests reproducibility. Independent verification checks the mathematics separately.</small>
  </section>;
}
export function AlgorithmExplorer() {
  const [text,setText]=useState("(x^2 + 1)^3");
  const [method,setMethod]=useState<Algorithm>("differentiate");
  const [positive,setPositive]=useState(false);
  const [trace,setTrace]=useState<MathematicalDerivation>();
  const [error,setError]=useState("");
  return <section aria-label="Algorithm execution">
    <h3>Algorithm steps</h3>
    <form className="architecture-nav-actions" onChange={()=>{setTrace(undefined);setError("");}} onSubmit={event=>{
      event.preventDefault();
      try {setTrace(traceAlgorithm(text,method,positive?"positive":"real"));}
      catch(e){setError((e as Error).message);}
    }}>
      <MathExpressionEditor label="Expression" value={text} onChange={value=>{setText(value);setTrace(undefined);setError("");}}/>
      <select aria-label="Algorithm" value={method} onChange={e=>setMethod(e.target.value as Algorithm)}>
        {algorithms.map(m=><option key={m}>{m}</option>)}
      </select>
      {["differentiate","simplify"].includes(method) && <label><input type="checkbox" checked={positive}
        onChange={e=>setPositive(e.target.checked)}/> Assume x &gt; 0</label>}
      <button type="submit">Record steps</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {trace && <TraceInspector key={trace.traceHash} trace={trace}/>}
  </section>;
}
