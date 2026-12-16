/** Versioned, bounded p-adic studies pinned to an exact ZZ or QQ Project parent. */
import { canonicalJsonStringify, isStableDocumentId, isStructuralHash,
  type StableDocumentId, type StructuralHash } from "./documentIdentity";
import type { AlgebraObjectRef } from "./algebraObjects";
import type { Math3DProject } from "./math3dProject";
import type { ProjectAlgebraObjectEntry } from "./projectAlgebraRegistry";

export const SAGE_PADIC_FORMAT = "math3d.sage-padic-workspace" as const;
export const SAGE_PADIC_RESULT_FORMAT = "math3d.sage-padic-workspace-result" as const;
export const MAX_SAGE_PADIC_PRECISION = 16;
export const MAX_SAGE_HENSEL_RESIDUES = 64;
export type PadicRational = Readonly<{ numerator: string; denominator: string }>;
type HenselInput = Readonly<{ coefficients: readonly string[]; seed: number }>;
export type SagePadicInput = Readonly<{ format: typeof SAGE_PADIC_FORMAT; schemaVersion: 1;
  projectId: StableDocumentId; target: AlgebraObjectRef; targetHash: StructuralHash;
  domain: "Zp" | "Qp"; prime: number; precision: number;
  a: PadicRational; b: PadicRational;
  hensel: HenselInput | null }>;
export type SagePadicEntry = Readonly<{ source: PadicRational; text: string;
  zeroStatus: "known-nonzero" | "undetermined" | "exact-zero";
  valuation: number | null; absolutePrecision: number | null; relativePrecision: number;
  digits: readonly number[]; precisionLost: boolean }>;
export type SagePadicSimpleRoot = Readonly<HenselInput & { rootResidue: string; modulus: string;
  absolutePrecision: number; relativePrecision: number; zeroStatus: "known-nonzero" | "undetermined"; text: string }>;
export type SagePadicSingularRoots = Readonly<HenselInput & { kind: "singular"; checkedPrecision: number;
  modulus: string; rootResidues: readonly string[] }>;
export type SagePadicResult = Readonly<{ format: typeof SAGE_PADIC_RESULT_FORMAT; schemaVersion: 1;
  target: AlgebraObjectRef; targetHash: StructuralHash; domain: "Zp" | "Qp";
  prime: number; precision: number;
  entries: Readonly<{ a: SagePadicEntry; b: SagePadicEntry; sum: SagePadicEntry; product: SagePadicEntry }>;
  hensel: SagePadicSimpleRoot | SagePadicSingularRoots | null }>;

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).sort().join("|") === [...keys].sort().join("|");
const same = (a: unknown, b: unknown) => canonicalJsonStringify(a) === canonicalJsonStringify(b);
const signed = (value: unknown, digits: number): value is string => typeof value === "string" &&
  new RegExp(`^(?:0|-?[1-9][0-9]{0,${digits - 1}})$`).test(value);
const positive = (value: unknown, digits: number): value is string => typeof value === "string" &&
  new RegExp(`^[1-9][0-9]{0,${digits - 1}}$`).test(value);
const abs = (value: bigint) => value < 0n ? -value : value;
const gcd = (a: bigint, b: bigint): bigint => { let x = abs(a), y = abs(b);
  while (y) [x, y] = [y, x % y]; return x; };
const fraction = (n: bigint, d: bigint): PadicRational => {
  if (d <= 0n) throw new TypeError("p-adic denominator must be positive.");
  const divisor = gcd(n, d);
  return { numerator: String(n / divisor), denominator: String(d / divisor) };
};
const rational = (value: unknown, digits: number, integral = false): PadicRational => {
  if (!object(value) || !exact(value, ["numerator", "denominator"]) ||
      !signed(value.numerator, digits) || !positive(value.denominator, digits))
    throw new TypeError("p-adic operands require bounded canonical rational pairs.");
  const checked = fraction(BigInt(value.numerator), BigInt(value.denominator));
  if (!same(value, checked) || (integral && checked.denominator !== "1"))
    throw new TypeError("p-adic operands must be reduced and integral for Zp.");
  return checked;
};
const primes = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31]);
const evaluatePolynomial = (coefficients: readonly bigint[], x: bigint) =>
  coefficients.reduceRight((value, coefficient) => value * x + coefficient, 0n);
const derivativeCoefficients = (coefficients: readonly bigint[]) =>
  coefficients.slice(1).map((coefficient, index) => coefficient * BigInt(index + 1));
const isHenselPolynomial = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length >= 2 && value.length <= 5 &&
  [...value].every((item) => signed(item, 6)) && value.at(-1) !== "0";
const isPadicPrecision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 2 && value <= MAX_SAGE_PADIC_PRECISION;
const polynomial = (value: unknown, p: number) => {
  if (value === null) return null;
  if (!object(value) || !exact(value, ["coefficients", "seed"]) ||
      !isHenselPolynomial(value.coefficients) ||
      !Number.isSafeInteger(value.seed) || (value.seed as number) < 0 || (value.seed as number) >= p)
    throw new TypeError("Hensel input requires a bounded polynomial and residue seed.");
  const coefficients = value.coefficients.map((item: string) => BigInt(item));
  const seed = BigInt(value.seed as number), prime = BigInt(p);
  if (evaluatePolynomial(coefficients, seed) % prime !== 0n)
    throw new TypeError("Hensel seed must be a root modulo p.");
  return { coefficients: [...value.coefficients] as string[], seed: value.seed as number };
};

export const parsePadicRationalText = (value: string): PadicRational => {
  const parts = value.trim().split("/").map((item) => item.trim());
  if (parts.length > 2) throw new TypeError("Enter an integer or reduced rational a/b.");
  return rational({ numerator: parts[0], denominator: parts[1] ?? "1" }, 15);
};

export const parseSagePadicInput = (value: unknown): SagePadicInput => {
  if (!object(value) || !exact(value, ["format", "schemaVersion", "projectId", "target", "targetHash",
    "domain", "prime", "precision", "a", "b", "hensel"]) || value.format !== SAGE_PADIC_FORMAT ||
    value.schemaVersion !== 1 || !isStableDocumentId(value.projectId) ||
    !object(value.target) || !exact(value.target, ["objectId", "revision"]) ||
    !isStableDocumentId(value.target.objectId) || !Number.isSafeInteger(value.target.revision) ||
    (value.target.revision as number) < 1 || !isStructuralHash(value.targetHash) ||
    (value.domain !== "Zp" && value.domain !== "Qp") || !primes.has(value.prime as number) ||
      !isPadicPrecision(value.precision))
    throw new TypeError(`Invalid versioned pinned p-adic workspace input (p ≤ 31, precision 2–${MAX_SAGE_PADIC_PRECISION}).`);
  const domain = value.domain as "Zp" | "Qp", prime = value.prime as number;
  const a = rational(value.a, 15, domain === "Zp"), b = rational(value.b, 15, domain === "Zp");
  const hensel = polynomial(value.hensel, prime);
  return { format: SAGE_PADIC_FORMAT, schemaVersion: 1, projectId: value.projectId as StableDocumentId,
    target: value.target as AlgebraObjectRef, targetHash: value.targetHash as StructuralHash,
    domain, prime, precision: value.precision as number, a, b, hensel };
};

export const validateSagePadicSnapshot = (value: unknown, projectId: StableDocumentId,
  objects: readonly ProjectAlgebraObjectEntry[]): SagePadicInput => {
  const input = parseSagePadicInput(value);
  const record = objects.find((item) => item.id === input.target.objectId)?.revisions[input.target.revision - 1];
  if (input.projectId !== projectId || record?.contentHash !== input.targetHash ||
      record.kind !== (input.domain === "Zp" ? "integer-ring" : "rational-field"))
    throw new TypeError("p-adic request differs from its pinned ZZ or QQ Project parent.");
  return input;
};

export const buildSagePadicInput = (project: Math3DProject, target: AlgebraObjectRef,
  args: Pick<SagePadicInput, "prime" | "precision" | "a" | "b" | "hensel">): SagePadicInput => {
  const record = project.algebraObjects?.find((item) => item.id === target.objectId)?.revisions[target.revision - 1];
  if (!record || (record.kind !== "integer-ring" && record.kind !== "rational-field"))
    throw new TypeError("Select a saved ZZ or QQ parent for p-adic exploration.");
  return validateSagePadicSnapshot({ format: SAGE_PADIC_FORMAT, schemaVersion: 1,
    projectId: project.identity.id, target, targetHash: record.contentHash,
    domain: record.kind === "integer-ring" ? "Zp" : "Qp", ...args },
  project.identity.id, project.algebraObjects ?? []);
};

const add = (a: PadicRational, b: PadicRational) => fraction(BigInt(a.numerator) * BigInt(b.denominator) +
  BigInt(b.numerator) * BigInt(a.denominator), BigInt(a.denominator) * BigInt(b.denominator));
const multiply = (a: PadicRational, b: PadicRational) => fraction(BigInt(a.numerator) * BigInt(b.numerator),
  BigInt(a.denominator) * BigInt(b.denominator));
const valuation = (value: bigint, prime: bigint) => { let item = abs(value), count = 0;
  while (item && item % prime === 0n) { item /= prime; count += 1; } return count; };
const modulo = (value: bigint, modulus: bigint) => (value % modulus + modulus) % modulus;
const inverse = (value: bigint, modulus: bigint) => { let a = modulo(value, modulus), b = modulus;
  let x = 1n, y = 0n;
  while (b) { const quotient = a / b; [a, b] = [b, a % b]; [x, y] = [y, x - quotient * y]; }
  if (a !== 1n) throw new TypeError("p-adic unit denominator is not invertible.");
  return modulo(x, modulus);
};
export { fraction as reducedPadicRational, valuation as padicIntegerValuation, inverse as padicUnitInverse };

/** Keep only complete levels. An empty level proves all finer candidate sets are empty. */
function liftHenselResidues(seed: number, coefficients: readonly bigint[], p: bigint, precision: number) {
  let residues = [BigInt(seed)], modulus = p, checkedPrecision = 1;
  while (checkedPrecision < precision && residues.length) {
    const nextModulus = modulus * p;
    const next: bigint[] = [];
    for (let digit = 0n; digit < p; digit += 1n) {
      for (const residue of residues) {
        const child = residue + digit * modulus;
        if (evaluatePolynomial(coefficients, child) % nextModulus !== 0n) continue;
        if (next.length === MAX_SAGE_HENSEL_RESIDUES)
          return { checkedPrecision, modulus, residues, capped: true };
        next.push(child);
      }
    }
    residues = next;
    modulus = nextModulus;
    checkedPrecision += 1;
  }
  return { checkedPrecision, modulus, residues, capped: false };
}

function singularHenselRoots(input: HenselInput, coefficients: readonly bigint[], p: bigint,
  precision: number): SagePadicSingularRoots {
  const { checkedPrecision, modulus, residues } = liftHenselResidues(input.seed, coefficients, p, precision);
  // Saved studies report an empty set at the requested cutoff once any complete level is empty.
  return { ...input, kind: "singular", checkedPrecision: residues.length ? checkedPrecision : precision,
    modulus: String(residues.length ? modulus : p ** BigInt(precision)), rootResidues: residues.map(String) };
}

export type HenselSeedScanRow = Readonly<{
  seed: number;
  kind: "simple" | "singular" | "capped" | "no-lift";
  checkedPrecision: number;
  modulus: string;
  rootResidues: readonly string[];
}>;

/** Enumerate all seeds and their bounded complete lifts without starting a Sage study. */
export function scanHenselSeeds(coefficients: readonly string[], prime: number, precision: number):
  readonly HenselSeedScanRow[] {
  if (!primes.has(prime) || !isPadicPrecision(precision))
    throw new TypeError(`Use a prime from 2 to 31 and precision from 2 to ${MAX_SAGE_PADIC_PRECISION}.`);
  if (!isHenselPolynomial(coefficients))
    throw new TypeError("Enter 2–5 integer coefficients with up to 6 digits each and a nonzero leading coefficient.");

  const p = BigInt(prime);
  const terms = coefficients.map(BigInt);
  const derivative = derivativeCoefficients(terms);
  const rows: HenselSeedScanRow[] = [];
  for (let seed = 0; seed < prime; seed += 1) {
    const residue = BigInt(seed);
    if (evaluatePolynomial(terms, residue) % p !== 0n) continue;
    const lift = liftHenselResidues(seed, terms, p, precision);
    const simple = evaluatePolynomial(derivative, residue) % p !== 0n;
    const kind = simple ? "simple" : lift.capped ? "capped" : lift.residues.length ? "singular" : "no-lift";
    rows.push({ seed, kind, checkedPrecision: lift.checkedPrecision, modulus: String(lift.modulus),
      rootResidues: lift.residues.map(String) });
  }
  return rows;
}

/** Compare complete levels from the same seed and polynomial. A continuation is
 * certified only when all descendants identify one root that agrees at the earlier cutoff. */
export function compareSingularHenselRoots(earlier: SagePadicSingularRoots, later: SagePadicSingularRoots, prime: number) {
  const p = BigInt(prime), earlierModulus = BigInt(earlier.modulus);
  const derivative = derivativeCoefficients(later.coefficients.map(BigInt));
  const evidenceFor = (r: bigint) => {
    const derivativeValue = evaluatePolynomial(derivative, r);
    if (derivativeValue === 0n) return { reason: "zero-derivative" as const };
    const derivativeOrder = valuation(derivativeValue, p);
    const requiredPrecision = 2 * derivativeOrder + 1;
    if (later.checkedPrecision < requiredPrecision)
      return { reason: "low-precision" as const, derivativeOrder, requiredPrecision };
    const agreementPrecision = later.checkedPrecision - derivativeOrder;
    if (agreementPrecision < earlier.checkedPrecision)
      return { reason: "short-agreement" as const, agreementPrecision };
    // f(r) ≡ 0 mod p^N and N > 2v(f′(r)). The uniqueness class and the
    // guaranteed agreement with r can have different cutoffs.
    const classPrecision = derivativeOrder + 1;
    return { derivativeOrder, classPrecision, classResidue: String(r % (p ** BigInt(classPrecision))),
      agreementPrecision, agreementResidue: String(r % (p ** BigInt(agreementPrecision))) };
  };
  type CandidateEvidence = ReturnType<typeof evidenceFor>;
  type CertifiedGroup = Exclude<CandidateEvidence, { reason: string }> & { residues: string[] };
  type UnresolvedCandidate = Extract<CandidateEvidence, { reason: string }> & { residue: string };

  const candidates = later.rootResidues.map((residue) => {
    const r = BigInt(residue);
    return { residue, earlierResidue: String(r % earlierModulus), evidence: evidenceFor(r) };
  });
  return earlier.rootResidues.map((residue) => {
    const matches = candidates.filter((candidate) => candidate.earlierResidue === residue);
    const groups = new Map<string, CertifiedGroup>();
    const unresolved: UnresolvedCandidate[] = [];
    for (const match of matches) {
      const { evidence } = match;
      if (evidence.reason) {
        unresolved.push({ ...evidence, residue: match.residue });
        continue;
      }
      const key = `${evidence.classPrecision}:${evidence.classResidue}`;
      const group = groups.get(key);
      if (group) group.residues.push(match.residue);
      else groups.set(key, { ...evidence, residues: [match.residue] });
    }
    const status = !matches.length ? "none" as const
      : groups.size === 1 && !unresolved.length ? "certified" as const : "ambiguous" as const;
    return { residue, status, matches: matches.map((match) => match.residue), groups: [...groups.values()], unresolved };
  });
}

function validateHenselResult(lifted: unknown, input: HenselInput | null, p: bigint, n: number) {
  if (input === null) {
    if (lifted !== null) throw new TypeError("Unexpected Hensel result.");
    return;
  }
  const coefficients = input.coefficients.map(BigInt);
  if (evaluatePolynomial(derivativeCoefficients(coefficients), BigInt(input.seed)) % p === 0n) {
    const expected = singularHenselRoots(input, coefficients, p, n);
    if (!object(lifted) || !exact(lifted, Object.keys(expected)) || !Array.isArray(lifted.rootResidues) ||
        lifted.rootResidues.length !== expected.rootResidues.length ||
        !lifted.rootResidues.every((residue, index) => residue === expected.rootResidues[index]) ||
        !same(lifted.coefficients, expected.coefficients) || lifted.seed !== expected.seed ||
        lifted.kind !== expected.kind || lifted.checkedPrecision !== expected.checkedPrecision || lifted.modulus !== expected.modulus)
      throw new TypeError("Singular Hensel candidate residues disagree with the checked complete levels.");
    return;
  }
  const modulus = p ** BigInt(n);
  if (!object(lifted) || !exact(lifted, ["coefficients", "seed", "rootResidue", "modulus",
    "absolutePrecision", "relativePrecision", "zeroStatus", "text"]) ||
    !same(lifted.coefficients, input.coefficients) || lifted.seed !== input.seed ||
    lifted.modulus !== String(modulus) || !positive(lifted.rootResidue, 32) && lifted.rootResidue !== "0" ||
    lifted.absolutePrecision !== n || !Number.isSafeInteger(lifted.relativePrecision) ||
    (lifted.relativePrecision as number) < 0 || (lifted.relativePrecision as number) > n ||
    typeof lifted.text !== "string" || !lifted.text || lifted.text.length > 512)
    throw new TypeError("Invalid precision-explicit Hensel result.");
  const root = BigInt(lifted.rootResidue as string);
  const rootValuation = root === 0n ? n : valuation(root, p);
  if (root < 0n || root >= modulus || modulo(root, p) !== BigInt(input.seed) ||
      modulo(evaluatePolynomial(coefficients, root), modulus) !== 0n ||
      lifted.relativePrecision !== (root === 0n ? 0 : n - rootValuation) ||
      lifted.zeroStatus !== (root === 0n ? "undetermined" : "known-nonzero"))
    throw new TypeError("Hensel root or precision labels do not satisfy the exact lifting conditions.");
}

/** Recomputes exact rational sources, unit digits and Hensel congruence on Project import. */
export const parseSagePadicResult = (value: unknown, rawInput: SagePadicInput): SagePadicResult => {
  const input = parseSagePadicInput(rawInput), p = BigInt(input.prime), n = input.precision;
  if (!object(value) || !exact(value, ["format", "schemaVersion", "target", "targetHash", "domain",
    "prime", "precision", "entries", "hensel"]) || value.format !== SAGE_PADIC_RESULT_FORMAT ||
    value.schemaVersion !== 1 || !same(value.target, input.target) || value.targetHash !== input.targetHash ||
    value.domain !== input.domain || value.prime !== input.prime || value.precision !== n ||
    !object(value.entries) || !exact(value.entries, ["a", "b", "sum", "product"]))
    throw new TypeError("p-adic result does not match its pinned request.");
  const expected = { a: input.a, b: input.b, sum: add(input.a, input.b), product: multiply(input.a, input.b) };
  const sourceValuation = (source: PadicRational) => source.numerator === "0" ? Infinity
    : valuation(BigInt(source.numerator), p) - valuation(BigInt(source.denominator), p);
  const va = sourceValuation(input.a), vb = sourceValuation(input.b);
  // Zp/Qp use capped relative precision. Addition keeps the smaller absolute
  // cutoff; multiplication adds valuations and keeps N relative digits.
  // Only an exact zero operand (or the sum of two exact zeros) gives exact zero.
  const cutoffs = { a: va + n, b: vb + n, sum: Math.min(va, vb) + n,
    product: va + vb + n };
  for (const key of ["a", "b", "sum", "product"] as const) {
    const entry = value.entries[key], source = expected[key];
    if (!object(entry) || !exact(entry, ["source", "text", "zeroStatus", "valuation", "absolutePrecision",
      "relativePrecision", "digits", "precisionLost"]) || !same(entry.source, source) ||
      typeof entry.text !== "string" || !entry.text || entry.text.length > 512 ||
      !Number.isSafeInteger(entry.relativePrecision) || (entry.relativePrecision as number) < 0 ||
      (entry.relativePrecision as number) > n || !Array.isArray(entry.digits) ||
      !entry.digits.every((digit) => Number.isSafeInteger(digit) && digit >= 0 && digit < input.prime) ||
      typeof entry.precisionLost !== "boolean")
      throw new TypeError(`Invalid exact p-adic ${key} result.`);
    const numerator = BigInt(source.numerator), denominator = BigInt(source.denominator);
    const exactValuation = numerator === 0n ? null : valuation(numerator, p) - valuation(denominator, p);
    const relative = entry.relativePrecision as number, digits = entry.digits as number[];
    const cutoff = cutoffs[key], sourceOrder = sourceValuation(source);
    const status = cutoff === Infinity ? "exact-zero" : sourceOrder >= cutoff ? "undetermined" : "known-nonzero";
    const expectedRelative = status === "known-nonzero" ? cutoff - sourceOrder : 0;
    if (entry.zeroStatus !== status || entry.absolutePrecision !== (cutoff === Infinity ? null : cutoff) ||
        relative !== expectedRelative || entry.precisionLost !== (status === "undetermined" ||
          status === "known-nonzero" && expectedRelative < n))
      throw new TypeError(`p-adic ${key} precision labels disagree with operand precision propagation.`);
    if (entry.zeroStatus === "known-nonzero") {
      if (exactValuation === null || entry.valuation !== exactValuation || relative < 1 ||
          entry.absolutePrecision !== exactValuation + relative || digits.length !== relative || digits[0] === 0 ||
          entry.precisionLost !== (relative < n)) throw new TypeError(`Invalid p-adic ${key} precision labels.`);
      const numeratorUnit = numerator / p ** BigInt(valuation(numerator, p));
      const denominatorUnit = denominator / p ** BigInt(valuation(denominator, p));
      const modulus = p ** BigInt(relative);
      let residue = modulo(numeratorUnit * inverse(denominatorUnit, modulus), modulus);
      const expectedDigits = Array.from({ length: relative }, () => { const digit = Number(residue % p);
        residue /= p; return digit; });
      if (!same(digits, expectedDigits)) throw new TypeError(`p-adic ${key} unit digits disagree with exact arithmetic.`);
    } else if (entry.zeroStatus === "undetermined") {
      const absolute = entry.absolutePrecision;
      if (!Number.isSafeInteger(absolute) || (absolute as number) < -64 || (absolute as number) > 128 ||
          relative !== 0 || digits.length !== 0 || entry.valuation !== null || entry.precisionLost !== true ||
          (exactValuation !== null && exactValuation < (absolute as number)))
        throw new TypeError(`p-adic ${key} incorrectly claims zero at its finite precision.`);
    } else if (entry.zeroStatus === "exact-zero") {
      if (numerator !== 0n || entry.absolutePrecision !== null || entry.valuation !== null ||
          relative !== 0 || digits.length !== 0 || entry.precisionLost !== false)
        throw new TypeError(`p-adic ${key} exact-zero label is unsupported.`);
    } else throw new TypeError(`Unknown p-adic ${key} zero status.`);
  }
  validateHenselResult(value.hensel, input.hensel, p, n);
  return JSON.parse(canonicalJsonStringify(value)) as SagePadicResult;
};

/** Authoritative expansion from validated coefficients; worker text is diagnostic only. */
export const formatSagePadicEntry = (entry: Pick<SagePadicEntry,
  "zeroStatus" | "valuation" | "absolutePrecision" | "digits">, prime: number): string => {
  if (entry.zeroStatus === "exact-zero") return "0";
  const terms = entry.digits.flatMap((digit, index) => {
    if (digit === 0) return [];
    const power = entry.valuation! + index;
    const monomial = power === 1 ? String(prime) : `${prime}^${power}`;
    return [power === 0 ? String(digit) : digit === 1 ? monomial : `${digit}*${monomial}`];
  });
  return [...terms, `O(${prime}^${entry.absolutePrecision})`].join(" + ");
};

export const sagePadicHenselEntry = (root: SagePadicSimpleRoot, prime: number) => {
  const { zeroStatus, absolutePrecision, relativePrecision } = root;
  const valuation = zeroStatus === "known-nonzero" ? absolutePrecision - relativePrecision : null;
  let residue = BigInt(root.rootResidue);
  const p = BigInt(prime);
  if (valuation !== null) residue /= p ** BigInt(valuation);
  const digits = Array.from({ length: relativePrecision }, () => {
    const digit = Number(residue % p); residue /= p; return digit;
  });
  return { zeroStatus, valuation, absolutePrecision, relativePrecision, digits };
};

/** Hensel residues have a checked absolute cutoff, including a finite zero residue. */
export const formatSagePadicHensel = (root: SagePadicSimpleRoot, prime: number): string =>
  formatSagePadicEntry(sagePadicHenselEntry(root, prime), prime);
