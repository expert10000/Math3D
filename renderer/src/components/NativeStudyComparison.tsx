import {recordStudy} from "../kernel/studyHistory";
import {useEffect,useRef,useState} from "react";
import type {Request} from "@math3d/core/mathExecution";
import type {Policy,Inventory} from "../kernel/mathRuntime";
import {compareProviders,unavailable} from "../kernel/providerComparison";
import {compareNativeNumerics} from "../kernel/wolframNumerical";
import {MathCheck} from "./MathCheck";

export function NativeStudyComparison({request,policy,inventory}:{request:Request|null;policy:Policy;inventory:Inventory}){
  const [results,setResults]=useState<Awaited<ReturnType<typeof compareProviders>>>();
  const [reference,setReference]=useState<ReturnType<typeof compareNativeNumerics>>();
  const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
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
    setReference(undefined);setMessage("");
    try{
      if(file.size>65536)throw Error("Oversized reference.");
      const record=JSON.parse(await file.text());
      if(record?.name!=="numerical-reference"||record.schemaVersion!==1)throw Error("Choose numerical-reference.json.");
      const result=compareNativeNumerics(record.result.wire);
      setReference(result);
      recordStudy("Numerical comparison",result.wire,result.rows,result.passes?"agreement":"discrepancy","Native + imported reference");
    }catch(e){setMessage(String(e));}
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
    <p>Import numerical-reference.json to recompute the 3 × 2 diagonal example (3, 2), exponential event and bounded minimum.</p>
    <input type="file" accept=".json" aria-label="Wolfram numerical reference" onChange={e=>{
      const file=e.target.files?.[0];if(file)void load(file);e.target.value="";
    }}/>
    {reference&&<><p>{reference.passes?"Agreement within tolerance":"Discrepancy"} · imported reference</p>
      <div className="ledger"><table><thead><tr><th>Quantity</th><th>Native</th><th>Wolfram</th><th>|Δ|</th><th>Limit</th></tr></thead>
        <tbody>{reference.rows.map(r=><tr key={r.quantity}><td>{r.passes?"✓":"×"} {r.quantity}</td>
          <td>{r.native.toPrecision(8)}</td><td>{r.wolfram.toPrecision(8)}</td><td>{r.error.toExponential(2)}</td><td>{r.tolerance}</td></tr>)}</tbody>
      </table></div></>}
    {message&&<p role="alert">{message}</p>}
  </details>;
}
