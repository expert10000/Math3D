import {compareQuantum} from "../kernel/wolframQuantum";
import {recordStudy} from "../kernel/studyHistory";
import {useEffect,useRef,useState} from "react";
import type {Request} from "@math3d/core/mathExecution";
import type {Policy,Inventory} from "../kernel/mathRuntime";
import {compareProviders,unavailable} from "../kernel/providerComparison";
import {compareNativeNumerics} from "../kernel/wolframNumerical";
import {compareEvolution} from "../kernel/wolframEvolution";
import {compareProfile,independentProfiles} from "../kernel/wolframProfiles";
import {MathCheck} from "./MathCheck";

export function NativeStudyComparison({request,policy,inventory}:{request:Request|null;policy:Policy;inventory:Inventory}){
  const [results,setResults]=useState<Awaited<ReturnType<typeof compareProviders>>>();
  const [reference,setReference]=useState<{name:string;passes:boolean;rows:ReturnType<typeof compareNativeNumerics>["rows"]}>();
  const loadId=useRef(0);
  const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{loadId.current++;controller.current?.abort();},[]);
  const blocked=request?unavailable("native",request,policy,inventory)??unavailable("wolfram",request,policy,inventory):"Choose a supported input.";
  async function compare(){
    if(!request||blocked||controller.current)return;
    const job=controller.current=new AbortController();
    setBusy(true);setResults(undefined);setMessage("");
    try{
      const rows=await compareProviders(request,policy,inventory,window.mathExecution,job.signal,["native","wolfram"]);
      if(!job.signal.aborted){
        setResults(rows);
        recordStudy("Provider comparison",request,rows.map(r=>({provider:r.provider,result:r.run?.primary.output,check:r.result})),
          rows.find(r=>r.comparison)?.comparison?.status??"unavailable","Native + Wolfram");
      }
    }catch(e){if(!job.signal.aborted)setMessage(String(e));}
    finally{controller.current=null;setBusy(false);}
  }
  async function load(file:File){
    const id=++loadId.current;
    setReference(undefined);setMessage("");
    try{
      if(file.size>65536)throw Error("Oversized reference.");
      const record=JSON.parse(await file.text());
      if(loadId.current!==id)return;
      if(record?.schemaVersion!==1||typeof record.name!=="string")throw Error("Choose a supported reference receipt.");
      const name=record.name,wire=record.result?.wire;
      const profile=independentProfiles.find(kind=>kind===name);
      const result=name==="numerical-reference"?compareNativeNumerics(wire):
        name==="oscillator"||name==="heat"?compareEvolution(name,wire):
        name==="quantum"?compareQuantum(wire):profile?compareProfile(profile,wire):null;
      if(!result)throw Error("Unsupported reference receipt.");
      setReference({name,rows:result.rows,passes:result.passes});
      recordStudy("Comparison · "+name,result.wire,result.rows,result.passes?"agreement":"discrepancy","Native + imported reference");
    }catch(e){if(loadId.current===id)setMessage(String(e));}
  }
  return <details className="lab-card native-study"><summary>Native and Wolfram · Side by side</summary>
    <p>Run the same Kernel Lab input on both engines, with fallback disabled.</p>
    <button type="button" className="lab-run" disabled={busy||!!blocked} onClick={()=>void compare()}>
      {busy?"Comparing…":"Compare current operation"}</button>
    {busy&&<button type="button" onClick={()=>controller.current?.abort()}>Cancel</button>}
    {blocked&&<p>{blocked}</p>}
    {results&&<><div className="pair">{results.map(row=><article key={row.provider}>
      <strong>{row.provider} · {row.run?.primary.backendVersion}</strong>
      <pre>{JSON.stringify(row.run?.primary.output.value,null,2)}</pre>
      <MathCheck result={row.result}/>
    </article>)}</div>
    {results.map(r=>r.comparison&&<MathCheck key={r.provider} result={r.comparison}/>)}</>}
    <h4>Offline numerical comparison</h4>
    <p>Import numerical-reference.json, oscillator.json, heat.json, contour.json, transform.json, optimum.json, statistics.json or quantum.json.
      Native recomputes the selected study. An imported file does not establish its origin.</p>
    <input type="file" accept=".json" aria-label="Wolfram numerical reference" onChange={e=>{
      const file=e.target.files?.[0];if(file)void load(file);e.target.value="";
    }}/>
    {reference&&<><p>{reference.name} · {reference.passes?"Agreement within tolerance":"Discrepancy"} · imported reference</p>
      <div className="ledger"><table><thead><tr><th>Quantity</th><th>Native</th><th>Wolfram</th><th>|Δ|</th><th>Limit</th></tr></thead>
        <tbody>{reference.rows.map(r=><tr key={r.quantity}><td>{r.passes?"✓":"×"} {r.quantity}</td>
          <td>{r.native.toPrecision(8)}</td><td>{r.wolfram.toPrecision(8)}</td><td>{r.error.toExponential(2)}</td><td>{r.tolerance}</td></tr>)}</tbody>
      </table></div></>}
    {message&&<p role="alert">{message}</p>}
  </details>;
}
