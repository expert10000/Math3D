import { parseSageLocalExtensionResult, translateSageLocalExtensionPolynomial,
  type SageLocalExtensionInput, type SageLocalExtensionResult } from "./sageLocalExtensions";
import { parseSagePrimeElement, type SagePrimeElement } from "./sageNumberFieldOperations";
import { padicIntegerValuation, padicUnitInverse, reducedPadicRational, type PadicRational } from "./sagePadicWorkspace";

export type SageRamifiedElementEvaluation = Readonly<{
  constant: PadicRational;
  uniformizerCoefficient: PadicRational;
  valuation: number | "infinity";
  residue: string | null;
}>;

/** Recheck the saved field and uniformizer evidence before evaluating in the exact local basis. */
export function evaluateSageRamifiedLocalElement(study: SageLocalExtensionResult, input: SageLocalExtensionInput,
  rawElement: SagePrimeElement): SageRamifiedElementEvaluation {
  const model = parseSageLocalExtensionResult(study, input);
  if (model.splitting !== "ramified") throw new TypeError("Field element evaluation requires a saved ramified model.");
  const element = parseSagePrimeElement(rawElement);
  const [u, v] = element.coefficients.map(BigInt);
  const p = BigInt(model.prime);
  const shift = model.generatorShift ?? 0;
  const relation = model.ramifiedIntegralUniformizer ?? model.ramifiedGenerator;
  const relationDenominator = BigInt(model.ramifiedGenerator?.denominator ?? 1);
  if (!relation) {
    // Older unshifted studies lack explicit uniformizer evidence. Verify their polynomial directly.
    const [constant, linear] = translateSageLocalExtensionPolynomial(model.polynomial, shift).map(BigInt);
    if (linear % p !== 0n || constant % p !== 0n || constant % (p * p) === 0n)
      throw new TypeError("The saved generator relation does not certify an Eisenstein uniformizer.");
    if (model.branches[0].generatorResidue !== String(shift))
      throw new TypeError("The saved generator residue disagrees with the verified uniformizer.");
  }
  const constant = u * relationDenominator + v * BigInt(relation?.offset ?? shift);
  const coefficient = v * BigInt(relation?.multiplier ?? 1);
  const denominator = BigInt(element.denominator) * relationDenominator;
  const coordinates = { constant: reducedPadicRational(constant, denominator),
    uniformizerCoefficient: reducedPadicRational(coefficient, denominator) };
  if (constant === 0n && coefficient === 0n) return { ...coordinates, valuation: "infinity", residue: "0" };

  // Nonzero terms have valuations of opposite parity, so the smaller term cannot cancel.
  const constantOrder = constant === 0n ? Infinity : 2 * padicIntegerValuation(constant, p);
  const uniformizerOrder = coefficient === 0n ? Infinity : 2 * padicIntegerValuation(coefficient, p) + 1;
  const denominatorOrder = padicIntegerValuation(denominator, p);
  const valuation = Math.min(constantOrder, uniformizerOrder) - 2 * denominatorOrder;
  if (valuation !== 0) return { ...coordinates, valuation, residue: valuation > 0 ? "0" : null };

  // For a unit, only the constant term contributes to the residue.
  const commonPower = p ** BigInt(denominatorOrder);
  const residue = (constant / commonPower * padicUnitInverse(denominator / commonPower, p)) % p;
  return { ...coordinates, valuation, residue: String((residue + p) % p) };
}
