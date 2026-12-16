/** Pinned quadratic prime ideals and finite-precision Qp local models. */
import { canonicalJsonStringify, type StructuralHash } from "./documentIdentity";
import type { AlgebraObjectRef } from "./algebraObjects";
import { analyzeQuadraticNumberField, type QuadraticNumberFieldFacts } from "./quadraticNumberField";
import { quadraticPrimeSplitting } from "./sageNumberFieldOperations";
import { buildSageAlgebraReconstructionInput, parseSageAlgebraReconstructionInput,
  type SageAlgebraReconstructionInput } from "./sageAlgebraReconstruction";
import type { Math3DProject } from "./math3dProject";
import type { ProjectAlgebraObjectEntry } from "./projectAlgebraRegistry";

export const SAGE_LOCAL_EXTENSION_FORMAT = "math3d.sage-local-extension" as const;
export const SAGE_LOCAL_EXTENSION_RESULT_FORMAT = "math3d.sage-local-extension-result" as const;
export const MAX_IMAGINARY_QUADRATIC_POWER_DISCRIMINANT = 1000;
export const MAX_IMAGINARY_QUADRATIC_NORM_TARGET = 4096;
export type SageLocalExtensionInput = Readonly<{ format: typeof SAGE_LOCAL_EXTENSION_FORMAT; schemaVersion: 1;
  field: SageAlgebraReconstructionInput; prime: number; precision: number }>;
export type SageLocalExtensionBranch = Readonly<{
  ideal: string; idealNorm: string; ramificationIndex: number; residueDegree: number;
  localDegree: number; residueOrder: number; generatorResidue: string;
  model: "base" | "quadratic-extension"; localField: string; uniformizer: string;
  uniformizerValuation: 1; basePrimeValuation: number;
  rootResidue: string | null; rootPrecision: number | null;
  /** Squarefree root modulo the same cutoff, for split models using the alternate generator. */
  squarefreeRootResidue?: string;
  /** Residue of ω = (1 + √D)/2 at the requested cutoff in a split 2-adic model. */
  integralRootResidue?: string;
}>;
/** The original generator is (multiplier · θ + offset) / denominator with θ² = radicand. */
export type SageSquarefreeLocalGenerator = Readonly<{
  radicand: string; multiplier: string; offset: string; denominator: 1 | 2;
}>;
/** The original generator is multiplier · ω + offset. */
export type SageSplitIntegralGenerator = Readonly<{ multiplier: string; offset: string }>;
/** The original generator is multiplier · ω + offset and ω reduces to a generator of F₄. */
export type SageInertIntegralGenerator = Readonly<{
  multiplier: string; offset: string; polynomial: readonly [string, "-1", "1"];
}>;
/** The original generator is multiplier · π + offset for a root π of the Eisenstein polynomial. */
export type SageRamifiedIntegralUniformizer = Readonly<{
  multiplier: string; offset: string; polynomial: readonly [string, string, "1"];
}>;
export type SageLocalExtensionResult = Readonly<{ format: typeof SAGE_LOCAL_EXTENSION_RESULT_FORMAT;
  schemaVersion: 1; target: AlgebraObjectRef; targetHash: StructuralHash;
  prime: number; precision: number; fieldDiscriminant: string;
  polynomial: readonly [string, string, "1"];
  splitting: "split" | "inert" | "ramified"; branches: readonly SageLocalExtensionBranch[];
  /** For a shifted ramified model, the local uniformizer is the original generator minus this residue. */
  generatorShift?: number;
  inertGenerator?: SageSquarefreeLocalGenerator;
  inertIntegralGenerator?: SageInertIntegralGenerator;
  splitGenerator?: SageSquarefreeLocalGenerator;
  splitIntegralGenerator?: SageSplitIntegralGenerator;
  /** For a ramified index prime, θ itself is the local uniformizer. */
  ramifiedGenerator?: SageSquarefreeLocalGenerator;
  ramifiedIntegralUniformizer?: SageRamifiedIntegralUniformizer;
  degreeCheck: 2 }>;

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).sort().join("|") === [...keys].sort().join("|");
const same = (a: unknown, b: unknown) => canonicalJsonStringify(a) === canonicalJsonStringify(b);
const primes = new Set([3, 5, 7, 11, 13, 17, 19, 23, 29, 31]);
const branchDegrees = { split: [[1, 1], [1, 1]], inert: [[1, 2]], ramified: [[2, 1]] } as const;
const decimal = (value: unknown): value is string => typeof value === "string" && /^(?:0|[1-9][0-9]{0,31})$/.test(value);
const modulo = (value: bigint, modulus: bigint) => (value % modulus + modulus) % modulus;
const targetDefinition = (field: SageAlgebraReconstructionInput) => {
  const target = field.objects.at(-1)!;
  if (target.definition.kind !== "number-field") throw new TypeError("Choose a pinned quadratic number field.");
  const definition = target.definition;
  const parent = field.objects.find((item) => item.id === definition.baseField.objectId &&
    item.revision === definition.baseField.revision);
  if (parent?.kind !== "rational-field") throw new TypeError("Local extension requires a pinned QQ parent.");
  return { target, definition, facts: analyzeQuadraticNumberField(definition.definingPolynomial, definition.generator) };
};

const localModelRoute = (facts: QuadraticNumberFieldFacts, prime: number) => {
  if (prime === 2) {
    const splitting = quadraticPrimeSplitting(facts.fieldDiscriminant, prime);
    return splitting === "ramified" ? "ramified-integral-basis" : "integral-basis";
  }
  const polynomialDiscriminant = BigInt(facts.polynomialDiscriminant);
  const fieldDiscriminant = BigInt(facts.fieldDiscriminant);
  if (fieldDiscriminant === 0n || polynomialDiscriminant % fieldDiscriminant !== 0n) return "unsupported";
  if ((polynomialDiscriminant / fieldDiscriminant) % BigInt(prime) !== 0n) return "power-basis";
  return "squarefree";
};

const squarefreeLocalGenerator = (facts: QuadraticNumberFieldFacts): SageSquarefreeLocalGenerator => {
  const d = BigInt(facts.squarefreeRadicand), discriminant = BigInt(facts.polynomialDiscriminant);
  const b = BigInt(facts.coefficients[1]);
  // The field coefficient bounds keep this positive integer under 2^53.
  const scale = BigInt(Math.floor(Math.sqrt(Number(discriminant / d))));
  if (scale === 0n || scale * scale * d !== discriminant)
    throw new TypeError("Invalid squarefree generator for the pinned field.");
  const divisor = scale % 2n === 0n && b % 2n === 0n ? 2n : 1n;
  return { radicand: facts.squarefreeRadicand, multiplier: String(scale / divisor),
    offset: String(-b / divisor), denominator: divisor === 2n ? 1 : 2 };
};

/** Coefficients of f(t + shift), with the constant term first. */
export const translateSageLocalExtensionPolynomial = (polynomial: SageLocalExtensionResult["polynomial"], shift: number) => {
  const c = BigInt(polynomial[0]), b = BigInt(polynomial[1]), r = BigInt(shift);
  return [String(r * r + b * r + c), String(2n * r + b), "1"] as const;
};

/** Exact splitting from the field discriminant, computed independently of the local model. */
export const summarizeSageLocalExtensionPrimes = (project: Math3DProject, target: AlgebraObjectRef) => {
  const { facts } = targetDefinition(buildSageAlgebraReconstructionInput(project, target));
  return { fieldDiscriminant: facts.fieldDiscriminant, rows: [2, ...primes].map((prime) => {
    const splitting = quadraticPrimeSplitting(facts.fieldDiscriminant, prime);
    const route = localModelRoute(facts, prime);
    return { prime, splitting, branchDegrees: branchDegrees[splitting],
      localModelAvailable: route !== "unsupported", ...(route === "squarefree" ? { usesSquarefreeGenerator: true } : {}) };
  }) };
};

function quadraticIntegralBasisPolynomial(discriminant: bigint) {
  // ω = (s + √D)/2 generates the maximal order and satisfies ω² − sω + c = 0.
  const s = discriminant % 4n === 0n ? 0n : 1n;
  return [s, (s * s - discriminant) / 4n] as const;
}

function originalGeneratorInIntegralBasis(facts: QuadraticNumberFieldFacts, trace: bigint) {
  const { multiplier, offset, denominator } = squarefreeLocalGenerator(facts);
  const scale = BigInt(multiplier);
  const divisor = BigInt(denominator);
  // In the integral basis, √d is ω when the trace of ω is 0 and 2ω − 1 otherwise.
  return [(BigInt(offset) - trace * scale) / divisor, (1n + trace) * scale / divisor] as const;
}

function ramifiedDyadicUniformizer(facts: QuadraticNumberFieldFacts): SageRamifiedIntegralUniformizer {
  const radicand = BigInt(facts.squarefreeRadicand);
  // When 2 ramifies, ω = √d is integral. Translate its repeated residue to zero.
  const shift = modulo(radicand, 2n);
  const constant = shift * shift - radicand;
  const linear = 2n * shift;
  if (constant % 2n !== 0n || constant % 4n === 0n || linear % 2n !== 0n)
    throw new TypeError("The ramified integral uniformizer requires a 2-Eisenstein polynomial.");
  const [offset, multiplier] = originalGeneratorInIntegralBasis(facts, 0n);
  return { multiplier: String(multiplier), offset: String(offset + multiplier * shift),
    polynomial: [String(constant), String(linear), "1"] };
}

function imaginaryQuadraticNormCandidates(discriminant: bigint, trace: bigint, norm: bigint) {
  const candidates: (readonly [bigint, bigint])[] = [];
  // 4N(x + yω) = (2x + sy)² + |D|y². Negating the element allows y ≥ 0.
  // Both loops exhaust the finite bounds. With y = 0 they already list both signs.
  const fourNorm = 4n * norm;
  for (let y = 0n; -discriminant * y * y <= fourNorm; y += 1n) {
    const square = fourNorm + discriminant * y * y;
    for (let u = 0n; u * u <= square; u += 1n) {
      if (u * u !== square || (u - trace * y) % 2n !== 0n) continue;
      candidates.push([(u - trace * y) / 2n, y]);
      if (u !== 0n) candidates.push([(-u - trace * y) / 2n, y]);
    }
  }
  return candidates;
}

/** Enumerate every integral element of the given norm in the pinned imaginary quadratic field. */
export const solveImaginaryQuadraticIntegralNorm = (project: Math3DProject, target: AlgebraObjectRef, norm: string) => {
  if (typeof norm !== "string" || !/^(?:0|-?[1-9][0-9]{0,3})$/.test(norm) ||
      Math.abs(Number(norm)) > MAX_IMAGINARY_QUADRATIC_NORM_TARGET)
    throw new TypeError(`Enter an integer target norm from −${MAX_IMAGINARY_QUADRATIC_NORM_TARGET} to ${MAX_IMAGINARY_QUADRATIC_NORM_TARGET}.`);
  const { facts } = targetDefinition(buildSageAlgebraReconstructionInput(project, target));
  const discriminant = BigInt(facts.fieldDiscriminant);
  if (discriminant >= 0n) throw new TypeError("This solver requires an imaginary quadratic field.");
  const [trace] = quadraticIntegralBasisPolynomial(discriminant);
  const targetNorm = BigInt(norm);
  const solutions = imaginaryQuadraticNormCandidates(discriminant, trace, targetNorm)
    .flatMap(([x, y]) => y === 0n ? [[x, y] as const] : [[x, y] as const, [-x, -y] as const]);
  return { targetNorm, solutions, originalGenerator: originalGeneratorInIntegralBasis(facts, trace) };
};

function quadraticResidueRoots(p: bigint, trace: bigint, constant: bigint) {
  const roots: bigint[] = [];
  for (let r = 0n; r < p; r += 1n) {
    if ((r * r - trace * r + constant) % p === 0n) roots.push(r);
  }
  return roots;
}

function inspectImaginaryPrime(facts: QuadraticNumberFieldFacts, prime: number) {
  const discriminant = BigInt(facts.fieldDiscriminant);
  if (discriminant >= 0n) throw new TypeError("Prime ideal inspection requires an imaginary quadratic field.");
  const [s, c] = quadraticIntegralBasisPolynomial(discriminant);
  const p = BigInt(prime);
  const originalGenerator = originalGeneratorInIntegralBasis(facts, s);
  const splitting = quadraticPrimeSplitting(facts.fieldDiscriminant, prime);

  if (splitting === "inert") return { originalGenerator, splitting, ideals: [
    { residue: null, norm: p * p, generator: [p, 0n] as const },
  ] };

  const candidates = imaginaryQuadraticNormCandidates(discriminant, s, p);
  return { originalGenerator, splitting, ideals: quadraticResidueRoots(p, s, c).map((residue) => ({
    residue, norm: p,
    // Membership and equal ideal norms imply that the element generates (p, ω − residue).
    generator: candidates.find(([x, y]) => (x + residue * y) % p === 0n) ?? null,
  })) };
}

/** Prime ideals in the maximal order. For an imaginary quadratic field the norm is positive definite. */
export const inspectImaginaryQuadraticPrime = (project: Math3DProject, target: AlgebraObjectRef, prime: number) => {
  if (!primes.has(prime)) throw new TypeError("Inspect an odd prime from 3 to 31.");
  const { facts } = targetDefinition(buildSageAlgebraReconstructionInput(project, target));
  return inspectImaginaryPrime(facts, prime);
};

type ReducedQuadraticForm = readonly [bigint, bigint, bigint];

function reducedImaginaryQuadraticForms(discriminant: bigint): ReducedQuadraticForm[] {
  // For a fundamental discriminant, each reduced positive form represents one ideal class.
  const forms: ReducedQuadraticForm[] = [];
  for (let a = 1n; 3n * a * a <= -discriminant; a += 1n) {
    for (let b = -a; b <= a; b += 1n) {
      const numerator = b * b - discriminant;
      if (numerator % (4n * a) !== 0n) continue;
      const c = numerator / (4n * a);
      if (a > c || (b < 0n && (b === -a || a === c))) continue;
      forms.push([a, b, c]);
    }
  }
  return forms;
}

function reduceQuadraticIdealNormForm(index: bigint, root: bigint, trace: bigint, constant: bigint) {
  // (index, ω − root) is the integral basis of the ideal lattice.
  // Reduce its norm form divided by the index, applying each basis change to the lattice.
  let a = index, b = trace - 2n * root, c = (root * root - trace * root + constant) / index;
  let first: readonly [bigint, bigint] = [index, 0n];
  let second: readonly [bigint, bigint] = [-root, 1n];
  while (true) {
    const shift = (a - b - modulo(a - b, 2n * a)) / (2n * a);
    c += shift * (b + a * shift);
    b += 2n * a * shift;
    second = [second[0] + shift * first[0], second[1] + shift * first[1]];
    // At a = c, swap the equally short basis vectors to choose the nonnegative middle coefficient.
    if (a <= c && (a !== c || b >= 0n)) return { form: [a, b, c] as const, first };
    [a, b, c] = [c, -b, a];
    [first, second] = [second, [-first[0], -first[1]]];
  }
}

function principalQuadraticIdealGenerator(index: bigint, root: bigint, trace: bigint, constant: bigint) {
  const { form, first } = reduceQuadraticIdealNormForm(index, root, trace, constant);
  return form[0] === 1n ? first : null;
}

function generatesQuadraticIdeal([x, y]: readonly [bigint, bigint], index: bigint, root: bigint,
  trace: bigint, constant: bigint): boolean {
  return (x + root * y) % index === 0n && x * x + trace * x * y + constant * y * y === index;
}

function boundedImaginaryDiscriminant(facts: QuadraticNumberFieldFacts): bigint {
  const discriminant = BigInt(facts.fieldDiscriminant);
  if (discriminant >= 0n || -discriminant > BigInt(MAX_IMAGINARY_QUADRATIC_POWER_DISCRIMINANT))
    throw new TypeError(`This calculation requires an imaginary quadratic field of absolute discriminant at most ${MAX_IMAGINARY_QUADRATIC_POWER_DISCRIMINANT}.`);
  return discriminant;
}

/** Enumerate the ideal classes of a pinned imaginary quadratic field and classify its degree-one branches. */
export function listImaginaryQuadraticIdealClasses(project: Math3DProject, target: AlgebraObjectRef) {
  const { facts } = targetDefinition(buildSageAlgebraReconstructionInput(project, target));
  const discriminant = boundedImaginaryDiscriminant(facts);
  const [trace, constant] = quadraticIntegralBasisPolynomial(discriminant);
  const classes = new Map(reducedImaginaryQuadraticForms(discriminant).map((form) =>
    [form.join(","), { form, branches: [] as { prime: number; residue: bigint }[] }]));
  for (const prime of primes) {
    const p = BigInt(prime);
    for (const residue of quadraticResidueRoots(p, trace, constant)) {
      const { form } = reduceQuadraticIdealNormForm(p, residue, trace, constant);
      const idealClass = classes.get(form.join(","));
      if (!idealClass) throw new TypeError("The reduced prime ideal form is absent from the pinned field's classes.");
      idealClass.branches.push({ prime, residue });
    }
  }
  return { discriminant, classes: [...classes.values()],
    originalGenerator: originalGeneratorInIntegralBasis(facts, trace) };
}

/** Find the order of one prime-ideal class and an exact generator of that power. */
export const inspectImaginaryQuadraticPrimePower = (project: Math3DProject, target: AlgebraObjectRef,
  prime: number, residue: bigint | null) => {
  if (!primes.has(prime)) throw new TypeError("Inspect an odd prime from 3 to 31.");
  const { facts } = targetDefinition(buildSageAlgebraReconstructionInput(project, target));
  const discriminant = boundedImaginaryDiscriminant(facts);
  const { ideals, splitting } = inspectImaginaryPrime(facts, prime);
  const ideal = ideals.find((branch) => branch.residue === residue);
  if (!ideal) throw new TypeError("Select an exact prime ideal of the pinned field.");
  const classNumber = reducedImaginaryQuadraticForms(discriminant).length;
  if (ideal.generator) return { exponent: 1, generator: ideal.generator, norm: ideal.norm, classNumber };
  const p = BigInt(prime);
  // A nonprincipal ramified prime ideal squares to (p).
  if (splitting === "ramified") return { exponent: 2, generator: [p, 0n] as const, norm: p * p, classNumber };
  if (residue === null) throw new TypeError("Expected a split residue for the nonprincipal prime ideal.");

  const [s, c] = quadraticIntegralBasisPolynomial(discriminant);
  let root = residue, index = p;
  for (let exponent = 2; exponent <= classNumber; exponent += 1) {
    // A simple root has one lift to the next p-power, identifying this same ideal branch.
    const nextIndex = index * p;
    const liftedRoot = Array.from({ length: prime }, (_, digit) => root + index * BigInt(digit))
      .find((candidate) => (candidate * candidate - s * candidate + c) % nextIndex === 0n);
    if (liftedRoot === undefined) throw new TypeError("Could not lift the split prime ideal residue.");
    root = liftedRoot;
    index = nextIndex;
    // The order divides the class number. Check its divisors in increasing order.
    if (classNumber % exponent !== 0) continue;
    const generator = principalQuadraticIdealGenerator(index, root, s, c);
    if (!generator) continue;
    if (!generatesQuadraticIdeal(generator, index, root, s, c))
      throw new TypeError("The generator did not verify against the exact prime ideal power.");
    return { exponent, generator, norm: index, classNumber };
  }
  throw new TypeError("Could not certify a principal power within the field class number.");
};

export type ImaginaryQuadraticPrimeBranchRef = Readonly<{ field: AlgebraObjectRef; prime: number; residue: bigint }>;

/** Compare P and Q by deciding whether P times the conjugate of Q is principal. */
export const compareImaginaryQuadraticPrimeClasses = (project: Math3DProject,
  left: ImaginaryQuadraticPrimeBranchRef, right: ImaginaryQuadraticPrimeBranchRef) => {
  if (left.field.objectId !== right.field.objectId || left.field.revision !== right.field.revision)
    throw new TypeError("Compare ideals from the same pinned field revision.");
  if (!primes.has(left.prime) || !primes.has(right.prime) || left.prime === right.prime)
    throw new TypeError("Compare ideals over two distinct supported odd primes from 3 to 31.");

  const { facts } = targetDefinition(buildSageAlgebraReconstructionInput(project, left.field));
  const [s, c] = quadraticIntegralBasisPolynomial(boundedImaginaryDiscriminant(facts));
  const isDegreeOneBranch = ({ prime, residue }: ImaginaryQuadraticPrimeBranchRef) => {
    const p = BigInt(prime);
    return typeof residue === "bigint" && residue >= 0n && residue < p &&
      (residue * residue - s * residue + c) % p === 0n;
  };
  if (!isDegreeOneBranch(left) || !isDegreeOneBranch(right))
    throw new TypeError("Select exact degree-one prime branches of the pinned field.");

  const p = BigInt(left.prime), q = BigInt(right.prime);
  const index = p * q;
  // Coprimality gives one root modulo pq that belongs to P and the conjugate of Q.
  const root = Array.from({ length: right.prime }, (_, digit) => left.residue + p * BigInt(digit))
    .find((candidate) => (candidate - (s - right.residue)) % q === 0n);
  if (root === undefined) throw new TypeError("Could not combine the two prime ideal residues.");
  const generator = principalQuadraticIdealGenerator(index, root, s, c);
  if (!generator) return { equivalent: false as const };
  if (!generatesQuadraticIdeal(generator, index, root, s, c))
    throw new TypeError("The generator did not verify against the exact product ideal.");
  // Q times its conjugate is (q), so dividing the product generator by q gives P = (α)Q.
  return { equivalent: true as const, multiplier: { coefficients: generator, denominator: q }, norm: [p, q] as const };
};

export const parseSageLocalExtensionInput = (value: unknown): SageLocalExtensionInput => {
  if (!object(value) || !exact(value, ["format", "schemaVersion", "field", "prime", "precision"]) ||
      value.format !== SAGE_LOCAL_EXTENSION_FORMAT || value.schemaVersion !== 1 ||
      (value.prime !== 2 && !primes.has(value.prime as number)) || !Number.isSafeInteger(value.precision) ||
      (value.precision as number) < 2 || (value.precision as number) > 16)
    throw new TypeError("Local extension requires a supported prime from 2 to 31 and precision 2–16.");
  const field = parseSageAlgebraReconstructionInput(value.field);
  const { facts } = targetDefinition(field);
  const prime = value.prime as number;
  if (localModelRoute(facts, prime) === "unsupported")
    throw new TypeError("Polynomial and field discriminants do not determine a power-basis index.");
  return { format: SAGE_LOCAL_EXTENSION_FORMAT, schemaVersion: 1,
    field, prime, precision: value.precision as number };
};

export const buildSageLocalExtensionInput = (project: Math3DProject, target: AlgebraObjectRef,
  prime: number, precision: number): SageLocalExtensionInput => parseSageLocalExtensionInput({
    format: SAGE_LOCAL_EXTENSION_FORMAT, schemaVersion: 1,
    field: buildSageAlgebraReconstructionInput(project, target), prime, precision,
  });

export const validateSageLocalExtensionSnapshot = (value: unknown, projectId: string,
  objects: readonly ProjectAlgebraObjectEntry[]): SageLocalExtensionInput => {
  const input = parseSageLocalExtensionInput(value);
  if (input.field.projectId !== projectId || input.field.objects.some((record) => {
    const saved = objects.find((entry) => entry.id === record.id)?.revisions[record.revision - 1];
    return !saved || !same(saved, record);
  })) throw new TypeError("Local-extension request differs from its pinned Project field.");
  return input;
};

/** Checks e·f, ideal norms, residue orders, valuations and split roots against the exact source. */
export const parseSageLocalExtensionResult = (value: unknown,
  rawInput: SageLocalExtensionInput): SageLocalExtensionResult => {
  const input = parseSageLocalExtensionInput(rawInput);
  const { target, definition, facts } = targetDefinition(input.field);
  const { prime: p, precision: n } = input;
  const expected = quadraticPrimeSplitting(facts.fieldDiscriminant, p);
  const degrees = branchDegrees[expected];
  const route = localModelRoute(facts, p);
  const hasShift = object(value) && Object.hasOwn(value, "generatorShift");
  const hasInertGenerator = object(value) && Object.hasOwn(value, "inertGenerator");
  const hasInertIntegralGenerator = object(value) && Object.hasOwn(value, "inertIntegralGenerator");
  const hasSplitGenerator = object(value) && Object.hasOwn(value, "splitGenerator");
  const hasSplitIntegralGenerator = object(value) && Object.hasOwn(value, "splitIntegralGenerator");
  const hasRamifiedGenerator = object(value) && Object.hasOwn(value, "ramifiedGenerator");
  const hasRamifiedIntegralUniformizer = object(value) && Object.hasOwn(value, "ramifiedIntegralUniformizer");
  if (!object(value) || !exact(value, ["format", "schemaVersion", "target", "targetHash", "prime",
    "precision", "fieldDiscriminant", "polynomial", "splitting", "branches", "degreeCheck",
    ...(hasShift ? ["generatorShift"] : []), ...(hasInertGenerator ? ["inertGenerator"] : []),
    ...(hasInertIntegralGenerator ? ["inertIntegralGenerator"] : []),
    ...(hasSplitGenerator ? ["splitGenerator"] : []), ...(hasSplitIntegralGenerator ? ["splitIntegralGenerator"] : []),
    ...(hasRamifiedGenerator ? ["ramifiedGenerator"] : []),
    ...(hasRamifiedIntegralUniformizer ? ["ramifiedIntegralUniformizer"] : [])]) ||
    value.format !== SAGE_LOCAL_EXTENSION_RESULT_FORMAT || value.schemaVersion !== 1 ||
    !same(value.target, input.field.target) || value.targetHash !== target.contentHash ||
    value.prime !== p || value.precision !== n || value.fieldDiscriminant !== facts.fieldDiscriminant ||
    !same(value.polynomial, definition.definingPolynomial) || value.splitting !== expected ||
    value.degreeCheck !== 2 || !Array.isArray(value.branches) ||
    value.branches.length !== degrees.length)
    throw new TypeError("Local-extension result does not match the pinned quadratic field.");
  const squarefree = route === "squarefree" ? squarefreeLocalGenerator(facts) : null;
  const inertGenerator = expected === "inert" ? squarefree : null;
  const splitGenerator = expected === "split" ? squarefree : null;
  const ramifiedGenerator = expected === "ramified" ? squarefree : null;
  const ramifiedIntegralUniformizer = route === "ramified-integral-basis" ? ramifiedDyadicUniformizer(facts) : null;
  const integralBasis = route === "integral-basis" ? quadraticIntegralBasisPolynomial(BigInt(facts.fieldDiscriminant)) : null;
  const integralRelation = integralBasis ? (() => {
    const [offset, multiplier] = originalGeneratorInIntegralBasis(facts, integralBasis[0]);
    return { offset: String(offset), multiplier: String(multiplier) };
  })() : null;
  const splitIntegralGenerator = expected === "split" ? integralRelation : null;
  const inertIntegralGenerator: SageInertIntegralGenerator | null = expected === "inert" && integralRelation && integralBasis
    ? { ...integralRelation, polynomial: [String(integralBasis[1]), "-1", "1"] } : null;
  if (hasInertGenerator !== !!inertGenerator || (inertGenerator && !same(value.inertGenerator, inertGenerator)))
    throw new TypeError("Inert generator relation does not match the pinned quadratic field.");
  if (hasInertIntegralGenerator !== !!inertIntegralGenerator ||
      (inertIntegralGenerator && !same(value.inertIntegralGenerator, inertIntegralGenerator)))
    throw new TypeError("Inert integral generator relation or polynomial does not match the pinned quadratic field.");
  if (hasSplitGenerator !== !!splitGenerator || (splitGenerator && !same(value.splitGenerator, splitGenerator)))
    throw new TypeError("Split generator relation does not match the pinned quadratic field.");
  if (hasSplitIntegralGenerator !== !!splitIntegralGenerator ||
      (splitIntegralGenerator && !same(value.splitIntegralGenerator, splitIntegralGenerator)))
    throw new TypeError("Split integral generator relation does not match the pinned quadratic field.");
  if (hasRamifiedGenerator !== !!ramifiedGenerator ||
      (ramifiedGenerator && !same(value.ramifiedGenerator, ramifiedGenerator)))
    throw new TypeError("Ramified generator relation does not match the pinned quadratic field.");
  if (hasRamifiedIntegralUniformizer !== !!ramifiedIntegralUniformizer ||
      (ramifiedIntegralUniformizer && !same(value.ramifiedIntegralUniformizer, ramifiedIntegralUniformizer)))
    throw new TypeError("Ramified integral uniformizer polynomial or generator relation does not match the pinned quadratic field.");
  const prime = BigInt(p);
  const modulus = prime ** BigInt(n);
  if (ramifiedGenerator) {
    const radicand = BigInt(ramifiedGenerator.radicand);
    if (radicand % prime !== 0n || radicand % (prime * prime) === 0n)
      throw new TypeError("The squarefree uniformizer requires an Eisenstein polynomial.");
  }
  const reducedGenerator = inertGenerator ?? ramifiedGenerator;
  let originalResidue = ramifiedIntegralUniformizer
    ? String(modulo(BigInt(ramifiedIntegralUniformizer.offset), prime)) : null;
  if (reducedGenerator) {
    const inverseDenominator = reducedGenerator.denominator === 2 ? (prime + 1n) / 2n : 1n;
    originalResidue = String(modulo(BigInt(reducedGenerator.offset) * inverseDenominator, prime));
  }
  if (inertIntegralGenerator) {
    // At an inert 2 the constant term is odd, so ω² − ω + c reduces to the irreducible ω² + ω + 1.
    const constant = modulo(BigInt(inertIntegralGenerator.offset), 2n);
    const coefficient = modulo(BigInt(inertIntegralGenerator.multiplier), 2n);
    originalResidue = coefficient === 0n ? String(constant) : constant === 0n ? "ω̄" : "1 + ω̄";
  }
  if (hasShift) {
    const shift = value.generatorShift;
    if (expected !== "ramified" || ramifiedGenerator || ramifiedIntegralUniformizer || typeof shift !== "number" ||
        !Number.isSafeInteger(shift) || shift <= 0 || shift >= p)
      throw new TypeError("Invalid ramified generator shift.");
    const [constant, linear] = translateSageLocalExtensionPolynomial(definition.definingPolynomial, shift).map(BigInt);
    if (linear % prime !== 0n || constant % prime !== 0n || constant % (prime * prime) === 0n)
      throw new TypeError("Ramified generator shift does not give an Eisenstein polynomial for the pinned field.");
  }
  const roots: number[] = [], ideals = new Set<string>();
  for (const [index, branch] of value.branches.entries()) {
    if (!object(branch) || !exact(branch, ["ideal", "idealNorm", "ramificationIndex", "residueDegree",
      "localDegree", "residueOrder", "generatorResidue", "model", "localField", "uniformizer",
      "uniformizerValuation", "basePrimeValuation", "rootResidue", "rootPrecision",
      ...(splitGenerator ? ["squarefreeRootResidue"] : []), ...(splitIntegralGenerator ? ["integralRootResidue"] : [])]) ||
      typeof branch.ideal !== "string" || !branch.ideal || branch.ideal.length > 512 ||
      typeof branch.localField !== "string" || !branch.localField || branch.localField.length > 512 ||
      typeof branch.uniformizer !== "string" || !branch.uniformizer || branch.uniformizer.length > 512 ||
      typeof branch.generatorResidue !== "string" || !branch.generatorResidue || branch.generatorResidue.length > 120)
      throw new TypeError("Invalid local prime-ideal branch.");
    if (ideals.has(branch.ideal)) throw new TypeError("Duplicate local prime ideal.");
    ideals.add(branch.ideal);
    if (hasShift && branch.generatorResidue !== String(value.generatorShift))
      throw new TypeError("Ramified generator shift does not match the prime-ideal residue.");
    if (originalResidue !== null && branch.generatorResidue !== originalResidue)
      throw new TypeError(`${ramifiedGenerator || ramifiedIntegralUniformizer ? "Ramified" : "Inert"} generator relation does not match the prime-ideal residue.`);
    const [e, f] = degrees[index];
    if (branch.ramificationIndex !== e || branch.residueDegree !== f || branch.localDegree !== e * f ||
        branch.residueOrder !== p ** f || branch.idealNorm !== String(p ** f) ||
        branch.uniformizerValuation !== 1 || branch.basePrimeValuation !== e ||
        branch.model !== (expected === "split" ? "base" : "quadratic-extension"))
      throw new TypeError("Local ramification, residue degree or uniformizer data disagree with the field.");
    if (expected === "split") {
      if (!decimal(branch.rootResidue) || !decimal(branch.generatorResidue) || branch.rootPrecision !== n)
        throw new TypeError("Split local root has invalid precision or residue.");
      const root = BigInt(branch.rootResidue);
      const residue = root % prime;
      const [c, b] = definition.definingPolynomial;
      if (root >= modulus || residue !== BigInt(branch.generatorResidue) ||
          (root * root + BigInt(b) * root + BigInt(c)) % modulus !== 0n)
        throw new TypeError("Split local root does not satisfy the pinned polynomial modulo p^N.");
      if (splitIntegralGenerator && integralBasis) {
        if (!decimal(branch.integralRootResidue)) throw new TypeError("Split integral root requires a canonical residue.");
        const omega = BigInt(branch.integralRootResidue);
        const [trace, constant] = integralBasis;
        const image = BigInt(splitIntegralGenerator.multiplier) * omega + BigInt(splitIntegralGenerator.offset);
        if (omega >= modulus || modulo(omega * omega - trace * omega + constant, modulus) !== 0n ||
            modulo(image, modulus) !== root)
          throw new TypeError("Split integral root does not match the pinned generator relation at the requested precision.");
        roots.push(Number(omega % prime));
      } else if (splitGenerator) {
        if (!decimal(branch.squarefreeRootResidue)) throw new TypeError("Split squarefree root requires a canonical residue.");
        const theta = BigInt(branch.squarefreeRootResidue);
        const inverseDenominator = splitGenerator.denominator === 2 ? (modulus + 1n) / 2n : 1n;
        const image = (BigInt(splitGenerator.multiplier) * theta + BigInt(splitGenerator.offset)) * inverseDenominator;
        if (theta >= modulus || modulo(theta * theta - BigInt(splitGenerator.radicand), modulus) !== 0n ||
            modulo(image, modulus) !== root)
          throw new TypeError("Split squarefree root does not match the pinned generator relation at the requested precision.");
        roots.push(Number(theta % prime));
      } else roots.push(Number(residue));
    } else if (branch.rootResidue !== null || branch.rootPrecision !== null)
      throw new TypeError("Nonsplit local model cannot report a Qp root.");
  }
  if (expected === "split" && roots[0] >= roots[1])
    throw new TypeError("Split local roots must be distinct and ordered by residue.");
  return JSON.parse(canonicalJsonStringify(value)) as SageLocalExtensionResult;
};

/** Recheck the study and recover its integral basis from the exact pinned field. */
export function readSageInertLocalBasis(study: SageLocalExtensionResult, input: SageLocalExtensionInput) {
  const { splitting, prime, precision } = parseSageLocalExtensionResult(study, input);
  if (splitting !== "inert") throw new TypeError("Field element evaluation requires a saved inert local model.");
  const { facts } = targetDefinition(input.field);
  const [trace] = quadraticIntegralBasisPolynomial(BigInt(facts.fieldDiscriminant));
  return { prime, precision, originalGenerator: originalGeneratorInIntegralBasis(facts, trace) };
}
