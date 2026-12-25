import { useMemo, useState } from "react";
import { inspectGraph2DFunctionPoint, type Graph2DAuthoringAction, type Graph2DFunctionPointInspection } from "@math3d/core";
import { Graph2DPlot } from "../graph2d/Graph2DPlot";
import { Graph2DUnresolvedCoverage } from "../graph2d/Graph2DUnresolvedCoverage";
import WorkerFactory from "../workers/graphStudyWorker.ts?worker&inline";
import { plotSize, type GraphSettings, type GraphStudyResult } from "./graphStudyModel";
import { Measures, StudyDialog, StudyRange } from "./StudyDialog";
import { readout } from "./ProfilePlot";
import { useStudyJob } from "./useStudyJob";

const steps = ["Probe & derivative", "Area & extrema", "Dynamics"];
const hints = [
  "Select a model or enter a function of x. Click the plot to move the probe. Inspect limits on either side of a singularity.",
  "Adjust the integration limits. Select a candidate to examine its residual and location.",
  "Change the initial condition and rate. Check where integration stopped before comparing trajectories.",
];
const models = { cubic: "x³ − a x", sine: "sin(a x)", corner: "|x − a|", pole: "1 / (x − a)", custom: "Custom f(x)" };
type FunctionExample = keyof typeof models;
function limitText(limit: Graph2DFunctionPointInspection["left"]) {
  if (limit.status === "estimated") return readout(limit.value);
  if (limit.status === "possible-divergence") return "possible " + (limit.direction === "negative" ? "−∞" : "+∞");
  return limit.status.replaceAll("-", " ");
}

export function GraphStudy({ expression, commit, close, initialStep = 0 }: {
  initialStep?: number;
  expression?: string; commit: (action: Graph2DAuthoringAction) => void; close: () => void;
}) {
  const [step, setStep] = useState(initialStep);
  const [example, choose] = useState<FunctionExample>(expression ? "custom" : "cubic");
  const [custom, setCustom] = useState(expression ?? "x^2");
  const [model, dynamics] = useState<"decay" | "spiral">("decay");
  const [rate, setRate] = useState(1), [seed, setSeed] = useState(1), [a, setA] = useState(3);
  const [min, setMin] = useState(-2), [max, setMax] = useState(2), [x, setX] = useState(0);
  const [tolerance, setTolerance] = useState(1e-6), [derivative, showDerivative] = useState(true);
  const [absolute, showAbsolute] = useState(false), [error, setError] = useState("");
  const dynamic = step === 2;
  const request = useMemo<GraphSettings>(() => ({
    example: dynamic ? model : example, expression: custom, coefficient: dynamic ? rate : a, seed, min, max, tolerance,
  }), [dynamic, model, example, custom, rate, a, seed, min, max, tolerance]);
  const job = useStudyJob<GraphStudyResult>(WorkerFactory, request);
  const result = job.result, fn = result?.kind === "function" ? result : null;
  const point = useMemo(() => fn && inspectGraph2DFunctionPoint(fn.document, fn.objectId, x), [fn, x]);
  const local = point?.differential;
  const artifact = result?.series[0].artifact;
  const limits = artifact?.unresolvedIntervals ?? [];
  const candidates = fn?.critical.candidates ?? [];
  const measure = fn && (absolute ? fn.area : fn.integral);
  const showIntegral = fn && !fn.restricted && measure?.status === "complete";
  const report = result && {
    settings: request, command: result.action, sampling: result.document.display.sampling,
    evaluations: artifact?.samplesEvaluated, diagnostics: artifact?.diagnostics,
    unresolved: limits, intervalsTruncated: !!artifact?.unresolvedIntervalsTruncated,
    ...(fn ? {
      point, candidates, scan: fn.critical.status, unresolvedCritical: fn.critical.unresolvedIntervals,
      integration: fn.restricted ? { status: "restricted", reason: fn.restriction } :
        [fn.integral, fn.area].map(({ mode, status, value, evaluations, errorEstimate }) =>
          ({ mode, status, value, evaluations, errorEstimate })),
    } : result.kind === "decay" ? {
      forward: result.ode.forward, expected: result.expected, absoluteError: result.error,
    } : result.kind === "spiral" ? {
      orbits: result.field.orbits, equilibria: result.field.equilibria, analysis: result.field.analysis,
    } : {}),
  };
  return <StudyDialog module="Graph" title="Functions and dynamics" steps={steps} index={step} change={setStep}
    close={close} hint={hints[step]} report={report} controls={<>
      {dynamic ? <>
        <label>System<select value={model} onChange={e => dynamics(e.target.value as typeof model)}>
          <option value="decay">Exponential decay</option><option value="spiral">Planar rotation</option>
        </select></label>
        <StudyRange label="Rate a" min={0} max={2} step={.05} value={rate} change={setRate} />
        <StudyRange label="Initial x" min={.1} max={2.5} step={.1} value={seed} change={setSeed} />
      </> : <>
        <label>Function model<select value={example} onChange={e => {
          const next = e.target.value as FunctionExample;
          choose(next); setA(next === "cubic" ? 3 : next === "sine" ? 1 : 0); setX(0);
        }}>
          {Object.entries(models).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {example === "custom" ? <label>Expression in x<input value={custom} maxLength={500} onChange={e => setCustom(e.target.value)} /></label> :
          <StudyRange label="Coefficient a" min={-3} max={3} step={.05} value={a} change={setA} />}
        <StudyRange label="Probe x" min={-4} max={4} step={.01} value={x} change={setX} />
        {example === "custom" && <p>Study domain [−4, 4]. The original function stays unchanged.</p>}
        <label><input type="checkbox" checked={derivative} onChange={e => showDerivative(e.target.checked)} />Show derivative</label>
        {step === 1 && <>
          <StudyRange label="Lower bound" min={-4} max={max - .25} step={.25} value={min} change={setMin} />
          <StudyRange label="Upper bound" min={min + .25} max={4} step={.25} value={max} change={setMax} />
          <label>Quadrature tolerance<select value={tolerance} onChange={e => setTolerance(+e.target.value)}>
            {[1e-4,1e-6,1e-8].map(v => <option key={v}>{v}</option>)}
          </select></label>
          <label><input type="checkbox" checked={absolute} onChange={e => showAbsolute(e.target.checked)} />Integrate |f|</label>
        </>}
      </>}
      <button className="primary" disabled={!result} onClick={() => {
        if (!result) return;
        try { commit(result.action); } catch (e) { setError((e as Error).message); }
      }}>Add to Graph</button>
      <p>Adds an editable object in one undoable command. The existing view and objects are retained.</p>
    </>}>
    {job.pending && <button onClick={job.cancel}>Cancel calculation</button>}
    {job.cancelled && <button onClick={job.retry}>Recalculate</button>}
    {(job.error || error) && <div role="alert">{job.error || error}</div>}
    {result && artifact && <>
      <h3>{result.kind === "decay" ? `x′ = −${rate} x · x(0) = ${seed}` :
        result.kind === "spiral" ? `x′ = −${rate} x − y · y′ = x − ${rate} y` : result.document.source.objects[0].label}</h3>
      <div className={result.kind === "spiral" ? "study-canvas study-phase" : "study-canvas"} onClick={e => {
        if (fn) { const r = e.currentTarget.getBoundingClientRect(); setX(Number((-4 + 8 * (e.clientX - r.left) / r.width).toFixed(4))); }
      }}>
        <div className="graph2d-workspace" style={{ position: "absolute", inset: 0 }}>
          <Graph2DPlot display={result.document.display} size={plotSize} series={result.series} selectedObjectId={result.objectId}
            selectedProbe={point?.value == null ? null : { objectId: result.objectId, x, y: point.value }}
            overlays={step === 0 ? local?.overlays : []} derivativeCurve={derivative ? fn?.derivative : null}
            area={step === 1 && showIntegral ? measure : null} criticalPoints={step === 1 ? fn?.critical : null}
            unresolvedIntervals={limits} />
        </div>
      </div>
      <p>{artifact.samplesEvaluated.toLocaleString()} evaluations · {artifact.converged ? "within sampling budget" : "incomplete sampling"}
        {artifact.diagnostics.map(d => " · " + d.code + " × " + d.count)}</p>
      {fn && point && <>
        <Measures values={[["f(x)", readout(point.value)], ["First derivative", readout(local?.slope)],
          ["Second derivative", readout(local?.derivatives[1].value)], ["Curvature", readout(local?.curvature)]]} />
        <p>{local?.state ?? "Undefined"} · {point.continuity.replaceAll("-", " ")} · left limit {limitText(point.left)}
          {" "}· right limit {limitText(point.right)}. Local estimates use the current function.</p>
        <Graph2DUnresolvedCoverage intervals={limits} />
        {artifact.unresolvedIntervalsTruncated && <p>Only the first 64 sampling gaps are listed.</p>}
      </>}
      {fn && step === 1 && measure && <>
        <h3>Adaptive Simpson integration · [{min}, {max}]</h3>
        {showIntegral ? <Measures values={[[absolute ? "Absolute area" : "Signed integral", readout(measure.value, 9)],
          ["Estimated error", readout(measure.errorEstimate, 3)], ["Evaluations", measure.evaluations]]} /> :
          <div role="alert">Integral unresolved. {fn.restriction && "Sampling flagged " + fn.restriction.replaceAll("-", " ") + ". "}
            Adjust the bounds to exclude unresolved intervals.</div>}
        <h3>Root and extremum candidates · {fn.critical.status}</h3>
        <p>{fn.critical.evaluations} evaluations. Select a location to move the probe. A bounded scan can miss solutions.</p>
        {candidates.length > 0 && <table><thead><tr><th>Kind</th><th>x</th><th>f(x)</th><th>Residual</th></tr></thead>
          <tbody>{candidates.slice(0, 32).map(c => <tr key={c.candidateId}>
            <td><button onClick={() => setX(c.x)}>{c.kind}{c.multiplicity === "even-possible" ? " · possibly even" : ""}</button></td>
            <td>{readout(c.x)}</td><td>{readout(c.y)}</td><td>{readout(c.residual, 3)}</td>
          </tr>)}</tbody></table>}
        {candidates.length > 32 && <p>First 32 of {candidates.length}. Export the report for all candidates.</p>}
      </>}
      {result.kind === "decay" && <><Measures values={[
        ["Last t", readout(result.ode.forward?.last.t)], ["Numerical x", readout(result.ode.forward?.last.x)],
        ["Reference x", readout(result.expected)], ["Absolute error", readout(result.error, 4)],
      ]} /><p>Reference x(0) exp(−a t) · {result.ode.forward?.acceptedSteps} accepted steps · {result.ode.forward?.stop}</p></>}
      {result.kind === "spiral" && <><Measures values={[
        ["Vector samples", result.field.fieldMagnitudes.length], ["Equilibria", result.field.equilibria.length],
        ["Unresolved", result.field.analysis.unresolved], ["Divergence", readout(-2 * rate)],
      ]} /><p>Initial point ({seed}, 0) · forward {result.field.orbits[0]?.forward} · backward {result.field.orbits[0]?.backward}
        {" "}· eigenvalues −{rate} ± i · {rate === 0 ? "center" : "attracting spiral"}</p></>}
    </>}
  </StudyDialog>;
}
