import { parseSageLocalExtensionResult, type SageLocalExtensionInput, type SageLocalExtensionResult } from "./sageLocalExtensions";
import { parseSagePrimeElement, type SagePrimeElement } from "./sageNumberFieldOperations";
import { padicIntegerValuation, padicUnitInverse, reducedPadicRational, type PadicRational } from "./sagePadicWorkspace";

type IntegralCoordinates = readonly [bigint, bigint];

export type SageInertElementEvaluation = Readonly<{
  constant: PadicRational;
  omegaCoefficient: PadicRational;
}> & (Readonly<{
  valuation: "infinity";
  residue: IntegralCoordinates;
  expansion: null;
}> | Readonly<{
  valuation: number;
  residue: IntegralCoordinates | null;
  expansion: Readonly<{
    numerator: IntegralCoordinates;
    denominator: bigint;
    relativePrecision: number;
    absolutePrecision: number;
  }>;
}>);

/** Recheck the saved integral basis before evaluating an exact source in the unramified field. */
export function evaluateSageInertLocalElement(study: SageLocalExtensionResult, input: SageLocalExtensionInput,
  rawElement: SagePrimeElement): SageInertElementEvaluation {
  const model = parseSageLocalExtensionResult(study, input);
  const relation = model.inertIntegralGenerator;
  if (!relation) throw new TypeError("Field element evaluation requires a saved inert 2-adic model.");
  const element = parseSagePrimeElement(rawElement);
  const [u, v] = element.coefficients.map(BigInt);
  const constant = u + v * BigInt(relation.offset);
  const coefficient = v * BigInt(relation.multiplier);
  const denominator = BigInt(element.denominator);
  const coordinates = { constant: reducedPadicRational(constant, denominator),
    omegaCoefficient: reducedPadicRational(coefficient, denominator) };
  if (constant === 0n && coefficient === 0n)
    return { ...coordinates, valuation: "infinity", residue: [0n, 0n], expansion: null };

  // The two basis vectors are independent in F₄, so minimal-order terms cannot cancel.
  const constantOrder = constant === 0n ? Infinity : padicIntegerValuation(constant, 2n);
  const coefficientOrder = coefficient === 0n ? Infinity : padicIntegerValuation(coefficient, 2n);
  const numeratorOrder = Math.min(constantOrder, coefficientOrder);
  const denominatorOrder = padicIntegerValuation(denominator, 2n);
  const valuation = numeratorOrder - denominatorOrder;
  const numeratorScale = 2n ** BigInt(numeratorOrder);
  const denominatorUnit = denominator / 2n ** BigInt(denominatorOrder);
  const modulus = 2n ** BigInt(model.precision);
  const inverse = padicUnitInverse(denominatorUnit, modulus);
  const reduceUnitCoordinate = (value: bigint) => ((value / numeratorScale * inverse) % modulus + modulus) % modulus;
  const x = reduceUnitCoordinate(constant);
  const y = reduceUnitCoordinate(coefficient);
  const scale = 2n ** BigInt(Math.max(0, valuation));
  const residue = valuation < 0 ? null : valuation > 0 ? [0n, 0n] as const : [x % 2n, y % 2n] as const;
  return { ...coordinates, valuation, residue, expansion: {
    numerator: [scale * x, scale * y],
    denominator: 2n ** BigInt(Math.max(0, -valuation)),
    relativePrecision: model.precision,
    absolutePrecision: model.precision + valuation,
  } };
}
