import { useMemo } from "react";
import {
  rhCandidateResidual, rhExactReal, rhExplicitPsi, rhFunctionalFactors, rhGramPoint,
  type Complex, type RHSample, type RHStudyState,
} from "@math3d/core";
import { Measures } from "./StudyDialog";
import { readout } from "./ProfilePlot";

const complex = (value: Complex | null) => value === null ? "Unavailable" :
  readout(value.re, 10) + " + (" + readout(value.im, 10) + ")i";

const sample = (value: RHSample) => value.status === "ok" ? complex(value.value) : value.status;

export function RHAdvancedPanels({ state, current, change, setParameter }: {
  state: RHStudyState;
  current?: RHSample;
  change: (re: string, im: string) => void;
  setParameter: (key: "gramIndex" | "zeroPairs", value: number) => void;
}) {
  const gramIndex = state.gramIndex ?? 0;
  const zeroPairs = state.zeroPairs ?? 6;
  const gram = state.id === "RH-S10" ? rhGramPoint(gramIndex) : null;
  const nextGram = gram && rhGramPoint(gram.index + 1);
  const primeX = rhExactReal(state.a)!.value;
  const prime = useMemo(() => state.id === "RH-S14" ? rhExplicitPsi(primeX, zeroPairs) : null, [state.id, primeX, zeroPairs]);
  const s = { re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value };
  const factors = state.id === "RH-S13" ? rhFunctionalFactors(s) : null;
  const sigma = rhExactReal(state.sigma)!;
  const ordinate = rhExactReal(state.t)!;
  const reflectedReal = (sigma.denominator - sigma.numerator) + "/" + sigma.denominator;
  const conjugateIm = -ordinate.numerator + "/" + ordinate.denominator;
  const reference = state.precisionProbe;
  const sameCoordinate = (left: string, right: string) => {
    const a = rhExactReal(left)!, b = rhExactReal(right)!;
    return a.numerator === b.numerator && a.denominator === b.denominator;
  };
  const difference = reference && current?.status === "ok" &&
    sameCoordinate(reference.sigma, state.sigma) && sameCoordinate(reference.t, state.t)
    ? Math.hypot(current.value.re - Number(reference.re), current.value.im - Number(reference.im)) : null;
  const candidates = useMemo(() => state.candidateSource?.rows.map(row => ({ row, value: rhCandidateResidual(row) })),
    [state.candidateSource]);
  const catalogueMatches = useMemo(() => {
    const reference = state.candidateSource?.rows.map(row => ({
      id: row.id, x: rhExactReal(row.re)!.value, y: rhExactReal(row.im)!.value,
    }));
    if (!reference) return [];
    return state.comparisonCatalogue?.rows.map(row => {
      const x = rhExactReal(row.re)!.value, y = rhExactReal(row.im)!.value;
      const nearest = reference.reduce((best, entry) => {
        const distance = Math.hypot(x - entry.x, y - entry.y);
        return distance < best.distance ? { id: entry.id, distance } : best;
      }, { id: "", distance: Infinity });
      return { row, nearest };
    }) ?? [];
  }, [state.candidateSource, state.comparisonCatalogue]);

  if (state.id === "RH-S07" || state.id === "RH-S09") return <section aria-label="RH independent point evidence">
    <h3>Independent point and candidate evidence</h3>
    {state.id === "RH-S09" && <p>For a bounded local grid run <code>python scripts/rh-precision-probe.py --grid 0 1 14 15 --size 9 --digits 50</code>.
      Save its JSON and use Open study file. Ctrl+C cancels the provider. The maximum is 17 × 17 points at 120 digits.</p>}
    {state.precisionGrid && <details open><summary>Imported mpmath grid · {state.precisionGrid.size} × {state.precisionGrid.size} · {state.precisionGrid.digits} digits</summary>
      <p>The coordinates and decimal values below come from the imported numerical receipt. Selecting a row evaluates the workspace probe at that coordinate.</p>
      <div className="rh-table"><table><thead><tr><th>Coordinate</th><th>Real</th><th>Imaginary</th></tr></thead>
      <tbody>{state.precisionGrid.cells.map(cell => <tr key={cell.sigma + ":" + cell.t}><th scope="row">
        <button onClick={() => change(cell.sigma, cell.t)}>{cell.sigma} + ({cell.t})i</button></th>
        <td>{cell.status === "ok" ? cell.re : "Pole"}</td><td>{cell.status === "ok" ? cell.im : "Undefined"}</td></tr>)}</tbody></table></div></details>}
    <p>Compute an adjustable-precision point locally with <code>scripts/rh-precision-probe.py</code> and open its JSON with
      {" "}<strong>Open study file</strong>. Imported point values are approximate and the file's provider is declared by its author.</p>
    {reference && <><Measures values={[
      ["Imported working profile", reference.provider + " · " + reference.digits + " output digits"],
      ["Exact reference coordinate", reference.sigma + " + (" + reference.t + ")i"],
      ["Imported ζ real part", reference.re], ["Imported ζ imaginary part", reference.im],
      ["Difference after binary64 conversion", readout(difference, 10)],
    ]} /><button type="button" onClick={() => change(reference.sigma, reference.t)}>Select reference coordinate</button></>}
    {state.id === "RH-S09" && <p>Open a version 1 <code>math3d.rh-candidates</code> JSON list with a source label
      and exact <code>id</code>, <code>re</code>, <code>im</code> fields in each row. Math3D evaluates the residual independently.</p>}
    {state.comparisonCatalogue && <div className="rh-table"><h4>Catalogue comparison</h4>
      <p>{state.comparisonCatalogue.source} compared with {state.candidateSource?.source}. Distances use binary64 coordinates.</p>
      <table><thead><tr><th>Comparison row</th><th>Nearest reference row</th><th>Distance</th></tr></thead>
      <tbody>{catalogueMatches.map(({row, nearest}) => <tr key={row.id}><th scope="row">
        <button onClick={() => change(row.re, row.im)}>{row.id}</button></th>
        <td>{nearest.id}</td><td>{readout(nearest.distance, 10)}</td></tr>)}</tbody></table></div>}
    {candidates && <div className="rh-table"><p>Imported candidate provenance · {state.candidateSource?.source}</p>
      <table><thead><tr><th>Candidate</th><th>Re(s)</th><th>Im(s)</th><th>Numerical |ζ(s)|</th></tr></thead>
        <tbody>{candidates.map(({ row, value }) => <tr key={row.id}><th scope="row">
          <button type="button" onClick={() => change(row.re, row.im)}>{row.id}</button></th>
          <td>{row.re}</td><td>{row.im}</td><td>{value.status === "ok" ? readout(value.modulus, 10) : value.status}</td>
        </tr>)}</tbody></table></div>}
  </section>;
  if (state.id === "RH-S10") return <section aria-label="Gram point study">
    <h3>Gram points</h3>
    <label>Gram index <input type="number" step={1} min={-1} max={70} value={gramIndex}
      onChange={event => { if (event.target.validity.valid && Number.isInteger(event.target.valueAsNumber))
        setParameter("gramIndex", event.target.valueAsNumber); }} /></label>
    {gram ? <><Measures values={[["gₙ", readout(gram.t, 13)], ["θ(gₙ) − nπ", readout(gram.thetaResidual, 8)],
      ["Z(gₙ)", sample(gram.hardy)], ["Signed Hardy value positive", gram.gramSign === null ? "Unavailable" : gram.gramSign ? "Yes" : "No"],
      ["Imaginary leakage", readout(gram.leakage, 8)]]} />
      <button type="button" onClick={() => change("1/2", String(gram.t))}>Select Gram point</button></> :
      <p>Choose an integer index in the supported positive-ordinate bracket.</p>}
    <p>Gram points and signs here are binary64 estimates. Gram's law can fail.</p>
    {gram && nextGram && <><h4>Adjacent Gram interval</h4>
      <Measures values={[["Left ordinate", readout(gram.t, 13)], ["Right ordinate", readout(nextGram.t, 13)],
        ["Z at right endpoint", sample(nextGram.hardy)], ["Interval width", readout(nextGram.t - gram.t, 9)]]}/>
      <button type="button" onClick={() => change("1/2", String((gram.t + nextGram.t) / 2))}>Probe interval midpoint</button>
      <button type="button" onClick={() => setParameter("gramIndex", nextGram.index)}>Next Gram interval</button>
    </>}
  </section>;
  if (prime) return <section aria-label="Finite explicit formula">
    <h3>Finite explicit formula for ψ</h3>
    <label>Conjugate zero pairs <select value={zeroPairs} onChange={event => setParameter("zeroPairs", Number(event.target.value))}>
      {Array.from({ length: 7 }, (_, i) => <option key={i}>{i}</option>)}
    </select></label>
    <Measures values={[["Sieved ψ", readout(prime.measuredPsi, 12)], ["Truncated ψ", readout(prime.approximation, 12)],
      ["Observed difference", readout(prime.approximation - prime.measuredPsi, 10)]]} />
    <details><summary>Compare truncations at this x</summary>
      <table><thead><tr><th>Zero pairs</th><th>Truncated ψ</th><th>Difference from sieve</th></tr></thead>
      <tbody>{Array.from({ length: 7 }, (_, k) => {
        const row = rhExplicitPsi(primeX, k)!;
        return <tr key={k}><th scope="row">{k}</th><td>{readout(row.approximation, 12)}</td>
          <td>{readout(row.approximation - row.measuredPsi, 10)}</td></tr>;
      })}</tbody></table></details>
    <p>{prime.atJump ? "The reference uses the average of both one-sided values at this prime power." :
      "The reference uses the exact prime-power events of the sieve."} The approximation uses six available
      positive critical-line ordinates at most, paired with their conjugates. No truncation bound is computed.</p>
  </section>;
  if (factors) return <section aria-label="Functional equation factors">
    <h3>Functional equation factors</h3>
    <button type="button" disabled={!rhExactReal(reflectedReal) || !rhExactReal(conjugateIm)}
      onClick={() => change(reflectedReal, conjugateIm)}>Probe reflected point 1 − s</button>
    <button type="button" disabled={!rhExactReal(conjugateIm)}
      onClick={() => change(state.sigma, conjugateIm)}>Probe complex conjugate</button>
    <Measures values={[["Reflected coordinate 1 − s", complex(factors.reflected)], ["sin(πs/2)", complex(factors.sine)],
      ["log Γ(s/2)", complex(factors.logGammaHalf)], ["log Γ(1 − s)", complex(factors.logGammaReflected)],
      ["π^(−s/2)", complex(factors.piFactor)], ["Completed ξ(s)", sample(factors.xi.sample)],
      ["Completed ξ(1 − s)", sample(factors.reflectedXi.sample)], ["Independent ξ residual", readout(factors.xiResidual, 8)]]} />
    <p>{factors.independentXiPaths ? "Both completed values used direct evaluation or an analytic limit." :
      "One completed value used reflection. The shared path does not supply an independent symmetry comparison."}</p>
  </section>;
  return null;
}
