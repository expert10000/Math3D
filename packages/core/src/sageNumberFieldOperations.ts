import { canonicalJsonStringify, type StructuralHash } from "./documentIdentity";
import { type AlgebraObjectRef } from "./algebraObjects";
import { type Math3DProject } from "./math3dProject";
import { type ProjectAlgebraObjectEntry } from "./projectAlgebraRegistry";
import { analyzeQuadraticNumberField } from "./quadraticNumberField";
import { buildSageAlgebraReconstructionInput, parseSageAlgebraReconstructionInput,
  type SageAlgebraReconstructionInput } from "./sageAlgebraReconstruction";
import { canonicalJsonByteLength } from "./scientificJobs";

export type SageNumberFieldOperation = "sage.numberField.elementDossier" | "sage.numberField.primeDecomposition";
export type SagePrimeElement = Readonly<{ coefficients: readonly [string, string]; denominator: string }>;
export const MAX_SAGE_REAL_UNIT_DISCRIMINANT = 1000;
const MAX_SAGE_UNIT_EXPONENT = 64;
type ExactValuation = number | "infinity";
export type SageNumberFieldInput = Readonly<{
  format: "math3d.sage-number-field-operation"; schemaVersion: 1;
  field: SageAlgebraReconstructionInput;
  element?: readonly [string, string]; prime?: number; elementAtPrime?: SagePrimeElement; principalElement?: SagePrimeElement;
  unitStudy?: SagePrimeElement | null;
  normEquation?: string;
}>;
export type SageNumberFieldElementResult = Readonly<{
  format: "math3d.sage-number-field-result"; schemaVersion: 1; operation: "sage.numberField.elementDossier";
  target: AlgebraObjectRef; definitionHash: StructuralHash;
  element: readonly [string, string]; norm: string; trace: string;
  baseDegree: 1; relativeDegree: 2; absoluteDegree: 2; basis: readonly ["1", string];
  embeddings: readonly [Readonly<{ index: 0; generatorImage: string; elementImage: string }>,
    Readonly<{ index: 1; generatorImage: string; elementImage: string }>];
}>;
export type SageNumberFieldPrimeResult = Readonly<{
  format: "math3d.sage-number-field-result"; schemaVersion: 1; operation: "sage.numberField.primeDecomposition";
  target: AlgebraObjectRef; definitionHash: StructuralHash; prime: number;
  splitting: "split" | "inert" | "ramified";
  factors: readonly Readonly<{ ideal: string; ramificationIndex: number; residueDegree: number; norm: string;
    elementValuation?: ExactValuation }>[];
  elementAtPrime?: Readonly<SagePrimeElement & { norm: string; normValuation: ExactValuation }>;
  degreeCheck: 2;
}>;
type PrincipalIdealFactor = Readonly<{ ideal: string; ramificationIndex: number; residueDegree: number;
  numeratorOrder: number; denominatorOrder: number; elementValuation: number }>;
export type SagePrincipalIdealResult = Readonly<{
  format: "math3d.sage-number-field-result"; schemaVersion: 1; operation: "sage.numberField.primeDecomposition";
  target: AlgebraObjectRef; definitionHash: StructuralHash;
  principalIdeal: Readonly<{ element: SagePrimeElement; norm: string; clearingInteger: string;
    primes: readonly Readonly<{ prime: number; factors: readonly PrincipalIdealFactor[] }>[] }>;
}>;
type SageUnitSample = Readonly<{ element: SagePrimeElement; norm: string }> & (
  Readonly<{ status: "unit"; sign: 1 | -1; exponent: number }> |
  Readonly<{ status: "nonintegral" | "integral-nonunit" }>);
export type SageQuadraticUnitResult = Readonly<{
  format: "math3d.sage-number-field-result"; schemaVersion: 1; operation: "sage.numberField.elementDossier";
  target: AlgebraObjectRef; definitionHash: StructuralHash;
  units: Readonly<{ fundamentalUnit: SagePrimeElement; norm: 1 | -1; sample: SageUnitSample | null }>;
}>;
export type SageNormEquationResult = Readonly<{
  format: "math3d.sage-number-field-result"; schemaVersion: 1; operation: "sage.numberField.elementDossier";
  target: AlgebraObjectRef; definitionHash: StructuralHash;
  normEquation: Readonly<{ targetNorm: string; step: SagePrimeElement; representatives: readonly SagePrimeElement[] }>;
}>;
export type SageNumberFieldResult = SageNumberFieldElementResult | SageNumberFieldPrimeResult |
  SagePrincipalIdealResult | SageQuadraticUnitResult | SageNormEquationResult;

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" &&
  !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).sort().join("|") === [...keys].sort().join("|");
const integer = (value: unknown): value is string => typeof value === "string" &&
  /^(?:0|-?[1-9][0-9]{0,3})$/.test(value) && BigInt(value) >= -4096n && BigInt(value) <= 4096n;
const elementCoefficients = (value: unknown): value is readonly [string, string] =>
  Array.isArray(value) && value.length === 2 && integer(value[0]) && integer(value[1]);
const prime = (value: unknown, maximum = 97): value is number => {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 2 || value > maximum) return false;
  if (value % 2 === 0) return value === 2;
  for (let divisor = 3; divisor * divisor <= value; divisor += 2)
    if (value % divisor === 0) return false;
  return true;
};
const targetDefinition = (field: SageAlgebraReconstructionInput) => {
  const target = field.objects.at(-1)!;
  const definition = target.definition;
  if (definition.kind !== "number-field") throw new TypeError("Choose a pinned number-field object.");
  const parent = field.objects.find((item) => item.id === definition.baseField.objectId &&
    item.revision === definition.baseField.revision);
  if (parent?.kind !== "rational-field") throw new TypeError("Number field requires a pinned QQ base field.");
  return { target, definition,
    facts: analyzeQuadraticNumberField(definition.definingPolynomial, definition.generator) };
};
const image = (constant: string, coefficient: string, root: string): string => {
  const u = BigInt(constant), v = BigInt(coefficient);
  if (v === 0n) return constant;
  const term = v === 1n ? root : v === -1n ? `-(${root})` : `${v}*(${root})`;
  return u === 0n ? term : term.startsWith("-") ? `${constant} - ${term.slice(1)}` : `${constant} + ${term}`;
};
const modPower = (base: bigint, exponent: bigint, modulus: bigint): bigint => {
  let result = 1n, value = ((base % modulus) + modulus) % modulus, power = exponent;
  while (power > 0n) { if (power & 1n) result = result * value % modulus;
    value = value * value % modulus; power >>= 1n; }
  return result;
};
const primeSplitting = (d: bigint, p: bigint): SageNumberFieldPrimeResult["splitting"] => {
  if (d % p === 0n) return "ramified";
  if (p === 2n) return ((d % 8n) + 8n) % 8n === 1n ? "split" : "inert";
  return modPower(d, (p - 1n) / 2n, p) === 1n ? "split" : "inert";
};
export const quadraticPrimeSplitting = (fieldDiscriminant: string, rationalPrime: number): SageNumberFieldPrimeResult["splitting"] => {
  if (!prime(rationalPrime)) throw new TypeError("Prime decomposition requires a prime from 2 to 97.");
  return primeSplitting(BigInt(fieldDiscriminant), BigInt(rationalPrime));
};

export const parseSagePrimeElement = (value: unknown): SagePrimeElement => {
  if (!record(value) || !exact(value, ["coefficients", "denominator"]) ||
      !elementCoefficients(value.coefficients) || !integer(value.denominator) || BigInt(value.denominator) < 1n)
    throw new TypeError("Enter integer coefficients from -4096 to 4096 and a denominator from 1 to 4096.");
  return { coefficients: value.coefficients, denominator: value.denominator };
};

export const parseSageNumberFieldInput = (value: unknown, operation: SageNumberFieldOperation): SageNumberFieldInput => {
  const units = operation === "sage.numberField.elementDossier" && record(value) && Object.hasOwn(value, "unitStudy");
  const equation = operation === "sage.numberField.elementDossier" && record(value) && Object.hasOwn(value, "normEquation");
  const principal = operation === "sage.numberField.primeDecomposition" && record(value) && Object.hasOwn(value, "principalElement");
  const elementAtPrime = operation === "sage.numberField.primeDecomposition" && record(value) &&
    Object.hasOwn(value, "elementAtPrime");
  if (canonicalJsonByteLength(value) > 36 * 1024 || !record(value) ||
      !exact(value, ["format", "schemaVersion", "field", ...(operation === "sage.numberField.elementDossier" ?
        [equation ? "normEquation" : units ? "unitStudy" : "element"] :
        principal ? ["principalElement"] : ["prime", ...(elementAtPrime ? ["elementAtPrime"] : [])])]) ||
      value.format !== "math3d.sage-number-field-operation" || value.schemaVersion !== 1)
    throw new TypeError("Invalid bounded number-field operation envelope.");
  const field = parseSageAlgebraReconstructionInput(value.field);
  const { facts } = targetDefinition(field);
  if (units || equation) {
    const discriminant = Number(facts.fieldDiscriminant);
    if (discriminant <= 0 || discriminant > MAX_SAGE_REAL_UNIT_DISCRIMINANT) {
      const label = equation ? "Norm equations" : "Real quadratic units";
      throw new TypeError(`${label} require a positive field discriminant at most ${MAX_SAGE_REAL_UNIT_DISCRIMINANT}.`);
    }
    if (equation) {
      if (!integer(value.normEquation) || value.normEquation === "0")
        throw new TypeError("Enter a nonzero integer target norm from -4096 to 4096.");
    } else if (value.unitStudy !== null) parseSagePrimeElement(value.unitStudy);
  } else if (operation === "sage.numberField.elementDossier") {
    if (!elementCoefficients(value.element))
      throw new TypeError("Element requires two canonical integer basis coefficients from -4096 to 4096.");
  } else if (principal) {
    const element = parseSagePrimeElement(value.principalElement);
    if (element.coefficients.every((coefficient) => coefficient === "0"))
      throw new TypeError("Principal fractional ideal factorization requires a nonzero element.");
  } else {
    if (!prime(value.prime)) throw new TypeError("Prime decomposition requires a prime from 2 to 97.");
    if (elementAtPrime) parseSagePrimeElement(value.elementAtPrime);
  }
  return JSON.parse(canonicalJsonStringify(value)) as SageNumberFieldInput;
};

export const buildSageNumberFieldInput = (project: Math3DProject, target: AlgebraObjectRef,
  operation: SageNumberFieldOperation, argument: readonly [string, string] | number | SagePrimeElement |
    Readonly<{ unitStudy: SagePrimeElement | null }> | Readonly<{ normEquation: string }>,
  elementAtPrime?: SagePrimeElement): SageNumberFieldInput =>
  parseSageNumberFieldInput({ format: "math3d.sage-number-field-operation", schemaVersion: 1,
    field: buildSageAlgebraReconstructionInput(project, target),
    ...(operation === "sage.numberField.elementDossier"
      ? record(argument) && (Object.hasOwn(argument, "unitStudy") || Object.hasOwn(argument, "normEquation"))
        ? argument : { element: argument }
      : typeof argument === "number" ? { prime: argument } : { principalElement: argument }),
    ...(elementAtPrime !== undefined ? { elementAtPrime } : {}) }, operation);

export const validateSageNumberFieldSnapshot = (input: SageNumberFieldInput,
  objects: readonly ProjectAlgebraObjectEntry[]): void => {
  for (const record of input.field.objects) {
    const saved = objects.find((entry) => entry.id === record.id)?.revisions[record.revision - 1];
    if (!saved || canonicalJsonStringify(saved) !== canonicalJsonStringify(record))
      throw new TypeError("Number-field evidence has a mismatched pinned Project object snapshot.");
  }
};

/** Multiplicity of the prime in a nonzero integer. */
const integerValuation = (value: bigint, p: bigint): number => {
  let multiplicity = 0;
  while (value % p === 0n) {
    value /= p;
    multiplicity += 1;
  }
  return multiplicity;
};

export const quadraticNorm = (coefficients: readonly [string, string], polynomial: readonly string[]): bigint => {
  const [u, v] = coefficients.map(BigInt);
  const [c, b] = polynomial.map(BigInt);
  return u * u - b * u * v + c * v * v;
};

const validateElementNorm = (value: unknown, numeratorNorm: bigint, denominator: bigint): void => {
  if (typeof value !== "string" || !/^(?:0|-?[1-9][0-9]{0,19})(?:\/[1-9][0-9]{0,19})?$/.test(value))
    throw new TypeError("Expected a bounded rational element norm.");
  const [reportedNumerator, reportedDenominator = "1"] = value.split("/");
  if (BigInt(reportedNumerator) * denominator ** 2n !== numeratorNorm * BigInt(reportedDenominator))
    throw new TypeError("Element norm does not match the pinned quadratic polynomial.");
};

// Coordinates in the pinned power basis, with a common positive denominator.
type UnitCoordinates = readonly [bigint, bigint, bigint];
const unitCoordinates = (element: SagePrimeElement): UnitCoordinates =>
  [BigInt(element.coefficients[0]), BigInt(element.coefficients[1]), BigInt(element.denominator)];

const checkUnitPower = (generator: UnitCoordinates, norm: 1 | -1, sample: UnitCoordinates,
  exponent: number, sign: 1 | -1, b: bigint, c: bigint): void => {
  let [u, v, d] = generator;
  if (exponent < 0) [u, v] = [BigInt(norm) * (u - b * v), -BigInt(norm) * v];
  let constant = BigInt(sign), linear = 0n, denominator = 1n;
  for (let step = 0; step < Math.abs(exponent); step += 1) {
    [constant, linear] = [constant * u - c * linear * v, constant * v + linear * u - b * linear * v];
    denominator *= d;
  }
  const [sampleU, sampleV, sampleD] = sample;
  if (constant * sampleD !== sampleU * denominator || linear * sampleD !== sampleV * denominator)
    throw new TypeError("The reported sign and exponent do not reconstruct the selected element.");
};

const parseNumberFieldResultElement = (value: unknown): SagePrimeElement => {
  const coordinate = (item: unknown): item is string => typeof item === "string" && /^(?:0|-?[1-9][0-9]{0,127})$/.test(item);
  if (!record(value) || !exact(value, ["coefficients", "denominator"]) || !Array.isArray(value.coefficients) ||
      value.coefficients.length !== 2 || !coordinate(value.coefficients[0]) || !coordinate(value.coefficients[1]) ||
      !coordinate(value.denominator) || BigInt(value.denominator) <= 0n)
    throw new TypeError("Invalid power-basis coordinates in the real quadratic result.");
  return { coefficients: [value.coefficients[0], value.coefficients[1]], denominator: value.denominator };
};

const validatePositiveUnit = (value: unknown, norm: 1 | -1,
  facts: ReturnType<typeof analyzeQuadraticNumberField>): UnitCoordinates => {
  const unit = parseNumberFieldResultElement(value);
  const generator = unitCoordinates(unit);
  const [u, v, d] = generator;
  const b = BigInt(facts.coefficients[1]);
  const trace = 2n * u - b * v;
  const offset = trace - 2n * d;
  const radicalSquare = v * v * BigInt(facts.polynomialDiscriminant);
  // Compare 2d(ε − 1) = offset + v√Δ in the embedding with the larger root.
  const aboveOne = v > 0n ? offset >= 0n || radicalSquare > offset * offset
    : offset > 0n && offset * offset > radicalSquare;
  if (!aboveOne || trace % d !== 0n || quadraticNorm(unit.coefficients, facts.coefficients) !== BigInt(norm) * d ** 2n)
    throw new TypeError("The generating unit must be integral, have the reported norm, and exceed one in the larger-root embedding.");
  return generator;
};

const validateQuadraticUnits = (value: unknown, element: SagePrimeElement | null,
  facts: ReturnType<typeof analyzeQuadraticNumberField>): void => {
  if (!record(value) || !exact(value, ["fundamentalUnit", "norm", "sample"]) || (value.norm !== 1 && value.norm !== -1))
    throw new TypeError("Invalid real quadratic unit result.");
  const generator = validatePositiveUnit(value.fundamentalUnit, value.norm, facts);
  if (element === null) {
    if (value.sample !== null) throw new TypeError("Unexpected real quadratic unit sample.");
    return;
  }
  const sample = value.sample;
  const [c, b] = facts.coefficients.map(BigInt);
  const [sampleU, sampleV, sampleD] = unitCoordinates(element);
  const normNumerator = quadraticNorm(element.coefficients, facts.coefficients);
  const denominatorSquare = sampleD ** 2n;
  const integral = (2n * sampleU - b * sampleV) % sampleD === 0n && normNumerator % denominatorSquare === 0n;
  const isUnit = integral && (normNumerator === denominatorSquare || normNumerator === -denominatorSquare);
  const status = isUnit ? "unit" : integral ? "integral-nonunit" : "nonintegral";
  if (!record(sample) || !exact(sample, ["element", "norm", "status", ...(isUnit ? ["sign", "exponent"] : [])]) ||
      canonicalJsonStringify(sample.element) !== canonicalJsonStringify(element) || sample.status !== status)
    throw new TypeError("The sample status does not match the pinned real quadratic element.");
  validateElementNorm(sample.norm, normNumerator, sampleD);
  if (isUnit) {
    if ((sample.sign !== 1 && sample.sign !== -1) || typeof sample.exponent !== "number" ||
        !Number.isInteger(sample.exponent) || Math.abs(sample.exponent) > MAX_SAGE_UNIT_EXPONENT)
      throw new TypeError("Invalid sign or exponent for the unit decomposition.");
    checkUnitPower(generator, value.norm, [sampleU, sampleV, sampleD], sample.exponent, sample.sign, b, c);
  }
};

const validateNormEquation = (value: unknown, targetNorm: string,
  facts: ReturnType<typeof analyzeQuadraticNumberField>): void => {
  if (!record(value) || !exact(value, ["targetNorm", "step", "representatives"]) || value.targetNorm !== targetNorm ||
      !Array.isArray(value.representatives) || value.representatives.length > 128)
    throw new TypeError("Invalid integral norm equation result.");
  validatePositiveUnit(value.step, 1, facts);
  const norm = BigInt(targetNorm);
  const b = BigInt(facts.coefficients[1]);
  const seen = new Set<string>();
  for (const raw of value.representatives) {
    const element = parseNumberFieldResultElement(raw);
    const [u, v, d] = unitCoordinates(element);
    if ((2n * u - b * v) % d !== 0n || quadraticNorm(element.coefficients, facts.coefficients) !== norm * d ** 2n)
      throw new TypeError("Each norm equation representative must be integral and have the exact target norm.");
    const key = canonicalJsonStringify(element);
    if (seen.has(key)) throw new TypeError("Duplicate norm equation representative.");
    seen.add(key);
  }
};

const validatePrimeElement = (value: unknown, factors: SageNumberFieldPrimeResult["factors"],
  element: SagePrimeElement, p: bigint, polynomial: readonly string[]): void => {
  const d = BigInt(element.denominator);
  const normNumerator = quadraticNorm(element.coefficients, polynomial);
  const denominatorValuation = integerValuation(d, p);
  const normValuation = normNumerator === 0n ? "infinity" : integerValuation(normNumerator, p) - 2 * denominatorValuation;
  if (!record(value) || !exact(value, ["coefficients", "denominator", "norm", "normValuation"]) ||
      canonicalJsonStringify(value.coefficients) !== canonicalJsonStringify(element.coefficients) ||
      value.denominator !== element.denominator || value.normValuation !== normValuation)
    throw new TypeError("Element and norm valuation must match the pinned field and operands.");
  validateElementNorm(value.norm, normNumerator, d);
  if (normValuation === "infinity") {
    if (!factors.every((factor) => factor.elementValuation === "infinity"))
      throw new TypeError("The zero element has infinite valuation at every prime ideal.");
    return;
  }
  let weightedTotal = 0n;
  for (const factor of factors) {
    const order = factor.elementValuation;
    // The numerator belongs to the ring of integers.
    if (typeof order !== "number" || !Number.isSafeInteger(order) || order < -factor.ramificationIndex * denominatorValuation)
      throw new TypeError("Prime-ideal valuation is incompatible with the element denominator.");
    weightedTotal += BigInt(factor.residueDegree) * BigInt(order);
  }
  if (weightedTotal !== BigInt(normValuation))
    throw new TypeError("Residue-degree weighted valuations do not match the norm valuation.");
};

const checkPrincipalPrime = (factors: unknown, splitting: SageNumberFieldPrimeResult["splitting"],
  numeratorNormOrder: number, denominatorPrimeOrder: number): number => {
  const e = splitting === "ramified" ? 2 : 1;
  const f = splitting === "inert" ? 2 : 1;
  if (!Array.isArray(factors) || factors.length !== 2 / (e * f))
    throw new TypeError("Principal ideal evidence must include every branch at each rational prime.");
  const ideals = new Set<string>();
  const denominatorOrder = e * denominatorPrimeOrder;
  let numeratorTotal = 0;
  let clearingOrder = 0;
  for (const factor of factors) {
    if (!record(factor) || !exact(factor, ["ideal", "ramificationIndex", "residueDegree", "numeratorOrder",
      "denominatorOrder", "elementValuation"]) ||
      typeof factor.ideal !== "string" || !factor.ideal || factor.ideal.length > 512 || ideals.has(factor.ideal) ||
      factor.ramificationIndex !== e || factor.residueDegree !== f)
      throw new TypeError("Principal ideal branch does not match the quadratic prime decomposition.");
    if (typeof factor.numeratorOrder !== "number" || !Number.isSafeInteger(factor.numeratorOrder) ||
        factor.numeratorOrder < 0 || f * factor.numeratorOrder > numeratorNormOrder ||
        factor.denominatorOrder !== denominatorOrder || factor.elementValuation !== factor.numeratorOrder - denominatorOrder)
      throw new TypeError("Invalid numerator or denominator contribution to the principal ideal.");
    ideals.add(factor.ideal);
    numeratorTotal += f * factor.numeratorOrder;
    clearingOrder = Math.max(clearingOrder, Math.ceil((denominatorOrder - factor.numeratorOrder) / e));
  }
  if (numeratorTotal !== numeratorNormOrder)
    throw new TypeError("Principal ideal numerator orders do not match the numerator norm.");
  return clearingOrder;
};

const validatePrincipalIdeal = (value: unknown, element: SagePrimeElement,
  facts: ReturnType<typeof analyzeQuadraticNumberField>): void => {
  if (!record(value) || !exact(value, ["element", "norm", "clearingInteger", "primes"]) ||
      canonicalJsonStringify(value.element) !== canonicalJsonStringify(element) ||
      !Array.isArray(value.primes))
    throw new TypeError("Principal ideal evidence does not match the pinned element.");
  const denominator = BigInt(element.denominator);
  const norm = quadraticNorm(element.coefficients, facts.coefficients);
  if (norm === 0n) throw new TypeError("Principal fractional ideal factorization requires a nonzero element.");
  validateElementNorm(value.norm, norm, denominator);
  let remainingNorm = norm < 0n ? -norm : norm;
  let remainingDenominator = denominator;
  let previousPrime = 1;
  let clearing = 1n;
  const discriminant = BigInt(facts.fieldDiscriminant);
  for (const group of value.primes) {
    const bound = Math.max(Number(remainingNorm), Number(remainingDenominator));
    if (!record(group) || !exact(group, ["prime", "factors"]) || !prime(group.prime, bound) || group.prime <= previousPrime)
      throw new TypeError("Principal ideal primes must be distinct, increasing, and within the operand bounds.");
    previousPrime = group.prime;
    const p = BigInt(group.prime);
    const numeratorOrder = integerValuation(remainingNorm, p);
    const denominatorOrder = integerValuation(remainingDenominator, p);
    if (!numeratorOrder && !denominatorOrder)
      throw new TypeError("Principal ideal primes must divide the numerator norm or denominator.");
    const clearingOrder = checkPrincipalPrime(group.factors, primeSplitting(discriminant, p), numeratorOrder, denominatorOrder);
    clearing *= p ** BigInt(clearingOrder);
    remainingNorm /= p ** BigInt(numeratorOrder);
    remainingDenominator /= p ** BigInt(denominatorOrder);
  }
  if (remainingNorm !== 1n || remainingDenominator !== 1n)
    throw new TypeError("Principal ideal evidence omits a numerator norm or denominator prime.");
  if (value.clearingInteger !== String(clearing))
    throw new TypeError("The least clearing integer does not match the prime-ideal valuations.");
};

export const parseSageNumberFieldResult = (value: unknown, input: SageNumberFieldInput,
  operation: SageNumberFieldOperation): SageNumberFieldResult => {
  const { target, definition, facts } = targetDefinition(input.field);
  const base = ["format", "schemaVersion", "operation", "target", "definitionHash"];
  const elementKeys = input.normEquation !== undefined ? ["normEquation"] : input.unitStudy !== undefined ? ["units"] :
    ["element", "norm", "trace", "baseDegree", "relativeDegree", "absoluteDegree", "basis", "embeddings"];
  if (!record(value) || !exact(value, [...base, ...(operation === "sage.numberField.elementDossier"
    ? elementKeys
    : input.principalElement ? ["principalIdeal"] :
      ["prime", "splitting", "factors", "degreeCheck", ...(input.elementAtPrime ? ["elementAtPrime"] : [])])]) ||
    value.format !== "math3d.sage-number-field-result" || value.schemaVersion !== 1 || value.operation !== operation ||
    !record(value.target) || !exact(value.target, ["objectId", "revision"]) ||
    value.target.objectId !== target.id || value.target.revision !== target.revision ||
    value.definitionHash !== target.contentHash) throw new TypeError("Number-field result identity does not match its pinned object.");
  if (input.normEquation !== undefined) {
    validateNormEquation(value.normEquation, input.normEquation, facts);
  } else if (input.unitStudy !== undefined) {
    validateQuadraticUnits(value.units, input.unitStudy, facts);
  } else if (operation === "sage.numberField.elementDossier") {
    const element = input.element!, u = BigInt(element[0]), v = BigInt(element[1]);
    const b = BigInt(definition.definingPolynomial[1]);
    const norm = quadraticNorm(element, definition.definingPolynomial).toString();
    const trace = (2n * u - b * v).toString();
    const embeddings = facts.embeddingImages.map((root, index) => ({ index, generatorImage: root,
      elementImage: image(element[0], element[1], root) }));
    if (canonicalJsonStringify(value.element) !== canonicalJsonStringify(element) || value.norm !== norm ||
        value.trace !== trace || value.baseDegree !== 1 || value.relativeDegree !== 2 || value.absoluteDegree !== 2 ||
        canonicalJsonStringify(value.basis) !== canonicalJsonStringify(facts.powerBasis) ||
        canonicalJsonStringify(value.embeddings) !== canonicalJsonStringify(embeddings))
      throw new TypeError("Number-field norm, trace or embeddings disagree with the pinned definition.");
  } else if (input.principalElement) {
    validatePrincipalIdeal(value.principalIdeal, input.principalElement, facts);
  } else {
    const expected = quadraticPrimeSplitting(facts.fieldDiscriminant, input.prime!);
    const factors = value.factors;
    if (value.prime !== input.prime || value.splitting !== expected || value.degreeCheck !== 2 ||
        !Array.isArray(factors) || factors.length !== (expected === "split" ? 2 : 1) ||
        !factors.every((factor) => record(factor) && exact(factor, ["ideal", "ramificationIndex", "residueDegree", "norm",
          ...(input.elementAtPrime ? ["elementValuation"] : [])]) &&
          typeof factor.ideal === "string" && factor.ideal.length > 0 && factor.ideal.length <= 512 &&
          Number.isSafeInteger(factor.ramificationIndex) && Number.isSafeInteger(factor.residueDegree) &&
          ((expected === "split" && factor.ramificationIndex === 1 && factor.residueDegree === 1) ||
            (expected === "inert" && factor.ramificationIndex === 1 && factor.residueDegree === 2) ||
            (expected === "ramified" && factor.ramificationIndex === 2 && factor.residueDegree === 1)) &&
          factor.norm === String(input.prime! ** (factor.residueDegree as number))) ||
        new Set(factors.map((factor) => (factor as Record<string, unknown>).ideal)).size !== factors.length)
      throw new TypeError("Prime-ideal factors do not match the field discriminant and degree.");
    if (input.elementAtPrime)
      validatePrimeElement(value.elementAtPrime, factors, input.elementAtPrime, BigInt(input.prime!), definition.definingPolynomial);
  }
  return Object.freeze(JSON.parse(canonicalJsonStringify(value)) as SageNumberFieldResult);
};
