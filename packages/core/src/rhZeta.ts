import { abs, add, C, div, isFiniteC, mul, scale, sub, type Complex } from "./complexArithmetic";
import { RHAccumulator, RH_MAX_TERMS, rhDirichletTerm } from "./rhDirichlet";
import { rhSample, rhUnavailable, type RHSample } from "./rhPowers";

export type RHTail = Readonly<{
  status: "bounded" | "not_applicable" | "domain" | "unresolved";
  bound: number | null;
}>;

/** Integral comparison of the decreasing majorant x^(−σ). Evaluation of
 * the mathematical bound uses ordinary, non-directed binary64 rounding. */
export function rhOrdinaryTail(sigma: number, n: number): RHTail {
  if (!Number.isFinite(sigma) || !Number.isSafeInteger(n) || n < 1) return { status: "domain", bound: null };
  if (sigma <= 1) return { status: "not_applicable", bound: null };
  const bound = n ** (1 - sigma) / (sigma - 1);
  return Number.isFinite(bound) && bound > 0 ? { status: "bounded", bound } : { status: "unresolved", bound: null };
}

export function rhPlanTail(sigma: number, tolerance: number, budget = RH_MAX_TERMS) {
  if (!Number.isFinite(tolerance) || tolerance <= 0 || !Number.isSafeInteger(budget) || budget < 1)
    return { status: "domain", n: null } as const;
  const cap = Math.min(RH_MAX_TERMS, budget);
  const tail = rhOrdinaryTail(sigma, cap);
  if (tail.status !== "bounded") return { status: tail.status, n: null };
  if (tail.bound! > tolerance) return { status: "budget", n: cap } as const;
  let low = 1, high = cap;
  while (low < high) {
    const midpoint = Math.floor((low + high) / 2);
    const check = rhOrdinaryTail(sigma, midpoint);
    if (check.status === "bounded" && check.bound! <= tolerance) high = midpoint;
    else low = midpoint + 1;
  }
  return { status: "bounded", n: low } as const;
}

export type RHEta = Readonly<{
  eta: RHSample;
  denominator: number | null;
  quotient: RHSample;
  empiricalDifference: number | null;
}>;

function eulerEta(s: Complex, levels: number): RHSample {
  const re = new RHAccumulator(), im = new RHAccumulator();
  const differences: Complex[] = [];
  for (let n = 1; n <= levels; n++) {
    const term = rhDirichletTerm(n, s);
    if (term.status !== "ok") return term;
    differences.push(term.value);
  }
  // Δa_n = a_n − a_(n+1). The Euler transform sums Δ^k a_1 / 2^(k+1).
  for (let k = 0; k < levels; k++) {
    const weight = 2 ** (-k - 1);
    re.add(differences[0].re * weight);
    im.add(differences[0].im * weight);
    for (let i = 0; i + k + 1 < levels; i++) differences[i] = sub(differences[i], differences[i + 1]);
  }
  return rhSample(C(re.value(), im.value()));
}

export function rhEta(s: Complex): RHEta {
  const empty = (sample: RHSample): RHEta => ({ eta: sample, denominator: null, quotient: sample, empiricalDifference: null });
  if (!isFiniteC(s)) return empty(rhUnavailable("domain", "Use finite coordinates."));
  if (s.re < .1 || s.re > 16 || Math.abs(s.im) > 24)
    return empty(rhUnavailable("unsupported", "The accelerated eta profile supports 0.1 ≤ σ ≤ 16 and |t| ≤ 24."));
  const eta = eulerEta(s, 64);
  const short = eulerEta(s, 48);
  const x = (1 - s.re) * Math.LN2, angle = -s.im * Math.LN2;
  const factor = C(2 * Math.sin(angle / 2) ** 2 - Math.expm1(x) * Math.cos(angle), -Math.exp(x) * Math.sin(angle));
  const denominator = abs(factor);
  const quotient = s.re === 1 && s.im === 0 ? rhUnavailable("pole", "ζ has a simple pole at s = 1.") :
    denominator < 1e-8 ? rhUnavailable("unresolved", "The eta denominator is too small for division.") :
      eta.status === "ok" ? rhSample(div(eta.value, factor)) : eta;
  return { eta, denominator, quotient,
    empiricalDifference: eta.status === "ok" && short.status === "ok" ? abs(sub(eta.value, short.value)) : null };
}

// B_(2k)/(2k)! for k = 1 … 10.
export const RH_BERNOULLI_FACTORS = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600,
  1 / 47900160, -691 / 1307674368000, 1 / 74724249600, -3617 / 10670622842880000,
  43867 / 5109094217170944000, -174611 / 802857662698291200000] as const;

export const RH_ZETA_METHOD = "zeta-euler-maclaurin-10-v1";
export type RHZeta = Readonly<{
  sample: RHSample;
  truncationBound: number | null;
  startTail: number | null;
  terms: number;
  method: typeof RH_ZETA_METHOD;
  numericEnclosure: "not_certified";
}>;

export function rhZeta(s: Complex, options: { budget?: number; signal?: AbortSignal } = {}): RHZeta {
  const finish = (sample: RHSample, truncationBound: number | null = null, startTail: number | null = null): RHZeta =>
    ({ sample, truncationBound, startTail, terms: startTail === null ? 0 : startTail - 1,
      method: RH_ZETA_METHOD, numericEnclosure: "not_certified" });
  if (!isFiniteC(s)) return finish(rhUnavailable("domain", "Use finite coordinates."));
  if (s.re === 1 && s.im === 0) return finish(rhUnavailable("pole", "ζ has a simple pole at s = 1."));
  if (s.re < -8 || s.re > 16 || Math.abs(s.im) > 200)
    return finish(rhUnavailable("unsupported", "Euler–Maclaurin profile supports −8 ≤ σ ≤ 16 and |t| ≤ 200."));
  const n = Math.max(32, Math.ceil(Math.abs(s.im)) + 16, Math.ceil(8 - 7 * s.re));
  const budget = options.budget ?? RH_MAX_TERMS;
  const orders = RH_BERNOULLI_FACTORS.length;
  if (!Number.isSafeInteger(budget) || budget < 0) return finish(rhUnavailable("domain", "Use a nonnegative integer budget."));
  if (n - 1 + orders > budget) return finish(rhUnavailable("budget", "The continuation exceeds the work budget."));
  if (options.signal?.aborted) return finish(rhUnavailable("unresolved", "Calculation cancelled."));
  const re = new RHAccumulator(), im = new RHAccumulator();
  const accumulate = (value: Complex) => { re.add(value.re); im.add(value.im); };
  for (let k = 1; k < n; k++) {
    if (options.signal?.aborted) return finish(rhUnavailable("unresolved", "Calculation cancelled."));
    const term = rhDirichletTerm(k, s);
    if (term.status !== "ok") return finish(term);
    accumulate(term.value);
  }
  const tail = rhDirichletTerm(n, s);
  if (tail.status !== "ok") return finish(tail);
  // DLMF 25.2.9 with terms n=1…N−1 and derivatives at N.
  accumulate(div(scale(tail.value, n), C(s.re - 1, s.im)));
  accumulate(scale(tail.value, .5));
  let rising = C(1);
  let factor = 1 / n;
  for (const [k, bernoulli] of RH_BERNOULLI_FACTORS.entries()) {
    if (k > 0) rising = mul(rising, C(s.re + 2 * k - 1, s.im));
    rising = mul(rising, C(s.re + 2 * k, s.im));
    accumulate(scale(mul(tail.value, rising), bernoulli * factor));
    factor /= n * n;
  }
  // Fourier upper bound for periodic B_(2m) and the integrated absolute
  // remainder. ζ(2m) ≤ 1 + 1/(2m−1) by integral comparison.
  const order = 2 * orders;
  const last = abs(mul(rising, C(s.re + order - 1, s.im)));
  const bound = 2 * (1 + 1 / (order - 1)) * last * n ** (1 - s.re - order) /
    ((2 * Math.PI) ** order * (s.re + order - 1));
  return finish(rhSample(C(re.value(), im.value())), Number.isFinite(bound) ? bound : null, n);
}

export function rhDiscrepancy(a: RHSample, b: RHSample): number | null {
  if (a.status !== "ok" || b.status !== "ok") return null;
  const value = abs(sub(a.value, b.value));
  return Number.isFinite(value) ? value : null;
}
