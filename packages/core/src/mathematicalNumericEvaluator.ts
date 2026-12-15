import { validateMathematicalAst, type MathematicalNode, type MathematicalFunction, type MathematicalLiteral } from "./mathematicalAst";
import { createMathematicalAssumptions, type MathematicalPredicate } from "./mathematicalAssumptions";
import { structuralHash } from "./documentIdentity";
import * as cx from "./complexArithmetic";

export const MATHEMATICAL_NUMERIC_VERSION = 1 as const;
export const MATHEMATICAL_NUMERIC_LIMITS = Object.freeze({ maxOperations: 4096, maxCachedPlans: 32, poleTolerance: 1e-12 });
export type MathematicalNumericDomain = "real" | "complex";
export type MathematicalNumericValue = number | Readonly<cx.Complex>;
export type MathematicalNumericCode = "invalid-input" | "missing-binding" | "non-finite" | "domain" | "singularity" | "assumption" | "unsupported" | "limit";
export type MathematicalNumericResult = Readonly<{
  precision: "binary64"; exact: false; operations: number;
} & ({ status: "value"; value: MathematicalNumericValue } |
  { status: "invalid" | "unsupported" | "limit"; code: MathematicalNumericCode; message: string; value: null })>;
export type MathematicalNumericOptions = Readonly<{ domain?: MathematicalNumericDomain; assumptions?: unknown }>;
export type MathematicalNumericBudget = Readonly<{ maxOperations?: number; deadlineMs?: number }>;
export type MathematicalNumericPlan = Readonly<{
  version: 1; key: string; domain: MathematicalNumericDomain; precision: "binary64"; exact: false;
  branchPolicy: "principal"; instructionCount: number; symbolIds: readonly string[];
  evaluate: (bindings?: Readonly<Record<string, MathematicalNumericValue>>, budget?: MathematicalNumericBudget) => MathematicalNumericResult;
}>;

class NumericError extends Error {
  readonly code: MathematicalNumericCode;
  constructor(code: MathematicalNumericCode, message: string) { super(message); this.code = code; }
}
const fail = (code: MathematicalNumericCode, message: string): never => { throw new NumericError(code, message); };
const failure = (error: unknown, operations: number): MathematicalNumericResult => {
  const code = error instanceof NumericError ? error.code : "invalid-input";
  return Object.freeze({ status: code === "unsupported" ? "unsupported" : code === "limit" ? "limit" : "invalid",
    code, message: error instanceof Error ? error.message : "Invalid numerical input.", value: null, precision: "binary64", exact: false, operations });
};
function optionRecord(input: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))) return fail("invalid-input", "Expected numeric option record.");
  const output: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== "string" || !allowed.includes(key)) return fail("invalid-input", "Unexpected numeric option.");
    const d = Object.getOwnPropertyDescriptor(input, key);
    if (!d || !("value" in d)) return fail("invalid-input", "Expected numeric option data field.");
    output[key] = d.value;
  }
  return output;
}
type Instruction =
  | { kind: "constant"; value: number; imaginary?: boolean }
  | { kind: "symbol"; slot: number }
  | { kind: "add" | "multiply" | "divide" | "power" }
  | { kind: "negate" }
  | { kind: "call"; name: MathematicalFunction };

const literal = (n: MathematicalLiteral): number =>
  n.kind === "rational" ? Number(n.numerator) / Number(n.denominator) : Number(n.value);
const realFunctions: Readonly<Record<MathematicalFunction, (x: number) => number>> = Object.freeze({
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
  ln: Math.log, log10: Math.log10, log2: Math.log2
});
const unsupportedComplex = new Set<MathematicalFunction>(["asin", "acos", "atan"]);
const zero = (z: cx.Complex) => z.re === 0 && z.im === 0;
const canonicalComplex = (z: cx.Complex): cx.Complex => cx.C(z.re === 0 ? 0 : z.re, z.im === 0 ? 0 : z.im);
function realCall(name: MathematicalFunction, x: number): number {
  if (name === "sqrt" && x < 0 || (name === "asin" || name === "acos") && Math.abs(x) > 1)
    return fail("domain", "Argument is outside the real domain of " + name + ".");
  if (name === "ln" || name === "log10" || name === "log2") {
    if (x === 0) return fail("singularity", "Logarithm at zero.");
    if (x < 0) return fail("domain", "Negative real logarithm argument.");
  }
  if (name === "tan" && Math.abs(Math.cos(x)) < MATHEMATICAL_NUMERIC_LIMITS.poleTolerance)
    return fail("singularity", "Tangent near a pole (binary64 pole threshold).");
  return realFunctions[name](x);
}
function complexCall(name: MathematicalFunction, z: cx.Complex): cx.Complex {
  switch (name) {
    case "abs": return cx.C(Math.hypot(z.re, z.im));
    case "exp": return cx.exp(z);
    case "ln": case "log10": case "log2": {
      if (zero(z)) return fail("singularity", "Complex logarithm at zero.");
      const result = cx.log(z);
      return name === "ln" ? result : cx.scale(result, 1 / (name === "log10" ? Math.LN10 : Math.LN2));
    }
    case "sqrt": return z.im === 0 ? z.re < 0 ? cx.C(0, Math.sqrt(-z.re)) : cx.C(Math.sqrt(z.re)) : cx.sqrt(z);
    case "sin": return cx.sin(z);
    case "cos": return cx.cos(z);
    case "tan": {
      if (z.im === 0) return cx.C(realCall("tan", z.re));
      // Direct division avoids cancellation in the scaled denominator close to small-imaginary poles.
      if (Math.abs(z.im) < 20) return cx.tan(z);
      // Large imaginary parts tend to +/-i; use scaled hyperbolic ratios instead of inf/inf.
      const t = Math.exp(-2 * Math.abs(z.im)), angle = 2 * z.re;
      if (!Number.isFinite(angle)) return cx.tan(z);
      const denominator = 1 + t * t + 2 * t * Math.cos(angle);
      if (denominator === 0) return cx.tan(z);
      return cx.C(2 * t * Math.sin(angle) / denominator, Math.sign(z.im) * (1 - t * t) / denominator);
    }
    case "sinh": return cx.C(Math.sinh(z.re) * Math.cos(z.im), Math.cosh(z.re) * Math.sin(z.im));
    case "cosh": return cx.C(Math.cosh(z.re) * Math.cos(z.im), Math.sinh(z.re) * Math.sin(z.im));
    case "tanh": {
      if (z.im === 0) return cx.C(Math.tanh(z.re));
      if (z.re === 0) return cx.C(0, realCall("tan", z.im));
      if (Math.abs(z.re) < 20) return cx.div(complexCall("sinh", z), complexCall("cosh", z));
      const t = Math.exp(-2 * Math.abs(z.re)), angle = 2 * z.im;
      const denominator = 1 + t * t + 2 * t * Math.cos(angle);
      return denominator === 0 || !Number.isFinite(angle)
        ? cx.div(complexCall("sinh", z), complexCall("cosh", z))
        : cx.C(Math.sign(z.re) * (1 - t * t) / denominator, 2 * t * Math.sin(angle) / denominator);
    }
    default: return fail("unsupported", "Complex inverse trigonometric branch is not implemented.");
  }
}
function realBinary(kind: "add" | "multiply" | "divide" | "power", a: number, b: number): number {
  if (kind === "add") return a + b;
  if (kind === "multiply") return a * b;
  if (kind === "divide") return b === 0 ? fail("singularity", "Division by zero.") : a / b;
  if (a === 0 && b <= 0) return fail("singularity", "Zero to a nonpositive power.");
  if (a < 0 && !Number.isInteger(b)) return fail("domain", "Negative real base with noninteger exponent.");
  return Math.pow(a, b);
}
function complexBinary(kind: "add" | "multiply" | "divide" | "power", a: cx.Complex, b: cx.Complex): cx.Complex {
  if (kind === "add") return cx.add(a, b);
  if (kind === "multiply") return cx.mul(a, b);
  if (kind === "divide") return zero(b) ? fail("singularity", "Complex division by zero.") : cx.div(a, b);
  if (zero(a)) return b.im === 0 && b.re > 0 ? cx.C(0) : fail("singularity", "Undefined complex power at zero.");
  if (zero(b)) return cx.C(1);
  if (a.im === 0 && b.im === 0 && (a.re > 0 || Number.isInteger(b.re))) return cx.C(Math.pow(a.re, b.re));
  return cx.exp(cx.mul(b, cx.log(a)));
}

// Binding comparisons use the exact binary64 value, not a rounded version of the rational bound.
function compareDoubleToExact(x: number, p: Extract<MathematicalPredicate, { kind: "comparison" }>): number {
  const view = new DataView(new ArrayBuffer(8)); view.setFloat64(0, x);
  const bits = view.getBigUint64(0), exponent = Number((bits >> 52n) & 2047n);
  let numerator = (bits & ((1n << 52n) - 1n)) + (exponent ? 1n << 52n : 0n);
  if ((bits >> 63n) !== 0n) numerator = -numerator;
  const shift = (exponent || 1) - 1023 - 52;
  const denominator = shift < 0 ? 1n << BigInt(-shift) : 1n;
  if (shift > 0) numerator <<= BigInt(shift);
  const n = BigInt(p.value.kind === "integer" ? p.value.value : p.value.numerator);
  const d = p.value.kind === "integer" ? 1n : BigInt(p.value.denominator);
  const difference = numerator * d - n * denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}
function satisfies(value: MathematicalNumericValue, p: MathematicalPredicate): boolean {
  const re = typeof value === "number" ? value : value.re, im = typeof value === "number" ? 0 : value.im;
  if (p.kind === "domain") return p.domain === "complex" || im === 0 && (p.domain !== "integer" || Number.isInteger(re));
  if (im !== 0) return p.relation === "neq";
  const c = compareDoubleToExact(re, p);
  return p.relation === "eq" ? c === 0 : p.relation === "neq" ? c !== 0 : p.relation === "lt" ? c < 0 :
    p.relation === "le" ? c <= 0 : p.relation === "gt" ? c > 0 : c >= 0;
}
function readBinding(bindings: Readonly<Record<string, MathematicalNumericValue>>, id: string, domain: MathematicalNumericDomain): MathematicalNumericValue {
  const descriptor = Object.getOwnPropertyDescriptor(bindings, id);
  if (!descriptor || !("value" in descriptor)) return fail("missing-binding", "Missing numeric data binding for " + id + ".");
  const value: unknown = descriptor.value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return fail("non-finite", "Nonfinite binding for " + id + ".");
    return domain === "real" ? value : cx.C(value);
  }
  if (domain !== "complex" || !value || typeof value !== "object" || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return fail("invalid-input", "Invalid numeric binding for " + id + ".");
  const re = Object.getOwnPropertyDescriptor(value, "re"), im = Object.getOwnPropertyDescriptor(value, "im");
  if (Reflect.ownKeys(value).length !== 2 || !re || !im || !("value" in re) || !("value" in im) ||
      typeof re.value !== "number" || typeof im.value !== "number") return fail("invalid-input", "Invalid complex binding for " + id + ".");
  if (!Number.isFinite(re.value) || !Number.isFinite(im.value)) return fail("non-finite", "Nonfinite complex binding for " + id + ".");
  return canonicalComplex(cx.C(re.value, im.value));
}

const plans = new Map<string, MathematicalNumericPlan>();
export const clearMathematicalNumericPlanCache = (): void => { plans.clear(); };

/** Compile validated AST data to private bounded opcodes. Plans are reusable and never execute caller code. */
export function compileMathematicalNumericExpression(input: unknown, options: MathematicalNumericOptions = {}): MathematicalNumericPlan {
  const ast = validateMathematicalAst(input), settings = optionRecord(options, ["domain", "assumptions"]);
  const domain = settings.domain === undefined ? "real" : settings.domain;
  if (domain !== "real" && domain !== "complex") return fail("invalid-input", "Unsupported numeric domain.");
  const assumptions = createMathematicalAssumptions(ast, settings.assumptions === undefined ? [] : settings.assumptions, "principal").assumptions;
  const key = structuralHash({ version: MATHEMATICAL_NUMERIC_VERSION, ast, domain, assumptions, branchPolicy: "principal" });
  const existing = plans.get(key);
  if (existing) { plans.delete(key); plans.set(key, existing); return existing; }
  const code: Instruction[] = [], slots = new Map<string, number>();
  const slot = (id: string) => {
    if (!slots.has(id)) slots.set(id, slots.size);
    return slots.get(id)!;
  };
  const emit = (n: MathematicalNode): void => {
    switch (n.kind) {
      case "integer": case "rational": case "decimal": code.push({ kind: "constant", value: literal(n) }); break;
      case "constant":
        if (n.name === "i" && domain === "real") fail("unsupported", "Imaginary constant requires complex mode.");
        code.push({ kind: "constant", value: n.name === "pi" ? Math.PI : n.name === "e" ? Math.E : 0, imaginary: n.name === "i" }); break;
      case "symbol": code.push({ kind: "symbol", slot: slot(n.id) }); break;
      case "negate": emit(n.operand); code.push({ kind: "negate" }); break;
      case "add": case "multiply":
        emit(n.args[0]!);
        for (const arg of n.args.slice(1)) { emit(arg); code.push({ kind: n.kind }); }
        break;
      case "divide": emit(n.numerator); emit(n.denominator); code.push({ kind: "divide" }); break;
      case "power": emit(n.base); emit(n.exponent); code.push({ kind: "power" }); break;
      case "call":
        if (domain === "complex" && unsupportedComplex.has(n.name)) fail("unsupported", "Complex " + n.name + " is not implemented.");
        emit(n.args[0]); code.push({ kind: "call", name: n.name }); break;
      default: fail("unsupported", "Numeric scalar evaluation does not support " + n.kind + ".");
    }
    if (code.length > MATHEMATICAL_NUMERIC_LIMITS.maxOperations) fail("limit", "Numeric plan exceeds instruction limit.");
  };
  emit(ast.root);
  const checks = assumptions.map(p => ({ slot: slot(p.symbolId), predicate: p }));
  const symbolIds = Object.freeze([...slots.keys()]);
  const instructionCount = code.length + checks.length + symbolIds.length;
  if (instructionCount > MATHEMATICAL_NUMERIC_LIMITS.maxOperations) fail("limit", "Numeric plan exceeds total operation limit.");
  const evaluate: MathematicalNumericPlan["evaluate"] = (bindings = {}, budget = {}) => {
    let operations = 0;
    try {
      const limits = optionRecord(budget, ["maxOperations", "deadlineMs"]);
      const max = limits.maxOperations === undefined ? MATHEMATICAL_NUMERIC_LIMITS.maxOperations : limits.maxOperations;
      const deadline = limits.deadlineMs === undefined ? Infinity : limits.deadlineMs;
      if (typeof max !== "number" || !Number.isSafeInteger(max) || max < 0 || max > MATHEMATICAL_NUMERIC_LIMITS.maxOperations ||
          typeof deadline !== "number" || !(Number.isFinite(deadline) || deadline === Infinity))
        return fail("invalid-input", "Invalid numerical work budget.");
      if (instructionCount > max || Date.now() > deadline) return fail("limit", "Numeric evaluation budget exceeded.");
      if (!bindings || typeof bindings !== "object" || Array.isArray(bindings) ||
          ![Object.prototype, null].includes(Object.getPrototypeOf(bindings))) return fail("invalid-input", "Expected numeric binding record.");
      const tick = () => { if (++operations > max || (operations & 15) === 0 && Date.now() > deadline) fail("limit", "Numeric evaluation budget exceeded."); };
      const values = symbolIds.map(id => { tick(); return readBinding(bindings, id, domain); });
      for (const check of checks) { tick(); if (!satisfies(values[check.slot]!, check.predicate)) fail("assumption", "Numeric binding violates assumption for " + check.predicate.symbolId + "."); }
      const stack: MathematicalNumericValue[] = [];
      for (const ins of code) {
        tick();
        let value: MathematicalNumericValue;
        if (ins.kind === "constant") value = domain === "real" ? ins.value : cx.C(ins.value, ins.imaginary ? 1 : 0);
        else if (ins.kind === "symbol") value = values[ins.slot]!;
        else if (ins.kind === "negate" || ins.kind === "call") {
          const a = stack.pop()!;
          value = typeof a === "number" ? ins.kind === "negate" ? -a : realCall(ins.name, a) :
            ins.kind === "negate" ? cx.scale(a, -1) : complexCall(ins.name, a);
        } else {
          const b = stack.pop()!, a = stack.pop()!;
          value = typeof a === "number" ? realBinary(ins.kind, a, b as number) : complexBinary(ins.kind, a, b as cx.Complex);
        }
        if (typeof value === "number" ? !Number.isFinite(value) : !cx.isFiniteC(value)) fail("non-finite", "Nonfinite numerical intermediate or result.");
        stack.push(typeof value === "number" ? value : canonicalComplex(value));
      }
      if (Date.now() > deadline) fail("limit", "Numeric evaluation deadline exceeded.");
      const value = stack[0]!;
      return Object.freeze({ status: "value", value: typeof value === "number" ? value : Object.freeze(value), precision: "binary64", exact: false, operations });
    } catch (error) { return failure(error, operations); }
  };
  const plan: MathematicalNumericPlan = Object.freeze({ version: 1, key, domain, precision: "binary64", exact: false, branchPolicy: "principal", instructionCount, symbolIds, evaluate });
  plans.set(key, plan);
  if (plans.size > MATHEMATICAL_NUMERIC_LIMITS.maxCachedPlans) plans.delete(plans.keys().next().value!);
  return plan;
}

export function evaluateMathematicalNumericExpression(input: unknown, bindings: Readonly<Record<string, MathematicalNumericValue>> = {},
  options: MathematicalNumericOptions = {}, budget: MathematicalNumericBudget = {}): MathematicalNumericResult {
  try { return compileMathematicalNumericExpression(input, options).evaluate(bindings, budget); }
  catch (error) { return failure(error, 0); }
}
