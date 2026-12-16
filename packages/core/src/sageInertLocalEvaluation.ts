import { readSageInertLocalBasis, type SageLocalExtensionInput, type SageLocalExtensionResult } from "./sageLocalExtensions";
import { parseSagePrimeElement, type SagePrimeElement } from "./sageNumberFieldOperations";
import { padicIntegerValuation, padicUnitInverse, reducedPadicRational, type PadicRational } from "./sagePadicWorkspace";

type IntegralCoordinates = readonly [bigint, bigint];

export type SageInertElementEvaluation = Readonly<{
  originalGenerator: IntegralCoordinates;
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
  const { prime, precision, originalGenerator } = readSageInertLocalBasis(study, input);
  const p = BigInt(prime);
  const [offset, multiplier] = originalGenerator;
  const element = parseSagePrimeElement(rawElement);
  const [u, v] = element.coefficients.map(BigInt);
  const constant = u + v * offset;
  const coefficient = v * multiplier;
  const denominator = BigInt(element.denominator);
  const coordinates = { originalGenerator, constant: reducedPadicRational(constant, denominator),
    omegaCoefficient: reducedPadicRational(coefficient, denominator) };
  if (constant === 0n && coefficient === 0n)
    return { ...coordinates, valuation: "infinity", residue: [0n, 0n], expansion: null };

  // The two basis vectors are independent over F_p after reduction, so minimal-order terms cannot cancel.
  const constantOrder = constant === 0n ? Infinity : padicIntegerValuation(constant, p);
  const coefficientOrder = coefficient === 0n ? Infinity : padicIntegerValuation(coefficient, p);
  const numeratorOrder = Math.min(constantOrder, coefficientOrder);
  const denominatorOrder = padicIntegerValuation(denominator, p);
  const valuation = numeratorOrder - denominatorOrder;
  const numeratorScale = p ** BigInt(numeratorOrder);
  const denominatorUnit = denominator / p ** BigInt(denominatorOrder);
  const modulus = p ** BigInt(precision);
  const inverse = padicUnitInverse(denominatorUnit, modulus);
  const reduceUnitCoordinate = (value: bigint) => ((value / numeratorScale * inverse) % modulus + modulus) % modulus;
  const x = reduceUnitCoordinate(constant);
  const y = reduceUnitCoordinate(coefficient);
  const scale = p ** BigInt(Math.max(0, valuation));
  const residue = valuation < 0 ? null : valuation > 0 ? [0n, 0n] as const : [x % p, y % p] as const;
  return { ...coordinates, valuation, residue, expansion: {
    numerator: [scale * x, scale * y],
    denominator: p ** BigInt(Math.max(0, -valuation)),
    relativePrecision: precision,
    absolutePrecision: precision + valuation,
  } };
}
