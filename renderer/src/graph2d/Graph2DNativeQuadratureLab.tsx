import { useEffect, useMemo, useRef, useState } from "react";
import { integrateGraph2DNativeQuadrature, type MathematicalQuadratureMethod, type MathematicalQuadratureResult,
  type MathematicalQuadratureSettings, type Graph2DCalculusPreview } from "@math3d/core";
import { CalculusExport, CalculusField, calculusNumber, calculusDefaultBounds, displayCalculusNumber,
  useCalculusPreview, type CalculusLabProps } from "./graph2dCalculusControls";
import type { QuadratureJob, QuadratureReply } from "./graph2dNativeQuadratureWorker";

const labels: Record<MathematicalQuadratureMethod, string> = { trapezoid: "Composite trapezoid", simpson: "Composite Simpson", "adaptive-simpson": "Adaptive Simpson" };
export function Graph2DNativeQuadratureLab({ document, object, onPreview }: CalculusLabProps) {
  const defaults = calculusDefaultBounds(object.domain, 0, 1);
  const [method, setMethod] = useState<MathematicalQuadratureMethod>("adaptive-simpson");
  const [lower, setLower] = useState(defaults.min), [upper, setUpper] = useState(defaults.max);
  const [tol, setTol] = useState("1e-8"), [budget, setBudget] = useState("16385");
  const key = JSON.stringify([document.identity.structuralHash, object.id, method, lower, upper, tol, budget]);
  const [stored, setStored] = useState<{ key: string; result: MathematicalQuadratureResult } | null>(null);
  const [message, setMessage] = useState<string | null>(null), [running, setRunning] = useState(false);
  const [selected, setSelected] = useState(0), [step, setStep] = useState(0);
  const active = useRef<Worker | null>(null), timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => { active.current?.terminate(); active.current = null; if (timeout.current !== null) clearTimeout(timeout.current); timeout.current = null; };
  useEffect(() => { setRunning(false); setMessage(null); return stop; }, [key]);
  const result = stored?.key === key ? stored.result : null;
  const panel = result?.panels[selected], history = result?.trace[step];
  const preview = useMemo<Graph2DCalculusPreview | null>(() => {
    if (!result?.panels.length) return result?.invalidSample ? { boundaries: [result.invalidSample.x] } : null;
    const visible = result.panels.length > 512 ? (panel ? [panel] : []) : result.panels;
    return { fills: visible.map(p => [{ x: p.a, y: 0 }, ...p.samples, { x: p.b, y: 0 }]),
      boundaries: panel ? [panel.a, panel.b] : [], points: panel?.samples ?? [] };
  }, [result, panel]);
  useCalculusPreview(preview, onPreview);
  const run = () => {
    stop(); setStored(null); setMessage(null);
    const settings: Omit<MathematicalQuadratureSettings, "domain"> = { method, lower: calculusNumber(lower), upper: calculusNumber(upper),
      absoluteTolerance: calculusNumber(tol), maxEvaluations: calculusNumber(budget) };
    const job: QuadratureJob = { document, objectId: object.id, settings };
    const publish = (reply: QuadratureReply) => {
      stop(); setRunning(false);
      if ("result" in reply) { setStored({ key, result: reply.result }); setSelected(0); setStep(Math.max(0, reply.result.trace.length - 1)); }
      else setMessage(reply.error);
    };
    if (typeof Worker !== "undefined") {
      try {
        const worker = new Worker(new URL("./graph2dNativeQuadratureWorker.ts", import.meta.url), { type: "module" });
        active.current = worker; setRunning(true);
        worker.onmessage = ({ data }: MessageEvent<QuadratureReply>) => { if (active.current === worker) publish(data); };
        worker.onerror = () => { if (active.current === worker) publish({ error: "Quadrature worker failed." }); };
        timeout.current = setTimeout(() => { if (active.current === worker) publish({ error: "Quadrature worker time limit reached." }); }, 3000);
        worker.postMessage(job); return;
      } catch { stop(); }
    }
    try { publish({ result: integrateGraph2DNativeQuadrature(document, object.id, settings, { deadlineMs: Date.now() + 200 }) }); }
    catch (e) { publish({ error: e instanceof Error ? e.message : "Native quadrature failed." }); }
  };
  return <section aria-label="Native quadrature and convergence" data-testid="graph2d-native-quadrature-lab">
    <label className="graph2d-calculus-field">Method<select value={method} onChange={e => setMethod(e.target.value as MathematicalQuadratureMethod)}>
      {Object.entries(labels).map(([m, label]) => <option key={m} value={m}>{label}</option>)}
    </select></label>
    <div className="graph2d-calculus-fields">
      <CalculusField label="Lower bound" value={lower} onChange={setLower}/>
      <CalculusField label="Upper bound" value={upper} onChange={setUpper}/>
      <CalculusField label="Absolute tolerance" value={tol} onChange={setTol}/>
      <CalculusField label="Evaluation budget" value={budget} onChange={setBudget} min={1} max={16385} step={1}/>
    </div>
    <p className="graph2d-calculus-note">Finite closed interval · signed integral · estimated error is not a certified bound.</p>
    <div className="graph2d-calculus-buttons">
      <button type="button" disabled={running} onClick={run}>Integrate natively</button>
      {running && <button type="button" onClick={() => { stop(); setRunning(false); setMessage("Quadrature cancelled."); }}>Cancel</button>}
    </div>
    {running && <p role="status">Evaluating native quadrature…</p>}{message && <p role="status">{message}</p>}
    {result && <>
      <p role="status"><strong>{result.status}</strong> · {result.reason}</p>
      <dl className="graph2d-calculus-metrics">
        <div><dt>{result.value === null ? "Last complete estimate (unqualified)" : "Integral estimate"}</dt><dd>{displayCalculusNumber(result.estimate)}</dd></div>
        <div><dt>Estimated error</dt><dd>{displayCalculusNumber(result.errorEstimate)}</dd></div>
        <div><dt>Evaluations</dt><dd>{result.evaluations}</dd></div>
        <div><dt>Off-grid probes</dt><dd>{result.probeEvaluations}</dd></div>
        <div><dt>Rejected checks</dt><dd>{result.rejectedChecks}</dd></div>
      </dl>
      {result.samplingWarning && <p role="note">{result.samplingWarning}</p>}
      {result.invalidSample && <p role="alert">Invalid sample at x = {displayCalculusNumber(result.invalidSample.x)} · {result.invalidSample.code}: {result.invalidSample.message}</p>}
      <p>{result.exactComparison ? <>B05 exact polynomial reference: {result.exactComparison.value.kind === "integer" ? result.exactComparison.value.value :
        result.exactComparison.value.numerator + "/" + result.exactComparison.value.denominator} · absolute difference {displayCalculusNumber(result.exactComparison.absoluteDifference)}</> :
        "B05 exact reference unavailable for this expression or result (rounded decimal leaves are not promoted to exact constants)."}</p>
      {history && <><label className="graph2d-calculus-field">Refinement {step + 1} of {result.trace.length}
        <input aria-label="Quadrature refinement" type="range" min={0} max={result.trace.length - 1} value={step} onChange={e => setStep(Number(e.target.value))}/></label>
        <table className="graph2d-calculus-table"><thead><tr><th>Step</th><th>Panels</th><th>Estimate</th><th>Error</th></tr></thead>
          <tbody>{result.trace.slice(Math.max(0, step - 3), step + 4).map(r => <tr key={r.iteration}><td>{r.iteration}</td><td>{r.panels}</td><td>{displayCalculusNumber(r.estimate)}</td><td>{displayCalculusNumber(r.errorEstimate)}</td></tr>)}</tbody></table>
        {history.split && <p>Split [{displayCalculusNumber(history.split.a)}, {displayCalculusNumber(history.split.b)}] · depth {history.split.depth}</p>}
      </>}
      {panel && <><label className="graph2d-calculus-field">Final panel {selected + 1} of {result.panels.length}
        <input aria-label="Quadrature panel" type="range" min={0} max={result.panels.length - 1} value={selected} onChange={e => setSelected(Number(e.target.value))}/></label>
        <p>Panel contribution (ascending bounds): {displayCalculusNumber(panel.estimate)} · estimated local error {displayCalculusNumber(panel.errorEstimate)}.</p>
        <p className="graph2d-calculus-note">Sampled area polygons are illustrative, not the Simpson polynomial. {result.panels.length > 512 ? "Only the selected panel is drawn for large partitions." : "Selected panel boundaries and samples are highlighted."}</p></>}
      <CalculusExport name="native-quadrature" document={document} object={object} value={result}/>
    </>}
  </section>;
}
