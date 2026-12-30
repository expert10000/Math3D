import { registerJourney } from "../journeys/nativeRegistry";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { inspectGraph2DFunctionPoint, viewerSourceFromDocument, type Graph2DAuthoringAction, type Graph2DDocument, type Graph2DFunctionPointInspection } from "@math3d/core";
import { Graph2DPlot } from "../graph2d/Graph2DPlot";
import { Graph2DUnresolvedCoverage } from "../graph2d/Graph2DUnresolvedCoverage";
import WorkerFactory from "../workers/graphStudyWorker.ts?worker&inline";
import { parameterProfile, plotSize, type GraphSettings, type GraphStudyResult, type SweepMeasure } from "./graphStudyModel";
import { Measures, StudyDialog, StudyRange } from "./StudyDialog";
import { ProfilePlot, readout } from "./ProfilePlot";
import { profileAction } from "./studyProfile";
import { pointTableStore } from "../graph2d/pointTableStore";
import { useStudyJob } from "./useStudyJob";
import type { GuidedStudyEvidence } from "./guidedStudyEvidence";

const calculus = registerJourney("function-calculus", 1, [
  { id: "function", label: "Function", task: "graph.function", inputs: {} },
  { id: "derivative", label: "Derivative", task: "graph.probe", inputs: { model: "function.model" } },
  { id: "integral", label: "Integral", task: "graph.integrate", inputs: { model: "function.model" } },
  { id: "singularity", label: "Pole comparison", task: "graph.function", inputs: {} },
], ["graph.function", "graph.probe", "graph.integrate"]);
const calculusHints = [
  "Choose the function and place a probe. The next two steps use this same model.",
  "Move the probe to compare the tangent and the derivative curve.",
  "Set the interval and compare signed integral with absolute area. Check unresolved coverage.",
  "Compare with 1/x at zero. Inspect each one-sided limit and the integral across the pole. Back restores your function.",
];
const steps = ["Probe & derivative", "Area & extrema", "Dynamics", "Parameter sweep"];
const hints = [
  "Select a model or enter a function of x. Click the plot to move the probe. Inspect limits on either side of a singularity.",
  "Adjust the integration limits. Select a candidate to examine its residual and location.",
  "Change the initial condition and rate. Check where integration stopped before comparing trajectories.",
  "Choose a response and select a coefficient on the lower plot. Missing results mark unavailable measurements.",
];
const models = { cubic: "x³ − a x", sine: "sin(a x)", corner: "|x − a|", pole: "1 / (x − a)", custom: "Custom f(x)" };
type FunctionExample = keyof typeof models;
function limitText(limit: Graph2DFunctionPointInspection["left"]) {
  if (limit.status === "estimated") return readout(limit.value);
  if (limit.status === "possible-divergence") return "possible " + (limit.direction === "negative" ? "−∞" : "+∞");
  return limit.status.replaceAll("-", " ");
}

export function GraphStudy({ expression, commit, openScene, isSceneCurrent, dock, transfer, close, initialStep = 0 }: {
  openScene: (study: Extract<GraphStudyResult, { kind: "function" }>, x: number) => Graph2DDocument;
  isSceneCurrent: (scene: Graph2DDocument) => boolean;
  dock: HTMLElement | null;
  transfer: (action: Graph2DAuthoringAction, target: "Geometry" | "Curves") => void;
  initialStep?: number;
  expression?: string; commit: (action: Graph2DAuthoringAction) => void; close: () => void;
}) {
  const [ordinaryStep, setStep] = useState(initialStep);
  const [lesson, setLesson] = useState<number | null>(null);
  const [presentation, present] = useState<"guided" | "full" | "native" | "split">("guided");
  const [dockWidth, setDockWidth] = useState(320);
  const opened = useRef<{ request: GraphSettings; x: number; scene: Graph2DDocument } | null>(null);
  const comparison = lesson === 3;
  const step = lesson === null ? ordinaryStep : lesson < 2 ? 0 : 1;
  const [selectedModel, choose] = useState<FunctionExample>(expression ? "custom" : "cubic");
  const [custom, setCustom] = useState(expression ?? "x^2");
  const [model, dynamics] = useState<"decay" | "spiral">("decay");
  const [rate, setRate] = useState(1), [seed, setSeed] = useState(1), [coefficient, setA] = useState(3);
  const [lower, changeLower] = useState(-2), [upper, changeUpper] = useState(2), [probe, pick] = useState(0);
  const [poleProbe, pickPole] = useState(0);
  const [poleLower, setPoleLower] = useState(-2), [poleUpper, setPoleUpper] = useState(2);
  const example = comparison ? "pole" : selectedModel;
  const a = comparison ? 0 : coefficient;
  const [x, setX] = comparison ? [poleProbe, pickPole] as const : [probe, pick] as const;
  const [min, setMin] = comparison ? [poleLower, setPoleLower] as const : [lower, changeLower] as const;
  const [max, setMax] = comparison ? [poleUpper, setPoleUpper] as const : [upper, changeUpper] as const;
  const [tolerance, setTolerance] = useState(1e-6), [derivative, showDerivative] = useState(true);
  const [absolute, showAbsolute] = useState(false), [error, setError] = useState("");
  const dynamic = step === 2;
  const [response, setResponse] = useState<SweepMeasure>("value");
  const sweepAt = step === 3 ? x : undefined;
  const request = useMemo<GraphSettings>(() => ({
    example: dynamic ? model : example, expression: custom, coefficient: dynamic ? rate : a, seed, min, max, tolerance,
    sweepAt,
  }), [dynamic, model, example, custom, rate, a, seed, min, max, tolerance, sweepAt]);
  const job = useStudyJob<GraphStudyResult>(WorkerFactory, request);
  const result = job.result, fn = result?.kind === "function" ? result : null;
  const point = useMemo(() => fn && inspectGraph2DFunctionPoint(fn.document, fn.objectId, x), [fn, x]);
  const local = point?.differential;
  const artifact = result?.series[0].artifact;
  const limits = artifact?.unresolvedIntervals ?? [];
  const candidates = fn?.critical.candidates ?? [];
  const measure = fn && (absolute ? fn.area : fn.integral);
  const showIntegral = fn && !fn.restricted && measure?.status === "complete";
  const profile = useMemo(() => fn?.sweep ? parameterProfile(request, fn.sweep, response) : null, [fn, request, response]);
  const row = fn?.sweep?.findIndex(r => r.coefficient === a) ?? -1;
  const report = result && {
    ...(lesson !== null && { journey: { definition: calculus.digest, step: calculus.steps[lesson].id } }),
    settings: request, command: result.action, sampling: result.document.display.sampling,
    evaluations: artifact?.samplesEvaluated, diagnostics: artifact?.diagnostics,
    unresolved: limits, intervalsTruncated: !!artifact?.unresolvedIntervalsTruncated,
    ...(fn ? {
      point, candidates, scan: fn.critical.status, unresolvedCritical: fn.critical.unresolvedIntervals,
      ...(profile && { response, sweep: fn.sweep, profile }),
      integration: fn.restricted ? { status: "restricted", reason: fn.restriction } :
        [fn.integral, fn.area].map(({ mode, status, value, evaluations, errorEstimate }) =>
          ({ mode, status, value, evaluations, errorEstimate })),
    } : result.kind === "decay" ? {
      forward: result.ode.forward, expected: result.expected, absoluteError: result.error,
    } : result.kind === "spiral" ? {
      orbits: result.field.orbits, equilibria: result.field.equilibria, analysis: result.field.analysis,
    } : {}),
  };
  const evidence = result && artifact ? (): GuidedStudyEvidence => {
    const { sweepAt, ...settings } = request;
    const partial = !artifact.converged || !!limits.length || !!fn?.restricted ||
      (fn != null && fn.critical.status !== "complete");
    return {
      source: viewerSourceFromDocument(result.document), status: partial ? "heuristic" : "numerical",
      method: result.kind === "function" ? "native Graph sampling and calculus" : "native Graph dynamics",
      settings: { ...settings, ...(sweepAt === undefined ? {} : { sweepAt }), probe: x, absolute, response,
        ...(fn && { criticalAlgorithmVersion: fn.critical.publication.provenance.operation.algorithmVersion,
          integrationAlgorithmVersion: fn.integral.publication.provenance.operation.algorithmVersion }) },
      coordinateFrame: result.kind === "decay" ? "time and state" : "Graph Cartesian coordinates",
      units: { x: result.kind === "decay" ? "time coordinate" : "x-coordinate", y: "state or value coordinate" },
      coverage: { samplingBudget: result.document.display.sampling.maxSamples, samplesEvaluated: artifact.samplesEvaluated,
        samplerConverged: artifact.converged, samplingGaps: limits.length, gapsTruncated: !!artifact.unresolvedIntervalsTruncated,
        ...(fn && { criticalEvaluations: fn.critical.evaluations, criticalStatus: fn.critical.status,
          integralStatus: fn.restricted ? "restricted" : fn.integral.status, sweepRows: fn.sweep?.length ?? 0 }) },
      warnings: [...artifact.diagnostics.map(d => `${d.code} × ${d.count}`),
        ...(fn?.restriction ? [`Integration withheld for ${fn.restriction}.`] : []),
        ...(fn ? ["A bounded scan can miss roots and extrema."] : [])], elapsedMs: job.elapsedMs,
      ...(fn && { tolerance: { absolute: request.tolerance } }),
    };
  } : undefined;
  if (presentation !== "guided" && lesson !== null) {
    const inspection = <section className="calculus-inspector" aria-label="Calculus lesson comparison"
      style={{ "--calculus-dock-width": dockWidth + "px" } as CSSProperties}>
      <h3>Lesson snapshot</h3>
      <p>Probe x = {x} · f(x) = {point?.value ?? "undefined"}</p>
      {point && <dl className="calculus-limits">
        <div><dt>Left-hand limit</dt><dd>{limitText(point.left)}</dd></div>
        <div><dt>Right-hand limit</dt><dd>{limitText(point.right)}</dd></div>
      </dl>}
      {presentation === "split" && <label>Inspector width
        <input type="range" min={256} max={432} step={8} value={dockWidth}
          aria-valuetext={dockWidth + " pixels"} onChange={event => setDockWidth(event.target.valueAsNumber)} />
      </label>}
    </section>;
    return <>
      <nav className="calculus-native-tools" aria-label="Calculus Journey">
        <strong>{calculus.steps[lesson].label}</strong>
        <button type="button" autoFocus onClick={() => present("guided")}>Return to study</button>
        <div className="calculus-modes" role="group" aria-label="Graph Journey presentation">
          {(["full", "native", "split"] as const).map(mode => <button key={mode} type="button"
            aria-pressed={presentation === mode} onClick={() => present(mode)}>
            {mode[0].toUpperCase() + mode.slice(1)}
          </button>)}
        </div>
        <button type="button" onClick={close}>Finish Journey</button>
      </nav>
      {presentation === "full" && inspection}
      {presentation === "split" && dock && createPortal(inspection, dock)}
    </>;
  }
  return <StudyDialog module="Graph" title={lesson === null ? "Functions and dynamics" : "Calculus Journey"}
    steps={lesson === null ? steps : calculus.steps.map(s => s.label)}
    index={lesson ?? step} change={lesson === null ? setStep : setLesson}
    close={close} hint={lesson === null ? hints[step] : calculusHints[lesson]} report={report} evidence={evidence} controls={<>
      <button type="button" onClick={() => {
        if (lesson === null) { setLesson(0); pickPole(0); setPoleLower(-2); setPoleUpper(2); }
        else setLesson(null);
      }}>{lesson === null ? "Start calculus Journey" : "Return to Graph study"}</button>
      {lesson !== null && <button type="button" disabled={!fn} onClick={() => {
        if (!fn) return;
        try {
          const previous = opened.current;
          if (!previous || previous.request !== request || previous.x !== x || !isSceneCurrent(previous.scene))
            opened.current = { request, x, scene: openScene(fn, x) };
          present("native");
        } catch (reason) { setError((reason as Error).message); }
      }}>Add function and inspect in Graph</button>}
      {dynamic ? <>
        <label>System<select value={model} onChange={e => dynamics(e.target.value as typeof model)}>
          <option value="decay">Exponential decay</option><option value="spiral">Planar rotation</option>
        </select></label>
        <StudyRange label="Rate a" min={0} max={2} step={.05} value={rate} change={setRate} />
        <StudyRange label="Initial x" min={.1} max={2.5} step={.1} value={seed} change={setSeed} />
      </> : <>
        <label>Function model<select disabled={comparison} value={example} onChange={e => {
          const next = e.target.value as FunctionExample;
          choose(next); setA(next === "cubic" ? 3 : next === "sine" ? 1 : 0); setX(0);
        }}>
          {Object.entries(models).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {comparison ? <p>Comparison coefficient a = 0</p> : example === "custom" ? <label>Expression in x<input value={custom} maxLength={500} onChange={e => setCustom(e.target.value)} /></label> :
          <StudyRange label="Coefficient a" min={-3} max={3} step={.05} value={a} change={setA} />}
        <StudyRange label="Probe x" min={-4} max={4} step={.01} value={x} change={setX} />
        {(example === "corner" || example === "pole") && <div className="study-actions">
          <button onClick={() => setX(a - .01)}>Left</button>
          <button onClick={() => setX(a)}>Probe {example}</button>
          <button onClick={() => setX(a + .01)}>Right</button>
        </div>}
        {example === "custom" && <p>Study domain [−4, 4]. The original function stays unchanged.</p>}
        <label hidden={lesson === 0}><input type="checkbox" checked={derivative} onChange={e => showDerivative(e.target.checked)} />Show derivative</label>
        {step === 3 && (example === "custom" ? <p>Choose a built-in family to vary a. The custom expression stays available.</p> : <>
          <label>Response<select value={response} onChange={e => setResponse(e.target.value as SweepMeasure)}>
            <option value="value">Function value</option><option value="slope">Derivative in x</option>
            <option value="signed">Signed integral</option><option value="absolute">Absolute area</option>
          </select></label>
          <button disabled={!profile?.series[0].values.some(v => v != null)} onClick={() => {
            try { if (profile) commit(profileAction(profile, pointTableStore)); }
            catch (e) { setError((e as Error).message); }
          }}>Add response plot to Graph</button>
        </>)}
        {(step === 1 || (step === 3 && (response === "signed" || response === "absolute"))) && <>
          <StudyRange label="Lower bound" min={-4} max={max - .25} step={.25} value={min} change={setMin} />
          <StudyRange label="Upper bound" min={min + .25} max={4} step={.25} value={max} change={setMax} />
          <label>Quadrature tolerance<select value={tolerance} onChange={e => setTolerance(+e.target.value)}>
            {[1e-4,1e-6,1e-8].map(v => <option key={v}>{v}</option>)}
          </select></label>
          {step === 1 && <label><input type="checkbox" checked={absolute} onChange={e => showAbsolute(e.target.checked)} />Integrate |f|</label>}
        </>}
      </>}
      <button className="primary" disabled={!result} onClick={() => {
        if (!result) return;
        try { commit(result.action); } catch (e) { setError((e as Error).message); }
      }}>Add to Graph</button>
      <p>Adds an editable object in one undoable command. The existing view and objects are retained.</p>
      {fn && <><div className="study-actions">
        {(["Curves", "Geometry"] as const).map(target => <button key={target} type="button"
          disabled={!!limits.length || !!artifact?.unresolvedIntervalsTruncated || example === "pole"}
          onClick={() => {
            try { transfer(fn.action, target); } catch (e) { setError((e as Error).message); }
          }}>Link to {target}</button>)}
      </div>
      <p>{limits.length || artifact?.unresolvedIntervalsTruncated || example === "pole"
        ? "Resolve sampling gaps before transferring the full function."
        : "Link the selected function or add the edited model to Graph and open its linked profile."}</p></>}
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
            overlays={step === 0 && lesson !== 0 ? local?.overlays : []} derivativeCurve={lesson !== 0 && derivative ? fn?.derivative : null}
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
      {profile && fn?.sweep && <>
        <h3>Response to a · {profile.series[0].values.filter(v => v != null).length} of {profile.x.length} finite samples</h3>
        <ProfilePlot profile={profile} index={row < 0 ? null : row} label="Coefficient sample" onPick={i => setA(profile.x[i])} />
        <p>Each point uses the native function inspector and the same interval checks as the main plot.
          {row < 0 ? " The current coefficient lies between samples." : " Critical scan at this coefficient found " + fn.sweep[row].candidates + " candidates."}</p>
      </>}
      {fn && step === 1 && measure && <>
        <h3>Adaptive Simpson integration · [{min}, {max}]</h3>
        {showIntegral ? <Measures values={[[absolute ? "Absolute area" : "Signed integral", readout(measure.value, 9)],
          ["Estimated error", readout(measure.errorEstimate, 3)], ["Evaluations", measure.evaluations]]} /> :
          <div role="alert">Integral unresolved. {fn.restriction && "Sampling flagged " + fn.restriction.replaceAll("-", " ") + ". "}
            Adjust the bounds to exclude unresolved intervals.</div>}
        <h3>Root and extremum candidates · {fn.critical.status === "complete" ? "Approximate enumeration" : fn.critical.status}</h3>
        <p>{fn.critical.evaluations} evaluations. Select a location to move the probe. A bounded scan can miss solutions.</p>
        <Graph2DUnresolvedCoverage scope="Critical scan" intervals={fn.critical.unresolvedIntervals} />
        {candidates.length > 0 && <table><thead><tr><th>Candidate</th><th>x</th><th>f(x)</th><th>Residual</th><th>Estimated x error</th><th>Method</th></tr></thead>
          <tbody>{candidates.slice(0, 32).map(c => <tr key={c.candidateId}>
            <td><button onClick={() => setX(c.x)}>{c.kind === "zero" && (c.x === fn.critical.interval.min || c.x === fn.critical.interval.max)
              ? "Endpoint zero" : c.kind}{c.multiplicity === "even-possible" ? " · possibly even" : ""}</button></td>
            <td>{readout(c.x)}</td><td>{readout(c.y)}</td><td>{readout(c.residual, 3)}</td>
            <td>{readout(c.estimatedXError, 3)}</td><td>{c.method.replaceAll("-", " ")}</td>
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
