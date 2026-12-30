import { structuralHash } from "./documentIdentity";
import { rhExactReal } from "./rhPowers";
import { RH_ARB_ZERO_EVIDENCE } from "./rhZeroEvidence.generated";

type Rational = NonNullable<ReturnType<typeof rhExactReal>>;
const compare = (a: Rational, b: Rational) => a.numerator * b.denominator - b.numerator * a.denominator;

const catalogRevision = structuralHash(RH_ARB_ZERO_EVIDENCE);
const catalog = RH_ARB_ZERO_EVIDENCE.rows.map(row => Object.freeze({
  ...row, provider: RH_ARB_ZERO_EVIDENCE.provider, method: RH_ARB_ZERO_EVIDENCE.method,
  realPart: RH_ARB_ZERO_EVIDENCE.realPart, catalogRevision, scope: "one simple critical-line zero" as const,
  status: "VERIFIED_ENCLOSURE" as const,
}));

export type RHZeroEnclosure = typeof catalog[number];

/** Match complete bundled enclosures against exact rational bounds. A rounded
 * display ordinate or passing numerical residual cannot supply an enclosure. */
export function rhZeroEnclosures(lower: string, upper: string): readonly RHZeroEnclosure[] {
  const lo = rhExactReal(lower), hi = rhExactReal(upper);
  if (!lo || !hi || compare(lo, hi) >= 0n) return [];
  return structuredClone(catalog.filter(row =>
    compare(lo, rhExactReal(row.lower)!) <= 0n && compare(rhExactReal(row.upper)!, hi) <= 0n));
}
