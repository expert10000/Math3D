import { useEffect, useRef, useState } from "react";
import type { VectorField3DClipBounds, VectorField3DDocument } from "@math3d/core";
import type { extractFieldVortexCandidates } from "./fieldVortexCores";
import type { FieldPointOverlay } from "./FieldFtleMap";
import { runScientificReduction } from "./runFieldTimeline";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";

type Scan = ReturnType<typeof extractFieldVortexCandidates>;
export type VortexDisplay = Readonly<{ points: readonly FieldPointOverlay[];
  traces: readonly (readonly FieldPointOverlay["position"][])[] }>;
export function FieldVortexControls({ document, clip, show, pick }: {
  document: VectorField3DDocument; clip: VectorField3DClipBounds;
  show: (overlay: VortexDisplay | null) => void; pick: (point: FieldPointOverlay["position"]) => void;
}) {
  const [axis, setAxis] = useState<0 | 1 | 2>(2);
  const [resolution, setResolution] = useState(9);
  const [contrast, setContrast] = useState(1e-6);
  const [shift, setShift] = useState(Math.SQRT2);
  const [result, setResult] = useState<Scan>();
  const [status, setStatus] = useState("");
  const cancel = useRef<AbortController | null>(null);
  const generation = JSON.stringify([document.identity, clip, axis, resolution, contrast, shift]);
  useEffect(() => {
    setResult(undefined); setStatus(""); show(null);
    return () => { cancel.current?.abort(); show(null); };
  }, [generation, show]);
  const run = async () => {
    cancel.current?.abort(); const job = new AbortController(); cancel.current = job;
    setResult(undefined); show(null); setStatus("Scanning for transverse maxima…");
    try {
      const scan = await runScientificReduction<Scan>({
        vortexCandidates: [document, clip, axis, resolution, contrast, shift],
      }, job.signal);
      if (job.signal.aborted) return;
      setResult(scan);
      setStatus(`${scan.candidates.length} core candidates · ${scan.traces.length} core traces · ${scan.valid}/${scan.sampled} valid samples.`);
      show({ points: scan.candidates.map(c => ({ position: c.position, color: "#feab60" })),
        traces: scan.traces.map(trace => trace.map(index => scan.candidates[index]!.position)) });
    } catch (error) { if (!job.signal.aborted) setStatus(String(error)); }
  };
  return <details className="fex-analysis"><summary>Vortex core scan</summary>
    <label>Transverse to <select value={axis} onChange={event =>
      setAxis(Number(event.target.value) as 0 | 1 | 2)}>
      <option value={0}>X</option><option value={1}>Y</option><option value={2}>Z</option></select></label>
    <label>Samples per scan axis <select value={resolution} onChange={event => setResolution(Number(event.target.value))}>
      {[5, 7, 9, 11, 13].map(n => <option key={n}>{n}</option>)}</select></label>
    <label>Minimum Q contrast <input type="number" step="any" min={0} defaultValue={contrast}
      onBlur={event => {
        const value = event.target.valueAsNumber;
        if (Number.isFinite(value) && value >= 0) setContrast(value);
        else event.target.value = String(contrast);
      }} /></label>
    <label>Maximum transverse link <select value={shift} onChange={event => setShift(Number(event.target.value))}>
      <option value={0}>Same grid column</option><option value={1}>One cell</option>
      <option value={Math.SQRT2}>One diagonal</option><option value={2}>Two cells</option></select></label>
    <button type="button" disabled={document.source.field.kind !== "expressions" || status.startsWith("Scanning")}
      onClick={() => void run()}>Extract vortex core candidates</button>
    {status.startsWith("Scanning") && <button type="button" onClick={() => {
      cancel.current?.abort(); setStatus("Scan cancelled.");
    }}>Cancel scan</button>}
    <p>Strict transverse Q maxima with negative λ₂. Amber lines join unique mutual neighbours in adjacent sampled
      planes. Ambiguous links and gaps break the traces.</p>
    {status && <p role="status">{status}</p>}
    {result && <><button type="button" onClick={() => downloadGraph2DResultJson("field-vortex-core-scan.json",
      { format: "math3d.field-vortex-core-scan", version: 1, ...result,
        scientificSource: document.source })}>Export core scan</button>
    <p>Q and λ₂ in {result.qUnit}. Trace indices refer to sampled candidates.</p>
    <ol>{result.candidates.map(c => <li key={c.gridIndex.join(",")}>
      <button type="button" onClick={() => pick(c.position)}>Probe ({c.position.map(n => n.toPrecision(4)).join(", ")})</button>
      {" "}Q {c.q.toPrecision(4)} · λ₂ {c.lambda2.toPrecision(4)} · transverse contrast {c.contrast.toPrecision(3)}
    </li>)}</ol></>}
  </details>;
}
