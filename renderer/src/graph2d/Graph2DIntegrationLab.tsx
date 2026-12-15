import { useCallback, useEffect, useMemo, useState } from "react";
import {
  analyzeGraph2DImproperIntegral, analyzeGraph2DQuadrature, GRAPH2D_QUADRATURE_METHODS,
  type Graph2DCalculusPreview, type Graph2DImproperSettings, type Graph2DQuadratureMethod,
} from "@math3d/core";
import { downloadGraph2DResultsCsv } from "./downloadGraph2DResultsCsv";
import { CalculusExport, CalculusField, CalculusSliderField, calculusDefaultBounds, calculusNumber, checkedCalculus,
  displayCalculusNumber, useCalculusPreview, type CalculusLabProps } from "./graph2dCalculusControls";
import { Graph2DNativeQuadratureLab } from "./Graph2DNativeQuadratureLab";
import type { ImproperReply } from "./graph2dImproperIntegralWorker";

const methodLabels = { left: "Left", midpoint: "Midpoint", right: "Right", trapezoid: "Trapezoid", simpson: "Simpson" } as const;

function QuadratureLab({ document, object, onPreview }: CalculusLabProps) {
  const [bounds, setBounds] = useState(() => calculusDefaultBounds(object.domain, 0, 2));
  const [method, setMethod] = useState<Graph2DQuadratureMethod>("midpoint");
  const [count, setCount] = useState("8");
  const [against, setAgainst] = useState("");
  const [absolute, setAbsolute] = useState(false);
  const [tolerance, setTolerance] = useState("0.000001");
  const curves = document.source.objects.filter(entry => entry.kind === "explicit-cartesian" && entry.id !== object.id);
  const other = curves.find(entry => entry.id === against);
  const againstId = other?.id;
  const sliderDomain = other && "domain" in other ?
    { min: Math.max(object.domain.min, other.domain.min), max: Math.min(object.domain.max, other.domain.max) } : object.domain;
  const study = useMemo(() => checkedCalculus(() => analyzeGraph2DQuadrature(document, object.id, {
    interval: { min: calculusNumber(bounds.min), max: calculusNumber(bounds.max) },
    method, count: calculusNumber(count), againstId, absolute, tolerance: calculusNumber(tolerance),
  })), [document, object.id, bounds, method, count, againstId, absolute, tolerance]);
  const result = study.result;
  const preview = useMemo<Graph2DCalculusPreview | null>(() => result ? {
    fills: result.panels.flatMap(panel => panel.polygon.length ? [panel.polygon] : []),
    boundaries: [result.settings.interval.min, result.settings.interval.max],
  } : null, [result]);
  const drag = useCallback((boundary: number, x: number) => {
    const { min, max } = sliderDomain;
    const separation = (max - min) / 1000;
    if (!Number.isFinite(x) || !Number.isFinite(separation) || separation <= 0) return;
    const key = boundary === 0 ? "min" : "max";
    const rounded = Number(x.toPrecision(12));
    setBounds(current => {
      const lower = boundary === 0 ? min : Number(current.min) + separation;
      const upper = boundary === 0 ? Number(current.max) - separation : max;
      if (!(lower <= upper)) return current;
      const value = String(Math.max(lower, Math.min(rounded, upper)));
      return value === current[key] ? current : { ...current, [key]: value };
    });
  }, [sliderDomain.min, sliderDomain.max]);
  useCalculusPreview(preview, onPreview, drag);
  return <>
    <h3>Numerical integration</h3>
    <div className="graph2d-calculus-buttons" role="group" aria-label="Quadrature method">
      {GRAPH2D_QUADRATURE_METHODS.map(rule => <button key={rule} type="button" aria-pressed={method === rule}
        onClick={() => {
          setMethod(rule);
          const n = calculusNumber(count);
          if (rule === "simpson" && Number.isInteger(n) && n % 2 !== 0) setCount(String(Math.min(256, n + 1)));
        }}>{methodLabels[rule]}</button>)}
    </div>
    <label className="graph2d-calculus-field">Integrate against<select value={againstId ?? ""}
      onChange={event => {
        setAgainst(event.target.value);
        const next = curves.find(item => item.id === event.target.value);
        if (next && "domain" in next) {
          const min = Math.max(object.domain.min, next.domain.min), max = Math.min(object.domain.max, next.domain.max);
          if (min < max) {
            const oldMin = Math.max(min, calculusNumber(bounds.min)), oldMax = Math.min(max, calculusNumber(bounds.max));
            setBounds(oldMin < oldMax ? { min: String(oldMin), max: String(oldMax) } : { min: String(min), max: String(max) });
          }
        }
      }}>
      <option value="">x-axis (y = 0)</option>
      {curves.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    <label><input type="checkbox" checked={absolute} onChange={event => setAbsolute(event.target.checked)} /> Geometric area</label>
    {sliderDomain.min < sliderDomain.max ? <div className="graph2d-calculus-fields">
      <CalculusSliderField label="Lower bound a" value={bounds.min} domain={sliderDomain}
        onChange={min => setBounds({ ...bounds, min })} />
      <CalculusSliderField label="Upper bound b" value={bounds.max} domain={sliderDomain}
        onChange={max => setBounds({ ...bounds, max })} />
    </div> : <p role="alert">The saved domains have no common interval.</p>}
    <div className="graph2d-calculus-fields">
      <CalculusField label="Number of intervals" value={count} min={method === "simpson" ? 2 : 1}
        max={256} step={method === "simpson" ? 2 : 1} onChange={setCount} />
      <CalculusField label="Reference tolerance" value={tolerance} onChange={setTolerance} />
    </div>
    <input type="range" className="graph2d-calculus-count" aria-label="Number of intervals slider" min={method === "simpson" ? 2 : 1}
      max={128} step={method === "simpson" ? 2 : 1} value={Math.min(128, calculusNumber(count) || 8)}
      onChange={event => setCount(event.target.value)} />
    {study.error && <p role="alert">{study.error}</p>}
    {result && <>
      <dl className="graph2d-calculus-metrics">
        <div><dt>Approximation</dt><dd data-testid="graph2d-quadrature-value">{displayCalculusNumber(result.value)}</dd></div>
        <div><dt>{result.reference.method === "polynomial" ? "Polynomial reference" : "Adaptive reference"}</dt>
          <dd>{displayCalculusNumber(result.reference.value)}</dd></div>
        <div><dt>Absolute error</dt><dd>{displayCalculusNumber(result.error)}</dd></div>
      </dl>
      <p className="graph2d-calculus-note">{result.value === null ? `Incomplete · ${result.unresolved} panels could not be evaluated. ` : "Finite interval · all rule nodes resolved. "}
        {result.reference.method === "adaptive" && result.reference.errorEstimate !== null ?
          `Reference refinement error ≈ ${displayCalculusNumber(result.reference.errorEstimate)}.` :
          result.reference.method === "polynomial" ? "Antiderivative evaluated in floating point." : "Reference unresolved."}</p>
      <details><summary>Convergence by interval count</summary>
        <table className="graph2d-calculus-table">
          <thead><tr><th>Intervals</th><th>Approximation</th><th>Abs. error</th></tr></thead>
          <tbody>{result.convergence.map(row => <tr key={row.count}><th scope="row">{row.count}</th>
            <td>{displayCalculusNumber(row.value)}</td><td>{displayCalculusNumber(row.error)}</td></tr>)}</tbody>
        </table>
      </details>
      <div className="graph2d-calculus-buttons">
        <CalculusExport name="quadrature" document={document} object={object} value={result} />
        <button type="button" onClick={() => downloadGraph2DResultsCsv("math3d-quadrature.csv",
          ["interval_count", "approximation", "absolute_error", "unresolved_panels"],
          result.convergence.map(row => [row.count, row.value, row.error, row.unresolved]))}>Export convergence CSV</button>
      </div>
    </>}
  </>;
}

function ImproperLab({ document, object, onPreview }: CalculusLabProps) {
  const defaults = calculusDefaultBounds(object.domain, 0, 1);
  const [a, setA] = useState(defaults.min), [b, setB] = useState(defaults.max);
  const [lowerInfinite, setLowerInfinite] = useState(false), [upperInfinite, setUpperInfinite] = useState(false);
  const [split, setSplit] = useState("");
  const [tolerance, setTolerance] = useState("0.0001");
  const [submission, setSubmission] = useState<{ key: string; settings: Graph2DImproperSettings } | null>(null);
  const [reply, setReply] = useState<{ key: string; response: ImproperReply } | null>(null);
  useCalculusPreview(null, onPreview);
  const key = JSON.stringify([document.identity.id, document.identity.structuralHash, object.id, a, b, lowerInfinite, upperInfinite, split, tolerance]);
  const current = submission?.key === key ? submission : null;
  const activeReply = reply?.key === key ? reply.response : null;
  useEffect(() => {
    if (!current) return;
    let active = true;
    let worker: Worker | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const publish = (response: ImproperReply) => { if (active) setReply({ key: current.key, response }); };
    const fallback = () => {
      worker?.terminate();
      timer = setTimeout(() => {
        try { publish({ result: analyzeGraph2DImproperIntegral(document, object.id, current.settings) }); }
        catch (error) { publish({ error: (error as Error).message }); }
      }, 0);
    };
    if (typeof Worker === "undefined") fallback();
    else try {
      worker = new Worker(new URL("./graph2dImproperIntegralWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<ImproperReply>) => publish(event.data);
      worker.onerror = fallback;
      worker.postMessage({ document, objectId: object.id, settings: current.settings });
    } catch { fallback(); }
    return () => { active = false; worker?.terminate(); if (timer !== null) clearTimeout(timer); };
  }, [current]);
  const result = activeReply && "result" in activeReply ? activeReply.result : null;
  const error = activeReply && "error" in activeReply ? activeReply.error : null;
  return <>
    <h3>Improper integral</h3>
    <div className="graph2d-calculus-fields">
      <label><input type="checkbox" checked={lowerInfinite} onChange={event => setLowerInfinite(event.target.checked)} /> Lower bound −∞</label>
      <label><input type="checkbox" checked={upperInfinite} onChange={event => setUpperInfinite(event.target.checked)} /> Upper bound +∞</label>
      {!lowerInfinite && <CalculusField label="Finite lower bound" value={a} onChange={setA} />}
      {!upperInfinite && <CalculusField label="Finite upper bound" value={b} onChange={setB} />}
      <CalculusField label="Split at x (optional)" value={split} onChange={setSplit} />
      <CalculusField label="Convergence tolerance" value={tolerance} onChange={setTolerance} />
    </div>
    <p className="graph2d-calculus-note">Use a split point for an interior singularity. Each side must converge independently.</p>
    {(lowerInfinite || upperInfinite) && <p className="graph2d-calculus-note">Infinite bounds evaluate the analytic expression beyond the saved plot domain.</p>}
    <button type="button" disabled={!!current && !activeReply} onClick={() => setSubmission({ key, settings: {
      lower: lowerInfinite ? "-infinity" : calculusNumber(a), upper: upperInfinite ? "infinity" : calculusNumber(b),
      split: split.trim() ? calculusNumber(split) : undefined, tolerance: calculusNumber(tolerance),
    } })}>Evaluate improper integral</button>
    {current && !activeReply && <p role="status">Evaluating independent limits…</p>}
    {error && <p role="alert">{error}</p>}
    {result && <>
      <dl className="graph2d-calculus-metrics">
        <div><dt>Integral estimate</dt><dd>{displayCalculusNumber(result.value)}</dd></div>
        <div><dt>Estimated error</dt><dd>{displayCalculusNumber(result.errorEstimate)}</dd></div>
      </dl>
      <p className="graph2d-calculus-note" role="status">{result.value === null ?
        "The independent truncation sequences did not establish convergence." :
        "All pieces met the numerical stopping criterion. The error estimate is uncertified."}</p>
      {result.pieces.map((piece, index) => <details key={index}><summary>Piece {index + 1} · {piece.value === null ? "Unresolved" : displayCalculusNumber(piece.value)}</summary>
        <table className="graph2d-calculus-table">
          <thead><tr><th>Endpoint trim</th><th>Estimate</th><th>Change</th></tr></thead>
          <tbody>{piece.steps.map(step => <tr key={step.trim}><th scope="row">{displayCalculusNumber(step.trim)}</th>
            <td>{displayCalculusNumber(step.value)}</td><td>{displayCalculusNumber(step.change)}</td></tr>)}</tbody>
        </table>
      </details>)}
      <CalculusExport name="improper-integral" document={document} object={object} value={result} />
    </>}
  </>;
}

export function Graph2DIntegrationLab(props: CalculusLabProps) {
  const [tab, setTab] = useState<"legacy" | "native" | "improper">("legacy");
  return <>
    <div className="graph2d-calculus-buttons" role="group" aria-label="Integration lab">
      <button type="button" aria-pressed={tab === "legacy"} onClick={() => setTab("legacy")}>Quadrature</button>
      <button type="button" aria-pressed={tab === "native"} onClick={() => setTab("native")}>Native quadrature</button>
      <button type="button" aria-pressed={tab === "improper"} onClick={() => setTab("improper")}>Improper integral</button>
    </div>
    {tab === "improper" ? <ImproperLab {...props} /> : tab === "native" ? <Graph2DNativeQuadratureLab {...props} /> : <QuadratureLab {...props} />}
  </>;
}
