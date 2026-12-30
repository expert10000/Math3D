import { abs, C, exp, isFiniteC, log, mul, type Complex } from "./complexArithmetic";

export type RHStatus = "ok" | "domain" | "pole" | "branch_cut" | "overflow" | "underflow" |
  "unsupported" | "budget" | "unresolved";

export type RHSample = Readonly<{
  status: "ok";
  value: Complex;
  modulus: number;
  phase: number | null;
  unwrappedPhase: number | null;
}> | Readonly<{
  status: Exclude<RHStatus, "ok">;
  reason: string;
}>;

export const RH_BINARY_BITS = 53;
export const RH_MAX_PHASE = 1e6;

export function rhUnavailable(status: Exclude<RHStatus, "ok">, reason: string): RHSample {
  return { status, reason };
}

export function rhSample(value: Complex, unwrappedPhase: number | null = null): RHSample {
  const modulus = abs(value);
  if (!isFiniteC(value) || !Number.isFinite(modulus)) return rhUnavailable("overflow", "Result exceeds binary64 range.");
  const phase = modulus === 0 ? null : principalPhase(value);
  return { status: "ok", value: C(value.re || 0, value.im || 0), modulus, phase,
    unwrappedPhase: phase === null ? null : unwrappedPhase };
}

function principalPhase(value: Complex) {
  const angle = Math.atan2(value.im, value.re);
  return angle === -Math.PI ? Math.PI : angle || 0;
}

export function rhPolar(logModulus: number, phase: number): RHSample {
  if (!Number.isFinite(phase) || Math.abs(phase) > RH_MAX_PHASE)
    return rhUnavailable("unsupported", "The phase exceeds the supported argument range.");
  const value = exp(C(logModulus, phase));
  if (value.re === 0 && value.im === 0) return rhUnavailable("underflow", "Nonzero magnitude rounded to zero.");
  return rhSample(value, phase);
}

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/** Classify the exact literal before converting it to binary64. Deliberately
 * bound the input length and decimal shift, including exponents in notation. */
export function rhExactReal(source: string): { value: number; numerator: bigint; denominator: bigint } | null {
  if (source.length > 96) return null;
  const rational = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(source.trim());
  const decimal = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(source.trim());
  let numerator: bigint, denominator: bigint;
  if (rational) {
    numerator = BigInt(rational[1]);
    denominator = BigInt(rational[2]);
    if (denominator === 0n) return null;
    if (denominator < 0n) [numerator, denominator] = [-numerator, -denominator];
  } else if (decimal && (decimal[2] || decimal[3])) {
    const digits = decimal[3] ?? "";
    const shift = Number(decimal[4] ?? 0) - digits.length;
    if (!Number.isSafeInteger(shift) || Math.abs(shift) > 400) return null;
    numerator = BigInt(decimal[1] + decimal[2] + digits);
    denominator = 10n ** BigInt(Math.max(0, -shift));
    numerator *= 10n ** BigInt(Math.max(0, shift));
  } else return null;
  const divisor = gcd(numerator, denominator);
  numerator /= divisor;
  denominator /= divisor;
  const value = decimal ? Number(source) : Number(numerator) / Number(denominator);
  if (!Number.isFinite(value) || (value === 0 && numerator !== 0n)) return null;
  return { value: value || 0, numerator, denominator };
}

export type RHRealPower = {
  sample: RHSample;
  logBase: number | null;
  baseDerivative: number | null;
  exponentDerivative: number | null;
};

export function rhRealPower(base: number, exponentLiteral: string): RHRealPower {
  const exponent = rhExactReal(exponentLiteral);
  const logBase = base > 0 && Number.isFinite(base) ? Math.log(base) : null;
  const fail = (status: Exclude<RHStatus, "ok">, reason: string): RHRealPower =>
    ({ sample: rhUnavailable(status, reason), logBase, baseDerivative: null, exponentDerivative: null });
  if (!Number.isFinite(base) || !exponent) return fail("domain", "Enter a finite base and an exact decimal or rational exponent.");
  if (base === 0 && exponent.numerator <= 0n) return fail("domain", "Zero to a nonpositive exponent is undefined here.");
  if (base < 0 && exponent.denominator % 2n === 0n) return fail("domain", "A negative base needs an odd reduced denominator.");
  const sign = base < 0 && exponent.numerator % 2n !== 0n ? -1 : 1;
  const magnitude = Math.abs(base) ** exponent.value;
  if (magnitude === 0 && base !== 0) return fail("underflow", "Nonzero real power rounded to zero.");
  const value = sign * magnitude;
  const finite = (n: number) => Number.isFinite(n) ? n || 0 : null;
  return { sample: rhSample(C(value)), logBase,
    baseDerivative: base === 0 || !Number.isFinite(value) ? null : finite(exponent.value * value / base),
    exponentDerivative: logBase === null ? null : finite(value * logBase) };
}

export type RHPowerConvention = "positive-base" | "logarithm-sheet";

/** Arg is in (-π, π]. On the negative real ray the assigned boundary value
 * is from above, also for signed zero. A caller sampling a path must mask a
 * cut crossing or explicitly supply its continued angle. */
export function rhComplexPower(base: Complex, exponent: Complex, branch = 0,
  convention: RHPowerConvention = "logarithm-sheet", continuedAngle?: number): RHSample {
  if (!isFiniteC(base) || !isFiniteC(exponent) || !Number.isSafeInteger(branch))
    return rhUnavailable("domain", "Finite coordinates and an integer logarithm sheet are required.");
  if (convention === "positive-base" && (base.re <= 0 || base.im !== 0 || branch !== 0 || continuedAngle !== undefined))
    return rhUnavailable("domain", "The positive-base convention requires a positive real base and sheet zero.");
  if (base.re === 0 && base.im === 0) return exponent.im === 0 && exponent.re > 0
    ? rhSample(C()) : rhUnavailable("domain", "At zero, only strictly positive real exponents are defined.");
  const integer = exponent.im === 0 && Number.isSafeInteger(exponent.re);
  if (integer && exponent.re === 0) return rhSample(C(1), 0);
  const angle = (continuedAngle ?? principalPhase(base)) + (integer ? 0 : 2 * Math.PI * branch);
  if (continuedAngle !== undefined && (!Number.isFinite(continuedAngle) ||
      Math.abs(Math.atan2(Math.sin(continuedAngle - principalPhase(base)),
        Math.cos(continuedAngle - principalPhase(base)))) > 1e-8))
    return rhUnavailable("domain", "Continued angle must represent the supplied base.");
  const power = mul(exponent, C(log(base).re, angle));
  if (integer && base.im === 0 && Math.abs(power.im) <= RH_MAX_PHASE) {
    const value = base.re ** exponent.re;
    return value === 0 ? rhUnavailable("underflow", "Nonzero magnitude rounded to zero.") : rhSample(C(value), power.im);
  }
  return rhPolar(power.re, power.im);
}
