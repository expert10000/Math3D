import { abs, C, div, isFiniteC, log, mul, sub, type Complex } from "./complexArithmetic";
import { RHAccumulator, RH_MAX_TERMS, rhDirichletTerm } from "./rhDirichlet";
import { rhPolar, rhSample, rhUnavailable, type RHSample } from "./rhPowers";
import { rhDiscrepancy, rhZeta } from "./rhZeta";

export const RH_PRIME_LIMIT = RH_MAX_TERMS;

export function rhPrimesThrough(limit: number): number[] {
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > RH_PRIME_LIMIT)
    throw Error("Use an integer prime cutoff from 0 to " + RH_PRIME_LIMIT + ".");
  const composite = new Uint8Array(limit + 1);
  const primes: number[] = [];
  for (let p = 2; p <= limit; p++) {
    if (composite[p]) continue;
    primes.push(p);
    if (p * p <= limit) for (let k = p * p; k <= limit; k += p) composite[k] = 1;
  }
  return primes;
}

export type RHEulerRow = Readonly<{
  p: number;
  index: number;
  factor: RHSample;
  product: RHSample;
  direct: RHSample;
  summedLog: Complex | null;
}>;

export function rhEulerProduct(s: Complex, limit: number) {
  if (!isFiniteC(s)) throw Error("Use finite Euler-product coordinates.");
  const primes = rhPrimesThrough(limit);
  const re = new RHAccumulator(), im = new RHAccumulator();
  const rows: RHEulerRow[] = [];
  let direct = rhSample(C(1)), product = direct;
  for (const [i, p] of primes.entries()) {
    const term = rhDirichletTerm(p, s);
    const denominator = term.status === "ok" ? sub(C(1), term.value) : null;
    if (!denominator || term.status !== "ok" || abs(denominator) <= 1e-12 * Math.max(1, term.modulus)) {
      product = rhUnavailable("unresolved", "A prime factor has an unresolved or near-zero denominator.");
      rows.push({ p, index: i + 1, factor: product, product, direct: product, summedLog: null });
      break;
    }
    const logarithm = log(denominator);
    re.add(-logarithm.re);
    im.add(-logarithm.im);
    const summedLog = C(re.value(), im.value());
    const factor = rhSample(div(C(1), denominator));
    if (direct.status === "ok" && factor.status === "ok") direct = rhSample(mul(direct.value, factor.value));
    product = rhPolar(summedLog.re, summedLog.im);
    rows.push({ p, index: i + 1, factor, direct, product, summedLog });
  }
  return { rows, product, infiniteIdentityDomain: s.re > 1, publishedPrimes: rows.length, requestedPrimes: primes.length,
    referenceDifference: s.re > 1 ? rhDiscrepancy(product, rhZeta(s).sample) : null };
}

type RHPrimeTotals = Readonly<{ pi: number; theta: number; psi: number }>;
export type RHPrimeEvent = Readonly<{
  at: number; p: number; exponent: number; left: RHPrimeTotals; right: RHPrimeTotals;
}>;

export function rhPrimeFunctions(x: number) {
  if (!Number.isFinite(x) || x > RH_PRIME_LIMIT) throw Error("Use a finite x at or below " + RH_PRIME_LIMIT + ".");
  const end = Math.max(0, Math.floor(x));
  const events: { at: number; p: number; exponent: number }[] = [];
  for (const p of rhPrimesThrough(end)) {
    for (let value = p, exponent = 1; value <= end; value *= p, exponent++) events.push({ at: value, p, exponent });
  }
  events.sort((left, right) => left.at - right.at);
  const theta = new RHAccumulator(), psi = new RHAccumulator();
  let right: RHPrimeTotals = { pi: 0, theta: 0, psi: 0 };
  const rows: RHPrimeEvent[] = events.map(event => {
    const left = right;
    const weight = Math.log(event.p);
    const prime = event.exponent === 1;
    if (prime) theta.add(weight);
    psi.add(weight);
    right = { pi: left.pi + (prime ? 1 : 0), theta: theta.value(), psi: psi.value() };
    return { ...event, left, right };
  });
  const jump = rows.at(-1)?.at === x ? rows[rows.length - 1] : null;
  return { x, rows, totals: right, jump, convention: "right_continuous" as const };
}
