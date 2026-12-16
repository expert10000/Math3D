import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  analyzeGraph2DParameterSlice, analyzeGraph2DParameterSpace, graph2DParameterSpaceFingerprint, graph2DParameterSpaceFunction,
  quantizeGraph2DParameterValue,
  type Graph2DDocument, type Graph2DParameterRoot, type Graph2DParameterSlice, type Graph2DParameterSpaceRequest,
  type Graph2DParameterSpaceResult, type Graph2DParameterTransition,
} from "@math3d/core";
import type { ParameterSpaceJob, ParameterSpaceReply } from "./graph2dParameterSpaceWorker";
import "./graph2dParameterSpace.css";

const W = 350, H = 202, LEFT = 52, RIGHT = 332, TOP = 12, BOTTOM = 173;
const stabilityText: Record<Graph2DParameterRoot["stability"], string> = {
  stable: "Stable", unstable: "Unstable", "zero-slope": "Zero slope", unresolved: "Unresolved",
};
const format = (value: number | null | undefined) => value == null ? "—" : String(Number(value.toPrecision(6)));

export type ParameterSpacePlotSlice = {
  documentId: string;
  documentHash: string;
  objectId: string;
  parameterName: string;
  parameterValue: number;
  roots: readonly Graph2DParameterRoot[];
};

function runJob(job: ParameterSpaceJob, onReply: (reply: ParameterSpaceReply) => void) {
  if (typeof Worker !== "undefined") {
    try {
      const worker = new Worker(new URL("./graph2dParameterSpaceWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<ParameterSpaceReply>) => { worker.terminate(); onReply(event.data); };
      worker.onerror = () => { worker.terminate(); onReply({ kind: "error", message: "The parameter-space worker could not finish." }); };
      worker.postMessage(job);
      return () => worker.terminate();
    } catch { /* Fall back to the same bounded analysis when workers are unavailable. */ }
  }
  const timer = setTimeout(() => {
    try {
      onReply(job.value === undefined
        ? { kind: "sweep", result: analyzeGraph2DParameterSpace(job.document, job.request) }
        : { kind: "slice", result: analyzeGraph2DParameterSlice(job.document, job.request, job.value) });
    } catch (error) {
      onReply({ kind: "error", message: error instanceof Error ? error.message : String(error) });
    }
  }, 0);
  return () => clearTimeout(timer);
}

function BranchPlot({ sweep, value, parameter, current, onChoose }: {
  sweep: Graph2DParameterSpaceResult;
  value: number;
  parameter: string;
  current: Graph2DParameterSlice | null;
  onChoose: (value: number, x?: number) => void;
}) {
  const min = sweep.slices[0].parameter, max = sweep.slices.at(-1)!.parameter;
  const roots = sweep.slices.flatMap(slice => slice.roots.map(root => root.x));
  for (const event of sweep.transitions) if (event.kind === "fold") roots.push(event.root.x);
  const smallest = roots.length ? Math.min(...roots) : sweep.interval.min;
  const largest = roots.length ? Math.max(...roots) : sweep.interval.max;
  const pad = (largest - smallest || Math.max(1, Math.abs(smallest))) * 0.1;
  const low = smallest - pad, high = largest + pad;
  const px = (value: number) => LEFT + (value - min) / (max - min) * (RIGHT - LEFT);
  const py = (value: number) => BOTTOM - (value - low) / (high - low) * (BOTTOM - TOP);
  const x = px(value);
  const middleTick = min < 0 && max > 0 ? 0 : min / 2 + max / 2;
  const toSVGPoint = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / bounds.width * W, y: (event.clientY - bounds.top) / bounds.height * H };
  };
  return <svg className="graph2d-parameter-space__plot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
    role="img" aria-label={`Root branches x versus ${parameter}`} data-testid="graph2d-root-branches"
    onClick={event => {
      const target = toSVGPoint(event);
      if (target.x < LEFT || target.x > RIGHT || target.y < TOP || target.y > BOTTOM) return;
      const rawValue = min + (target.x - LEFT) / (RIGHT - LEFT) * (max - min);
      let chosen: { value: number; x: number } | null = null;
      let distance = 12;
      for (const slice of sweep.slices) for (const root of slice.roots) {
        const next = Math.hypot(px(slice.parameter) - target.x, py(root.x) - target.y);
        if (next < distance) { distance = next; chosen = { value: slice.parameter, x: root.x }; }
      }
      if (chosen) onChoose(chosen.value, chosen.x);
      else onChoose(rawValue);
    }}>
    <path className="graph2d-parameter-space__axis" d={`M${LEFT},${TOP}V${BOTTOM}H${RIGHT}`} />
    {low < 0 && high > 0 && <path className="graph2d-parameter-space__zero" d={`M${LEFT},${py(0)}H${RIGHT}`} />}
    {min < 0 && max > 0 && <path className="graph2d-parameter-space__zero" d={`M${px(0)},${TOP}V${BOTTOM}`} />}
    {[min, middleTick, max].map((tick, index) => <text key={index} x={px(tick)}
      y={BOTTOM + 14} textAnchor="middle">{format(tick)}</text>)}
    <text x={RIGHT + 6} y={BOTTOM + 14}>{parameter}</text>
    <text x={LEFT - 6} y={TOP + 4} textAnchor="end">{format(high)}</text>
    <text x={LEFT - 6} y={BOTTOM} textAnchor="end">{format(low)}</text>
    <text x={LEFT - 14} y={(TOP + BOTTOM) / 2} textAnchor="end">x</text>
    {sweep.transitions.filter(event => event.from !== event.to).map((event, index) =>
      <rect key={index} className="graph2d-parameter-space__bracket" x={px(event.from)} y={TOP}
        width={Math.max(1, px(event.to) - px(event.from))} height={BOTTOM - TOP} />)}
    {sweep.branches.map(branch => <g key={branch.id} data-branch-id={branch.id}>
      {branch.points.map((point, index) => {
        if (index === 0) return branch.points.length === 1
          ? <circle key={index} cx={px(point.parameter)} cy={py(point.root.x)} r="2" data-stability={point.root.stability} /> : null;
        const previous = branch.points[index - 1];
        const stability = point.root.stability === "zero-slope" ? previous.root.stability : point.root.stability;
        return <path key={index} data-stability={stability}
          d={`M${px(previous.parameter)},${py(previous.root.x)}L${px(point.parameter)},${py(point.root.x)}`} />;
      })}
    </g>)}
    <path className="graph2d-parameter-space__cursor" d={`M${x},${TOP}V${BOTTOM}`} data-testid="graph2d-parameter-space-cursor" />
    {current?.roots.filter(root => py(root.x) >= TOP && py(root.x) <= BOTTOM).map((root, index) =>
      <circle key={index} cx={x} cy={py(root.x)} r={(root.multiplicity ?? 0) > 1 ? 5 : 4} data-stability={root.stability}
        data-testid="graph2d-parameter-branch-point" className="graph2d-parameter-space__point" />)}
    {sweep.transitions.map((event, index) => event.kind === "fold"
      ? <circle key={index} cx={px(event.parameter)} cy={py(event.root.x)} r="6"
        className="graph2d-parameter-space__fold" data-testid="graph2d-parameter-fold-marker" onClick={click => {
          click.stopPropagation();
          onChoose(event.parameter, event.root.x);
        }}><title>{`Fold estimate at ${parameter} ≈ ${format(event.parameter)}, x ≈ ${format(event.root.x)}`}</title></circle>
      : event.root && <circle key={index} cx={px(event.from)} cy={py(event.root.x)} r="4" className="graph2d-parameter-space__event" />)}
  </svg>;
}

const transitionLabel = (event: Graph2DParameterTransition) => {
  if (event.kind === "all-x") return "Every x in the interval is a root";
  if (event.kind === "fold") return `Double root at x ≈ ${format(event.root.x)} · roots ${event.before} → ${event.after}`;
  if (event.kind === "multiple-root") return `Multiplicity ${event.root?.multiplicity} at x = ${format(event.root?.x)}`;
  if (event.kind === "root-count-change") return `Root count ${event.before} → ${event.after} in the x interval`;
  return "Equilibrium classification changed";
};

export function Graph2DParameterSpace({ document, onClose, onDemo, onPreview, onCommit, onPlotSlice, preview }: {
  document: Graph2DDocument;
  onClose(): void;
  onDemo?: () => string;
  onPreview?: (parameter: string, value: number | null) => void;
  onCommit?: (parameter: string, value: number, anchor?: { objectId: string; x: number }) => void;
  onPlotSlice?: (slice: ParameterSpacePlotSlice | null) => void;
  preview?: Readonly<Record<string, number>>;
}) {
  const [parameterName, setParameterName] = useState("");
  const [bounds, setBounds] = useState<{ source: string; min: number; max: number } | null>(null);
  const [draft, setDraft] = useState<{ source: string; min: string; max: string } | null>(null);
  const [error, setError] = useState("");
  const [sweepState, setSweepState] = useState<{ key: string; reply: ParameterSpaceReply } | null>(null);
  const [sliceState, setSliceState] = useState<{ key: string; reply: ParameterSpaceReply } | null>(null);
  const scrubbing = useRef<number | null>(null);
  const selected = document.source.objects.find(object => object.id === document.selection.objectId);
  const source = graph2DParameterSpaceFunction(document, selected);
  const isOde = selected?.kind === "time-ode";
  const controls = document.source.variables.filter(parameter => parameter.control);
  const parameter = controls.find(entry => entry.name === parameterName) ?? controls[0];
  const control = parameter?.control;
  const sourceKey = source ? `${source.id}:${source.domain.min}:${source.domain.max}` : "";
  const interval = bounds?.source === sourceKey ? bounds : source?.domain;
  const request = source && control && interval ? { objectId: source.id, parameterName: parameter.name, xMin: interval.min, xMax: interval.max } : null;
  const key = request ? graph2DParameterSpaceFingerprint(document, request) : null;
  const response = sweepState?.key === key ? sweepState.reply : null;
  const sweep = response?.kind === "sweep" ? response.result : null;
  useEffect(() => {
    if (!request || !key) return;
    return runJob({ document, request }, reply => setSweepState({ key, reply }));
    // The fingerprint includes the whole family while excluding the slider's current value.
  }, [key]);

  const value = parameter ? preview?.[parameter.name] ?? parameter.value : undefined;
  const selectedFold = sweep?.transitions.find(event => event.kind === "fold" && event.parameter === value);
  const exact = useMemo<Graph2DParameterSlice | null>(() => selectedFold?.kind === "fold"
    ? { parameter: selectedFold.parameter, roots: [selectedFold.root], status: "resolved", method: "polynomial" }
    : value === undefined ? null
      : sweep?.slices.find(slice => Math.abs(slice.parameter - value) <= 8 * Number.EPSILON * Math.max(1, Math.abs(value))) ?? null,
  [selectedFold, value, sweep]);
  const sliceKey = key && sweep && !exact && value !== undefined ? `${key}:${value}` : null;
  useEffect(() => {
    if (!sliceKey || !request || value === undefined) return;
    const wait = setTimeout(() => { dispose = runJob({ document, request, value }, reply => setSliceState({ key: sliceKey, reply })); }, 80);
    let dispose: (() => void) | undefined;
    return () => { clearTimeout(wait); dispose?.(); };
  }, [sliceKey]);
  const sliceReply = sliceState?.key === sliceKey ? sliceState?.reply : null;
  const current = exact ?? (sliceReply?.kind === "slice" ? sliceReply.result : null);
  const currentRoots = current?.roots;
  const sourceId = source?.id;
  const activeParameterName = parameter?.name;
  const { id: documentId, structuralHash: documentHash } = document.identity;
  useEffect(() => {
    onPlotSlice?.(!isOde && sourceId && activeParameterName && value !== undefined && currentRoots?.length
      ? { documentId, documentHash, objectId: sourceId, parameterName: activeParameterName, parameterValue: value, roots: currentRoots }
      : null);
  }, [onPlotSlice, isOde, sourceId, activeParameterName, value, currentRoots, documentId, documentHash]);
  useEffect(() => () => onPlotSlice?.(null), [onPlotSlice]);
  const commit = (next: number, x?: number, snap = false) => {
    if (!parameter || !control || !source || !onCommit) return;
    const target = snap ? quantizeGraph2DParameterValue(control, next) : next;
    try {
      setError("");
      const anchor = x !== undefined && !isOde ? { objectId: source.id, x } : undefined;
      if (anchor || target !== parameter.value) onCommit(parameter.name, target, anchor);
      else onPreview?.(parameter.name, null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const scrub = (next: number) => {
    if (!parameter || !control) return;
    const target = quantizeGraph2DParameterValue(control, next);
    try {
      onPreview?.(parameter.name, target);
      scrubbing.current = target;
      setError("");
    } catch (cause) {
      scrubbing.current = null;
      onPreview?.(parameter.name, null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  const finish = () => {
    const target = scrubbing.current;
    scrubbing.current = null;
    if (target !== null) commit(target);
  };
  const field = draft?.source === sourceKey ? draft : { source: sourceKey, min: String(interval?.min ?? ""), max: String(interval?.max ?? "") };
  const issue = error || (response?.kind === "error" ? response.message : "") || (sliceReply?.kind === "error" ? sliceReply.message : "");
  const partial = sweep?.slices.filter(row => row.status === "partial" || row.status === "undefined").length ?? 0;
  const probe = document.selection.probe;
  return <aside className="graph2d-tools-panel graph2d-parameter-space" aria-label="Parameter Space Explorer" data-testid="graph2d-parameter-space">
    <header><h2>Parameter Space Explorer</h2><button type="button" onClick={onClose}>Close explorer</button></header>
    {onDemo && <button type="button" onClick={() => {
      try { setError(""); setParameterName(onDemo()); setBounds(null); setDraft(null); }
      catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    }}>Load cubic family</button>}
    {!request && <p>Select an explicit function or an autonomous scalar ODE, and a Graph parameter with a slider.</p>}
    {request && parameter && control && value !== undefined && <>
      <div className="graph2d-parameter-space__inputs">
        <label>Sweep parameter
          <select value={parameter.name} onChange={event => { onPreview?.(parameter.name, null); setError(""); setParameterName(event.currentTarget.value); }}>
            {controls.map(entry => <option key={entry.name}>{entry.name}</option>)}
          </select>
        </label>
        <label><span>{parameter.name} = <output data-testid="graph2d-parameter-space-value">{format(value)}</output></span>
          <input type="range" aria-label={`${parameter.name} parameter-space slider`} min={control.min} max={control.max} step="any"
            value={value} disabled={!onCommit} onChange={event => scrub(Number(event.currentTarget.value))}
            onPointerUp={finish} onBlur={finish} onKeyUp={finish}
            onPointerCancel={() => { scrubbing.current = null; onPreview?.(parameter.name, null); }}
            onKeyDown={event => {
              const next = event.key === "Home" ? control.min : event.key === "End" ? control.max
                : event.key === "ArrowRight" || event.key === "ArrowUp" ? value + control.step
                : event.key === "ArrowLeft" || event.key === "ArrowDown" ? value - control.step : null;
              if (next !== null) { event.preventDefault(); scrub(next); }
            }} />
        </label>
      </div>
      <small>Range {format(control.min)} to {format(control.max)} · step {format(control.step)}</small>
      <form className="graph2d-parameter-space__bounds" onSubmit={event => {
        event.preventDefault();
        const min = Number(field.min), max = Number(field.max);
        if (!field.min.trim() || !field.max.trim() || !Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
          setError("Enter finite increasing root bounds."); return;
        }
        setError(""); setBounds({ source: sourceKey, min, max });
      }}>
        <label>Root x min<input type="number" step="any" value={field.min} onChange={event => setDraft({ ...field, min: event.currentTarget.value })} /></label>
        <label>Root x max<input type="number" step="any" value={field.max} onChange={event => setDraft({ ...field, max: event.currentTarget.value })} /></label>
        <button type="submit">Apply interval</button>
      </form>
      {!response && <p role="status">Sweeping parameter values…</p>}
      {sweep && <>
        <h3>Root branches</h3>
        <BranchPlot sweep={sweep} value={value} parameter={parameter.name} current={current}
          onChoose={(next, x) => commit(next, x, x === undefined)} />
        <div className="graph2d-parameter-space__legend"><span>Stable</span><span>Unstable</span><span>Multiple root</span></div>
        <small>{source?.label} · x in [{format(sweep.interval.min)}, {format(sweep.interval.max)}] · {sweep.slices.length} sampled slices
          {sweep.coarsened ? " · coarsened sweep" : ""}. {isOde ? "Stability uses the selected ODE." : "Stability assumes ẋ = f(x)."}</small>
        {sweep.slices.some(slice => slice.method === "numerical" && slice.status !== "undefined") &&
          <small>Numerical slices show resolved root candidates within the sampled interval.</small>}
        {partial > 0 && <p role="status">{partial} slices had incomplete or undefined coverage. Some roots may be missing.</p>}
        {!current && !issue && <p role="status">Locating roots at {format(value)}…</p>}
        {current?.status === "all-x" && <p>Every x in the interval is a root at this value.</p>}
        {current?.status === "undefined" && <p>The family is undefined here.</p>}
        {current?.status === "partial" && <p>This slice may have additional roots.</p>}
        {current && current.status !== "all-x" && current.status !== "undefined" && !current.roots.length &&
          <p>{current.method === "polynomial" ? "No real roots in the x interval." : "No roots resolved in the x interval."}</p>}
        {current?.method === "polynomial" && current.status === "resolved" && current.roots.length > 0 &&
          <p data-testid="graph2d-parameter-root-count">{current.roots.length === 1 ? "1 distinct real root" :
            `${current.roots.length} distinct real roots`} in the x interval.</p>}
        {!!current?.roots.length && <table aria-label="Roots at current parameter">
          <thead><tr><th scope="col">Root x</th><th scope="col">Multiplicity</th><th scope="col">Equilibrium</th><th scope="col">dx/d{parameter.name}</th></tr></thead>
          <tbody>{current.roots.map(root => <tr key={root.x}>
            <th scope="row">{isOde ? format(root.x) : <button type="button" disabled={!onCommit} onClick={() => commit(value, root.x)}
              aria-pressed={!!probe && probe.objectId === source?.id && Math.abs(probe.x - root.x) <= 1e-8 * Math.max(1, Math.abs(root.x))}>
              {format(root.x)}
            </button>}</th>
            <td>{root.multiplicity ?? (root.possibleMultiple ? "Possible multiple" : "—")}</td>
            <td>{stabilityText[root.stability]}</td><td>{format(root.sensitivity)}</td>
          </tr>)}</tbody>
        </table>}
        {!!sweep.transitions.length && <section aria-label="Detected transitions">
          <h3>Detected transitions</h3>
          <ul>{sweep.transitions.map((event, index) => <li key={index}>
            <button type="button" disabled={!onCommit} onClick={() =>
              commit(event.kind === "fold" ? event.parameter : event.from / 2 + event.to / 2, event.root?.x)}>
              {event.kind === "fold" ? `Locate fold at ${parameter.name} ≈ ${format(event.parameter)}`
                : event.from === event.to ? `${parameter.name} = ${format(event.from)}`
                  : `${parameter.name} ∈ [${format(event.from)}, ${format(event.to)}]`}
            </button>{" "}{transitionLabel(event)}
          </li>)}</ul>
          {sweep.transitionsTruncated && <small>Showing the first 16 detected transitions.</small>}
        </section>}
      </>}
    </>}
    {issue && <p role="alert">{issue}</p>}
  </aside>;
}
