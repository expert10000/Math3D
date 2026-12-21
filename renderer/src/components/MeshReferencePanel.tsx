import { useEffect,useMemo,useRef,useState } from "react";
import { meshReferenceRequest,serializeMeshReferenceRequest,compareMeshReference,validateMeshReference,providerNames,defaultMeshTolerance,type MeshReferenceReceipt,type MeshReferenceProvider,type MeshComparisonCell,type ClosedMeshVolume,type MeshInput,type Graph2DAuthoringAction,type nativeMeshConvergence,type MeshReferenceRequest } from "@math3d/core";
import { planeDownload } from "../graph2d/PlaneActions";
import { meshNumber } from "./ClosedMeshDiagnostics";
import { profileMetrics,type ProfileMetric } from "../graph2d/profileMetrics";
import { saveMeshReferenceArchive,type ReferenceState } from "../graph2d/meshReferenceArchive";
import type { ReferenceMode } from "../graph2d/meshReferenceSeries";
import { MeshReferenceChart } from "../graph2d/MeshReferenceChart";
import ReferenceWorker from "../workers/meshReferenceWorker.ts?worker&inline";
type Props={restored?:ReferenceState;revision:number;nativeMetric:ProfileMetric;mesh:MeshInput;report:ClosedMeshVolume;index:number;select:(n:number)=>void;commit?:(a:Graph2DAuthoringAction)=>void};
export function MeshReferencePanel(props:Props){
  const request=useMemo(()=>meshReferenceRequest(props.mesh,props.report),[props.mesh,props.report]);
  return <ReferenceStudy key={request.planId+":"+props.revision} {...props} request={request}/>;
}
function Cell({name,cell}:{name:string;cell:MeshComparisonCell}){
  return <tr><th scope="row">{name}</th><td>{meshNumber(cell.native)}</td><td>{meshNumber(cell.reference)}</td><td>{meshNumber(cell.absoluteDelta)}</td><td>{cell.relativeDelta===null?"Unavailable":meshNumber(100*cell.relativeDelta)+"%"}</td><td>{cell.status}</td></tr>;
}
function ReferenceStudy({mesh,report,request,index,select,commit,restored,nativeMetric}:Props&{request:MeshReferenceRequest}){
  const [receipts,setReceipts]=useState<Partial<Record<MeshReferenceProvider,MeshReferenceReceipt>>>(restored?.receipts??{});
  const [provider,setProvider]=useState<MeshReferenceProvider>(restored?.provider??"sage");
  const [error,setError]=useState(""),[metric,setMetric]=useState<ProfileMetric>(restored?.metric??"area"),[mode,setMode]=useState<ReferenceMode>(restored?.mode??"reference");
  const [convergence,setConvergence]=useState<ReturnType<typeof nativeMeshConvergence> | undefined>(restored?.convergence),[busy,setBusy]=useState(false);
  const reading=useRef(0),worker=useRef<Worker|null>(null);
  useEffect(()=>()=>{reading.current++;worker.current?.terminate();},[]);
  const receipt=receipts[provider],result=useMemo(()=>receipt?compareMeshReference(report,request,receipt):undefined,[report,request,receipt]);
  async function importFile(file:File){
    const token=++reading.current;setError("");
    try{
      if(file.size>128000)throw Error("Oversized reference receipt");
      const r=validateMeshReference(JSON.parse(await file.text()),request);
      if(token!==reading.current)return;
      setReceipts(old=>({...old,[r.provider]:r}));setProvider(r.provider);
    }catch(e){if(token===reading.current)setError((e as Error).message);}
  }
  function stop(){worker.current?.terminate();worker.current=null;setBusy(false);}
  function converge(){
    stop();setError("");setConvergence(undefined);
    try{
      const w=new ReferenceWorker();worker.current=w;setBusy(true);
      w.onmessage=({data})=>{if(worker.current!==w)return;stop();if(data.error)setError(data.error);else setConvergence(data.rows);};
      w.onerror=()=>{if(worker.current===w){stop();setError("Convergence worker failed");}};
      w.postMessage({mesh,normal:report.normal});
    }catch(e){stop();setError((e as Error).message);}
  }
  return <details open={restored?true:undefined}>
    <summary>Mesh provider comparison</summary>
    <section aria-label="Mesh provider comparison">
      <p>Compare the exact indexed mesh and slab plan. Imported receipts are external claims, not proof of live engine execution.</p>
      <button type="button" onClick={()=>planeDownload("closed-mesh-reference-request.json",serializeMeshReferenceRequest(request))}>Download mesh reference request</button>
      <label>Import reference receipt <input aria-label="Import mesh reference receipt" type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];if(f)void importFile(f);e.target.value="";}}/></label>
      <dl>{providerNames.map(p=><div key={p}><dt>{p}</dt><dd>{receipts[p]?"Imported · "+receipts[p]?.version:"No receipt / not run"}</dd></div>)}</dl>
      <label>Reference provider <select aria-label="Mesh reference provider" value={provider} onChange={e=>setProvider(e.target.value as MeshReferenceProvider)}>{providerNames.map(p=><option key={p}>{p}</option>)}</select></label>
      {receipt&&result&&<>
        <p>{receipt.provider} · {receipt.version} · {receipt.algorithm}</p>
        <p data-testid="mesh-reference-counts">{result.counts.agreement} agreement · {result.counts.disagreement} disagreement · {result.counts.missing} missing</p>
        <p>Limit = {defaultMeshTolerance.absolute} + {defaultMeshTolerance.relative} × max(|native|, |reference|). Units follow each quantity.</p>
        <button type="button" onClick={()=>{reading.current++;setReceipts(old=>{const next={...old};delete next[provider];return next;});}}>Remove selected receipt</button>
        <label>Comparison slab {index+1} of {report.rows.length}<input type="range" min="1" max={report.rows.length} value={index+1} aria-label="Reference selected slab" onChange={e=>select(+e.target.value-1)}/></label>
        <label>Comparison quantity <select aria-label="Mesh comparison quantity" value={metric} onChange={e=>setMetric(e.target.value as ProfileMetric)}>{Object.entries(profileMetrics).map(([m,v])=><option key={m} value={m}>{v}</option>)}</select></label>
        <div style={{overflowX:"auto"}}><table aria-label="Mesh comparison values"><thead><tr><th>Quantity</th><th>Native</th><th>Reference</th><th>|Δ|</th><th>Relative</th><th>State</th></tr></thead><tbody>
          <Cell name="Signed volume (u³)" cell={result.signedVolume}/><Cell name="Slice volume (u³)" cell={result.sliceVolume}/><Cell name={profileMetrics[metric]} cell={result.rows[index][metric]}/>
        </tbody></table></div>
        <MeshReferenceChart comparison={result} metric={metric} index={index} select={select} commit={commit} mode={mode} setMode={setMode}/>
      </>}
      <button type="button" disabled={busy} onClick={converge}>Run 16/32/64 native convergence</button>{" "}{busy&&<button type="button" onClick={stop}>Cancel convergence</button>}
      {busy&&<p role="status">Computing native convergence…</p>}
      {convergence&&<><p>Native refinement is not a certified error bound.</p><table aria-label="Native convergence"><thead><tr><th>Slabs</th><th>Signed volume</th><th>Slice volume</th><th>Difference</th></tr></thead><tbody>{convergence.map(r=><tr key={r.slabs}><td>{r.slabs}</td><td>{meshNumber(r.signedVolume)}</td><td>{meshNumber(r.sliceVolume)}</td><td>{meshNumber(r.difference)}</td></tr>)}</tbody></table></>}
      <p>Installed Windows / Android and live external runtime qualification: unverified.</p>
      <button type="button" disabled={busy} onClick={()=>{try{planeDownload("mesh-reference-archive.json",saveMeshReferenceArchive({mesh,report,index,metric:nativeMetric},{receipts,provider,metric,mode,convergence}));}catch(e){setError((e as Error).message);}}}>Save mesh comparison archive</button>
      {error&&<p role="alert">{error}</p>}
    </section>
  </details>;
}
