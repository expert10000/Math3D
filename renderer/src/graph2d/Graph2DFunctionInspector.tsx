import {NativeGraphStudy} from "./NativeGraphStudy";
import { RationalStudy } from "../components/RationalStudy";
import { useState, useEffect } from "react";
import type { Graph2DDomain, Graph2DFunctionPointInspection, Graph2DFunctionRangeInspection,
  Graph2DIntervalPartition } from "@math3d/core";
import type { Graph2DFunctionInspectorModel } from "./useGraph2DFunctionInspector";

const modes = [
  { id: "point", label: "Point" }, { id: "interval", label: "Interval" },
  { id: "region", label: "Region" }, { id: "global", label: "Global" },
] as const;
const number = (value: number | null | undefined) => value === null || value === undefined ? "Unavailable" :
  value === Infinity ? "∞" : String(Number(value.toPrecision(7)));
const error = (value: number | null | undefined) => value == null ? "Unavailable" : value.toExponential(2);
const bounds = (min: number, max: number, domain: Graph2DDomain) =>
  `${min === domain.min && !domain.includeMin ? "(" : "["}${number(min)}, ${number(max)}${max === domain.max && !domain.includeMax ? ")" : "]"}`;
const continuity = {
  "consistent-with-continuity": "Samples are consistent with continuity.",
  "possible-removable-discontinuity": "Possible removable discontinuity.",
  "possible-jump": "Possible jump discontinuity.",
  "possible-unbounded-behavior": "Possible singularity with unbounded behavior.",
  unresolved: "Continuity unresolved.",
} as const;

function limitText(limit: Graph2DFunctionPointInspection["left"]) {
  switch (limit.status) {
    case "estimated": return `≈ ${number(limit.value)} · spread ${error(limit.spread)}`;
    case "possible-divergence": return `Possible ${limit.direction === "positive" ? "+" : "−"}∞`;
    case "outside-domain": return "Outside saved domain";
    case "unresolved": return "Unresolved";
  }
}

function PointInspector({ model, derivativeVisible, onDerivative, onLine, linesVisible, functionVisible, overlaysAvailable }: {
  model: Graph2DFunctionInspectorModel;
  derivativeVisible: boolean;
  onDerivative: () => void;
  onLine: Graph2DFunctionInspectorModel["toggleLine"];
  linesVisible: boolean;
  functionVisible: boolean;
  overlaysAvailable: boolean;
}) {
  const [draft, setDraft] = useState<{ x: number; value: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const { object, point, x } = model;
  if (!object || !point) return null;
  const { min, max } = object.domain;
  const numericText = draft?.x === x ? draft.value : String(x);
  const local = point.differential;
  const [first, second] = local?.derivatives ?? [];
  const metrics = [
    ["Function value", number(point.value)],
    ["First derivative", number(first?.value)],
    ["Second derivative", number(second?.value)],
    ["Signed curvature", number(local?.curvature)],
    ["Radius of curvature", number(point.radius)],
    ["Tangent angle", point.angleDegrees === null ? "Unavailable" : `${number(point.angleDegrees)}°`],
  ];
  return <>
    <form className="graph2d-function-inspector-position" noValidate onSubmit={event => {
      event.preventDefault();
      const next = numericText.trim() ? Number(numericText) : NaN;
      if (!Number.isFinite(next) || next < min || next > max) { setInvalid(true); return; }
      model.setX(next);
      setDraft(null);
      setInvalid(false);
    }}>
      <label>Point position x <input type="number" step="any" min={min} max={max} value={numericText}
        aria-invalid={invalid} onChange={event => { setDraft({ x, value: event.target.value }); setInvalid(false); }} /></label>
      <button type="submit">Set point</button>
      <input type="range" aria-label="Function inspector point slider" min={min} max={max}
        step={Number.isFinite((max - min) / 1000) && (max - min) / 1000 > 0 ? (max - min) / 1000 : "any"}
        disabled={!Number.isFinite(max - min)} value={x}
        onChange={event => { setDraft(null); setInvalid(false); model.setX(Number(event.target.value)); }} />
      {invalid && <small role="alert">Enter an x inside the function’s saved bounds.</small>}
    </form>
    <dl className="graph2d-function-inspector-metrics">{metrics.map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd>{value}</dd>
    </div>)}</dl>
    <div className="graph2d-function-inspector-buttons" role="group" aria-label="Function inspector overlays">
      {(["tangent", "normal"] as const).map(line => <button key={line} type="button"
        aria-pressed={linesVisible && model.pointActive && model.lines[line]} disabled={!functionVisible || !overlaysAvailable || !local?.[line]}
        onClick={() => onLine(line)}>{line === "tangent" ? "Tangent" : "Normal"}</button>)}
      <button type="button" aria-pressed={derivativeVisible} disabled={!functionVisible || !overlaysAvailable}
        onClick={onDerivative}>Derivative</button>
    </div>
    <p className="graph2d-function-inspector-note">Point scope · x = {number(point.x)} · {local?.state ?? "unavailable"}</p>
    {object.expression.source.includes("/") && <RationalStudy key={object.expression.source} text={object.expression.source} bounds={object.domain}/>}
    <details className="graph2d-inspector-more">
      <summary>Limits and continuity</summary>
      <p>{continuity[point.continuity]} The limits use bounded samples.</p>
      <dl className="graph2d-construction-readout">
        <dt>From the left</dt><dd>{limitText(point.left)}</dd>
        <dt>From the right</dt><dd>{limitText(point.right)}</dd>
      </dl>
      {(point.left.samples.length > 0 || point.right.samples.length > 0) && <details>
        <summary>Show nearest samples</summary>
        <table className="graph2d-function-inspector-table">
          <thead><tr><th>Approach</th><th>x</th><th>f(x)</th></tr></thead>
          <tbody>{(["left", "right"] as const).flatMap(side => point[side].samples.slice(-4).map(sample =>
            <tr key={`${side}:${sample.x}`}><td>{side}</td><td>{sample.x.toPrecision(12)}</td><td>{number(sample.value)}</td></tr>))}</tbody>
        </table>
      </details>}
    </details>
    <details className="graph2d-inspector-more">
      <summary>Methods and numerical error</summary>
      <dl className="graph2d-construction-readout">
        <dt>Tangent</dt><dd>{local?.tangent?.equation ?? "Unavailable"}</dd>
        <dt>Normal</dt><dd>{local?.normal?.equation ?? "Unavailable"}</dd>
        {[first, second].map((result, index) => <div className="graph2d-function-inspector-readout-row" key={index}>
          <dt>{index === 0 ? "f′ error" : "f″ error"}</dt><dd>{result?.method === "symbolic-rules" ?
            "Symbolic derivative evaluated in floating point" : result?.errorEstimate == null ? "Unavailable" :
              `Estimated ${error(result.errorEstimate)} from finite differences`}</dd>
        </div>)}
      </dl>
      <p>Radius and angle use the local derivatives and have no separate error estimate.</p>
    </details>
    <details className="graph2d-inspector-more">
      <summary>Parameter sensitivities</summary>
      {point.sensitivities.length ? <>
        <p>Change in f(x) per unit change in each independent parameter at this x. Dependent parameters are recomputed.</p>
        <table className="graph2d-function-inspector-table">
          <thead><tr><th>Parameter</th><th>Estimate</th><th>Est. error</th><th>Method</th></tr></thead>
          <tbody>{point.sensitivities.map(row => <tr key={row.name}><th scope="row">{row.name}</th>
            <td>{number(row.value)}</td><td>{error(row.errorEstimate)}</td><td>{row.method}</td></tr>)}</tbody>
        </table>
      </> : <p>{point.value === null ? "Sensitivities are unavailable where the function value is undefined." :
        "This graph has no independent parameters."}</p>}
    </details>
  </>;
}

function RangeResults({ result, domain, onFocus, measureBranch }: {
  result: Graph2DFunctionRangeInspection; domain: Graph2DDomain;
  onFocus: (part: Graph2DIntervalPartition) => void;
  measureBranch: (part: Graph2DIntervalPartition) => void;
}) {
  const { min, max } = result.interval;
  const interval = bounds(min, max, domain);
  if (result.mode === "region") {
    if(result.pair){
      const {comparison:c,value,errorEstimate,evaluations,diagnostics}=result.pair;
      const areaUnit = c.xUnit && c.yUnit ? ` ${c.xUnit} · ${c.yUnit}` : "";
      const envelope = "thirdObjectId" in c;
      return <div aria-live="polite">
        <p>Requested {c.requested.min} to {c.requested.max} · common domain {c.includeMin?"[":"("}{min}, {max}{c.includeMax?"]":")"}</p>
        {!envelope && <p>Signed first − second {number(c.signed)} ± {error(c.signedError)}</p>}
        <p>{envelope ? "Envelope area" : "Absolute area"} {number(value)} ± {error(errorEstimate)}{areaUnit}</p>
        {c.sides && <p>Area with first above {number(c.sides.firstAbove)} · second above {number(c.sides.secondAbove)} · estimated error ± {error(c.sides.errorEstimate)}</p>}
        {envelope ? <details><summary>Sampled envelope changes</summary>
          {c.envelopeChanges?.length ? c.envelopeChanges.map(change => <p key={change.min}>
            Bound changes between {number(change.min)} and {number(change.max)}.
          </p>) : <p>No bound changes resolved.</p>}</details> : <details><summary>Sampled branches and contacts</summary>
          {c.branches?.observations.length ? <ul>{c.branches.observations.map(branch => <li key={`${branch.kind}:${branch.min}:${branch.max}`}>
            {branch.kind} {branch.x === null ? `from ${number(branch.min)} to ${number(branch.max)}` : `at ${number(branch.x)}`}
          </li>)}</ul> : <p>No branch observations resolved.</p>}
          {c.branches?.truncated && <p>Showing the first 64 observations.</p>}
        </details>}
        <p>Adaptive Simpson · {evaluations}/{c.maxEvaluations} evaluations</p>
        {diagnostics.map(d=><p key={d.code}>{d.message}</p>)}
      </div>;
    }
    const measures = [["Geometric area", result.area], ["Signed integral", result.signedArea]] as const;
    return <>
      <p className="graph2d-function-inspector-note">Region against y = 0 · x ∈ {interval}</p>
      <table className="graph2d-function-inspector-table">
        <thead><tr><th>Measure</th><th>Value</th><th>Est. error</th></tr></thead>
        <tbody>{measures.map(([label, measure]) => <tr key={label}><th scope="row">{label}</th>
          <td>{number(measure.value)}</td><td>{error(measure.errorEstimate)}</td></tr>)}</tbody>
      </table>
      <ul className="graph2d-function-inspector-evidence">{measures.map(([label, measure]) => <li key={label}>
        {label} · {measure.status === "complete" ? "Numerical integration complete" :
          `Incomplete · ${measure.skippedCells} unresolved cells`} · {measure.evaluations} evaluations
      </li>)}</ul>
      <p className="graph2d-function-inspector-note">Adaptive Simpson integration. Error estimates are uncertified.</p>
    </>;
  }
  const { critical, partitions, arcLength, endpoints } = result;
  const unresolved = critical.unresolvedIntervals;
  const singular = unresolved.filter(item => item.reason === "undefined");
  return <>
    <p className="graph2d-function-inspector-note">{result.mode === "global" ? "Global scope · full saved domain" :
      "Interval scope"} · x ∈ {interval}</p>
    <ul className="graph2d-function-inspector-evidence">
      <li>Critical-point scan · {critical.status} · {critical.evaluations} evaluations</li>
      <li>Monotonicity and convexity · {partitions.status} · {partitions.partitions.length} partitions</li>
      <li>Arc length · {number(arcLength.value)} · {arcLength.status}
        {arcLength.value === null ? ` · ${arcLength.unresolvedCells} unresolved cells` :
          ` · estimated error ${error(arcLength.errorEstimate)}`}</li>
    </ul>
    <p className="graph2d-function-inspector-note">Scans are bounded. Narrow features and singularities can escape sampling.</p>
    <details className="graph2d-inspector-more" open>
      <summary>Monotonicity and convexity table</summary>
      {partitions.partitions.length ? <table className="graph2d-function-inspector-table">
        <thead><tr><th>x range</th><th>Trend</th><th>Shape</th><th>Area</th></tr></thead>
        <tbody>{partitions.partitions.map(part => <tr key={part.intervalId}>
          <th scope="row"><button type="button" onClick={() => onFocus(part)}
            title="Highlight this interval on the plot">{number(part.min)} to {number(part.max)}</button></th>
          <td>{part.monotonicity}</td><td>{part.concavity === "up" ? "Convex" : part.concavity === "down" ? "Concave" : part.concavity}</td>
          <td>{part.confidence === "numerical" && <button type="button"
            aria-label={`Measure area from ${number(part.min)} to ${number(part.max)}`}
            onClick={() => measureBranch(part)}>Measure</button>}</td>
        </tr>)}</tbody>
      </table> : <p>No partitions resolved.</p>}
    </details>
    <details className="graph2d-inspector-more">
      <summary>Endpoints and possible singularities</summary>
      <dl className="graph2d-construction-readout">
        <dt>Lower bound, from right</dt><dd>{limitText(endpoints.left)}</dd>
        <dt>Upper bound, from left</dt><dd>{limitText(endpoints.right)}</dd>
      </dl>
      <p>{singular.length ? `${singular.length} scan intervals contain undefined samples.` :
        "The scan found no intervals with undefined samples."}</p>
      {unresolved.length > 0 && <ul>{unresolved.map(item => <li key={`${item.min}:${item.max}:${item.reason}`}>
        {number(item.min)} to {number(item.max)} · {item.reason.replaceAll("-", " ")}
      </li>)}</ul>}
    </details>
  </>;
}

export function Graph2DFunctionInspector({ model, derivativeVisible, onDerivative, onLine, linesVisible,
  onFocus, functionVisible, overlaysAvailable }: {
  model: Graph2DFunctionInspectorModel; derivativeVisible: boolean; onDerivative: () => void;
  onLine: Graph2DFunctionInspectorModel["toggleLine"]; linesVisible: boolean;
  onFocus: (part: Graph2DIntervalPartition) => void; functionVisible: boolean; overlaysAvailable: boolean;
}) {
  const {second,third,choose,chooseThird,shared}=model;
  const [boundDraft, setBoundDraft] = useState<{ min: string; max: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const { object, mode, range } = model;
  useEffect(()=>{setBoundDraft(shared?{min:String(shared.interval.min),max:String(shared.interval.max)}:null);setInvalid(false);},[shared]);
  if (!object) return null;
  const domain = object.domain;
  const draft = boundDraft ?? { min: String(domain.min), max: String(domain.max) };
  return <section className="graph2d-function-inspector" aria-label="Function Inspector" data-testid="graph2d-function-inspector">
    <h3>Function Inspector</h3>
    {model.enabled&&<NativeGraphStudy key={JSON.stringify([object.id,object.expression.source,domain,shared?.interval])} initial={shared?.interval} source={object.expression.source} domain={domain}/>}
    <p className="graph2d-function-inspector-formula"><code>{object.label}(x) = {object.expression.source}</code></p>
    <div className="graph2d-function-inspector-buttons" role="group" aria-label="Function inspector mode">
      {modes.map(item => <button key={item.id} type="button" aria-pressed={item.id === mode}
        onClick={() => { model.setMode(item.id); setInvalid(false); }}>{item.label}</button>)}
    </div>
    {!model.enabled ? <p>Apply or cancel the parameter preview to inspect the saved function.</p> :
      mode === "point" ? <PointInspector model={model} derivativeVisible={derivativeVisible}
        onDerivative={onDerivative} onLine={onLine} linesVisible={linesVisible}
        functionVisible={functionVisible} overlaysAvailable={overlaysAvailable} /> :
      <>
        {mode === "global" ? <div className="graph2d-function-inspector-global">
          <span>Saved domain {bounds(domain.min, domain.max, domain)}</span>
          <button type="button" disabled={model.running}
            onClick={() => model.analyze({ mode, objectId: object.id })}>Analyze domain</button>
        </div> : <form className="graph2d-function-inspector-position" onSubmit={event => {
          event.preventDefault();
          const min = draft.min.trim() ? Number(draft.min) : NaN, max = draft.max.trim() ? Number(draft.max) : NaN;
          if (!Number.isFinite(max - min) || min >= max || min < domain.min || max > domain.max) {
            setInvalid(true); return;
          }
          setInvalid(false);
          model.analyze({ mode, objectId: object.id, ...(mode==="region"&&second?{secondObjectId:second, ...(third && { thirdObjectId: third })}:{}),interval: { min, max } });
        }}>
          {mode==="region"&&<label>Compare with<select value={second} onChange={e=>choose(e.target.value)}>
            <option value="">x-axis</option>{model.others.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
          </select></label>}
          {mode === "region" && second && model.others.some(other => other.id !== second) &&
            <label>Third function<select value={third} onChange={e => chooseThird(e.target.value)}>
              <option value="">Pair only</option>{model.others.filter(other => other.id !== second).map(other =>
                <option key={other.id} value={other.id}>{other.label}</option>)}
            </select></label>}
          <label>From x <input type="number" step="any" value={draft.min}
            onChange={event => { setBoundDraft({ ...draft, min: event.target.value }); setInvalid(false); }} /></label>
          <label>To x <input type="number" step="any" value={draft.max}
            onChange={event => { setBoundDraft({ ...draft, max: event.target.value }); setInvalid(false); }} /></label>
          <button type="button" aria-pressed={model.armed} onClick={()=>model.arm(!model.armed)}>{model.armed?"Cancel interval drag":"Drag interval on plot"}</button>
          <button type="button" disabled={!model.canUndo} onClick={model.undo}>Undo interval</button>
          <button type="submit" disabled={model.running}>{mode === "region" ? "Measure region" : "Analyze interval"}</button>
          {invalid && <small role="alert">Enter increasing bounds within {bounds(domain.min, domain.max, domain)}.</small>}
        </form>}
        {model.running && <p role="status">Analyzing…</p>}
        {model.error && <p role="alert">{model.error}</p>}
        {shared&&<p>Last committed bounds [{shared.interval.min}, {shared.interval.max}] · {shared.secondObjectId?("second function "+shared.secondObjectId):shared.mode}</p>}
        {range && <RangeResults result={range} domain={domain} onFocus={onFocus} measureBranch={part => {
          model.setMode("region");
          model.choose("");
          model.analyze({ mode: "region", objectId: object.id, interval: { min: part.min, max: part.max } });
        }} />}
      </>}
  </section>;
}
