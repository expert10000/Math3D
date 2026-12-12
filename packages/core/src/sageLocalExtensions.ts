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
}>;
/** The original generator is (multiplier · θ + offset) / denominator with θ² = radicand. */
export type SageSquarefreeLocalGenerator = Readonly<{
  radicand: string; multiplier: string; offset: string; denominator: 1 | 2;
}>;
export type SageLocalExtensionResult = Readonly<{ format: typeof SAGE_LOCAL_EXTENSION_RESULT_FORMAT;
  schemaVersion: 1; target: AlgebraObjectRef; targetHash: StructuralHash;
  prime: number; precision: number; fieldDiscriminant: string;
  polynomial: readonly [string, string, "1"];
  splitting: "split" | "inert" | "ramified"; branches: readonly SageLocalExtensionBranch[];
  /** For a shifted ramified model, the local uniformizer is the original generator minus this residue. */
  generatorShift?: number;
  inertGenerator?: SageSquarefreeLocalGenerator;
  splitGenerator?: SageSquarefreeLocalGenerator;
  /** For a ramified index prime, θ itself is the local uniformizer. */
  ramifiedGenerator?: SageSquarefreeLocalGenerator;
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
  return { fieldDiscriminant: facts.fieldDiscriminant, rows: Array.from(primes, (prime) => {
    const splitting = quadraticPrimeSplitting(facts.fieldDiscriminant, prime);
    const route = localModelRoute(facts, prime);
    return { prime, splitting, branchDegrees: branchDegrees[splitting],
      localModelAvailable: route !== "unsupported", ...(route === "squarefree" ? { usesSquarefreeGenerator: true } : {}) };
  }) };
};

export const parseSageLocalExtensionInput = (value: unknown): SageLocalExtensionInput => {
  if (!object(value) || !exact(value, ["format", "schemaVersion", "field", "prime", "precision"]) ||
      value.format !== SAGE_LOCAL_EXTENSION_FORMAT || value.schemaVersion !== 1 ||
      !primes.has(value.prime as number) || !Number.isSafeInteger(value.precision) ||
      (value.precision as number) < 2 || (value.precision as number) > 16)
    throw new TypeError("Local extension requires an odd prime at most 31 and precision 2–16.");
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
  const needsSquarefree = localModelRoute(facts, p) === "squarefree";
  const hasShift = object(value) && Object.hasOwn(value, "generatorShift");
  const hasInertGenerator = object(value) && Object.hasOwn(value, "inertGenerator");
  const hasSplitGenerator = object(value) && Object.hasOwn(value, "splitGenerator");
  const hasRamifiedGenerator = object(value) && Object.hasOwn(value, "ramifiedGenerator");
  if (!object(value) || !exact(value, ["format", "schemaVersion", "target", "targetHash", "prime",
    "precision", "fieldDiscriminant", "polynomial", "splitting", "branches", "degreeCheck",
    ...(hasShift ? ["generatorShift"] : []), ...(hasInertGenerator ? ["inertGenerator"] : []),
    ...(hasSplitGenerator ? ["splitGenerator"] : []), ...(hasRamifiedGenerator ? ["ramifiedGenerator"] : [])]) ||
    value.format !== SAGE_LOCAL_EXTENSION_RESULT_FORMAT || value.schemaVersion !== 1 ||
    !same(value.target, input.field.target) || value.targetHash !== target.contentHash ||
    value.prime !== p || value.precision !== n || value.fieldDiscriminant !== facts.fieldDiscriminant ||
    !same(value.polynomial, definition.definingPolynomial) || value.splitting !== expected ||
    value.degreeCheck !== 2 || !Array.isArray(value.branches) ||
    value.branches.length !== degrees.length)
    throw new TypeError("Local-extension result does not match the pinned quadratic field.");
  const squarefree = needsSquarefree ? squarefreeLocalGenerator(facts) : null;
  const inertGenerator = expected === "inert" ? squarefree : null;
  const splitGenerator = expected === "split" ? squarefree : null;
  const ramifiedGenerator = expected === "ramified" ? squarefree : null;
  if (hasInertGenerator !== !!inertGenerator || (inertGenerator && !same(value.inertGenerator, inertGenerator)))
    throw new TypeError("Inert generator relation does not match the pinned quadratic field.");
  if (hasSplitGenerator !== !!splitGenerator || (splitGenerator && !same(value.splitGenerator, splitGenerator)))
    throw new TypeError("Split generator relation does not match the pinned quadratic field.");
  if (hasRamifiedGenerator !== !!ramifiedGenerator ||
      (ramifiedGenerator && !same(value.ramifiedGenerator, ramifiedGenerator)))
    throw new TypeError("Ramified generator relation does not match the pinned quadratic field.");
  const prime = BigInt(p);
  const modulus = prime ** BigInt(n);
  if (ramifiedGenerator) {
    const radicand = BigInt(ramifiedGenerator.radicand);
    if (radicand % prime !== 0n || radicand % (prime * prime) === 0n)
      throw new TypeError("The squarefree uniformizer requires an Eisenstein polynomial.");
  }
  const reducedGenerator = inertGenerator ?? ramifiedGenerator;
  let originalResidue: string | null = null;
  if (reducedGenerator) {
    const inverseDenominator = reducedGenerator.denominator === 2 ? (prime + 1n) / 2n : 1n;
    originalResidue = String(modulo(BigInt(reducedGenerator.offset) * inverseDenominator, prime));
  }
  if (hasShift) {
    const shift = value.generatorShift;
    if (expected !== "ramified" || ramifiedGenerator || typeof shift !== "number" ||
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
      ...(splitGenerator ? ["squarefreeRootResidue"] : [])]) ||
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
      throw new TypeError(`${ramifiedGenerator ? "Ramified" : "Inert"} generator relation does not match the prime-ideal residue.`);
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
      if (splitGenerator) {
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
