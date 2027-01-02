import { RHAccumulator } from "./rhDirichlet";
import { rhPrimeFunctions, RH_PRIME_LIMIT } from "./rhPrimes";

/** li(x) = Ei(log x). The fixed series budget covers 2 ≤ x ≤ RH_PRIME_LIMIT. */
export function rhLogarithmicIntegral(x: number): number | null {
  if (!Number.isFinite(x) || x < 2 || x > RH_PRIME_LIMIT) return null;
  const y = Math.log(x), sum = new RHAccumulator();
  let term = 1;
  for (let k = 1; k <= 64; k++) {
    term *= y / k;
    sum.add(term / k);
  }
  return .5772156649015329 + Math.log(y) + sum.value();
}

export function rhArithmeticTable(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > RH_PRIME_LIMIT) throw Error("Invalid arithmetic cutoff.");
  const { rows: events } = rhPrimeFunctions(limit);
  const mu = new Int8Array(limit + 1).fill(1);
  for (const { p, exponent } of events) {
    if (exponent !== 1) continue;
    for (let n = p; n <= limit; n += p) mu[n] *= -1;
    for (let n = p * p; n <= limit; n += p * p) mu[n] = 0;
  }
  let event = 0, mertens = 0;
  return Array.from({ length:limit }, (_, i) => {
    const n = i + 1;
    const jump = events[event]?.at === n ? events[event++] : undefined;
    const totals = events[event - 1]?.right ?? { pi:0, theta:0, psi:0 };
    mertens += mu[n];
    return { n, ...totals, li:rhLogarithmicIntegral(n), mangoldt:jump ? Math.log(jump.p) : 0, mu:mu[n], mertens };
  });
}
