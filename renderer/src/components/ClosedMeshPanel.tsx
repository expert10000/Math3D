import { IndexedMeshStudy } from "./IndexedMeshStudy";
import { periodicTorus } from "../graph2d/meshFixtures";
import { BooleanStudyPanel } from "./BooleanStudyPanel";
import { SolidStudyPanel } from "./SolidStudyPanel";
import { saveClosedMesh } from "../graph2d/closedMeshArchive";
import { planeDownload } from "../graph2d/PlaneActions";
import { ClosedMeshChart } from "../graph2d/ClosedMeshChart";
import type { ProfileMetric } from "../graph2d/profileMetrics";
import { useEffect, useRef, useState } from "react";
import { exampleBox, combineIndexedMeshes, meshInput, type ClosedMeshVolume, type MeshInput, type SectionVector, type SliceMesh } from "@math3d/core";
import type {ReferenceState} from "../graph2d/meshReferenceArchive";
import type {GeometryState} from "../graph2d/meshGeometryArchive";
import { MeshGeometryPanel } from "./MeshGeometryPanel";
import { MeshReferencePanel } from "./MeshReferencePanel";
import { ClosedMeshDiagnostics, meshNumber } from "./ClosedMeshDiagnostics";
import ClosedMeshWorker from "../workers/closedMeshWorker.ts?worker&inline";
import "./ClosedMeshPanel.css";
const box = exampleBox();
const samples = { box, torus:periodicTorus(), tube:{...box,indices:box.indices.slice(12)}, cavity:combineIndexedMeshes(box,{indices:[...box.indices].reverse(),positions:box.positions.map(x=>x/2)},[.5,.75,1]), nested:combineIndexedMeshes(box,{...box,positions:box.positions.map(x=>x/2)},[.5,.75,1]), overlapping:combineIndexedMeshes(box,box,[1,.5,1]), touching:combineIndexedMeshes(box,box,[2,0,0]), disjoint:combineIndexedMeshes(box,box,[4,0,0]), open: { ...box, indices: box.indices.slice(3) }, reversed: { ...box, indices: box.indices.map((_, i, a) => i % 3 === 0 ? a[i] : i % 3 === 1 ? a[i+1] : a[i-1]) } };
const directions: Record<string, SectionVector> = { z:[0,0,1], x:[1,0,0], diagonal:[1,1,1] };
export function ClosedMeshPanel({ mesh, commit }: { mesh?: SliceMesh; commit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void }) {
  const [fixture, setFixture] = useState<keyof typeof samples | "uploaded">("box");
  const [axis, setAxis] = useState("z"), [slabs, setSlabs] = useState(32);
  const [custom,setCustom]=useState<SectionVector>([1,0,1]);
  const [uploaded,setUploaded]=useState<MeshInput>();
  const [run, setRun] = useState<{ mesh: MeshInput; report: ClosedMeshVolume }>();
  const [geometry,setGeometry]=useState<GeometryState>();
  const [restored,setRestored]=useState<ReferenceState>(),[revision,setRevision]=useState(0);
  const [metric,setMetric]=useState<ProfileMetric>("area");
  const [index, setIndex] = useState(0), [busy, setBusy] = useState(false), [error,setError] = useState("");
  const task = useRef<Worker | null>(null);
  const stop = () => { task.current?.terminate(); task.current = null; setBusy(false); };
  useEffect(() => () => { task.current?.terminate(); task.current = null; }, []);
  useEffect(() => { stop(); setRun(undefined); setRestored(undefined);setGeometry(undefined); setError(""); }, [mesh?.positions, mesh?.indices]);
  function reset() { stop(); setRun(undefined); setRestored(undefined);setGeometry(undefined); setError(""); }
  function measure(file?:File, replay=false,comparison=false,geometric=false) {
    stop(); setError("");
    try {
      const input = mesh ? meshInput(mesh) : file ? undefined : meshInput(fixture === "uploaded" ? uploaded! : samples[fixture]);
      const w = new ClosedMeshWorker();
      task.current = w; setBusy(true);
      w.onerror = () => { if (task.current === w) { stop(); setError("Closed mesh worker failed"); } };
      w.onmessage = ({data}) => {
        if (task.current !== w) return;
        stop();
        if (data.error) setError(data.error);
        else if(data.restored) {
          const v=data.restored;
          if(!mesh) {setUploaded(v.mesh);setFixture("uploaded");}
          setRun({mesh:v.mesh,report:v.report});setRestored(v.reference);setGeometry(v.geometry);setRevision(n=>n+1); setIndex(v.index);setMetric(v.metric);
          setSlabs(v.report.slabs);
          const match=Object.keys(directions).find(k=>directions[k].every((x,i)=>x===v.report.normal[i]));
          setAxis(match??"custom");setCustom(v.report.normal);
        } else {
          if(file&&!mesh) {setUploaded(data.mesh);setFixture("uploaded");}
          setRun({mesh:data.mesh,report:data.report});setRestored(undefined);setGeometry(undefined);setRevision(n=>n+1); setIndex(0);
        }
      };
      w.postMessage({ mesh:input, normal:axis==="custom"?custom:directions[axis], slabs, file, replay, comparison, geometric, locked:mesh?input:undefined });
    } catch (e) { setError((e as Error).message); }
  }
  const source = mesh ?? (fixture==="uploaded"?uploaded:samples[fixture]);
  const r = run?.report, row = r?.rows[index];
  return <details className="closed-mesh-study">
    <summary>Closed mesh volume check</summary>
    <section aria-label="Closed mesh volume study">
      <p>{mesh ? "Live indexed triangles · local coordinates" : fixture==="uploaded" ? "Imported indexed mesh · local coordinates" : fixture==="box"?"Reference indexed mesh · 2 × 3 × 4 box (24 u³)":"Reference fixture · "+fixture}</p>
      {!mesh && <label>Mesh fixture <select aria-label="Closed mesh fixture" value={fixture} disabled={busy} onChange={e => { reset(); setFixture(e.target.value as keyof typeof samples | "uploaded"); }}>
        <option value="box">Closed box</option><option value="torus">Periodic torus</option><option value="tube">Open tube</option><option value="cavity">Box with cavity</option><option value="open">Open box</option><option value="reversed">Inward box</option><option value="overlapping">Overlapping boxes</option><option value="touching">Touching boxes</option><option value="nested">Nested boxes</option><option value="disjoint">Disjoint boxes</option>{uploaded&&<option value="uploaded">Imported mesh</option>}
      </select></label>}
      <label>Slice normal <select aria-label="Closed mesh normal" value={axis} disabled={busy} onChange={e=>{reset();setAxis(e.target.value);}}>
        <option value="z">Z</option><option value="x">X</option><option value="diagonal">(1, 1, 1)</option><option value="custom">Custom</option>
      </select></label>
      {axis==="custom"&&custom.map((v,i)=><label key={i}>Normal {"xyz"[i]} <input aria-label={"Closed normal "+"xyz"[i]} type="number" step="any" value={v} disabled={busy} onChange={e=>{reset();setCustom(old=>old.map((x,j)=>j===i?+e.target.value:x) as SectionVector);}}/></label>)}
      <label>Slab count <select aria-label="Closed mesh slab count" value={slabs} disabled={busy} onChange={e=>{reset();setSlabs(+e.target.value);}}>
        {[16,32,64].map(n=><option key={n}>{n}</option>)}
      </select></label>
      <p><button type="button" disabled={busy} onClick={()=>measure()}>Check closed mesh</button>{" "}{busy && <button type="button" onClick={stop}>Cancel mesh check</button>}</p>
      {!mesh&&<label>Import mesh JSON <input aria-label="Import indexed mesh" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)measure(f);e.target.value="";}}/></label>}
      {source && <IndexedMeshStudy source={source} locked={!!mesh} commit={commit}/>}
      {source && <SolidStudyPanel source={source} locked={!!mesh} commit={commit}/>}
      {source && <BooleanStudyPanel source={source} locked={!!mesh} commit={commit}/>}
      <label>Reopen mesh volume archive <input aria-label="Reopen mesh volume archive" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)measure(f,true);e.target.value="";}}/></label>
      <label>Reopen mesh comparison archive <input aria-label="Reopen mesh comparison archive" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)measure(f,false,true);e.target.value="";}}/></label>
      <label>Reopen geometric diagnostic archive <input aria-label="Reopen geometric diagnostic archive" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)measure(f,false,false,true);e.target.value="";}}/></label>
      {busy && <p role="status">Measuring oriented shell and parallel sections…</p>}
      {error && <p role="alert">{error}</p>}
      {r && <>
        <ClosedMeshDiagnostics report={r}/>
        <MeshGeometryPanel live={mesh} key={revision} mesh={run!.mesh} view={{...run!,index,metric}} restored={geometry} commit={commit}/>
        {r.shell.volume!==null&&r.rows.length===r.slabs&&<MeshReferencePanel restored={restored} revision={revision} nativeMetric={metric} mesh={run!.mesh} report={r} index={index} select={setIndex} commit={commit}/>}
        <button type="button" disabled={busy} onClick={()=>planeDownload("closed-mesh-volume.json",saveClosedMesh({...run!,index,metric}))}>Save mesh volume archive</button>
        {row && <>
          <p>Plane offsets use origin ({r.origin.map(x=>meshNumber(x)).join(", ")}), direction ({r.direction.map(x=>meshNumber(x)).join(", ")}).</p>
          <label>Mesh slab {index + 1} of {r.rows.length}<input type="range" aria-label="Closed mesh selected slab" min="1" max={r.rows.length} step="1" value={index+1} onChange={e=>setIndex(+e.target.value-1)}/></label>
          <ClosedMeshChart report={r} index={index} select={setIndex} metric={metric} setMetric={setMetric} commit={commit}/>
          <p data-testid="closed-mesh-selected">Offset {meshNumber(row.distance)} · {row.status} · area {meshNumber(row.area)} u² · perimeter {meshNumber(row.perimeter)} u · contribution {meshNumber(row.contribution)} u³</p>
        </>}
      </>}
    </section>
  </details>;
}
