import { useState } from "react";
import { RH_RECTANGLE_EVIDENCE, rhAdaptiveIntegral, rhCircleContour, rhContourIntegral, rhRectangleContour, rhSampledWinding, validRHContour, type RHContour } from "@math3d/core";
import { readout } from "./ProfilePlot";

export function RHContourInspector({ contour, source, change, inspectBounds }: {
  contour?: RHContour;
  source: string;
  change: (contour: RHContour) => void;
  inspectBounds?: (contour: RHContour, bounds: readonly [number, number, number, number]) => void;
}) {
  const [precision, setPrecision] = useState(4);
  const [computed, setComputed] = useState<{ contour: RHContour; result: ReturnType<typeof rhContourIntegral> }>();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const [radius,setRadius] = useState("1");
  const [adaptive,setAdaptive] = useState<{contour:RHContour; result: ReturnType<typeof rhAdaptiveIntegral>}>();
  const [tolerance,setTolerance] = useState(1e-4);
  const [winding, setWinding] = useState<{ contour: RHContour; intervals: number; value: ReturnType<typeof rhSampledWinding> }>();
  const active = contour ?? rhRectangleContour(source, { re: -1, im: -1 }, { re: 1, im: 1 });
  const result = computed?.contour === contour ? computed?.result : undefined;
  const activeWinding = winding && winding.contour === contour && winding.intervals === precision ? winding.value : null;
  const display = (point: { re: number; im: number } | null) => point
    ? readout(point.re, 10) + " + (" + readout(point.im, 10) + ")i" : "Unavailable";
  return <section aria-label="RH Contour Inspector" className="rh-report">
    <h3>Contour Inspector</h3>
    <p>{active.source} · {active.loops.length} paths · {active.loops.reduce((n, loop) => n + loop.length - 1, 0)} segments</p>
    <button type="button" onClick={() => setDraft(JSON.stringify(active, null, 2))}>Edit contour vertices</button>
    {draft !== null && <div><label>Contour source and ordered paths
      <textarea value={draft} rows={8} maxLength={150000} onChange={event => setDraft(event.target.value)} />
    </label><p>Each vertex has real and imaginary coordinates. Repeat the first vertex to close a path.</p>
      <button type="button" onClick={() => {
        try {
          const next: unknown = JSON.parse(draft);
          if (!validRHContour(next)) throw Error("Use a supported source and up to eight paths, with at most 2048 vertices and coordinates within ±400.");
          change(next); setComputed(undefined); setDraft(null); setError("");
        } catch (failure) { setError((failure as Error).message); }
      }}>Apply contour</button>
      <button type="button" onClick={() => { setDraft(null); setError(""); }}>Cancel edit</button>
    </div>}
    <div className="rh-presets">
      {["z^2", "1/z"].map(expr => <button key={expr} type="button" onClick={() => {
        setError("");
        change(rhRectangleContour(expr, { re: -1, im: -1 }, { re: 1, im: 1 }));
      }}>{expr} on the square</button>)}
      <button type="button" onClick={() => {
        setError("");
        change(rhRectangleContour("1/z", { re: 1, im: -1 }, { re: 3, im: 1 }));
      }}>1/z on square excluding the pole</button>
      <label>Circle radius <input type="number" min=".01" max="40" step="any" value={radius}
        onChange={event=>setRadius(event.target.value)} /></label>
      <button onClick={()=>{
        try {
          change(rhCircleContour(active.source,{re:0,im:0},Number(radius)));
          setError("");
        } catch (failure) {setError((failure as Error).message);}
      }}>Use circular polygon</button>
      <label>Substeps per segment <select value={precision} onChange={event => {
        setPrecision(Number(event.target.value)); setComputed(undefined);
      }}>
        {[1, 2, 4, 8, 16, 32, 64].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <button type="button" onClick={() => {
        try {
          const result = rhContourIntegral(active, precision);
          if (!contour) change(active);
          setComputed({ contour: active, result }); setError("");
        } catch (failure) { setError((failure as Error).message); }
      }}>Estimate contour integral</button>
      <label>Adaptive target <select value={tolerance} onChange={e=>{setTolerance(Number(e.target.value));setAdaptive(undefined);}}>
        {[.01,.001,.0001,.00001].map(value=><option key={value}>{value}</option>)}
      </select></label>
      <button onClick={()=>{
        const result = rhAdaptiveIntegral(active,tolerance);
        if (!contour) change(active);
        setAdaptive({contour:active,result});
      }}>Estimate adaptive integral</button>
      <button type="button" onClick={() => {
        try {
          const value = rhSampledWinding(active, precision);
          if (!contour) change(active);
          setWinding({ contour: active, intervals: precision, value }); setError("");
        } catch (failure) { setError((failure as Error).message); }
      }}>Estimate winding</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {adaptive && adaptive.contour === contour && <p role="status">Adaptive estimate · {adaptive.result.status} · {adaptive.result.samples} evaluations.
      {" "}{display(adaptive.result.value)}. Observed panel difference {readout(adaptive.result.discrepancy,8)}. The sampled difference supplies no bound or analyticity certificate.</p>}
    {winding && winding.contour === contour && winding.intervals === precision && <p role="status">
      {winding.value.status === "approximate" ? `Sampled turns: ${readout(winding.value.turns, 9)}. Largest phase step: ${readout(winding.value.maxStep, 6)} rad. Minimum sampled modulus: ${readout(winding.value.minModulus, 8)}.` : winding.value.status}
      {" "}The argument principle relates boundary winding to zeros minus poles for a meromorphic function with a regular, nonvanishing boundary. Sampling can miss turns between vertices.
    </p>}
    {result && <p role="status">{result.closed ? "Closed" : "Open"} contour · {result.status} midpoint integral {display(result.fine)}.
      {" "}Observed discretization difference {readout(result.discrepancy, 8)}.</p>}
    {active.source === "1/z" && <div><h4>Residue experiment</h4>
      <p>The coefficient of 1/z at the origin is one. On a closed path avoiding the pole, the residue theorem gives
        ∮ dz/z = 2πi times the winding of the path about the origin. Taking the reciprocal reverses winding.</p>
      {activeWinding?.status === "approximate" && result?.fine && result.closed && <MeasuresForResidue
        prediction={-2 * Math.PI * activeWinding.turns} observed={result.fine.im} />}
    </div>}
    <p>Cauchy's theorem gives zero for a closed contour in a simply connected region where the integrand is holomorphic.
      The square with z² satisfies those hypotheses. The square with 1/z contains a pole. The estimates use sampled values.</p>
    <h4>Bundled Arb rectangular evidence</h4>
    <p>FLINT 3.3.1 verifies each full boundary and counts zeros with multiplicity as winding plus poles.
      Each count applies only to its listed rectangle. Zero with one pole means zero-free and meromorphic there.</p>
    <div className="rh-table"><table><thead><tr><th>Region</th><th>Re interval</th><th>Im interval</th><th>Winding</th><th>Poles</th><th>Zeros</th><th>Scene</th></tr></thead>
      <tbody>{RH_RECTANGLE_EVIDENCE.map(row => <tr key={row.name}>
        <th scope="row">{row.name}</th><td>{row.bounds[0]} to {row.bounds[1]}</td>
        <td>{row.bounds[2]} to {row.bounds[3]}</td><td>{row.winding}</td><td>{row.poles}</td><td>{row.zerosWithMultiplicity}</td>
        <td><button type="button" aria-label={"Inspect " + row.name} onClick={() => {
          const [a, b, c, d] = row.bounds.map(Number);
          setError(""); setPrecision(4);
          const next = rhRectangleContour("ζ", { re: a, im: c }, { re: b, im: d });
          if (inspectBounds) inspectBounds(next, [a, b, c, d]); else change(next);
        }}>Inspect contour</button></td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}

function MeasuresForResidue({ prediction, observed }: { prediction: number; observed: number }) {
  return <p>Predicted imaginary component from sampled winding {readout(prediction, 9)}.
    {" "}Observed imaginary discrepancy {readout(observed - prediction, 9)}.</p>;
}
