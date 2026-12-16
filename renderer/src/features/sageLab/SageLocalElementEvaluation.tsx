import { useState, type Ref } from "react";
import { evaluateSageInertLocalElement, evaluateSageRamifiedLocalElement, evaluateSageSplitLocalElement,
  parseSageLocalExtensionInput, type SageInertElementEvaluation, type SageLocalExtensionResult,
  type SageRamifiedElementEvaluation, type SageSplitElementBranch } from "@math3d/core";
import { exactFraction, formatIntegralElement } from "./numberTheoryStudy";

type Props = { study: SageLocalExtensionResult; request: unknown; generator: string; sectionRef?: Ref<HTMLElement> };

const evaluationButtons = { split: "Evaluate in both branches", ramified: "Evaluate in ramified field",
  inert: "Evaluate in inert field" };

function formatInertExpansion(expansion: NonNullable<SageInertElementEvaluation["expansion"]>, prime: number) {
  const [constant, coefficient] = expansion.numerator;
  const numerator = formatIntegralElement(expansion.numerator);
  const fraction = constant !== 0n && coefficient !== 0n ? `(${numerator})` : numerator;
  const representative = expansion.denominator === 1n ? numerator : `${fraction}/${expansion.denominator}`;
  return `${representative} + O(${prime}^${expansion.absolutePrecision})`;
}

export default function SageLocalElementEvaluation({ study, request, generator, sectionRef }: Props) {
  const [u, setU] = useState("0");
  const [v, setV] = useState("1");
  const [d, setD] = useState("1");
  const [result, setResult] = useState<{ branches: readonly SageSplitElementBranch[] } |
    { ramified: SageRamifiedElementEvaluation } | { inert: SageInertElementEvaluation } | null>(null);
  const [error, setError] = useState("");

  const update = (setter: (value: string) => void, value: string) => {
    setter(value);
    setResult(null);
    setError("");
  };
  const evaluate = () => {
    try {
      const element = { coefficients: [u.trim(), v.trim()] as const, denominator: d.trim() };
      switch (study.splitting) {
        case "split":
          setResult({ branches: evaluateSageSplitLocalElement(study, element) });
          break;
        case "ramified":
          setResult({ ramified: evaluateSageRamifiedLocalElement(study, parseSageLocalExtensionInput(request), element) });
          break;
        case "inert":
          setResult({ inert: evaluateSageInertLocalElement(study, parseSageLocalExtensionInput(request), element) });
          break;
      }
      setError("");
    } catch (failure) {
      setResult(null);
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  };
  const splitResult = result && "branches" in result ? result.branches : [];
  const ramifiedResult = result && "ramified" in result ? result.ramified : null;
  const inertResult = result && "inert" in result ? result.inert : null;

  return <section className="sage-study" aria-label="Evaluate field element" ref={sectionRef} tabIndex={-1}>
    <h3>Evaluate field element</h3>
    <form onSubmit={(event) => { event.preventDefault(); evaluate(); }}>
      <fieldset className="sage-structure-grid sage-study-fields">
        <legend>Element (u + v·{generator})/d</legend>
        <label>Constant coefficient u<input value={u} onChange={(event) => update(setU, event.target.value)} /></label>
        <label>Generator coefficient v<input value={v} onChange={(event) => update(setV, event.target.value)} /></label>
        <label>Denominator d<input inputMode="numeric" value={d} onChange={(event) => update(setD, event.target.value)} /></label>
      </fieldset>
      <div className="sage-study-actions"><button type="submit">
        {evaluationButtons[study.splitting]}
      </button></div>
    </form>
    {error && <p role="alert">{error}</p>}
    {splitResult.length > 0 && <div className="sage-study-table">
      <table aria-label="Split branch evaluations">
        <thead><tr><th scope="col">Prime ideal</th><th scope="col">Value in ℚₚ</th><th scope="col">Valuation</th></tr></thead>
        <tbody>{splitResult.map((branch, index) => {
          const { numerator, denominator } = branch.representative;
          const representative = denominator === "1" ? numerator : `${numerator}/${denominator}`;
          const cutoff = branch.absolutePrecision === null ? null : `O(${study.prime}^${branch.absolutePrecision})`;
          const value = cutoff ? numerator === "0" ? cutoff : `${representative} + ${cutoff}` : `${representative} (exact)`;
          const order = branch.valuation.value === "infinity" ? "∞" : branch.valuation.value;
          const proof = branch.valuation.kind === "exact" ? branch.valuation.normProof : undefined;
          return <tr key={branch.ideal}>
            <th scope="row">P{index + 1} · {branch.ideal}</th><td>{value}</td>
            <td>v<sub>{study.prime}</sub> {branch.valuation.kind === "lower-bound" ? "≥" : "="} {order}
              {proof && <div>
                <small>From norm {exactFraction(proof.norm)}. Subtract the other branch's valuation {proof.conjugateValuation}
                  {" "}from the norm valuation {proof.normValuation}.</small>
              </div>}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    {ramifiedResult && <section aria-label="Ramified element evaluation" aria-live="polite">
      <dl>
        <dt>Constant term (exact)</dt><dd>{exactFraction(ramifiedResult.constant)}</dd>
        <dt>Coefficient of π (exact)</dt><dd>{exactFraction(ramifiedResult.uniformizerCoefficient)}</dd>
        <dt>Normalized valuation v<sub>π</sub></dt>
        <dd>{ramifiedResult.valuation === "infinity" ? "∞ (exact zero)" : ramifiedResult.valuation}</dd>
        <dt>Local status</dt>
        <dd>{ramifiedResult.residue === null ? "Nonintegral" : ramifiedResult.valuation === 0 ? "Unit" : "Integral nonunit"}</dd>
        {ramifiedResult.residue !== null && <>
          <dt>Residue modulo π</dt><dd>{ramifiedResult.residue}</dd>
        </>}
      </dl>
    </section>}
    {inertResult && <section aria-label="Inert element evaluation" aria-live="polite">
      <dl>
        <dt>Integral basis relation</dt><dd>{generator} = {formatIntegralElement(inertResult.originalGenerator)}</dd>
        <dt>Constant term (exact)</dt><dd>{exactFraction(inertResult.constant)}</dd>
        <dt>Coefficient of ω (exact)</dt><dd>{exactFraction(inertResult.omegaCoefficient)}</dd>
        <dt>Normalized valuation v<sub>{study.prime}</sub></dt>
        <dd>{inertResult.valuation === "infinity" ? "∞ (exact zero)" : inertResult.valuation}</dd>
        <dt>Local status</dt>
        <dd>{inertResult.valuation === "infinity" ? "Exact zero" : inertResult.residue === null ? "Nonintegral"
          : inertResult.valuation === 0 ? "Unit" : "Integral nonunit"}</dd>
        {inertResult.residue !== null && <>
          <dt>Residue modulo {study.prime}</dt><dd>{formatIntegralElement(inertResult.residue, "ω̄")}</dd>
        </>}
        {inertResult.expansion && <>
          <dt>Value in the local field</dt><dd>{formatInertExpansion(inertResult.expansion, study.prime)}</dd>
          <dt>Precision</dt>
          <dd>Relative precision {inertResult.expansion.relativePrecision}; absolute cutoff {inertResult.expansion.absolutePrecision}.</dd>
        </>}
      </dl>
    </section>}
  </section>;
}
