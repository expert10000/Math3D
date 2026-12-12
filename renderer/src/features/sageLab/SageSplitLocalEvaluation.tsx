import { useState, type Ref } from "react";
import { evaluateSageSplitLocalElement, type SageLocalExtensionResult, type SageSplitElementBranch } from "@math3d/core";

type Props = { study: SageLocalExtensionResult; generator: string; sectionRef?: Ref<HTMLElement> };

export default function SageSplitLocalEvaluation({ study, generator, sectionRef }: Props) {
  const [u, setU] = useState("0");
  const [v, setV] = useState("1");
  const [d, setD] = useState("1");
  const [branches, setBranches] = useState<readonly SageSplitElementBranch[]>([]);
  const [error, setError] = useState("");

  const update = (setter: (value: string) => void, value: string) => {
    setter(value);
    setBranches([]);
    setError("");
  };
  const evaluate = () => {
    try {
      setBranches(evaluateSageSplitLocalElement(study, { coefficients: [u.trim(), v.trim()], denominator: d.trim() }));
      setError("");
    } catch (failure) {
      setBranches([]);
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  };

  return <section className="sage-study" aria-label="Evaluate field element" ref={sectionRef} tabIndex={-1}>
    <h3>Evaluate field element</h3>
    <form onSubmit={(event) => { event.preventDefault(); evaluate(); }}>
      <fieldset className="sage-structure-grid sage-study-fields">
        <legend>Element (u + v·{generator})/d</legend>
        <label>Constant coefficient u<input value={u} onChange={(event) => update(setU, event.target.value)} /></label>
        <label>Generator coefficient v<input value={v} onChange={(event) => update(setV, event.target.value)} /></label>
        <label>Denominator d<input inputMode="numeric" value={d} onChange={(event) => update(setD, event.target.value)} /></label>
      </fieldset>
      <div className="sage-study-actions"><button type="submit">Evaluate in both branches</button></div>
    </form>
    {error && <p role="alert">{error}</p>}
    {branches.length > 0 && <div className="sage-study-table">
      <table aria-label="Split branch evaluations">
        <thead><tr><th scope="col">Prime ideal</th><th scope="col">Value in ℚₚ</th><th scope="col">Valuation</th></tr></thead>
        <tbody>{branches.map((branch, index) => {
          const { numerator, denominator } = branch.representative;
          const representative = denominator === "1" ? numerator : `${numerator}/${denominator}`;
          const cutoff = branch.absolutePrecision === null ? null : `O(${study.prime}^${branch.absolutePrecision})`;
          const value = cutoff ? numerator === "0" ? cutoff : `${representative} + ${cutoff}` : `${representative} (exact)`;
          const order = branch.valuation.value === "infinity" ? "∞" : branch.valuation.value;
          return <tr key={branch.ideal}>
            <th scope="row">P{index + 1} · {branch.ideal}</th><td>{value}</td>
            <td>v<sub>{study.prime}</sub> {branch.valuation.kind === "lower-bound" ? "≥" : "="} {order}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}
