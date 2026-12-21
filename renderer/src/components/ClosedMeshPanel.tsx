import { ClosedMeshChart } from "../graph2d/ClosedMeshChart";
import type { ProfileMetric } from "../graph2d/profileMetrics";
import { useEffect, useRef, useState } from "react";
import { exampleBox, meshInput, type ClosedMeshVolume, type MeshInput, type SectionVector, type SliceMesh } from "@math3d/core";
import { ClosedMeshDiagnostics, meshNumber } from "./ClosedMeshDiagnostics";
import ClosedMeshWorker from "../workers/closedMeshWorker.ts?worker&inline";
import "./ClosedMeshPanel.css";
const box = exampleBox();
const samples = { box, open: { ...box, indices: box.indices.slice(3) }, reversed: { ...box, indices: box.indices.map((_, i, a) => i % 3 === 0 ? a[i] : i % 3 === 1 ? a[i+1] : a[i-1]) } };
const directions: Record<string, SectionVector> = { z:[0,0,1], x:[1,0,0], diagonal:[1,1,1] };
export function ClosedMeshPanel({ mesh, commit }: { mesh?: SliceMesh; commit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void }) {
  const [fixture, setFixture] = useState<keyof typeof samples>("box");
  const [axis, setAxis] = useState("z"), [slabs, setSlabs] = useState(32);
  const [run, setRun] = useState<{ mesh: MeshInput; report: ClosedMeshVolume }>();
  const [metric,setMetric]=useState<ProfileMetric>("area");
  const [index, setIndex] = useState(0), [busy, setBusy] = useState(false), [error,setError] = useState("");
  const task = useRef<Worker | null>(null);
  const stop = () => { task.current?.terminate(); task.current = null; setBusy(false); };
  useEffect(() => () => { task.current?.terminate(); task.current = null; }, []);
  useEffect(() => { stop(); setRun(undefined); setError(""); }, [mesh?.positions, mesh?.indices]);
  function reset() { stop(); setRun(undefined); setError(""); }
  function measure() {
    stop(); setError("");
    try {
      const input = meshInput(mesh ?? samples[fixture]);
      const w = new ClosedMeshWorker();
      task.current = w; setBusy(true);
      w.onerror = () => { if (task.current === w) { stop(); setError("Closed mesh worker failed"); } };
      w.onmessage = ({data}) => {
        if (task.current !== w) return;
        stop();
        if (data.error) setError(data.error);
        else { setRun({mesh:input,report:data.report}); setIndex(0); }
      };
      w.postMessage({ mesh:input, normal:directions[axis], slabs });
    } catch (e) { setError((e as Error).message); }
  }
  const r = run?.report, row = r?.rows[index];
  return <details className="closed-mesh-study">
    <summary>Closed mesh volume check</summary>
    <section aria-label="Closed mesh volume study">
      <p>{mesh ? "Live indexed triangles · local coordinates" : "Reference indexed mesh · 2 × 3 × 4 box (24 u³)"}</p>
      {!mesh && <label>Mesh fixture <select aria-label="Closed mesh fixture" value={fixture} disabled={busy} onChange={e => { reset(); setFixture(e.target.value as keyof typeof samples); }}>
        <option value="box">Closed box</option><option value="open">Open box</option><option value="reversed">Inward box</option>
      </select></label>}
      <label>Slice normal <select aria-label="Closed mesh normal" value={axis} disabled={busy} onChange={e=>{reset();setAxis(e.target.value);}}>
        <option value="z">Z</option><option value="x">X</option><option value="diagonal">(1, 1, 1)</option>
      </select></label>
      <label>Slab count <select aria-label="Closed mesh slab count" value={slabs} disabled={busy} onChange={e=>{reset();setSlabs(+e.target.value);}}>
        {[16,32,64].map(n=><option key={n}>{n}</option>)}
      </select></label>
      <p><button type="button" disabled={busy} onClick={measure}>Check closed mesh</button>{" "}{busy && <button type="button" onClick={stop}>Cancel mesh check</button>}</p>
      {busy && <p role="status">Measuring oriented shell and parallel sections…</p>}
      {error && <p role="alert">{error}</p>}
      {r && <>
        <ClosedMeshDiagnostics report={r}/>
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
