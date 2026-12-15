import { useEffect, useMemo, useRef, useState } from "react";
import { solveGraph2DNativeRoot, type MathematicalRootMethod, type MathematicalRootResult,
  type MathematicalRootSettings, type Graph2DCalculusPreview } from "@math3d/core";
import { CalculusExport, CalculusField, calculusNumber, calculusDefaultBounds, displayCalculusNumber,
  useCalculusPreview, type CalculusLabProps } from "./graph2dCalculusControls";
import type { RootJob, RootReply } from "./graph2dNativeRootWorker";

const labels: Record<MathematicalRootMethod, string> = { hybrid: "Safeguarded hybrid", bisection: "Bisection", newton: "Newton", secant: "Secant" };
const isBracketed = (m: MathematicalRootMethod) => m === "hybrid" || m === "bisection";
function ConvergencePlot({ result, selected }: { result: MathematicalRootResult; selected: number }) {
  const rows = result.trace;
  if (!rows.length) return null;
  const logs = rows.map(r => Math.log10(Math.max(r.residual, Number.MIN_VALUE)));
  const max = Math.max(0, ...logs), floor = Math.min(max - 1, ...logs.filter((_, i) => rows[i].residual !== 0), -12);
  const points = logs.map((v, i) => ({ x: 8 + i / Math.max(1, logs.length - 1) * 254, y: 8 + (max - Math.max(floor, v)) / (max - floor) * 52 }));
  const p = points[Math.min(selected, points.length - 1)];
  return <figure className="graph2d-calculus-error-plot">
    <figcaption>log₁₀ |f(x)| by recorded sample · zero at plot floor</figcaption>
    <svg viewBox="0 0 270 68" role="img" aria-label="Root convergence residual history">
      <line x1="8" x2="262" y1="60" y2="60"/>
      <path d={points.map((v, i) => (i ? "L" : "M") + v.x + "," + v.y).join(" ")}/>
      <circle cx={p.x} cy={p.y} r="3" fill="#0d9488"/>
    </svg>
    <div><span>First sample</span><span>Last sample</span></div>
  </figure>;
}

export function Graph2DNativeRootLab({ document, object, onPreview }: CalculusLabProps) {
  const defaults = calculusDefaultBounds(object.domain, -3, 3);
  const [method, setMethod] = useState<MathematicalRootMethod>("hybrid");
  const [left, setLeft] = useState(defaults.min), [right, setRight] = useState(defaults.max);
  const [x0, setX0] = useState(String(Math.max(object.domain.min, Math.min(1, object.domain.max))));
  const [x1, setX1] = useState(String(Math.max(object.domain.min, Math.min(2, object.domain.max))));
  const [tol, setTol] = useState("1e-10"), [limit, setLimit] = useState("80");
  const key = JSON.stringify([document.identity.structuralHash, object.id, method, left, right, x0, x1, tol, limit]);
  const [stored, setStored] = useState<{ key: string; result: MathematicalRootResult } | null>(null);
  const [message, setMessage] = useState<string | null>(null), [running, setRunning] = useState(false);
  const [selected, setSelected] = useState(0);
  const active = useRef<Worker | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => { active.current?.terminate(); active.current = null; if (timeout.current !== null) clearTimeout(timeout.current); timeout.current = null; };
  useEffect(() => { setRunning(false); setMessage(null); return stop; }, [key]);
  const result = stored?.key === key ? stored.result : null;
  const row = result?.trace[Math.min(selected, result.trace.length - 1)];
  const preview = useMemo<Graph2DCalculusPreview | null>(() => row ? {
    points: [{ x: row.x, y: row.fx }],
    boundaries: row.bracket ? [row.bracket.left.x, row.bracket.right.x] : []
  } : null, [row]);
  useCalculusPreview(preview, onPreview);
  const run = () => {
    stop(); setStored(null); setMessage(null);
    const settings: Omit<MathematicalRootSettings, "domain"> = { method, residualTolerance: calculusNumber(tol), maxIterations: calculusNumber(limit),
      ...(isBracketed(method) ? { bracket: [calculusNumber(left), calculusNumber(right)] as const } :
        { x0: calculusNumber(x0), ...(method === "secant" ? { x1: calculusNumber(x1) } : {}) }) };
    const job: RootJob = { document, objectId: object.id, settings };
    const publish = (reply: RootReply) => {
      stop(); setRunning(false);
      if ("result" in reply) { setStored({ key, result: reply.result }); setSelected(Math.max(0, reply.result.trace.length - 1)); }
      else setMessage(reply.error);
    };
    if (typeof Worker !== "undefined") {
      try {
        const worker = new Worker(new URL("./graph2dNativeRootWorker.ts", import.meta.url), { type: "module" });
        active.current = worker; setRunning(true);
        worker.onmessage = ({ data }: MessageEvent<RootReply>) => { if (active.current === worker) publish(data); };
        worker.onerror = () => { if (active.current === worker) publish({ error: "Root worker failed." }); };
        timeout.current = setTimeout(() => { if (active.current === worker) publish({ error: "Root worker time limit reached." }); }, 3000);
        worker.postMessage(job); return;
      } catch { stop(); }
    }
    try { publish({ result: solveGraph2DNativeRoot(document, object.id, settings, { deadlineMs: Date.now() + 200 }) }); }
    catch (e) { publish({ error: e instanceof Error ? e.message : "Native root search failed." }); }
  };
  return <section aria-label="Root finding and convergence" data-testid="graph2d-native-root-lab">
    <label className="graph2d-calculus-field">Method<select value={method} onChange={e => setMethod(e.target.value as MathematicalRootMethod)}>
      {Object.entries(labels).map(([m, label]) => <option key={m} value={m}>{label}</option>)}
    </select></label>
    {isBracketed(method) ? <><CalculusField label="Left bracket" value={left} onChange={setLeft}/><CalculusField label="Right bracket" value={right} onChange={setRight}/></> :
      <><CalculusField label="Initial x" value={x0} onChange={setX0}/>{method === "secant" && <CalculusField label="Second x" value={x1} onChange={setX1}/>}</>}
    <CalculusField label="Residual tolerance" value={tol} onChange={setTol}/>
    <CalculusField label="Iteration limit" value={limit} onChange={setLimit} min={1} max={256} step={1}/>
    <div className="graph2d-calculus-buttons">
      <button type="button" disabled={running} onClick={run}>Find root</button>
      {running && <button type="button" onClick={() => { stop(); setRunning(false); setMessage("Root search cancelled."); }}>Cancel</button>}
    </div>
    {running && <p role="status">Evaluating native root search…</p>}{message && <p role="status">{message}</p>}
    {result && <><p role="status"><strong>{result.status}</strong> · {result.reason}</p>
      <p>{result.root ? <>Approximate root: {displayCalculusNumber(result.root.x)} · residual {displayCalculusNumber(Math.abs(result.root.fx))}</> :
        <>No residual-qualified root{result.candidate ? " · best observed x = " + displayCalculusNumber(result.candidate.x) : ""}.</>}</p>
      {result.bracket && <p>Sampled sign bracket [{displayCalculusNumber(result.bracket.left.x)}, {displayCalculusNumber(result.bracket.right.x)}]. {result.certifiedBracket ? " Exact polynomial endpoint signs certify a root in this interval." : " Root existence requires continuity; not a certified interval proof."}</p>}
      <p>{result.iterations} iterations · {result.evaluations} evaluations · binary64{result.derivativeSource ? " · " + result.derivativeSource + " derivative" : ""}</p>
      <ConvergencePlot result={result} selected={selected}/>
      {row && <><label className="graph2d-calculus-field">Recorded sample {selected + 1} of {result.trace.length}
        <input aria-label="Recorded root sample" type="range" min={0} max={result.trace.length - 1} value={selected} onChange={e => setSelected(Number(e.target.value))}/></label>
        <table className="graph2d-calculus-table"><thead><tr><th>Step</th><th>x</th><th>f(x)</th><th>Method</th></tr></thead>
          <tbody>{result.trace.slice(Math.max(0, selected - 3), selected + 4).map((r, i) =>
            <tr key={Math.max(0, selected - 3) + i}><td>{r.iteration}</td><td>{displayCalculusNumber(r.x)}</td><td>{displayCalculusNumber(r.fx)}</td><td>{r.method}</td></tr>)}</tbody>
        </table></>}
      <CalculusExport name="native-root" document={document} object={object} value={result}/>
    </>}
  </section>;
}
