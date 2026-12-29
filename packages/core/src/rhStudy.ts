import { C } from "./complexArithmetic";
import { structuralHash } from "./documentIdentity";
import { RH_MAX_TERMS, rhDirichletTerm, rhPartialSums } from "./rhDirichlet";
import { RH_BINARY_BITS, rhComplexPower, rhExactReal, rhRealPower, rhUnavailable, type RHSample } from "./rhPowers";
import { rhDiscrepancy, rhEta, rhOrdinaryTail, rhPlanTail, rhZeta, RH_ZETA_METHOD } from "./rhZeta";

export const RH_STUDIES = {
  "RH-S01": { title: "Real powers", equation: "aᵇ", method: "real-power-v1",
    scope: "Negative bases require an odd reduced denominator. The value 0⁰ is undefined." },
  "RH-S02": { title: "Complex powers", equation: "exp(w Logₖ(z))", method: "complex-logarithm-v1",
    scope: "Arg lies in (−π, π]. The negative real axis uses the upper boundary value." },
  "RH-S03": { title: "Dirichlet terms", equation: "n⁻ˢ", method: "positive-base-polar-v1",
    scope: "Each sample is one integer n. Decay of the terms alone gives no convergence test." },
  "RH-S04": { title: "Dirichlet partial sums", equation: "Sₙ(s) = Σ n⁻ˢ", method: "dirichlet-neumaier-v1",
    scope: "These are finite sums. The ordinary infinite Dirichlet series represents ζ for Re(s) > 1." },
  "RH-S05": { title: "Convergence and truncation", equation: "|ζ(s) − Sₙ(s)| ≤ N¹⁻σ/(σ−1)", method: "dirichlet-integral-tail-v1",
    scope: "The ordinary-series tail bound applies for σ > 1. Comparisons use binary64 evaluations." },
  "RH-S06": { title: "Dirichlet eta", equation: "η(s) = (1 − 2¹⁻ˢ) ζ(s)", method: "eta-euler-64-v1",
    scope: "Eta converges for σ > 0. The quotient requires a safely nonzero denominator." },
  "RH-S07": { title: "Zeta continuation", equation: "ζ(s)", method: RH_ZETA_METHOD,
    scope: "Euler–Maclaurin continuation with a simple pole at s = 1. Numerical values have no verified enclosure." },
} as const;
export type RHStudyId = keyof typeof RH_STUDIES;
export type RHStudyState = Readonly<{
  version: 1;
  id: RHStudyId;
  a: string;
  b: string;
  sigma: string;
  t: string;
  branch: number;
  start: number;
  end: number;
  selected: number;
  display: "linear" | "log";
  phase: "principal" | "unwrapped";
  view: "guided" | "full";
  sweep: "base" | "exponent";
  connect: boolean;
}>;

export function defaultRHStudy(id: RHStudyId): RHStudyState {
  return { version: 1, id, a: "2", b: id === "RH-S02" ? "0" : id === "RH-S05" ? ".01" : "3", sigma: id === "RH-S02" ? "1" : "2",
    t: id === "RH-S02" || id === "RH-S03" ? "3" : "0", branch: 0, start: id === "RH-S03" ? 1 : 0,
    end: 100, selected: id === "RH-S01" ? 2 : 3, display: "linear", phase: "principal",
    view: "guided", sweep: "base", connect: false };
}

export function normalizeRHStudy(value: unknown): RHStudyState | null {
  if (!value || typeof value !== "object") return null;
  const s = value as RHStudyState;
  if (s.version !== 1 || typeof s.id !== "string" || !Object.hasOwn(RH_STUDIES, s.id)) return null;
  if (Object.keys(s).length !== Object.keys(defaultRHStudy(s.id)).length ||
      ![s.a, s.b, s.sigma, s.t].every(v => typeof v === "string" && rhExactReal(v) !== null) ||
      ![s.branch, s.start, s.end, s.selected].every(Number.isSafeInteger) ||
      Math.abs(s.branch) > 1000 || s.start < 0 || s.end < s.start || s.end > RH_MAX_TERMS ||
      s.selected < 0 || s.selected > RH_MAX_TERMS ||
      (s.display !== "linear" && s.display !== "log") || (s.phase !== "principal" && s.phase !== "unwrapped") ||
      (s.view !== "guided" && s.view !== "full") || (s.sweep !== "base" && s.sweep !== "exponent") ||
      typeof s.connect !== "boolean") return null;
  return s;
}

export type RHStudyRow = Readonly<{
  key: number;
  x: number;
  sample: RHSample;
  term?: RHSample | null;
  cancellation?: number | null;
  comparison?: RHSample;
  bound?: number | null;
}>;
export type RHStudyResult = Readonly<{
  rows: readonly RHStudyRow[];
  probe: RHStudyRow | null;
  predecessor: RHStudyRow | null;
  revision: string;
  method: string;
  binaryBits: 53;
  status: string;
  details: Readonly<Record<string, string | number | boolean | null>>;
}>;

const valueOf = (literal: string) => rhExactReal(literal)!.value;
const realPowerRow = (x: number, sample: RHSample): RHStudyRow => ({ key: x, x, sample });

export function rhStudyRevision(s: RHStudyState) {
  return structuralHash({ id: s.id, method: RH_STUDIES[s.id].method, a: s.a, b: s.b,
    sigma: s.sigma, t: s.t, branch: s.branch, start: s.start, end: s.end, sweep: s.sweep,
    positiveAxis: s.id === "RH-S01" && s.display === "log" });
}

export function evaluateRHStudy(s: RHStudyState): RHStudyResult {
  if (!normalizeRHStudy(s)) throw Error("Invalid RH study request.");
  const a = valueOf(s.a), b = valueOf(s.b), z = C(valueOf(s.sigma), valueOf(s.t));
  const finish = (rows: readonly RHStudyRow[], probe: RHStudyRow | null = rows.find(row => row.key === s.selected) ?? null,
    predecessor: RHStudyRow | null = null, details: RHStudyResult["details"] = {}, status = "ok"): RHStudyResult =>
    ({ rows, probe, predecessor, details, status, revision: rhStudyRevision(s), method: RH_STUDIES[s.id].method,
      binaryBits: RH_BINARY_BITS });
  if (s.id === "RH-S01") {
    const power = rhRealPower(a, s.b);
    const byBase = s.sweep === "base";
    const x = byBase ? a : b;
    const grid = Array.from({ length: 81 }, (_, i) =>
      byBase && s.display === "log" ? 10 ** ((i - 40) / 20) : (i - 40) / 10);
    if (!grid.includes(x)) grid.push(x);
    grid.sort((left, right) => left - right);
    const rows = grid.map(x => realPowerRow(x, byBase ? rhRealPower(x, s.b).sample :
      a < 0 && x !== b ? rhUnavailable("domain", "Continuous exponent sweep requires a nonnegative base.") :
        rhRealPower(a, x === b ? s.b : String(x)).sample));
    return finish(rows, realPowerRow(x, power.sample), null, { logBase: power.logBase,
      baseDerivative: power.baseDerivative, exponentDerivative: power.exponentDerivative });
  }
  if (s.id === "RH-S02") {
    const base = C(a, b);
    const sample = rhComplexPower(base, z, s.branch);
    const rows = Array.from({ length: 81 }, (_, i) => {
      const offset = (i - 40) / 10;
      const w = s.sweep === "base" ? C(z.re, z.im + offset) : C(z.re + offset, z.im);
      return { key: i, x: offset, sample: rhComplexPower(base, w, s.branch) };
    });
    return finish(rows, { key: 40, x: 0, sample }, null,
      { branch: s.branch, onCut: a < 0 && b === 0, cut: "negative real axis" });
  }
  if (s.id === "RH-S03") {
    const start = Math.max(1, s.start);
    const rows = Array.from({ length: Math.max(0, s.end - start + 1) }, (_, i) => {
      const n = start + i;
      return { key: n, x: n, sample: rhDirichletTerm(n, z) };
    });
    return finish(rows);
  }
  if (s.id === "RH-S07") {
    const zeta = rhZeta(z, { budget: s.end });
    const rows = Array.from({ length: 81 }, (_, i) => {
      const offset = (i - 40) / 10;
      const point = s.sweep === "base" ? C(z.re, z.im + offset) : C(z.re + offset, z.im);
      return { key: i, x: offset, sample: i === 40 ? zeta.sample : rhZeta(point, { budget: s.end }).sample };
    });
    return finish(rows, rows[40], null, { "Analytic truncation bound (binary64)": zeta.truncationBound,
      "Explicit series terms": zeta.terms, "Numerical enclosure": zeta.numericEnclosure,
      "Difference from eta quotient": rhDiscrepancy(zeta.sample, rhEta(z).quotient) }, zeta.sample.status);
  }
  const alternating = s.id === "RH-S06";
  const sums = rhPartialSums(z, s.end, { alternating });
  const ordinary = alternating ? rhPartialSums(z, s.end) : null;
  const rows = sums.rows.map(({ n, sum, term, cancellation }) => ({ key: n, x: n, sample: sum, term, cancellation,
    ...(ordinary?.rows[n] ? { comparison: ordinary.rows[n].sum } : {}),
    ...(s.id === "RH-S05" ? { bound: rhOrdinaryTail(z.re, n).bound } : {}) }));
  const visible = rows.filter(row => row.key >= s.start);
  const probe = visible.find(row => row.key === s.selected) ?? null;
  const details: Record<string, string | number | boolean | null> = {};
  if (s.id === "RH-S05") {
    const planned = rhPlanTail(z.re, b, s.end);
    const tail = rhOrdinaryTail(z.re, probe?.key ?? s.end);
    details["Tail applicability"] = tail.status.toUpperCase();
    details["Absolute truncation bound"] = tail.bound;
    details["Measured ζ difference"] = z.re > 1 && probe ? rhDiscrepancy(probe.sample, rhZeta(z).sample) : null;
    details["Target tolerance"] = b;
    details["Planned N"] = planned.n;
    details["Planning status"] = planned.status.toUpperCase();
  }
  if (alternating) {
    const eta = rhEta(z);
    details["Eta denominator magnitude"] = eta.denominator;
    details["Quotient status"] = eta.quotient.status.toUpperCase();
    details["Euler transform Re eta"] = eta.eta.status === "ok" ? eta.eta.value.re : null;
    details["Euler transform Im eta"] = eta.eta.status === "ok" ? eta.eta.value.im : null;
    details["48 vs 64 Euler levels difference"] = eta.empiricalDifference;
    details["Accuracy"] = "empirical";
  }
  return finish(visible, probe, probe ? rows[probe.key - 1] ?? null : null, details, sums.status);
}

export function rhStudyExpression(s: RHStudyState): string | null {
  const z = "{" + s.sigma + "," + s.t + "}";
  switch (s.id) {
    case "RH-S01": return "M3DRealPower[" + s.a + "," + s.b + "]";
    case "RH-S02": return "M3DComplexPower[{" + s.a + "," + s.b + "}," + z + "," + s.branch + "]";
    case "RH-S03": return s.selected >= Math.max(1, s.start) && s.selected <= s.end
      ? "M3DDirichletTerm[" + s.selected + "," + z + "]" : null;
    case "RH-S04":
    case "RH-S05": return s.selected >= s.start && s.selected <= s.end
      ? "M3DDirichletPartialSum[" + s.selected + "," + z + "]" : null;
    case "RH-S06": return "M3DDirichletEta[" + z + "," + s.selected + "]";
    case "RH-S07": return "M3DZeta[" + z + "," + s.end + "]";
  }
}

export function createRHStudyReport(state: RHStudyState, result: RHStudyResult) {
  if (result.revision !== rhStudyRevision(state) || result.probe?.key !== evaluateProbeKey(state, result))
    throw Error("The study result is stale.");
  return { format: "math3d.rh-study", version: 1, state, result, inputHash: structuralHash(state),
    source: rhStudyExpression(state), evidence: "binary64 numerical experiment" } as const;
}

function evaluateProbeKey(state: RHStudyState, result: RHStudyResult) {
  if (state.id === "RH-S01") return valueOf(state.sweep === "base" ? state.a : state.b);
  if (state.id === "RH-S02" || state.id === "RH-S07") return 40;
  return result.rows.some(row => row.key === state.selected) ? state.selected : undefined;
}

export function readRHStudyReport(value: unknown): RHStudyState | null {
  if (!value || typeof value !== "object") return null;
  const report = value as ReturnType<typeof createRHStudyReport>;
  if (report.format !== "math3d.rh-study" || report.version !== 1) return null;
  const state = normalizeRHStudy(report.state);
  if (!state || report.inputHash !== structuralHash(state) || report.source !== rhStudyExpression(state)) return null;
  return state;
}
