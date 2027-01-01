import { useEffect, useRef, useState } from "react";
import type { VectorField3DClipBounds, VectorField3DDocument } from "@math3d/core";
import type { extractFieldVortexCandidates } from "./fieldVortexCores";
import type { FieldPointOverlay } from "./FieldFtleMap";
import { runScientificReduction } from "./runFieldTimeline";

type Scan = ReturnType<typeof extractFieldVortexCandidates>;
export function FieldVortexControls({ document, clip, show, pick }: {
  document: VectorField3DDocument; clip: VectorField3DClipBounds;
  show: (points: readonly FieldPointOverlay[]) => void; pick: (point: FieldPointOverlay["position"]) => void;
}) {
  const [axis, setAxis] = useState<0 | 1 | 2>(2);
  const [result, setResult] = useState<Scan>();
  const [status, setStatus] = useState("");
  const cancel = useRef<AbortController | null>(null);
  const generation = JSON.stringify([document.identity, clip]);
  useEffect(() => { setResult(undefined); setStatus(""); show([]); return () => cancel.current?.abort(); }, [generation]);
  const run = async () => {
    cancel.current?.abort(); const job = new AbortController(); cancel.current = job;
    setResult(undefined); show([]); setStatus("Scanning for transverse maxima…");
    try {
      const scan = await runScientificReduction<Scan>({ vortexCandidates: [document, clip, axis, 9, 1e-6] }, job.signal);
      if (job.signal.aborted) return;
      setResult(scan); setStatus(`${scan.candidates.length} core candidates · ${scan.valid}/${scan.sampled} valid samples.`);
      show(scan.candidates.map(c => ({ position: c.position, color: "#feab60" })));
    } catch (error) { if (!job.signal.aborted) setStatus(String(error)); }
  };
  return <details className="fex-analysis"><summary>Vortex core scan</summary>
    <label>Transverse to <select value={axis} onChange={event => {
      setAxis(Number(event.target.value) as 0 | 1 | 2); cancel.current?.abort(); setResult(undefined); show([]); setStatus("");
    }}><option value={0}>X</option><option value={1}>Y</option><option value={2}>Z</option></select></label>
    <button type="button" disabled={document.source.field.kind !== "expressions"}
      onClick={() => void run()}>Extract vortex core candidates</button>
    {status.startsWith("Scanning") && <button type="button" onClick={() => {
      cancel.current?.abort(); setStatus("Scan cancelled.");
    }}>Cancel scan</button>}
    <p>Analytic field, 9 × 9 × 9 grid. A candidate is a strict transverse Q maximum with negative λ₂.
      Uniform rotation has no isolated transverse maximum.</p>
    {status && <p role="status">{status}</p>}
    {result && <ol>{result.candidates.map(c => <li key={c.position.join(",")}>
      <button type="button" onClick={() => pick(c.position)}>Probe ({c.position.map(n => n.toPrecision(4)).join(", ")})</button>
      {" "}Q {c.q.toPrecision(4)} · λ₂ {c.lambda2.toPrecision(4)} · transverse contrast {c.contrast.toPrecision(3)}
    </li>)}</ol>}
  </details>;
}
