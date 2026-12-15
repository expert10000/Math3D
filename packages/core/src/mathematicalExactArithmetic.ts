import { canonicalJsonStringify } from "./documentIdentity";
import { MATHEMATICAL_AST_LIMITS, validateMathematicalAst, type MathematicalLiteral } from "./mathematicalAst";
import { absoluteBigInt, euclideanBigIntGcd } from "./mathematicalIntegerPrimitives";

/** Exact arithmetic on existing AST literals; no new persisted format or backend capability. */
export const MATHEMATICAL_EXACT_ARITHMETIC_VERSION = 1 as const;
export type MathematicalExactInteger = Extract<MathematicalLiteral, { kind: "integer" }>;
export type MathematicalExactRational = Extract<MathematicalLiteral, { kind: "rational" }>;
export type MathematicalExactValue = MathematicalExactInteger | MathematicalExactRational;

// 10^256-1 has 851 bits. Both this and the AST decimal-digit cap apply to every component.
// Two bounded input components can produce a 1702-bit product, and summation one more bit.
export const MATHEMATICAL_EXACT_LIMITS = Object.freeze({
  maxDigits: MATHEMATICAL_AST_LIMITS.maxDigits,
  maxOperandBits: 851,
  maxOutputBits: 851,
  maxIntermediateBits: 1703,
  maxPowerExponent: 4096,
  maxJsonLength: 2 * MATHEMATICAL_AST_LIMITS.maxDigits + 128,
});
export type MathematicalArithmeticErrorCode = "invalid-exact-value" | "integer-required" |
  "division-by-zero" | "indeterminate-power" | "resource-limit";
export class MathematicalArithmeticError extends Error {
  readonly code: MathematicalArithmeticErrorCode;
  constructor(code: MathematicalArithmeticErrorCode, message: string) {
    super(message);
    this.name = "MathematicalArithmeticError";
    this.code = code;
  }
}
function fail(code: MathematicalArithmeticErrorCode, message: string): never {
  throw new MathematicalArithmeticError(code, message);
}

const integerPattern = /^(?:0|-?[1-9][0-9]*)$/;
const bitLength = (n: bigint): number => n === 0n ? 0 : absoluteBigInt(n).toString(2).length;
function assertBits(n: bigint, limit: number): void {
  if (bitLength(n) > limit) fail("resource-limit", "Exact arithmetic bit-length budget exceeded");
}
function checkDecimalLength(text: string): void {
  if (text.length - (text.startsWith("-") ? 1 : 0) > MATHEMATICAL_EXACT_LIMITS.maxDigits)
    fail("resource-limit", "Exact arithmetic decimal-digit budget exceeded");
}
function signedInteger(input: unknown): bigint {
  if (typeof input !== "string") return fail("invalid-exact-value", "Expected canonical signed integer string");
  // Check size before regex and BigInt construction.
  checkDecimalLength(input);
  if (integerPattern.exec(input)?.[0] !== input)
    return fail("invalid-exact-value", "Expected canonical signed integer string");
  const n = BigInt(input);
  assertBits(n, MATHEMATICAL_EXACT_LIMITS.maxOperandBits);
  return n;
}
function outputInteger(n: bigint): string {
  assertBits(n, MATHEMATICAL_EXACT_LIMITS.maxOutputBits);
  const text = n.toString();
  checkDecimalLength(text);
  return text;
}
function integerResult(value: bigint): MathematicalExactInteger {
  return Object.freeze({ kind: "integer", value: outputInteger(value) });
}
type Fraction = Readonly<{ numerator: bigint; denominator: bigint }>;

function reduced(numerator: bigint, denominator: bigint): Fraction {
  if (denominator === 0n) return fail("division-by-zero", "Exact rational denominator cannot be zero");
  assertBits(numerator, MATHEMATICAL_EXACT_LIMITS.maxIntermediateBits);
  assertBits(denominator, MATHEMATICAL_EXACT_LIMITS.maxIntermediateBits);
  if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
  const gcd = euclideanBigIntGcd(numerator, denominator);
  return { numerator: numerator / gcd, denominator: denominator / gcd };
}
function rationalResult(numerator: bigint, denominator: bigint): MathematicalExactRational {
  const f = reduced(numerator, denominator);
  return Object.freeze({ kind: "rational", numerator: outputInteger(f.numerator), denominator: outputInteger(f.denominator) });
}
/** New values normalize at construction; wire values must already be canonical. */
export function makeExactInteger(value: string): MathematicalExactInteger {
  return integerResult(signedInteger(value));
}
export function makeExactRational(numerator: string, denominator: string): MathematicalExactRational {
  return rationalResult(signedInteger(numerator), signedInteger(denominator));
}

/** Read own data fields only; let the authoritative AST validator enforce canonical wire shape. */
function field(value: unknown, key: string): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const d = Object.getOwnPropertyDescriptor(value, key);
  return d && d.enumerable && "value" in d ? d.value : undefined;
}
export function validateExactMathematicalValue(input: unknown): MathematicalExactValue {
  const kind = field(input, "kind");
  if (kind !== "integer" && kind !== "rational")
    return fail("invalid-exact-value", "Only exact integer and rational literals are accepted");
  // Classify resource and denominator errors before the shared wire validation.
  if (kind === "integer") signedInteger(field(input, "value"));
  else {
    signedInteger(field(input, "numerator"));
    if (signedInteger(field(input, "denominator")) === 0n)
      return fail("division-by-zero", "Exact rational denominator cannot be zero");
  }
  try {
    const node = validateMathematicalAst({ schemaVersion: 1, symbols: [], root: input }).root;
    if (node.kind === "integer" || node.kind === "rational") return node;
  } catch {
    return fail("invalid-exact-value", "Exact literal is not a canonical AST integer or reduced rational");
  }
  return fail("invalid-exact-value", "Expected exact mathematical literal");
}

export function serializeExactMathematicalValue(value: unknown): string {
  return canonicalJsonStringify(validateExactMathematicalValue(value));
}
export function parseExactMathematicalValue(text: string): MathematicalExactValue {
  if (typeof text !== "string") return fail("invalid-exact-value", "Expected exact literal JSON string");
  if (text.length > MATHEMATICAL_EXACT_LIMITS.maxJsonLength)
    return fail("resource-limit", "Exact literal JSON exceeds input budget");
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { return fail("invalid-exact-value", "Invalid exact literal JSON"); }
  return validateExactMathematicalValue(value);
}
function fraction(value: MathematicalExactValue): Fraction {
  return value.kind === "integer" ? { numerator: BigInt(value.value), denominator: 1n }
    : { numerator: BigInt(value.numerator), denominator: BigInt(value.denominator) };
}
function integerOperand(input: unknown): bigint {
  const value = validateExactMathematicalValue(input);
  if (value.kind !== "integer") return fail("integer-required", "Operation requires an integer literal, not a rational");
  return BigInt(value.value);
}
function product(a: bigint, b: bigint, limit: number = MATHEMATICAL_EXACT_LIMITS.maxIntermediateBits): bigint {
  if (a === 0n || b === 0n) return 0n;
  // Product bit length is at least the sum minus one, so reject impossible fits before multiplying.
  if (bitLength(a) + bitLength(b) - 1 > limit)
    return fail("resource-limit", "Exact arithmetic product exceeds bit-length budget");
  const value = a * b;
  assertBits(value, limit);
  return value;
}

function binary(left: unknown, right: unknown, operation: "add" | "subtract" | "multiply" | "divide"): MathematicalExactValue {
  const a = validateExactMathematicalValue(left), b = validateExactMathematicalValue(right);
  const x = fraction(a), y = fraction(b);
  if (operation === "divide" && y.numerator === 0n) return fail("division-by-zero", "Cannot divide by zero");
  if (a.kind === "integer" && b.kind === "integer" && operation !== "divide") {
    const n = operation === "add" ? x.numerator + y.numerator
      : operation === "subtract" ? x.numerator - y.numerator
      : product(x.numerator, y.numerator, MATHEMATICAL_EXACT_LIMITS.maxOutputBits);
    return integerResult(n);
  }
  // Rational operations stay rational, including results with denominator 1.
  // Intermediates are bounded independently; check output only after normalization.
  if (operation === "add" || operation === "subtract") {
    const gcd = euclideanBigIntGcd(x.denominator, y.denominator);
    const xd = x.denominator / gcd, yd = y.denominator / gcd;
    const lhs = product(x.numerator, yd), rhs = product(y.numerator, xd);
    return rationalResult(operation === "add" ? lhs + rhs : lhs - rhs, product(xd, y.denominator));
  }
  const yn = operation === "divide" ? y.denominator : y.numerator;
  const yd = operation === "divide" ? y.numerator : y.denominator;
  // Cross-cancel before multiplying to keep exact intermediate work bounded.
  const g1 = euclideanBigIntGcd(x.numerator, yd);
  const g2 = euclideanBigIntGcd(yn, x.denominator);
  return rationalResult(product(x.numerator / g1, yn / g2), product(x.denominator / g2, yd / g1));
}
export const addExact = (left: unknown, right: unknown): MathematicalExactValue => binary(left, right, "add");
export const subtractExact = (left: unknown, right: unknown): MathematicalExactValue => binary(left, right, "subtract");
export const multiplyExact = (left: unknown, right: unknown): MathematicalExactValue => binary(left, right, "multiply");
export const divideExact = (left: unknown, right: unknown): MathematicalExactValue => binary(left, right, "divide");
export function negateExact(input: unknown): MathematicalExactValue {
  const value = validateExactMathematicalValue(input);
  const { numerator, denominator } = fraction(value);
  return value.kind === "integer" ? integerResult(-numerator) : rationalResult(-numerator, denominator);
}
export function compareExact(left: unknown, right: unknown): -1 | 0 | 1 {
  const a = fraction(validateExactMathematicalValue(left)), b = fraction(validateExactMathematicalValue(right));
  const l = product(a.numerator, b.denominator), r = product(b.numerator, a.denominator);
  return l < r ? -1 : l > r ? 1 : 0;
}
export function gcdExact(left: unknown, right: unknown): MathematicalExactInteger {
  return integerResult(euclideanBigIntGcd(integerOperand(left), integerOperand(right)));
}
export function lcmExact(left: unknown, right: unknown): MathematicalExactInteger {
  const a = integerOperand(left), b = integerOperand(right);
  if (a === 0n || b === 0n) return integerResult(0n);
  return integerResult(absoluteBigInt(product(a / euclideanBigIntGcd(a, b), b, MATHEMATICAL_EXACT_LIMITS.maxOutputBits)));
}

function boundedPower(base: bigint, exponent: bigint): bigint {
  let result = 1n, factor = base, e = exponent;
  while (e > 0n) {
    if ((e & 1n) !== 0n) result = product(result, factor, MATHEMATICAL_EXACT_LIMITS.maxOutputBits);
    e >>= 1n;
    if (e > 0n) factor = product(factor, factor, MATHEMATICAL_EXACT_LIMITS.maxOutputBits);
  }
  return result;
}
/** Integer-exponent powers only. Zero to zero is explicitly indeterminate; negative powers invert. */
export function powerExact(base: unknown, exponent: unknown): MathematicalExactValue {
  const value = validateExactMathematicalValue(base);
  const e = integerOperand(exponent);
  if (absoluteBigInt(e) > BigInt(MATHEMATICAL_EXACT_LIMITS.maxPowerExponent))
    return fail("resource-limit", "Exact exponent exceeds work budget");
  const { numerator, denominator } = fraction(value);
  if (numerator === 0n && e === 0n) return fail("indeterminate-power", "Zero to zero is not defined by this arithmetic policy");
  if (numerator === 0n && e < 0n) return fail("division-by-zero", "Zero cannot have a negative exponent");
  const magnitude = absoluteBigInt(e);
  const n = boundedPower(e < 0n ? denominator : numerator, magnitude);
  const d = boundedPower(e < 0n ? numerator : denominator, magnitude);
  return value.kind === "integer" && e >= 0n ? integerResult(n) : rationalResult(n, d);
}
