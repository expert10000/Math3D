import { useEffect, useMemo, useState } from "react";
import { analyzeGraph2DCalculusGeometry, analyzeGraph2DSecant, type Graph2DCalculusCurve, type Graph2DCalculusPoint,
  type Graph2DFunctionPointInspection } from "@math3d/core";
import { CalculusExport, CalculusField, CalculusSliderField, calculusDefaultBounds, calculusNumber, checkedCalculus,
  displayCalculusNumber, useCalculusPreview, type CalculusLabProps } from "./graph2dCalculusControls";

const curveOptions = [
  { id: "osculating", label: "Osculating circle" }, { id: "evolute", label: "Evolute" },
  { id: "involute", label: "Involute" }, { id: "offset", label: "Offset curve" },
] as const;
const limitText = (limit: Graph2DFunctionPointInspection["left"]) =>
  limit.status === "estimated" ? `≈ ${displayCalculusNumber(limit.value)} · spread ${displayCalculusNumber(limit.spread)}` :
    limit.status === "possible-divergence" ? `Possible ${limit.direction === "positive" ? "+" : "−"}∞` :
      limit.status === "outside-domain" ? "Outside saved domain" : "Unresolved";

export function Graph2DSecantLab({ document, object, onPreview }: CalculusLabProps) {
  const { min, max } = object.domain, span = max - min;
  const initialX = min < 0 && max > 0 ? 0 : min / 2 + max / 2;
  const [x, setX] = useState(String(initialX));
  const [step, setStep] = useState(String(Math.min(1, span / 4)));
  const [order, setOrder] = useState("1");
  const [playing, setPlaying] = useState(false);
  const study = useMemo(() => checkedCalculus(() => analyzeGraph2DSecant(document, object.id, calculusNumber(x),
    calculusNumber(step), calculusNumber(order))), [document, object.id, x, step, order]);
  const result = study.result;
  useCalculusPreview(result?.preview ?? null, onPreview);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      const current = calculusNumber(step);
      if (!Number.isFinite(current) || Math.abs(current) <= 1e-6 * Math.max(1, Math.abs(calculusNumber(x)))) {
        setPlaying(false); return;
      }
      setStep(String(Number((current * 0.72).toPrecision(8))));
    }, 140);
    return () => clearTimeout(timer);
  }, [playing, step, x]);
  return <>
    <h3>Secant to tangent</h3>
    <CalculusSliderField label="Point x" value={x} domain={object.domain}
      onChange={value => { setPlaying(false); setX(value); }} />
    <CalculusSliderField label="Secant step h" value={step} domain={{ min: -span, max: span }}
      onChange={value => { setPlaying(false); setStep(value); }} />
    <div className="graph2d-calculus-buttons">
      <button type="button" disabled={!playing && (result?.slope == null || Math.abs(calculusNumber(step)) <= 1e-6)}
        onClick={() => setPlaying(current => !current)}>{playing ? "Pause animation" : "Animate h toward zero"}</button>
      <button type="button" onClick={() => { setPlaying(false); setX(String(initialX)); setStep(String(Math.min(1, span / 4))); }}>Reset</button>
    </div>
    {study.error && <p role="alert">{study.error}</p>}
    {result && <>
      <dl className="graph2d-calculus-metrics">
        <div><dt>Secant slope</dt><dd>{displayCalculusNumber(result.slope)}</dd></div>
        <div><dt>Tangent slope</dt><dd>{displayCalculusNumber(result.local?.differential?.slope)}</dd></div>
      </dl>
      {result.slope === null && <p className="graph2d-calculus-note">Choose a nonzero h with both points defined inside the saved domain.</p>}
      <div className="graph2d-calculus-fields">
        <label className="graph2d-calculus-field">Derivative order<select value={order} onChange={event => setOrder(event.target.value)}>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
        </select></label>
        <div className="graph2d-calculus-readout"><span>Value at x</span><strong>{displayCalculusNumber(result.higherDerivative)}</strong></div>
      </div>
      {result.derivativeMethod && <p className="graph2d-calculus-note">{result.derivativeMethod} · floating-point evaluation</p>}
      {result.derivativeError && <p className="graph2d-calculus-note">{result.derivativeError}</p>}
      {result.local && <details><summary>Limits and differentiability</summary>
        <dl className="graph2d-calculus-description">
          <dt>Differentiability</dt><dd>{result.local.differential?.state ?? "Unresolved"}</dd>
          <dt>Left-hand limit</dt><dd>{limitText(result.local.left)}</dd>
          <dt>Right-hand limit</dt><dd>{limitText(result.local.right)}</dd>
          <dt>Continuity</dt><dd>{result.local.continuity.replaceAll("-", " ")}</dd>
        </dl>
        <p className="graph2d-calculus-note">Limit estimates use bounded samples.</p>
      </details>}
      <CalculusExport name="differential" document={document} object={object} value={result} />
    </>}
  </>;
}

export function Graph2DDifferentialGeometryLab({ document, object, onPreview }: CalculusLabProps) {
  const defaults = calculusDefaultBounds(object.domain, -3, 3);
  const [bounds, setBounds] = useState(defaults);
  const [x, setX] = useState(String(Math.max(Number(defaults.min), Math.min(1, Number(defaults.max)))));
  const [distance, setDistance] = useState("0.5");
  const [curve, setCurve] = useState<Graph2DCalculusCurve>("osculating");
  const interval = useMemo(() => ({ min: calculusNumber(bounds.min), max: calculusNumber(bounds.max) }), [bounds]);
  const study = useMemo(() => checkedCalculus(() => analyzeGraph2DCalculusGeometry(document, object.id, {
    interval, x: calculusNumber(x), distance: calculusNumber(distance), curve,
  })), [document, object.id, interval, x, distance, curve]);
  const result = study.result;
  useCalculusPreview(result?.preview ?? null, onPreview);
  const vector = (value: Graph2DCalculusPoint | null) =>
    value ? `(${displayCalculusNumber(value.x)}, ${displayCalculusNumber(value.y)})` : "Unavailable";
  const sliderDomain = Number.isFinite(interval.max - interval.min) && interval.min < interval.max ? interval : object.domain;
  return <>
    <h3>Planar Frenet frame</h3>
    <label className="graph2d-calculus-field">Derived curve<select value={curve}
      onChange={event => setCurve(event.target.value as Graph2DCalculusCurve)}>
      {curveOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select></label>
    <div className="graph2d-calculus-fields">
      <CalculusField label="From x" value={bounds.min} onChange={min => setBounds({ ...bounds, min })} />
      <CalculusField label="To x" value={bounds.max} onChange={max => setBounds({ ...bounds, max })} />
      {curve === "offset" && <CalculusField label="Signed offset distance" value={distance} onChange={setDistance} />}
    </div>
    <CalculusSliderField label="Frame at x" value={x} domain={sliderDomain} onChange={setX} />
    {study.error && <p role="alert">{study.error}</p>}
    {result && <>
      <dl className="graph2d-calculus-description">
        <dt>Signed curvature</dt><dd>{displayCalculusNumber(result.local?.differential?.curvature)}</dd>
        <dt>Radius of curvature</dt><dd>{displayCalculusNumber(result.radius)}</dd>
        <dt>Unit tangent</dt><dd>{vector(result.tangent)}</dd>
        <dt>Unit normal</dt><dd>{vector(result.normal)}</dd>
      </dl>
      {result.warning && <p role="status">{result.warning}</p>}
      <p className="graph2d-calculus-note">Vectors show direction. Derived curves use numerical samples. The involute starts at the lower bound.</p>
      <CalculusExport name="differential-geometry" document={document} object={object} value={{ interval, x, distance, curve, ...result }} />
    </>}
  </>;
}
