import { useMemo, useState } from "react";
import {
  rhCandidateResidual, rhExactReal, rhExplicitPsi, rhFunctionalFactors, rhGramPoint,
  type Complex, type RHSample, type RHStudyState,
} from "@math3d/core";
import { Measures } from "./StudyDialog";
import { readout } from "./ProfilePlot";

const complex = (value: Complex | null) => value === null ? "Unavailable" :
  readout(value.re, 10) + " + (" + readout(value.im, 10) + ")i";

const sample = (value: RHSample) => value.status === "ok" ? complex(value.value) : value.status;

export function RHAdvancedPanels({ state, current, change }: {
  state: RHStudyState;
  current?: RHSample;
  change: (re: string, im: string) => void;
}) {
  const [gramIndex, setGramIndex] = useState("0");
  const [zeroPairs, setZeroPairs] = useState(6);
  const gram = state.id === "RH-S10" && gramIndex.trim() !== "" ? rhGramPoint(Number(gramIndex)) : null;
  const primeX = rhExactReal(state.a)!.value;
  const prime = useMemo(() => state.id === "RH-S14" ? rhExplicitPsi(primeX, zeroPairs) : null, [state.id, primeX, zeroPairs]);
  const s = { re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value };
  const factors = state.id === "RH-S13" ? rhFunctionalFactors(s) : null;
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

  if (state.id === "RH-S07" || state.id === "RH-S09") return <section aria-label="RH independent point evidence">
    <h3>Independent point and candidate evidence</h3>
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
      onChange={event => setGramIndex(event.target.value)} /></label>
    {gram ? <><Measures values={[["gₙ", readout(gram.t, 13)], ["θ(gₙ) − nπ", readout(gram.thetaResidual, 8)],
      ["Z(gₙ)", sample(gram.hardy)], ["Signed Hardy value positive", gram.gramSign === null ? "Unavailable" : gram.gramSign ? "Yes" : "No"],
      ["Imaginary leakage", readout(gram.leakage, 8)]]} />
      <button type="button" onClick={() => change("1/2", String(gram.t))}>Select Gram point</button></> :
      <p>Choose an integer index in the supported positive-ordinate bracket.</p>}
    <p>Gram points and signs here are binary64 estimates. Gram's law can fail.</p>
  </section>;
  if (prime) return <section aria-label="Finite explicit formula">
    <h3>Finite explicit formula for ψ</h3>
    <label>Conjugate zero pairs <select value={zeroPairs} onChange={event => setZeroPairs(Number(event.target.value))}>
      {Array.from({ length: 7 }, (_, i) => <option key={i}>{i}</option>)}
    </select></label>
    <Measures values={[["Sieved ψ", readout(prime.measuredPsi, 12)], ["Truncated ψ", readout(prime.approximation, 12)],
      ["Observed difference", readout(prime.approximation - prime.measuredPsi, 10)]]} />
    <p>{prime.atJump ? "The reference uses the average of both one-sided values at this prime power." :
      "The reference uses the exact prime-power events of the sieve."} The approximation uses six available
      positive critical-line ordinates at most, paired with their conjugates. No truncation bound is computed.</p>
  </section>;
  if (factors) return <section aria-label="Functional equation factors">
    <h3>Functional equation factors</h3>
    <Measures values={[["Reflected coordinate 1 − s", complex(factors.reflected)], ["sin(πs/2)", complex(factors.sine)],
      ["log Γ(s/2)", complex(factors.logGammaHalf)], ["log Γ(1 − s)", complex(factors.logGammaReflected)],
      ["π^(−s/2)", complex(factors.piFactor)], ["Completed ξ(s)", sample(factors.xi.sample)],
      ["Completed ξ(1 − s)", sample(factors.reflectedXi.sample)], ["Independent ξ residual", readout(factors.xiResidual, 8)]]} />
    <p>{factors.independentXiPaths ? "Both completed values used direct evaluation or an analytic limit." :
      "One completed value used reflection. The shared path does not supply an independent symmetry comparison."}</p>
  </section>;
  return null;
}
