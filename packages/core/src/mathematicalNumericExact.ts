import { makeExactInteger, makeExactRational, type MathematicalExactValue } from "./mathematicalExactArithmetic";

/** Convert a finite binary64 endpoint exactly, without decimal round-tripping. */
export function exactEndpoint(x: number): MathematicalExactValue {
  if (!Number.isFinite(x)) throw new TypeError("Expected finite binary64 endpoint.");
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
