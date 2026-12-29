import { useEffect, useRef, useState } from "react";
import {
  analyzeGraph2DOdeLab, graph2DOdeLabFingerprint, type Graph2DDocument, type Graph2DOdeLabResult,
  type Graph2DTimeOdeDirection, type Graph2DTimeOdeEventDirection,
} from "@math3d/core";
import type { OdeLabJob, OdeLabReply } from "./graph2dOdeLabWorker";
import "./graph2dScienceLabs.css";

const number = (value: number | null | undefined) => value == null ? "—" : String(Number(value.toPrecision(5)));
const stopped = (run: Graph2DTimeOdeDirection | null) => run?.stop.replaceAll("-", " ") ?? "not run";
const CLASS_NAMES = ["rk4", "euler"] as const;

function runLab(job: OdeLabJob, accept: (reply: OdeLabReply) => void) {
  let active = true;
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = (reply: OdeLabReply) => {
    if (!active) return;
    active = false;
    worker?.terminate();
    accept(reply);
  };
  const fallback = () => {
    if (!active || timer !== undefined) return;
    worker?.terminate();
    timer = setTimeout(() => {
      if (!active) return;
      try { finish({ result: analyzeGraph2DOdeLab(job.document, job.request) }); }
      catch (error) { finish({ error: error instanceof Error ? error.message : String(error) }); }
    }, 0);
  };
  try {
    if (typeof Worker === "undefined") fallback();
    else {
      worker = new Worker(new URL("./graph2dOdeLabWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<OdeLabReply>) => finish(event.data);
      worker.onerror = fallback;
      worker.postMessage(job);
    }
  } catch { fallback(); }
  return () => { active = false; worker?.terminate(); if (timer !== undefined) clearTimeout(timer); };
}

function OdeComparisonPlot({ result }: { result: Graph2DOdeLabResult }) {
  const solvers = [result.rk4, result.backwardEuler];
  const points = solvers.flatMap(solver => solver.segments.flatMap(segment => segment.points));
  if (!points.length) return <p>No resolved solution segments.</p>;
  const times = points.map(point => point.x), states = points.map(point => point.y);
  const tMin = Math.min(...times), tMax = Math.max(...times);
  const stateMin = Math.min(...states), stateMax = Math.max(...states);
  const pad = (stateMax - stateMin || Math.max(1, Math.abs(stateMin))) * 0.06;
  const x = (t: number) => 38 + (t - tMin) / (tMax - tMin || 1) * 292;
  const y = (state: number) => 127 - (state - stateMin + pad) / (stateMax - stateMin + 2 * pad) * 114;
  return <>
    <svg role="img" aria-label="Adaptive RK4 and backward Euler solution comparison" viewBox="0 0 345 148"
      className="graph2d-science-lab__plot" data-testid="graph2d-ode-lab-plot">
      <path d="M38,13 V127 H330" className="science-axis" />
      <text x="34" y="12" textAnchor="end">x(t)</text><text x="330" y="142" textAnchor="end">t</text>
      <text x="38" y="142">{number(tMin)}</text>
      <text x="324" y="142" textAnchor="end">{number(tMax)}</text>
      <text x="34" y={y(stateMax) + 3} textAnchor="end">{number(stateMax)}</text>
      <text x="34" y={y(stateMin) + 3} textAnchor="end">{number(stateMin)}</text>
      {solvers.map((solver, index) => <g key={CLASS_NAMES[index]} data-method={CLASS_NAMES[index]}>
        {solver.segments.map((segment, i) => <path key={i} d={segment.points.map((point, j) =>
          `${j ? "L" : "M"}${x(point.x).toFixed(2)},${y(point.y).toFixed(2)}`).join("")} />)}
      </g>)}
      {result.events.events.filter(event => event.t >= tMin && event.t <= tMax && event.state >= stateMin && event.state <= stateMax)
        .map(event => <circle key={event.t} className="science-event" cx={x(event.t)} cy={y(event.state)} r="3" />)}
    </svg>
    <div className="graph2d-science-lab__legend"><span>Adaptive RK4</span><span>Backward Euler</span><span>Level event</span></div>
  </>;
}

type Props = {
  document: Graph2DDocument;
  onClose(): void;
  onDemo?: (demo: "slope" | "phase" | "stiff") => void;
  onBifurcations(): void;
  onField?(example: "selected" | "lorenz" | "current"): void;
  onSelectEvent?(point: { x: number; y: number }): void;
};

export function Graph2DOdeLab({ document, onClose, onDemo, onBifurcations, onField, onSelectEvent }: Props) {
  const [level, setLevel] = useState("0.5");
  const [tolerance, setTolerance] = useState("0.0001");
  const [direction, setDirection] = useState<Graph2DTimeOdeEventDirection>("both");
  const [budget, setBudget] = useState(12000);
  const [eventLimit, setEventLimit] = useState(32);
  const [settings, setSettings] = useState({ tolerance: 1e-4, level: .5, direction: "both" as Graph2DTimeOdeEventDirection,
    maxEvaluations: 12000, maxEvents: 32 });
  const [response, setResponse] = useState<{ key: string; reply: OdeLabReply } | null>(null);
  const [cancelledKey, setCancelledKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cancelCurrent = useRef<() => void>(() => {});
  const [localError, setLocalError] = useState("");
  const object = document.source.objects.find(item => item.id === document.selection.objectId);
  const source = object?.kind === "time-ode" ? object : null;
  const request = source ? { objectId: source.id, ...settings, budgetScope: "total" as const } : null;
  const key = request ? graph2DOdeLabFingerprint(document, request) : null;
  const cancelled = !!key && cancelledKey === key;
  const reply = !cancelled && response?.key === key ? response.reply : null;
  const result = reply && "result" in reply ? reply.result : null;
  useEffect(() => {
    if (!key || !request || cancelled) return;
    const stop = runLab({ document, request }, next => {
      if ("result" in next && next.result.fingerprint !== key) {
        setResponse({ key, reply: { error: "The calculation returned a different source or work budget." } });
      } else setResponse({ key, reply: next });
    });
    cancelCurrent.current = stop;
    return stop;
    // The fingerprint covers the IVP, parameters and comparison settings.
  }, [key, cancelled, attempt]);
  const safely = (action: () => void) => {
    try { action(); setLocalError(""); }
    catch (error) { setLocalError(error instanceof Error ? error.message : String(error)); }
  };
  return <aside id="graph2d-ode-lab" className="graph2d-tools-panel graph2d-science-lab" aria-label="Differential Equations Lab" data-testid="graph2d-ode-lab">
    <header><h2>Differential Equations Lab</h2><button type="button" onClick={onClose}>Close lab</button></header>
    <div className="graph2d-science-lab__actions">
      {onDemo && <>
        <button type="button" onClick={() => safely(() => onDemo("slope"))}>Slope field example</button>
        <button type="button" onClick={() => safely(() => onDemo("phase"))}>Phase portrait example</button>
        <button type="button" onClick={() => safely(() => onDemo("stiff"))}>Fast-decay example</button>
      </>}
      <button type="button" onClick={onBifurcations}>Bifurcation diagrams</button>
    </div>
    {onField && <section>
      <h3>Scientific Field Explorer</h3>
      <div className="graph2d-science-lab__actions">
        <button type="button" onClick={() => safely(() => onField("current"))}>Open Field Explorer</button>
        <button type="button" onClick={() => safely(() => onField("lorenz"))}>Open Lorenz system</button>
        {(source || object?.kind === "phase-portrait") &&
          <button type="button" title="Use the current parameter values" onClick={() => safely(() => onField("selected"))}>Lift selected system to 3D</button>}
      </div>
      <small>3D trajectories, solver controls, finite-time Lyapunov estimates, and Poincaré sections.</small>
    </section>}
    {source ? <>
      <h3>{source.label}</h3>
      <form className="graph2d-science-lab__form" onSubmit={event => {
        event.preventDefault();
        const nextLevel = Number(level), nextTolerance = Number(tolerance);
        if (!level.trim() || !Number.isFinite(nextLevel) || !tolerance.trim() || !(nextTolerance >= 1e-10 && nextTolerance <= .1)) {
          setLocalError("Enter a finite event level and a tolerance from 1e−10 to 0.1."); return;
        }
        cancelCurrent.current();
        setLocalError(""); setCancelledKey(null); setResponse(null);
        setSettings({ tolerance: nextTolerance, level: nextLevel, direction, maxEvaluations: budget, maxEvents: eventLimit });
        setAttempt(value => value + 1);
      }}>
        <label>Tolerance<input type="number" step="any" value={tolerance} onChange={event => setTolerance(event.currentTarget.value)} /></label>
        <label>Event level<input type="number" step="any" value={level} onChange={event => setLevel(event.currentTarget.value)} /></label>
        <label>Crossing direction<select value={direction} onChange={event => setDirection(event.currentTarget.value as Graph2DTimeOdeEventDirection)}>
          <option value="both">Both</option><option value="rising">Rising</option><option value="falling">Falling</option>
        </select></label>
        <label>Evaluation budget<select value={budget} onChange={event => setBudget(Number(event.currentTarget.value))}>
          <option value={512}>512</option><option value={2048}>2,048</option><option value={12000}>12,000</option>
        </select></label>
        <label>Maximum events<select value={eventLimit} onChange={event => setEventLimit(Number(event.currentTarget.value))}>
          {[1, 8, 32].map(limit => <option key={limit}>{limit}</option>)}
        </select></label>
        <button type="submit">Run analysis</button>
      </form>
      {cancelled && <p role="status">Calculation cancelled.</p>}
      {!reply && !cancelled && <div className="graph2d-science-lab__actions">
        <p role="status">Comparing solvers and locating events…</p>
        <button type="button" onClick={() => { cancelCurrent.current(); setCancelledKey(key); }}>Cancel calculation</button>
      </div>}
      {result && <>
        <OdeComparisonPlot result={result} />
        <p data-testid="graph2d-ode-lab-work">{result.work.total}/{result.work.limit} evaluations total · RK4 {result.work.rk4} ·
          {" "}backward Euler {result.work.backwardEuler} · events {result.work.events} · stiffness {result.work.decay}</p>
        <table aria-label="ODE solver comparison">
          <thead><tr><th>Solver</th><th>Accepted</th><th>Rejected</th><th>Forward stop</th></tr></thead>
          <tbody>{([["Adaptive RK4", result.rk4], ["Backward Euler", result.backwardEuler]] as const).map(([label, run]) => (
            <tr key={label}><th scope="row">{label}</th>
              <td>{(run.backward?.acceptedSteps ?? 0) + (run.forward?.acceptedSteps ?? 0)}</td>
              <td>{(run.backward?.rejectedSteps ?? 0) + (run.forward?.rejectedSteps ?? 0)}</td><td>{stopped(run.forward)}</td></tr>
          ))}</tbody>
        </table>
        {result.comparison ? <small>Maximum sampled difference {number(result.comparison.maximumDifference)} over t ∈
          [{number(result.comparison.interval.min)}, {number(result.comparison.interval.max)}].</small>
          : <small>No common integrated time interval.</small>}
        <section>
          <h3>Stiffness indicators</h3>
          {result.decay ? <p>Fastest sampled decay time {number(result.decay.fastestTime)}.
            {" "}The sampled trajectory spans {number(result.decay.spanRatio)} of these times.</p>
            : <p>No finite local decay timescale resolved in the sampled solution.</p>}
          <small>Uses negative local ∂f/∂x and solver step counts. This is a scalar stiffness heuristic.</small>
        </section>
        <section>
          <h3>Level events</h3>
          <p>Adaptive RK4 crossings at x(t) = {number(result.events.level)} · {result.events.status}
            {result.events.coveredInterval && <> · covered t ∈ [{number(result.events.coveredInterval.min)}, {number(result.events.coveredInterval.max)}]</>}</p>
          {result.events.events.length ? <table aria-label="ODE level events">
            <thead><tr><th scope="col">t</th><th scope="col">Direction</th><th scope="col">Sample bracket</th></tr></thead>
            <tbody>{result.events.events.map(event => <tr key={event.t}>
              <th scope="row"><button type="button" disabled={!onSelectEvent}
                onClick={() => onSelectEvent?.({ x: event.t, y: event.state })}>{number(event.t)}</button></th>
              <td>{event.direction}</td><td>{number(event.bracket.min)} to {number(event.bracket.max)}</td>
            </tr>)}</tbody>
          </table> : <p>No matching sampled crossings.{result.events.status === "incomplete" && " Some requested times remain unverified."}</p>}
          <small>The RK4 event search uses its own tolerance and reports sampled brackets.</small>
        </section>
      </>}
    </> : <p>Select a time-dependent ODE for solver comparison, stiffness indicators, and level events.</p>}
    {(localError || reply && "error" in reply && reply.error) && <p role="alert">{localError || reply && "error" in reply && reply.error}</p>}
  </aside>;
}
