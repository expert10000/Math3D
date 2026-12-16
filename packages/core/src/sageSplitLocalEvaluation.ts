import type { SageLocalExtensionResult } from "./sageLocalExtensions";
import { parseSagePrimeElement, quadraticNorm, type SagePrimeElement } from "./sageNumberFieldOperations";
import { padicIntegerValuation, padicUnitInverse, reducedPadicRational, type PadicRational } from "./sagePadicWorkspace";

type SplitValuation = Readonly<{ kind: "exact"; value: number | "infinity"; normProof?: Readonly<{
  norm: PadicRational;
  normValuation: number;
  conjugateValuation: number;
}> }> |
  Readonly<{ kind: "lower-bound"; value: number }>;
export type SageSplitElementBranch = Readonly<{
  ideal: string;
  representative: PadicRational;
  absolutePrecision: number | null;
  valuation: SplitValuation;
}>;

/** Evaluates an exact element using the root congruences in a validated, saved split study. */
export function evaluateSageSplitLocalElement(study: SageLocalExtensionResult, rawElement: SagePrimeElement):
  readonly SageSplitElementBranch[] {
  if (study.splitting !== "split") throw new TypeError("Field element evaluation requires a saved split model.");
  const element = parseSagePrimeElement(rawElement);
  const [u, v] = element.coefficients.map(BigInt);
  const p = BigInt(study.prime);
  const d = BigInt(element.denominator);
  if (v === 0n) {
    const representative = reducedPadicRational(u, d);
    const value = u === 0n ? "infinity" : padicIntegerValuation(u, p) - padicIntegerValuation(d, p);
    return study.branches.map(({ ideal }) => ({ ideal, representative, absolutePrecision: null,
      valuation: { kind: "exact", value } }));
  }

  const relation = study.splitIntegralGenerator ?? study.splitGenerator;
  const relationDenominator = BigInt(study.splitGenerator?.denominator ?? 1);
  const constant = u * relationDenominator + v * BigInt(relation?.offset ?? "0");
  const coefficient = v * BigInt(relation?.multiplier ?? "1");
  const denominator = d * relationDenominator;
  const denominatorOrder = padicIntegerValuation(denominator, p);
  const denominatorPower = p ** BigInt(denominatorOrder);
  const coefficientOrder = padicIntegerValuation(coefficient, p);

  const evaluations = study.branches.map((branch): SageSplitElementBranch => {
    const root = study.splitIntegralGenerator ? branch.integralRootResidue
      : study.splitGenerator ? branch.squarefreeRootResidue : branch.rootResidue;
    if (root == null || branch.rootPrecision === null)
      throw new TypeError("The saved branch is missing its root or absolute precision.");
    // Multiplication by the exact coefficient raises the numerator's absolute cutoff.
    const numeratorPrecision = branch.rootPrecision + coefficientOrder;
    const absolutePrecision = numeratorPrecision - denominatorOrder;
    const modulus = p ** BigInt(numeratorPrecision);
    const unitInverse = padicUnitInverse(denominator / denominatorPower, modulus);
    const residue = ((constant + coefficient * BigInt(root)) * unitInverse) % modulus;
    const canonical = (residue + modulus) % modulus;
    const valuation: SplitValuation = canonical === 0n ? { kind: "lower-bound", value: absolutePrecision }
      : { kind: "exact", value: padicIntegerValuation(canonical, p) - denominatorOrder };
    return { ideal: branch.ideal, representative: reducedPadicRational(canonical, denominatorPower),
      absolutePrecision, valuation };
  });

  const unresolvedIndex = evaluations.findIndex(({ valuation }) => valuation.kind === "lower-bound");
  if (unresolvedIndex < 0) return evaluations;
  const unresolved = evaluations[unresolvedIndex];
  const conjugate = evaluations[1 - unresolvedIndex]?.valuation;
  if (conjugate?.kind !== "exact" || conjugate.value === "infinity") return evaluations;

  // The split embeddings multiply to the global norm. Only one branch can cancel after removing
  // the common power of p from the numerator, because the saved basis roots are distinct modulo p.
  const normNumerator = quadraticNorm(element.coefficients, study.polynomial);
  if (normNumerator === 0n) throw new TypeError("The exact norm of a nonzero quadratic element cannot vanish.");
  const normValuation = padicIntegerValuation(normNumerator, p) - 2 * padicIntegerValuation(d, p);
  const value = normValuation - conjugate.value;
  if (unresolved.valuation.kind === "lower-bound" && value < unresolved.valuation.value)
    throw new TypeError("The exact norm disagrees with the saved split residue.");

  evaluations[unresolvedIndex] = { ...unresolved, valuation: { kind: "exact", value,
    normProof: { norm: reducedPadicRational(normNumerator, d * d), normValuation, conjugateValuation: conjugate.value } } };
  return evaluations;
}
