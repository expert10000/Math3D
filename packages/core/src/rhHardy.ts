import { abs, add, C, div, exp, isFiniteC, log, mul, scale, sub, type Complex } from "./complexArithmetic";
import { rhSample, rhUnavailable, type RHSample } from "./rhPowers";
import { RH_BERNOULLI_FACTORS, rhZeta } from "./rhZeta";

/** Shift right by Γ(z+1)=zΓ(z), then use the Stirling expansion on the
 * right half-plane. Every logarithm has positive real input coordinate. */
export function rhLogGamma(z: Complex): Complex | null {
  if (!isFiniteC(z) || z.re <= 0 || z.re > 32 || Math.abs(z.im) > 200) return null;
  const steps = Math.max(0, Math.ceil(12 - z.re));
  const w = C(z.re + steps, z.im);
  let value = add(sub(mul(C(w.re - .5, w.im), log(w)), w), C(.5 * Math.log(2 * Math.PI)));
  const inv = div(C(1), w), invSquared = mul(inv, inv);
  let power = inv, factorial = 1;
  for (let k = 0; k < 8; k++) {
    if (k > 0) factorial *= (2 * k - 1) * (2 * k);
    value = add(value, scale(power, RH_BERNOULLI_FACTORS[k] * factorial));
    power = mul(power, invSquared);
  }
  for (let k = 0; k < steps; k++) value = sub(value, log(C(z.re + k, z.im)));
  return isFiniteC(value) ? value : null;
}

export type RHHardy = Readonly<{
  theta: number | null;
  zeta: RHSample;
  hardy: RHSample;
  leakage: number | null;
}>;

export function rhHardy(t: number, budget = 300): RHHardy {
  const zeta = rhZeta(C(.5, t), { budget }).sample;
  const gamma = rhLogGamma(C(.25, t / 2));
  const theta = gamma ? gamma.im - t / 2 * Math.log(Math.PI) : null;
  const hardy = zeta.status !== "ok" ? zeta : theta === null
    ? rhUnavailable("unsupported", "The complex log-gamma profile is unavailable.")
    : rhSample(mul(exp(C(0, theta)), zeta.value));
  return { theta, zeta, hardy, leakage: hardy.status === "ok" ? Math.abs(hardy.value.im) : null };
}

export type RHRootCandidate = Readonly<{
  lo: number;
  hi: number;
  t: number | null;
  residual: number | null;
  iterations: number;
  status: "sign_change" | "candidate" | "unresolved";
  termination: "width" | "zero_sample" | "no_sign_change" | "unavailable" | "budget" | "invalid_interval";
}>;

type RealAt = (t: number) => number | null;

/** Inexact numerical bracket. Its width is not a certified location bound
 * because the endpoint signs were evaluated using floating-point arithmetic. */
export function rhRefineBracket(evaluate: RealAt, lo: number, hi: number, goal = 1e-10, budget = 48): RHRootCandidate {
  let iterations = 0;
  const finish = (status: RHRootCandidate["status"], termination: RHRootCandidate["termination"],
    t: number | null = null, residual: number | null = null): RHRootCandidate =>
    ({ lo, hi, t, residual, status, termination, iterations });
  if (![lo, hi, hi - lo, goal].every(Number.isFinite) || !(lo < hi) ||
      goal <= 0 || !Number.isSafeInteger(budget) || budget < 0 || budget > 80)
    return finish("unresolved", "invalid_interval");
  let left = evaluate(lo);
  const right = evaluate(hi);
  if (left === null || right === null || !Number.isFinite(left) || !Number.isFinite(right))
    return finish("unresolved", "unavailable");
  if (left === 0 || right === 0) return finish("candidate", "zero_sample", left === 0 ? lo : hi, 0);
  if (Math.sign(left) === Math.sign(right)) return finish("unresolved", "no_sign_change");
  while (iterations < budget) {
    const midpoint = lo + (hi - lo) / 2;
    const value = evaluate(midpoint);
    iterations++;
    if (value === null || !Number.isFinite(value)) return finish("unresolved", "unavailable");
    if (value === 0) return finish("candidate", "zero_sample", midpoint, 0);
    if (hi - lo <= goal || midpoint === lo || midpoint === hi)
      return finish("sign_change", "width", midpoint, Math.abs(value));
    if (Math.sign(value) === Math.sign(left)) { lo = midpoint; left = value; }
    else hi = midpoint;
  }
  return finish("unresolved", "budget");
}

export function rhScanHardy(lo: number, hi: number, intervals: number, workBudget = 300) {
  if (![lo, hi].every(Number.isFinite) || lo >= hi || lo < -200 || hi > 200 ||
      !Number.isSafeInteger(intervals) || intervals < 1 || intervals > 512) throw Error("Invalid critical-line scan.");
  const cache = new Map<number, number | null>();
  const evaluate = (t: number) => {
    if (!cache.has(t)) {
      const hardy = rhHardy(t, workBudget);
      cache.set(t, hardy.hardy.status === "ok" && hardy.leakage !== null && hardy.leakage <= 1e-8 ? hardy.hardy.value.re : null);
    }
    return cache.get(t)!;
  };
  const candidates: RHRootCandidate[] = [], unresolved: RHRootCandidate[] = [];
  const exactSamples = new Set<number>();
  let sameSign = 0;
  for (let i = 0; i < intervals; i++) {
    const a = i === 0 ? lo : lo + (hi - lo) * (i / intervals);
    const b = i === intervals - 1 ? hi : lo + (hi - lo) * ((i + 1) / intervals);
    const result = rhRefineBracket(evaluate, a, b);
    if (result.termination === "no_sign_change") sameSign++;
    else if (result.status === "unresolved") unresolved.push(result);
    else if (result.t !== null && !exactSamples.has(result.t)) {
      exactSamples.add(result.t);
      candidates.push(result);
    }
  }
  return { candidates, unresolved, sameSign, intervals, sampled: cache.size, certified: false } as const;
}

/** Optional local Newton candidate. Small residual is only a stopping test. */
export function rhRefineComplexCandidate(fn: (z: Complex) => Complex, derivative: (z: Complex) => Complex,
  seed: Complex, budget = 32): { status: "candidate" | "unresolved"; reason: string; point: Complex | null; residual: number | null } {
  if (!isFiniteC(seed) || !Number.isSafeInteger(budget) || budget < 0 || budget > 64)
    return { status: "unresolved", reason: "invalid_input", point: null, residual: null };
  let point = seed;
  for (let i = 0; i < budget; i++) {
    const value = fn(point), magnitude = abs(value);
    if (!Number.isFinite(magnitude)) return { status: "unresolved", reason: "unavailable", point, residual: null };
    if (magnitude <= 1e-12) return { status: "candidate", reason: "small_residual", point, residual: magnitude };
    const slope = derivative(point), slopeMagnitude = abs(slope);
    if (!Number.isFinite(slopeMagnitude) || slopeMagnitude <= 1e-14)
      return { status: "unresolved", reason: "singular_derivative", point, residual: magnitude };
    const next = sub(point, div(value, slope));
    if (!isFiniteC(next)) return { status: "unresolved", reason: "unavailable", point, residual: magnitude };
    point = next;
  }
  return { status: "unresolved", reason: "budget", point, residual: null };
}
