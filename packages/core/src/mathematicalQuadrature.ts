import { validateMathematicalAst, type MathematicalAst } from "./mathematicalAst";
import { compileMathematicalNumericExpression, MATHEMATICAL_NUMERIC_LIMITS } from "./mathematicalNumericEvaluator";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { integrateMathematicalExpression } from "./mathematicalAlgebra";
import { exactEndpoint } from "./mathematicalNumericExact";
import { addExact, multiplyExact, subtractExact, makeExactInteger, type MathematicalExactValue } from "./mathematicalExactArithmetic";

export const MATHEMATICAL_QUADRATURE_LIMITS = Object.freeze({ maxEvaluations: 16385, maxPanels: 16384, maxOperations: 2000000, maxDepth: 24, maxAdaptivePanels: 2048 });
export type MathematicalQuadratureMethod = "trapezoid" | "simpson" | "adaptive-simpson";
export type MathematicalQuadratureSettings = Readonly<{
  method: MathematicalQuadratureMethod; lower: number; upper: number;
  domain?: Readonly<{ min: number; max: number; includeMin: boolean; includeMax: boolean }>;
  absoluteTolerance?: number; relativeTolerance?: number; initialPanels?: number;
  maxEvaluations?: number; maxPanels?: number; maxOperations?: number; maxDepth?: number;
}>;
export type MathematicalQuadratureControl = Readonly<{ deadlineMs?: number; signal?: AbortSignal; shouldCancel?: () => boolean }>;
export type MathematicalQuadratureRequest = Readonly<{
  expression: MathematicalAst; variableId: string; bindings?: Readonly<Record<string, number>>;
  assumptions?: unknown; settings: MathematicalQuadratureSettings;
}>;
export type MathematicalQuadratureSample = Readonly<{ x: number; y: number }>;
export type MathematicalQuadraturePanel = Readonly<{
  a: number; b: number; depth: number; samples: readonly MathematicalQuadratureSample[]; estimate: number; errorEstimate: number | null;
}>;
export type MathematicalQuadratureStep = Readonly<{
  iteration: number; panels: number; estimate: number; errorEstimate: number | null; evaluations: number;
  split?: Readonly<{ a: number; b: number; depth: number }>;
}>;
export type MathematicalQuadraturePolicy = Readonly<{
  lower: number; upper: number; absoluteTolerance: number; relativeTolerance: number; initialPanels: number;
  maxEvaluations: number; maxPanels: number; maxOperations: number; maxDepth: number;
}>;
export type MathematicalQuadratureResult = Readonly<{
  schemaVersion: 1; method: MathematicalQuadratureMethod; precision: "binary64"; exact: false;
  status: "converged" | "unconverged" | "invalid" | "unsupported" | "cancelled"; reason: string;
  orientation: 1 | -1; policy: MathematicalQuadraturePolicy | null; value: number | null; estimate: number | null; errorEstimate: number | null;
  probeEvaluations: number; rejectedChecks: number; samplingWarning: string | null;
  tolerance: number | null; evaluations: number; operations: number; panels: readonly MathematicalQuadraturePanel[];
  trace: readonly MathematicalQuadratureStep[]; invalidSample: Readonly<{ x: number; code: string; message: string }> | null;
  exactComparison: Readonly<{ value: MathematicalExactValue; endpointPolicy: "exact-binary64"; absoluteDifference: number | null }> | null;
}>;
class Stop extends Error {
  readonly status: MathematicalQuadratureResult["status"];
  constructor(status: MathematicalQuadratureResult["status"], reason: string) { super(reason); this.status = status; }
}
const stop = (status: MathematicalQuadratureResult["status"], reason: string): never => { throw new Stop(status, reason); };
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const checked = (x: number) => finite(x) ? x : stop("unconverged", "non-finite-arithmetic");
const midpoint = (a: number, b: number) => {
  const x = a + (b - a) / 2;
  return x > a && x < b ? x : stop("unconverged", "subdivision-resolution");
};
// Compensated sum limits accumulated round-off; non-finite intermediate arithmetic is diagnostic.
function sum(xs: readonly number[]) {
  let total = 0, c = 0;
  for (const x of xs) { const y = x - c, t = checked(total + y); c = (t - total) - y; total = t; }
  return total;
}

/** Bounded, finite-interval real quadrature. Convergence is an estimator, not a proof of integrability. */
export function integrateMathematicalNumeric(request: MathematicalQuadratureRequest, control: MathematicalQuadratureControl = {}): MathematicalQuadratureResult {
  const s = request.settings;
  const orientation = s.upper < s.lower ? -1 : 1;
  let panels: MathematicalQuadraturePanel[] = [], estimate: number | null = null, errorEstimate: number | null = null, tolerance: number | null = null;
  let probeEvaluations = 0, rejectedChecks = 0;
  let evaluations = 0, operations = 0, invalidSample: MathematicalQuadratureResult["invalidSample"] = null;
  const trace: MathematicalQuadratureStep[] = [];
  let policy: MathematicalQuadraturePolicy | null = null;
  let exactComparison: MathematicalQuadratureResult["exactComparison"] = null;
  const finish = (status: MathematicalQuadratureResult["status"], reason: string): MathematicalQuadratureResult => {
    const retain = status === "converged" || status === "unconverged";
    return { schemaVersion: 1, method: s.method, precision: "binary64", exact: false, status, reason, orientation, policy,
      value: status === "converged" ? estimate : null, estimate: retain ? estimate : null, errorEstimate: retain ? errorEstimate : null,
      probeEvaluations, rejectedChecks,
      samplingWarning: rejectedChecks ? "Off-grid samples disagreed with the local interpolant. Refinement was required."
        : status === "unconverged" ? "Sampling stopped before convergence could be verified." : null,
      tolerance: retain ? tolerance : null, evaluations, operations, panels: retain ? panels : [], trace, invalidSample, exactComparison: retain ? exactComparison : null };
  };
  const check = () => {
    if (control.signal?.aborted || control.shouldCancel?.()) stop("cancelled", "cancelled");
    if (control.deadlineMs !== undefined && Date.now() >= control.deadlineMs) stop("unconverged", "deadline");
  };
  const cap = (v: number | undefined, fallback: number, max: number) => {
    const n = v === undefined ? fallback : v;
    return Number.isSafeInteger(n) && n > 0 && n <= max ? n : stop("invalid", "invalid-budget");
  };
  try {
    if (control.deadlineMs !== undefined && !finite(control.deadlineMs)) stop("invalid", "invalid-deadline");
    check();
    if (!["trapezoid", "simpson", "adaptive-simpson"].includes(s.method)) stop("invalid", "invalid-method");
    if (!finite(s.lower) || !finite(s.upper)) stop("unsupported", "finite-interval-required");
    const a = Math.min(s.lower, s.upper), b = Math.max(s.lower, s.upper);
    if (!finite(b - a)) stop("unsupported", "interval-width-overflow");
    const domain = s.domain;
    if (domain && (!finite(domain.min) || !finite(domain.max) || domain.min >= domain.max ||
      typeof domain.includeMin !== "boolean" || typeof domain.includeMax !== "boolean")) stop("invalid", "invalid-domain");
    if (domain && (a < domain.min || b > domain.max || a === domain.min && !domain.includeMin || b === domain.max && !domain.includeMax))
      stop("unsupported", "closed-domain-required");
    const abs = s.absoluteTolerance ?? 1e-8, rel = s.relativeTolerance ?? 0;
    if (!finite(abs) || abs <= 0 || !finite(rel) || rel < 0 || rel > 1) stop("invalid", "invalid-tolerance");
    const maxEvaluations = cap(s.maxEvaluations, 16385, MATHEMATICAL_QUADRATURE_LIMITS.maxEvaluations);
    const maxOperations = cap(s.maxOperations, 500000, MATHEMATICAL_QUADRATURE_LIMITS.maxOperations);
    const maxPanels = cap(s.maxPanels, s.method === "adaptive-simpson" ? 1024 : 16384, s.method === "adaptive-simpson" ? MATHEMATICAL_QUADRATURE_LIMITS.maxAdaptivePanels : MATHEMATICAL_QUADRATURE_LIMITS.maxPanels);
    const maxDepth = cap(s.maxDepth, 16, MATHEMATICAL_QUADRATURE_LIMITS.maxDepth);
    const initial = cap(s.initialPanels, 4, 128);
    if (s.method === "simpson" && initial % 2 !== 0) stop("invalid", "simpson-even-subintervals-required");
    if (initial > maxPanels) stop("invalid", "initial-panel-budget");
    policy = { lower: s.lower, upper: s.upper, absoluteTolerance: abs, relativeTolerance: rel, initialPanels: initial, maxEvaluations, maxPanels, maxOperations, maxDepth };
    const ast = validateMathematicalAst(request.expression);
    if (!ast.symbols.some(v => v.id === request.variableId)) stop("invalid", "unknown-variable");
    const bindings: Record<string, number> = Object.create(null), supplied = request.bindings ?? {};
    if (Object.getPrototypeOf(supplied) !== Object.prototype && Object.getPrototypeOf(supplied) !== null) stop("invalid", "invalid-binding");
    for (const id of Reflect.ownKeys(supplied)) {
      const d = Object.getOwnPropertyDescriptor(supplied, id);
      if (typeof id !== "string" || id === request.variableId || !ast.symbols.some(v => v.id === id) || !d || !("value" in d) || !finite(d.value))
        stop("invalid", "invalid-binding");
      bindings[id as string] = d!.value;
    }
    let plan;
    try { plan = compileMathematicalNumericExpression(ast, { assumptions: request.assumptions }); }
    catch { return finish("unsupported", "native-expression-unavailable"); }
    const cache = new Map<number, MathematicalQuadratureSample>();
    const sample = (x: number, probe = false): MathematicalQuadratureSample => {
      check();
      const old = cache.get(x); if (old) return old;
      if (evaluations >= maxEvaluations || operations >= maxOperations) stop("unconverged", "evaluation-budget");
      if (probe) probeEvaluations++;
      evaluations++; bindings[request.variableId] = x;
      const r = plan.evaluate(bindings, { maxOperations: Math.min(MATHEMATICAL_NUMERIC_LIMITS.maxOperations, maxOperations - operations), deadlineMs: control.deadlineMs });
      operations += r.operations; check();
      if (r.status === "limit") stop("unconverged", "evaluation-budget");
      if (r.status !== "value" || !finite(r.value)) {
        invalidSample = { x, code: r.status === "value" ? "non-finite" : r.code, message: r.status === "value" ? "Expected a finite real sample." : r.message };
        return stop(r.status === "unsupported" ? "unsupported" : "invalid", "invalid-sample");
      }
      const p = { x, y: r.value }; cache.set(x, p); return p;
    };
    // Compare an independent sample to the local Lagrange polynomial (at most quartic).
    // Work in relative coordinates to avoid large offsets. Do not silently reuse a node.
    const challenge = (nodes: readonly MathematicalQuadratureSample[], x: number) => {
      if (!(x > nodes[0].x && x < nodes[nodes.length - 1].x) || nodes.some(p => x === p.x))
        stop("unconverged", "probe-resolution");
      const y = sample(x, true).y;
      const predicted = sum(nodes.map(p => {
        let term = p.y;
        for (const q of nodes) if (p !== q) term *= (x - q.x) / (p.x - q.x);
        return term;
      }));
      return checked(Math.abs(y - predicted));
    };
    const defect = (nodes: readonly MathematicalQuadratureSample[]) => {
      const l = nodes[0].x, width = nodes[nodes.length - 1].x - l;
      return checked(width * Math.max(challenge(nodes, l + width / Math.sqrt(15)),
        challenge(nodes, l + width / Math.sqrt(2))));
    };
    const simpson = (l: MathematicalQuadratureSample, m: MathematicalQuadratureSample, r: MathematicalQuadratureSample) =>
      checked((r.x - l.x) * (l.y / 6 + m.y * (2 / 3) + r.y / 6));
    const grid = (n: number) => {
      const xs = Array.from({ length: n + 1 }, (_, i) => i === n ? b : a + (b - a) * (i / n));
      if (xs.some((x, i) => i > 0 && x <= xs[i - 1])) stop("unconverged", "subdivision-resolution");
      return xs;
    };
    const record = (next: MathematicalQuadraturePanel[], err: number | null, split?: MathematicalQuadratureStep["split"]) => {
      const v = checked(orientation * sum(next.map(p => p.estimate)));
      const t = checked(Math.max(abs, rel * Math.abs(v)));
      panels = next; estimate = v; errorEstimate = err; tolerance = t;
      trace.push({ iteration: trace.length, panels: next.length, estimate: v, errorEstimate: err, evaluations, ...(split ? { split } : {}) });
    };
    const meets = () => errorEstimate !== null && tolerance !== null && errorEstimate <= tolerance;
    if (a === b) { sample(a); record([], 0); }
    else if (s.method === "adaptive-simpson") {
      const panel = (l: number, r: number, depth: number): MathematicalQuadraturePanel => {
        const m = midpoint(l, r), p = [sample(l), sample(midpoint(l, m)), sample(m), sample(midpoint(m, r)), sample(r)];
        const coarse = simpson(p[0], p[2], p[4]), fine = checked(simpson(p[0], p[1], p[2]) + simpson(p[2], p[3], p[4]));
        return { a: l, b: r, depth, samples: p, estimate: fine, errorEstimate: checked(Math.abs(fine - coarse) / 15) };
      };
      const xs = grid(initial), first = xs.slice(1).map((r, i) => panel(xs[i], r, 0));
      record(first, sum(first.map(p => p.errorEstimate!)));
      // Challenge only candidate partitions. Retain the defect on suspicious leaves
      // so the ordinary largest-error splitter revisits them first.
      const tested = new WeakMap<MathematicalQuadraturePanel, number>();
      for (;;) {
        if (meets()) {
          const guarded = panels.map(p => {
            const error = tested.get(p) ?? Math.max(p.errorEstimate!, defect(p.samples));
            tested.set(p, error);
            if (error === p.errorEstimate) return p;
            const updated = { ...p, errorEstimate: error };
            tested.set(updated, error);
            return updated;
          });
          const err = sum(guarded.map(p => p.errorEstimate!));
          panels = guarded; errorEstimate = err;
          trace[trace.length - 1] = { ...trace[trace.length - 1], errorEstimate: err, evaluations };
          if (meets()) break;
          rejectedChecks++;
        }
        check();
        if (panels.length >= maxPanels) stop("unconverged", "panel-budget");
        let index = 0;
        for (let i = 1; i < panels.length; i++) if (panels[i].errorEstimate! > panels[index].errorEstimate!) index = i;
        const p = panels[index];
        if (p.depth >= maxDepth) stop("unconverged", "depth-budget");
        const m = midpoint(p.a, p.b), left = panel(p.a, m, p.depth + 1), right = panel(m, p.b, p.depth + 1);
        const next = [...panels.slice(0, index), left, right, ...panels.slice(index + 1)];
        record(next, sum(next.map(q => q.errorEstimate!)), { a: p.a, b: p.b, depth: p.depth });
      }
    } else {
      for (let n = initial;; n *= 2) {
        check();
        if (n > maxPanels) stop("unconverged", "panel-budget");
        const xs = grid(n), next: MathematicalQuadraturePanel[] = [], stride = s.method === "simpson" ? 2 : 1;
        // The largest trapezoid grid consumes all 16385 evaluations. Use off-centre
        // splits as embedded probes on that final refinement instead of raising the cap.
        const embedded = stride === 1 && n === MATHEMATICAL_QUADRATURE_LIMITS.maxPanels;
        const fraction = 0.5 + Math.SQRT2 / 50;
        let embeddedError = 0;
        if (embedded) {
          for (let i = 0; i < n; i += 4) {
            const nodes = [i, i+2, i+4].map(j => sample(xs[j]));
            for (const j of [i+1, i+3]) xs[j] = xs[j-1] + fraction * (xs[j+1] - xs[j-1]);
            embeddedError += (xs[i+4] - xs[i]) * Math.max(challenge(nodes, xs[i+1]), challenge(nodes, xs[i+3]));
          }
        }
        for (let i = 0; i < n; i += stride) {
          const p = xs.slice(i, i + stride + 1).map(x => sample(x)), l = p[0], r = p[stride];
          const v = stride === 2 ? simpson(l, p[1], r) : checked((r.x - l.x) * (l.y / 2 + r.y / 2));
          next.push({ a: l.x, b: r.x, depth: trace.length, samples: p, estimate: v, errorEstimate: null });
        }
        const previous = estimate, current = checked(orientation * sum(next.map(p => p.estimate)));
        // For a split at t the leading trapezoid error scales by t³ + (1-t)³.
        const ratio = embedded ? fraction ** 3 + (1 - fraction) ** 3 : stride === 2 ? 1/16 : 1/4;
        record(next, previous === null ? null : checked(Math.abs(current - previous) * ratio / (1 - ratio)));
        if (meets()) {
          let residual = embeddedError;
          if (!embedded) {
            for (let i = 0; i < n; i += 4) {
              residual += defect(xs.slice(i, i + 5).map(x => sample(x)));
            }
          }
          errorEstimate = checked(Math.max(errorEstimate!, residual));
          trace[trace.length - 1] = { ...trace[trace.length - 1], errorEstimate, evaluations };
          if (meets()) break;
          rejectedChecks++;
        }
      }
    }
    check();
    // Exact reference is independent of the estimate and restricted to unconditional exact polynomials.
    try {
      if (!Object.keys(supplied).length && !createMathematicalAssumptions(ast, request.assumptions).assumptions.length) {
        const r = integrateMathematicalExpression(ast, request.variableId, { maxWork: 1024 });
        if (r.status === "value" && r.result?.primitive) {
          const terms = r.result.primitive.terms, byExponent = new Map(terms.map(t => [t.exponent, t.coefficient]));
          const at = (x: number) => {
            const q = exactEndpoint(x); let v: MathematicalExactValue = makeExactInteger("0");
            for (let e = terms[0]?.exponent ?? 0; e >= 0; e--) { check(); v = multiplyExact(v, q); const t = byExponent.get(e); if (t) v = addExact(v, t); }
            return v;
          };
          const value = subtractExact(at(s.upper), at(s.lower));
          const numerator = Number(value.kind === "integer" ? value.value : value.numerator), denominator = Number(value.kind === "integer" ? "1" : value.denominator);
          const numeric = finite(numerator) && finite(denominator) ? numerator / denominator : NaN;
          const difference = estimate === null ? NaN : Math.abs(numeric - estimate);
          exactComparison = { value, endpointPolicy: "exact-binary64", absoluteDifference: finite(difference) ? difference : null };
        }
      }
    } catch (e) { if (e instanceof Stop) throw e; /* bounded exact reference unavailable */ }
    check();
    return finish("converged", "estimated-tolerance");
  } catch (e) {
    return e instanceof Stop ? finish(e.status, e.message) : finish("invalid", "invalid-request");
  }
}
