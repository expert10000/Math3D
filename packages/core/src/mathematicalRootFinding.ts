import { validateMathematicalAst, type MathematicalAst } from "./mathematicalAst";
import { mathematicalPolynomialFromAst } from "./mathematicalPolynomial";
import { makeExactInteger, makeExactRational, addExact, multiplyExact, type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { differentiateMathematicalExpression } from "./mathematicalDifferentiation";
import { compileMathematicalNumericExpression, MATHEMATICAL_NUMERIC_LIMITS, type MathematicalNumericPlan } from "./mathematicalNumericEvaluator";

export const MATHEMATICAL_ROOT_LIMITS = Object.freeze({ maxIterations: 256, maxEvaluations: 1024, maxOperations: 500000 });
export type MathematicalRootMethod = "bisection" | "newton" | "secant" | "hybrid";
export type MathematicalRootPoint = Readonly<{ x: number; fx: number }>;
export type MathematicalRootBracket = Readonly<{ left: MathematicalRootPoint; right: MathematicalRootPoint; evidence: "sampled-sign-change" }>;
export type MathematicalCertifiedRootBracket = Readonly<{
  evidence: "exact-polynomial-sign-change"; left: Readonly<{ x: MathematicalExactValue; fx: MathematicalExactValue }>;
  right: Readonly<{ x: MathematicalExactValue; fx: MathematicalExactValue }>;
}>;
export type MathematicalRootStep = Readonly<{
  iteration: number; method: "initial" | "bisection" | "newton" | "secant"; x: number; fx: number; residual: number;
  stepSize: number | null; derivative: number | null; derivativeSource: "symbolic" | "finite-difference" | null;
  bracket: MathematicalRootBracket | null;
}>;
export type MathematicalRootSettings = Readonly<{
  method: MathematicalRootMethod; x0?: number; x1?: number; bracket?: readonly [number, number];
  domain?: Readonly<{ min: number; max: number; includeMin: boolean; includeMax: boolean }>;
  residualTolerance?: number; absoluteXTolerance?: number; relativeXTolerance?: number;
  maxIterations?: number; maxEvaluations?: number; maxOperations?: number;
}>;
export type MathematicalRootRequest = Readonly<{
  expression: MathematicalAst; variableId: string; bindings?: Readonly<Record<string, number>>;
  assumptions?: unknown; settings: MathematicalRootSettings;
}>;
export type MathematicalRootControl = Readonly<{ deadlineMs?: number; signal?: AbortSignal; shouldCancel?: () => boolean }>;
export type MathematicalRootPolicy = Readonly<{
  residualTolerance: number; absoluteXTolerance: number; relativeXTolerance: number;
  maxIterations: number; maxEvaluations: number; maxOperations: number;
}>;
export type MathematicalRootResult = Readonly<{
  schemaVersion: 1; method: MathematicalRootMethod; precision: "binary64"; exact: false;
  policy: MathematicalRootPolicy | null;
  status: "converged" | "bracketed" | "failed" | "limit" | "cancelled" | "unsupported";
  reason: string; root: MathematicalRootPoint | null; candidate: MathematicalRootPoint | null;
  bracket: MathematicalRootBracket | null; certifiedBracket: MathematicalCertifiedRootBracket | null; iterations: number; evaluations: number; operations: number;
  trace: readonly MathematicalRootStep[]; derivativeSource: "symbolic" | "finite-difference" | null;
}>;
class Stop extends Error {
  readonly status: MathematicalRootResult["status"];
  constructor(status: MathematicalRootResult["status"], reason: string) { super(reason); this.status = status; }
}
const stop = (status: MathematicalRootResult["status"], reason: string): never => { throw new Stop(status, reason); };
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const signChange = (a: number, b: number) => a !== 0 && b !== 0 && (a < 0) !== (b < 0);
const midpoint = (a: number, b: number) => a / 2 + b / 2;
const distance = (a: number, b: number) => { const d = Math.abs(a - b); return finite(d) ? d : null; };
const makeBracket = (left: MathematicalRootPoint, right: MathematicalRootPoint): MathematicalRootBracket =>
  Object.freeze({ left, right, evidence: "sampled-sign-change" });
const point = (x: number, fx: number): MathematicalRootPoint => Object.freeze({ x, fx });

/** Convert a finite binary64 endpoint exactly, without decimal round-tripping. */
function exactEndpoint(x: number): MathematicalExactValue {
  const view = new DataView(new ArrayBuffer(8)); view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const exp = Number((bits >> 52n) & 2047n);
  let numerator = (bits & ((1n << 52n) - 1n)) + (exp ? 1n << 52n : 0n);
  if (bits >> 63n) numerator = -numerator;
  let shift = (exp || 1) - 1023 - 52;
  if (numerator === 0n) return makeExactInteger("0");
  if (shift >= 0) return makeExactInteger((numerator << BigInt(shift)).toString());
  while (shift < 0 && numerator % 2n === 0n) { numerator /= 2n; shift++; }
  return shift === 0 ? makeExactInteger(numerator.toString()) : makeExactRational(numerator.toString(), (1n << BigInt(-shift)).toString());
}
/** Sufficient proof for a restricted exact polynomial subset, never inferred from sampled signs alone. */
function certify(request: MathematicalRootRequest, bracket: MathematicalRootBracket, check: () => void): MathematicalCertifiedRootBracket | null {
  try {
    check();
    if (createMathematicalAssumptions(request.expression, request.assumptions).assumptions.length) return null;
    const conversion = mathematicalPolynomialFromAst(request.expression, request.variableId, "Q", { maxWork: 1024 });
    if (conversion.status !== "value" || !conversion.polynomial.terms.length) return null;
    const terms = new Map(conversion.polynomial.terms.map(t => [t.exponent, t.coefficient]));
    const at = (p: MathematicalRootPoint) => {
      const x = exactEndpoint(p.x);
      let fx: MathematicalExactValue = makeExactInteger("0");
      for (let e = conversion.polynomial.terms[0].exponent; e >= 0; e--) {
        check(); fx = multiplyExact(fx, x); const t = terms.get(e); if (t) fx = addExact(fx, t);
      }
      return Object.freeze({ x, fx });
    };
    const left = at(bracket.left), right = at(bracket.right);
    const sign = (v: MathematicalExactValue) => {
      const n = v.kind === "integer" ? v.value : v.numerator;
      return n === "0" ? 0 : n.startsWith("-") ? -1 : 1;
    };
    return sign(left.fx) === Math.sign(bracket.left.fx) && sign(right.fx) === Math.sign(bracket.right.fx) &&
      sign(left.fx) !== sign(right.fx) ? Object.freeze({ evidence: "exact-polynomial-sign-change", left, right }) : null;
  } catch { return null; }
}

/** Bounded scalar real root search. Sign-change evidence is conditional on continuity, not an interval proof. */
export function solveMathematicalRoot(request: MathematicalRootRequest, control: MathematicalRootControl = {}): MathematicalRootResult {
  const s = request.settings;
  let iterations = 0, evaluations = 0, operations = 0;
  let candidate: MathematicalRootPoint | null = null, bracket: MathematicalRootBracket | null = null;
  let derivativeSource: MathematicalRootResult["derivativeSource"] = null;
  let policy: MathematicalRootPolicy | null = null;
  const trace: MathematicalRootStep[] = [];
  const finish = (status: MathematicalRootResult["status"], reason: string, root: MathematicalRootPoint | null = null): MathematicalRootResult =>
    Object.freeze({ schemaVersion: 1, method: s.method, precision: "binary64", exact: false, policy, status, reason, root, candidate,
      bracket, certifiedBracket: bracket && (status === "converged" || status === "bracketed") ? certify(request, bracket, check) : null,
      iterations, evaluations, operations, trace: Object.freeze(trace), derivativeSource });
  const check = () => {
    if (control.signal?.aborted || control.shouldCancel?.()) stop("cancelled", "cancelled");
    if (control.deadlineMs !== undefined && Date.now() >= control.deadlineMs) stop("limit", "deadline");
  };
  const max = (value: number | undefined, defaultValue: number, hard: number) => {
    const n = value === undefined ? defaultValue : value;
    if (!Number.isSafeInteger(n) || n < 1 || n > hard) stop("failed", "invalid-budget");
    return n;
  };
  const tolerance = (value: number | undefined, fallback: number, allowZero = false) => {
    const n = value === undefined ? fallback : value;
    if (!finite(n) || n < 0 || !allowZero && n === 0 || n > 1) stop("failed", "invalid-tolerance");
    return n;
  };
  try {
    check();
    if (!["bisection", "newton", "secant", "hybrid"].includes(s.method)) stop("failed", "invalid-method");
    if (control.deadlineMs !== undefined && !finite(control.deadlineMs)) stop("failed", "invalid-deadline");
    const ast = validateMathematicalAst(request.expression);
    if (!ast.symbols.some(v => v.id === request.variableId)) stop("failed", "unknown-variable");
    const bindings: Record<string, number> = Object.create(null);
    const supplied = request.bindings ?? {};
    if (Object.getPrototypeOf(supplied) !== Object.prototype && Object.getPrototypeOf(supplied) !== null) stop("failed", "invalid-binding");
    for (const id of Reflect.ownKeys(supplied)) {
      if (typeof id !== "string" || id === request.variableId || !ast.symbols.some(v => v.id === id)) stop("failed", "invalid-binding");
      const d = Object.getOwnPropertyDescriptor(supplied, id);
      if (!d || !("value" in d) || !finite(d.value)) stop("failed", "invalid-binding");
      bindings[id as string] = d!.value;
    }
    const maxIterations = max(s.maxIterations, 80, MATHEMATICAL_ROOT_LIMITS.maxIterations);
    const maxEvaluations = max(s.maxEvaluations, 512, MATHEMATICAL_ROOT_LIMITS.maxEvaluations);
    const maxOperations = max(s.maxOperations, 200000, MATHEMATICAL_ROOT_LIMITS.maxOperations);
    const residualTolerance = tolerance(s.residualTolerance, 1e-10);
    const absoluteXTolerance = tolerance(s.absoluteXTolerance, 1e-12);
    const relativeXTolerance = tolerance(s.relativeXTolerance, 1e-10, true);
    policy = Object.freeze({ residualTolerance, absoluteXTolerance, relativeXTolerance, maxIterations, maxEvaluations, maxOperations });
    const domain = s.domain;
    if (domain && (!finite(domain.min) || !finite(domain.max) || domain.min >= domain.max ||
      typeof domain.includeMin !== "boolean" || typeof domain.includeMax !== "boolean")) stop("failed", "invalid-domain");
    const inDomain = (x: number) => finite(x) && (!domain || (x > domain.min || x === domain.min && domain.includeMin) &&
      (x < domain.max || x === domain.max && domain.includeMax));
    let plan: MathematicalNumericPlan;
    try { plan = compileMathematicalNumericExpression(ast, { assumptions: request.assumptions }); }
    catch { return finish("unsupported", "native-expression-unavailable"); }
    let derivativePlan: MathematicalNumericPlan | null = null;
    const usesDerivative = s.method === "newton" || s.method === "hybrid";
    if (usesDerivative) {
      // Only an unconditional B03 derivative is promoted to a numerical derivative recipe.
      try {
        const suppliedContext = createMathematicalAssumptions(ast, request.assumptions);
        const context = createMathematicalAssumptions(ast, [...suppliedContext.assumptions,
          ...ast.symbols.map(v => ({ kind: "domain", symbolId: v.id, domain: "real" }))]);
        const d = differentiateMathematicalExpression(ast, request.variableId, { context, maxWork: 20000 });
        if (d.status === "value" && d.derivative) derivativePlan = compileMathematicalNumericExpression(d.derivative, { assumptions: suppliedContext.assumptions });
      } catch { /* finite differences remain explicitly numerical */ }
      derivativeSource = derivativePlan ? "symbolic" : "finite-difference";
    }
    const numeric = (p: MathematicalNumericPlan, x: number): number | null => {
      check();
      if (!inDomain(x)) return null;
      if (evaluations >= maxEvaluations || operations >= maxOperations) stop("limit", "evaluation-budget");
      evaluations++;
      bindings[request.variableId] = x;
      const r = p.evaluate(bindings, { maxOperations: Math.min(MATHEMATICAL_NUMERIC_LIMITS.maxOperations, maxOperations - operations), deadlineMs: control.deadlineMs });
      operations += r.operations;
      check();
      if (r.status === "limit") stop("limit", "evaluation-budget");
      return r.status === "value" && typeof r.value === "number" ? r.value : null;
    };
    const f = (x: number): MathematicalRootPoint => {
      const fx = numeric(plan, x);
      if (fx === null) return stop("failed", "invalid-sample");
      const v = point(x, fx);
      if (!candidate || Math.abs(fx) < Math.abs(candidate.fx)) candidate = v;
      return v;
    };
    const df = (p: MathematicalRootPoint): number | null => {
      if (derivativePlan) return numeric(derivativePlan, p.x);
      const h = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(p.x)), a = p.x - h, b = p.x + h;
      const fa = a !== p.x ? numeric(plan, a) : null, fb = b !== p.x ? numeric(plan, b) : null;
      const d = fa !== null && fb !== null ? (fb - fa) / (b - a) :
        fb !== null ? (fb - p.fx) / (b - p.x) : fa !== null ? (p.fx - fa) / (p.x - a) : NaN;
      return finite(d) ? d : null;
    };
    const record = (p: MathematicalRootPoint, method: MathematicalRootStep["method"], previous: MathematicalRootPoint | null, d: number | null = null) =>
      trace.push(Object.freeze({ iteration: iterations, method, x: p.x, fx: p.fx, residual: Math.abs(p.fx),
        stepSize: previous ? distance(previous.x, p.x) : null, derivative: d, derivativeSource: d === null ? null : derivativeSource, bracket }));
    const converged = (p: MathematicalRootPoint) => Math.abs(p.fx) <= residualTolerance;
    const xTolerance = (x: number, y: number) => Math.max(absoluteXTolerance, relativeXTolerance * Math.max(Math.abs(x), Math.abs(y)));
    const widthReached = (b: MathematicalRootBracket) =>
      b.right.x / 2 - b.left.x / 2 <= xTolerance(b.left.x, b.right.x) / 2;
    const secant = (a: MathematicalRootPoint, b: MathematicalRootPoint) => {
      const scale = Math.max(Math.abs(a.fx), Math.abs(b.fx));
      const d = b.fx / scale - a.fx / scale;
      return d === 0 || !finite(d) ? NaN : b.x - (b.fx / scale / d) * (b.x - a.x);
    };
    let current: MathematicalRootPoint, previous: MathematicalRootPoint | null = null;
    if (s.method === "bisection" || s.method === "hybrid") {
      const range = s.bracket;
      if (!range || range.length !== 2 || !inDomain(range[0]) || !inDomain(range[1]) || !(range[0] < range[1])) return finish("failed", "invalid-bracket");
      const left = f(range[0]); record(left, "initial", null);
      if (converged(left)) return finish("converged", "residual-tolerance", left);
      const right = f(range[1]); record(right, "initial", left);
      if (converged(right)) return finish("converged", "residual-tolerance", right);
      if (!signChange(left.fx, right.fx)) return finish("failed", "no-sign-change");
      bracket = makeBracket(left, right);
      // Include observed initial bracket in the final initial trace record.
      trace[trace.length - 1] = Object.freeze({ ...trace.at(-1)!, bracket });
      current = Math.abs(left.fx) < Math.abs(right.fx) ? left : right;
    } else {
      if (!finite(s.x0) || !inDomain(s.x0)) return finish("failed", "invalid-seed");
      current = f(s.x0); record(current, "initial", null);
      if (converged(current)) return finish("converged", "residual-tolerance", current);
      if (s.method === "secant") {
        if (!finite(s.x1) || !inDomain(s.x1) || s.x1 === s.x0) return finish("failed", "invalid-seed");
        previous = current; current = f(s.x1); record(current, "initial", previous);
        if (converged(current)) return finish("converged", "residual-tolerance", current);
      }
    }
    for (iterations = 0; iterations < maxIterations;) {
      check();
      if (bracket && widthReached(bracket)) return finish("bracketed", "interval-tolerance");
      let method: "bisection" | "newton" | "secant", next: number, derivative: number | null = null;
      if (bracket) {
        const { left, right }: MathematicalRootBracket = bracket;
        const mid = midpoint(left.x, right.x);
        next = mid; method = "bisection";
        if (s.method === "hybrid") {
          // Strict interior acceptance ensures shrinking brackets even with poor derivative estimates.
          const innerLeft = midpoint(left.x, mid), innerRight = midpoint(mid, right.x);
          const acceptable = (x: number) => finite(x) && x > innerLeft && x < innerRight && x !== current.x;
          const d = df(current); const proposed = d !== null && d !== 0 ? current.x - current.fx / d : NaN;
          if (acceptable(proposed)) { next = proposed; method = "newton"; derivative = d; }
          else { const proposal = secant(left, right); if (acceptable(proposal)) { next = proposal; method = "secant"; } }
        }
        if (!(next > left.x && next < right.x)) return finish("bracketed", "representable-interval-limit");
      } else if (s.method === "newton") {
        derivative = df(current);
        if (derivative === null || derivative === 0) return finish("failed", derivative === 0 ? "zero-derivative" : "invalid-derivative");
        method = "newton"; next = current.x - current.fx / derivative;
      } else {
        method = "secant"; next = secant(previous!, current);
        if (!finite(next)) return finish("failed", "degenerate-secant");
      }
      if (!finite(next)) return finish("failed", "nonfinite-step");
      if (next === current.x && !bracket) return finish("failed", "stagnation");
      const v = f(next);
      iterations++;
      if (bracket && v.fx !== 0) bracket = signChange(bracket.left.fx, v.fx)
        ? makeBracket(bracket.left, v) : makeBracket(v, bracket.right);
      record(v, method, current, derivative);
      if (converged(v)) return finish("converged", "residual-tolerance", v);
      if (!bracket && Math.abs(next - current.x) <= xTolerance(next, current.x)) return finish("failed", "stagnation");
      previous = current; current = v;
      if (bracket) current = Math.abs(bracket.left.fx) < Math.abs(bracket.right.fx) ? bracket.left : bracket.right;
    }
    if (bracket && widthReached(bracket)) return finish("bracketed", "interval-tolerance");
    return finish("limit", "iteration-budget");
  } catch (e) {
    return e instanceof Stop ? finish(e.status, e.message) : finish("failed", "invalid-request");
  }
}
