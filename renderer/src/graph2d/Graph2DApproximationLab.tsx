import { useMemo, useState } from "react";
import {
  analyzeGraph2DApproximation, type Graph2DApproximation, type Graph2DCalculusPreview,
} from "@math3d/core";
import { downloadGraph2DResultsCsv } from "./downloadGraph2DResultsCsv";
import { CalculusExport, CalculusField, calculusDefaultBounds, calculusNumber, checkedCalculus,
  displayCalculusNumber, useCalculusPreview, type CalculusLabProps } from "./graph2dCalculusControls";

const methods = [{ id: "taylor", label: "Taylor / Maclaurin" }, { id: "interpolation", label: "Polynomial interpolation" },
  { id: "chebyshev", label: "Chebyshev approximation" }] as const;
const degrees = [1, 3, 5, 7, 11] as const;

function polynomialText(result: Graph2DApproximation) {
  if (!result.coefficients) return null;
  const { center, method } = result.settings;
  const variable = center === 0 ? "x" : center < 0 ? `(x + ${Math.abs(center)})` : `(x − ${center})`;
  const terms = result.coefficients.flatMap((coefficient, n) => {
    if (coefficient === 0) return [];
    const power = n === 0 ? "" : method === "chebyshev" ? `T${n}(u)` : n === 1 ? variable : `${variable}^${n}`;
    const magnitude = Math.abs(coefficient);
    let factorial = 1;
    for (let k = 2; k <= n; k++) factorial *= k;
    const factorialForm = method === "taylor" && n >= 2 && !Number.isInteger(magnitude) &&
      Number.isSafeInteger(magnitude * factorial);
    const numerator = factorialForm ? magnitude * factorial : magnitude;
    const factor = power && numerator === 1 ? "" : displayCalculusNumber(numerator);
    const term = factor && power ? `${factor}·${power}` : factor + power;
    const label = factorialForm ? `${term}/${n}!` : term;
    return [{ negative: coefficient < 0, label }];
  });
  return terms.map(({ negative, label }, index) => (index ? negative ? " − " : " + " : negative ? "−" : "") + label)
    .join("") || "0";
}

function ApproximationErrorPlot({ result }: { result: Graph2DApproximation }) {
  const height = 68, width = 270, inset = 6;
  const max = result.summary.maxError;
  if (max === null) return null;
  const range = result.settings.interval;
  let drawing = false;
  const d = result.rows.map(row => {
    if (row.error === null) { drawing = false; return ""; }
    const x = inset + (row.x - range.min) / (range.max - range.min) * (width - 2 * inset);
    const y = height - inset - (max > 0 ? row.error / max : 0) * (height - 2 * inset);
    const point = `${drawing ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
    drawing = true;
    return point;
  }).join("");
  return <figure className="graph2d-calculus-error-plot">
    <figcaption>Sampled absolute error · peak {displayCalculusNumber(max)}</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Sampled absolute error over the comparison interval">
      <line x1={inset} x2={width - inset} y1={height - inset} y2={height - inset} />
      <path d={d} />
    </svg>
    <div><span>{range.min}</span><span>{range.max}</span></div>
  </figure>;
}

export function Graph2DApproximationLab({ document, object, onPreview }: CalculusLabProps) {
  const defaults = calculusDefaultBounds(object.domain, -3, 3);
  const [method, setMethod] = useState<Graph2DApproximation["settings"]["method"]>("taylor");
  const [degree, setDegree] = useState("5");
  const [center, setCenter] = useState(String(Math.max(object.domain.min, Math.min(0, object.domain.max))));
  const [bounds, setBounds] = useState(defaults);
  const [probe, setProbe] = useState(String(Math.max(Number(defaults.min), Math.min(1, Number(defaults.max)))));
  const [tolerance, setTolerance] = useState("0.001");
  const [compare, setCompare] = useState(false);
  const study = useMemo(() => checkedCalculus(() => analyzeGraph2DApproximation(document, object.id, {
    method, degree: calculusNumber(degree), center: calculusNumber(center),
    interval: { min: calculusNumber(bounds.min), max: calculusNumber(bounds.max) },
    probe: calculusNumber(probe), tolerance: calculusNumber(tolerance), compare,
  })), [document, object.id, method, degree, center, bounds, probe, tolerance, compare]);
  const result = study.result;
  const preview = useMemo<Graph2DCalculusPreview | null>(() => result ? { strokes: [{
    label: "Polynomial approximation", style: "approximation",
    points: result.rows.map(row => row.approximation === null ? null : { x: row.x, y: row.approximation }),
  }] } : null, [result]);
  useCalculusPreview(preview, onPreview);
  const formula = result ? polynomialText(result) : null;
  return <>
    <label className="graph2d-calculus-field">Approximation method<select value={method} onChange={event =>
      setMethod(event.target.value as typeof method)}>{methods.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <div className="graph2d-calculus-buttons" role="group" aria-label="Common polynomial degrees">
      {degrees.map(n => <button key={n} type="button" aria-pressed={degree === String(n)}
        onClick={() => setDegree(String(n))}>n = {n}</button>)}
    </div>
    <div className="graph2d-calculus-fields">
      <CalculusField label="Degree" min={0} max={12} step={1} value={degree} onChange={setDegree} />
      {method === "taylor" && <CalculusField label="Expansion point a" value={center} onChange={setCenter} />}
      <CalculusField label="Compare from x" value={bounds.min} onChange={min => setBounds({ ...bounds, min })} />
      <CalculusField label="Compare to x" value={bounds.max} onChange={max => setBounds({ ...bounds, max })} />
      <CalculusField label="Error at x" value={probe} onChange={setProbe} />
      <CalculusField label="Error tolerance" value={tolerance} onChange={setTolerance} />
    </div>
    {method === "taylor" && <label><input type="checkbox" checked={compare}
      onChange={event => setCompare(event.target.checked)} /> Compare with repeated symbolic differentiation</label>}
    {study.error && <p role="alert">{study.error}</p>}
    {result && <>
      <p className="graph2d-calculus-legend"><span /> Polynomial approximation on the plot</p>
      {formula && <p className="graph2d-calculus-formula" data-testid="graph2d-taylor-formula"><code>{
        method === "taylor" ? `T${degree}(x) = ${formula}` : `P${degree}(u) = ${formula}`
      }</code></p>}
      {method === "chebyshev" && <p className="graph2d-calculus-note">u scales the comparison interval to [−1, 1].</p>}
      {method === "interpolation" && <p className="graph2d-calculus-note">{result.nodes.length} equally spaced interpolation nodes.</p>}
      <table className="graph2d-calculus-table" aria-label="Approximation error probes">
        <thead><tr><th>x</th><th>f(x)</th><th>Approx.</th><th>Abs. error</th></tr></thead>
        <tbody>{result.probes.map(row => <tr key={row.x}>
          <th scope="row">{displayCalculusNumber(row.x)}</th><td>{displayCalculusNumber(row.value)}</td>
          <td>{displayCalculusNumber(row.approximation)}</td><td>{displayCalculusNumber(row.error)}</td>
        </tr>)}</tbody>
      </table>
      <ApproximationErrorPlot result={result} />
      <p className="graph2d-calculus-note" role="status">{result.summary.resolved}/{result.summary.samples} samples resolved · {
        result.summary.resolved !== result.summary.samples ? "Tolerance unresolved across gaps" :
          result.withinTolerance ? "Within tolerance at every sample" : "Tolerance exceeded at sampled points"}.</p>
      {result.comparison && <p className="graph2d-calculus-note">Symbolic comparison · {"error" in result.comparison ?
        result.comparison.error : `largest coefficient difference ${displayCalculusNumber(result.comparison.difference)}`}.</p>}
      <details><summary>Convergence by degree</summary>
        <table className="graph2d-calculus-table">
          <thead><tr><th>Degree</th><th>Largest sample error</th><th>Coverage</th></tr></thead>
          <tbody>{result.convergence.map(row => <tr key={row.degree}><th scope="row">{row.degree}</th>
            <td>{displayCalculusNumber(row.maxError)}</td><td>{row.resolved}/{row.samples}</td></tr>)}</tbody>
        </table>
      </details>
      <div className="graph2d-calculus-buttons">
        <CalculusExport name="approximation" document={document} object={object} value={result} />
        <button type="button" onClick={() => downloadGraph2DResultsCsv("math3d-approximation.csv", ["x", "f_x", "approximation", "absolute_error"],
          result.rows.map(row => [row.x, row.value, row.approximation, row.error]))}>Export samples CSV</button>
      </div>
    </>}
  </>;
}
