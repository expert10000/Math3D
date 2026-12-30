import { C, type Complex } from "./complexArithmetic";
import { rhPolar, rhSample, rhUnavailable, type RHSample } from "./rhPowers";

export const RH_MAX_TERMS = 10_000;

export function rhDirichletTerm(n: number, s: Complex): RHSample {
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isFinite(s.re) || !Number.isFinite(s.im))
    return rhUnavailable("domain", "A positive safe integer n and finite s are required.");
  if (n === 1) return rhSample(C(1), 0);
  const logN = Math.log(n);
  return rhPolar(-s.re * logN, -s.im * logN);
}

/** Neumaier addition preserves low-order contributions even when a new
 * summand exceeds the running total. Each component is accumulated separately. */
export class RHAccumulator {
  private sum = 0;
  private correction = 0;

  add(value: number) {
    const next = this.sum + value;
    this.correction += Math.abs(this.sum) >= Math.abs(value)
      ? (this.sum - next) + value : (value - next) + this.sum;
    this.sum = next;
  }

  value() {
    return this.sum + this.correction;
  }
}

export type RHCumulativeRow = Readonly<{
  n: number;
  term: RHSample | null;
  sum: RHSample;
  cancellation: number | null;
}>;

export type RHCumulative = Readonly<{
  status: "ok" | "domain" | "budget" | "cancelled" | "unresolved";
  rows: readonly RHCumulativeRow[];
  result: RHSample | null;
}>;

export function rhPartialSums(s: Complex, end: number, options: {
  alternating?: boolean; signal?: AbortSignal; budget?: number;
} = {}): RHCumulative {
  const budget = options.budget ?? RH_MAX_TERMS;
  if (!Number.isSafeInteger(end) || end < 0 || !Number.isFinite(s.re) || !Number.isFinite(s.im) ||
      !Number.isSafeInteger(budget) || budget < 0)
    return { status: "domain", rows: [], result: null };
  if (end > Math.min(budget, RH_MAX_TERMS)) return { status: "budget", rows: [], result: null };
  if (options.signal?.aborted) return { status: "cancelled", rows: [], result: null };
  const re = new RHAccumulator(), im = new RHAccumulator(), absolute = new RHAccumulator();
  const rows: RHCumulativeRow[] = [{ n: 0, term: null, sum: rhSample(C()), cancellation: null }];
  for (let n = 1; n <= end; n++) {
    if (options.signal?.aborted) return { status: "cancelled", rows: [], result: null };
    let term = rhDirichletTerm(n, s);
    if (term.status === "ok" && options.alternating && n % 2 === 0)
      term = rhSample(C(-term.value.re, -term.value.im),
        term.unwrappedPhase === null ? null : term.unwrappedPhase + Math.PI);
    if (term.status !== "ok") {
      const sum = rhUnavailable("unresolved", "A contributing term was not resolved.");
      rows.push({ n, term, sum, cancellation: null });
      return { status: "unresolved", rows, result: sum };
    }
    re.add(term.value.re);
    im.add(term.value.im);
    absolute.add(term.modulus);
    const sum = rhSample(C(re.value(), im.value()));
    const magnitudeSum = absolute.value();
    const cancellation = sum.status === "ok" && Number.isFinite(magnitudeSum) && magnitudeSum > 0
      ? Math.min(1, sum.modulus / magnitudeSum) : null;
    rows.push({ n, term, sum, cancellation });
    if (sum.status !== "ok") return { status: "unresolved", rows, result: sum };
  }
  return { status: "ok", rows, result: rows[rows.length - 1].sum };
}
