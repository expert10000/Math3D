import {useEffect,useRef,useState} from "react";
import {geometryClasses,maxGeometryPairs,type MeshGeometryReport,type MeshInput,type Graph2DAuthoringAction} from "@math3d/core";
import GeometryWorker from "../workers/meshGeometryWorker.ts?worker&inline";
import {GeometryPairPreview,type GeometryPlane} from "./GeometryPairPreview";
import {GeometryIssuePlot} from "../graph2d/GeometryIssuePlot";
import type {GeometryFilter} from "../graph2d/meshGeometrySeries";
import {saveMeshGeometryArchive,type GeometryState} from "../graph2d/meshGeometryArchive";
import type {ClosedMeshView} from "../graph2d/closedMeshArchive";
import {planeDownload} from "../graph2d/PlaneActions";
import {meshNumber} from "./ClosedMeshDiagnostics";
type Props={mesh:MeshInput;view:ClosedMeshView;restored?:GeometryState;commit?:(a:Graph2DAuthoringAction)=>void};
export function MeshGeometryPanel({mesh,commit,view,restored}:Props){
  const [budget,setBudget]=useState(restored?.report.budget??100000),[report,setReport]=useState<MeshGeometryReport|undefined>(restored?.report),[selected,setSelected]=useState(restored?.selected??""),[plane,setPlane]=useState<GeometryPlane>(restored?.plane??"xy");
  const [filter,setFilter]=useState<GeometryFilter>(restored?.filter??"all"),[component,setComponent]=useState<number|null>(restored?.component??null);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const worker=useRef<Worker|null>(null);
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  const stop=()=>{worker.current?.terminate();worker.current=null;setBusy(false);};
  function run(){
    stop();setError("");setReport(undefined);setSelected("");setFilter("all");setComponent(null);
    try{
      const w=new GeometryWorker();worker.current=w;setBusy(true);
      w.onmessage=({data})=>{if(worker.current!==w)return;stop();if(data.error){setError(data.error);return;}const r=data.report as MeshGeometryReport;setReport(r);setSelected(r.issues[0]?.id??"");};
      w.onerror=()=>{if(worker.current===w){stop();setError("Geometric diagnostic worker failed");}};
      w.postMessage({mesh,budget});
    }catch(e){stop();setError((e as Error).message);}
  }
  const issue=report?.issues.find(i=>i.id===selected);
  return <details open={restored?true:undefined}>
    <summary>Geometric mesh diagnostics</summary>
    <section aria-label="Geometric mesh diagnostics">
      <p>Bounded numerical search of nonadjacent indexed triangles. Shared-vertex pairs are excluded; containment and solid certification are not checked. This result is independent of the oriented-shell volume check.</p>
      <label>Pair search budget <select aria-label="Geometric pair budget" value={budget} disabled={busy} onChange={e=>{stop();setBudget(+e.target.value);setReport(undefined);setSelected("");setFilter("all");setComponent(null);setError("");}}>
        <option value="1">1 (partial-search demonstration)</option><option value="10000">10,000</option><option value="100000">100,000</option><option value={maxGeometryPairs}>500,000</option>
      </select></label>
      <button type="button" disabled={busy} onClick={run}>Run geometric diagnostics</button>{" "}{busy&&<button type="button" onClick={()=>{stop();setError("Search cancelled; no completed report");}}>Cancel geometric diagnostic</button>}
      {busy&&<p role="status">Examining bounded triangle pairs…</p>}
      {error&&<p role="alert">{error}</p>}
      {report&&<>
        <p data-testid="geometry-search-state">{report.complete?"Search completed within scope":"Search incomplete · pair budget exhausted"} · {report.issueCount} reported pair issues{report.truncated?" · issue list capped":""}</p>
        <dl><dt>Pair checks</dt><dd>{report.examined}/{report.budget}</dd><dt>Broad-phase pruned</dt><dd>{report.pruned}</dd><dt>Shared-vertex excluded</dt><dd>{report.excludedAdjacency}</dd><dt>Unvisited pairs</dt><dd>{report.unvisitedPairs}</dd><dt>Degenerate faces</dt><dd>{report.degenerateFaces.length}</dd>{geometryClasses.map(c=><div key={c}><dt>{c}</dt><dd data-testid={"geometry-count-"+c}>{report.counts[c]}</dd></div>)}</dl>
        <p>{report.issueCount===0&&report.complete&&!report.degenerateFaces.length?"No nonadjacent pair issues detected in this numerical search.":"Inspect findings and unresolved evidence."} Not a proof of geometric validity or a volume certificate.</p>
        <div style={{overflowX:"auto"}}><table aria-label="Geometric components"><thead><tr><th>Component</th><th>Faces</th><th>Boundary / nonmanifold / winding edges</th><th>Signed volume (u³)</th><th>Orientation</th><th>Crossing / overlap / contact / unresolved</th></tr></thead><tbody>{report.components.slice(0,100).map(c=><tr key={c.id}><td>{c.id}</td><td>{c.faceCount}</td><td>{c.boundaryEdges} / {c.nonManifoldEdges} / {c.windingEdges}</td><td>{meshNumber(c.signedVolume)}</td><td>{c.orientation}</td><td>{geometryClasses.map(k=>c.counts[k]).join(" / ")}</td></tr>)}</tbody></table></div>
        {report.components.length>100&&<p>First 100 of {report.components.length} components displayed.</p>}
        <GeometryIssuePlot key={report.meshChecksum+":"+report.budget} report={report} selected={selected} select={setSelected} commit={commit} filter={filter} setFilter={setFilter} component={component} setComponent={setComponent}/>
        {report.issues.length>0&&<label>Face pair <select aria-label="Geometric face pair" value={selected} onChange={e=>setSelected(e.target.value)}>{report.issues.map(i=><option key={i.id} value={i.id}>{i.faceA} / {i.faceB} · {i.classification}</option>)}</select></label>}
        {issue&&<GeometryPairPreview mesh={mesh} issue={issue} plane={plane} setPlane={setPlane}/>}
        <p>Installed Windows / Android and external engine qualification: unverified.</p>
        <button type="button" onClick={()=>{try{planeDownload("mesh-geometric-diagnostics.json",saveMeshGeometryArchive(view,{report,selected,plane,filter,component}));}catch(e){setError((e as Error).message);}}}>Save geometric diagnostic archive</button>
      </>}
    </section>
  </details>;
}
