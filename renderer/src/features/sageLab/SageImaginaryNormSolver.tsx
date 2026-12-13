import { useState } from "react";
import { analyzeQuadraticNumberField, MAX_IMAGINARY_QUADRATIC_NORM_TARGET, solveImaginaryQuadraticIntegralNorm,
  type AlgebraObjectRecord, type Math3DProject } from "@math3d/core";
import { formatIntegralElement } from "./numberTheoryStudy";

type Props = { project: Math3DProject; field: AlgebraObjectRecord };

export default function SageImaginaryNormSolver({ project, field }: Props) {
  const [norm, setNorm] = useState("39");
  const [calculation, setCalculation] = useState<
    { result: ReturnType<typeof solveImaginaryQuadraticIntegralNorm> } | { error: string } | null>(null);
  const definition = field.definition;
  if (definition.kind !== "number-field" ||
      Number(analyzeQuadraticNumberField(definition.definingPolynomial, definition.generator).fieldDiscriminant) >= 0)
    return null;

  const solve = () => {
    try {
      const result = solveImaginaryQuadraticIntegralNorm(project, { objectId: field.id, revision: field.revision },
        norm.trim());
      setCalculation({ result });
    } catch (error) {
      setCalculation({ error: error instanceof Error ? error.message : String(error) });
    }
  };
  const result = calculation && "result" in calculation ? calculation.result : null;
  return <details className="sage-study">
    <summary>Solve integral norm (offline)</summary>
    <form className="sage-study" onSubmit={(event) => { event.preventDefault(); solve(); }}>
      <p>Find all integral elements of the given norm in {field.label}@{field.revision}.</p>
      <label>Target norm m
        <input value={norm} onChange={(event) => { setNorm(event.target.value); setCalculation(null); }} />
      </label>
      <small>Enter an integer from −{MAX_IMAGINARY_QUADRATIC_NORM_TARGET} to {MAX_IMAGINARY_QUADRATIC_NORM_TARGET}.</small>
      <div className="sage-study-actions">
        <button type="submit" className="sage-study-primary">Solve norm equation</button>
      </div>
      {calculation && "error" in calculation && <p role="status">{calculation.error}</p>}
      {result && <section aria-label="Integral norm result">
        <p>Integral basis (1, ω), with {definition.generator} = {formatIntegralElement(result.originalGenerator)}.</p>
        <p role="status">{result.solutions.length > 0
          ? `${result.solutions.length} integral ${result.solutions.length === 1 ? "solution" : "solutions"} for norm ${result.targetNorm}.`
          : `No integral solutions for norm ${result.targetNorm}.`}</p>
        {result.solutions.length > 0 && <ul aria-label="Integral solutions">
          {result.solutions.map((coefficients) =>
            <li key={coefficients.join(",")}>{formatIntegralElement(coefficients)}</li>)}
        </ul>}
      </section>}
    </form>
  </details>;
}
