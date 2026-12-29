import { abs, C, exp, isFiniteC, log, mul, sin, sub, type Complex } from "./complexArithmetic";
import { rhLogGamma } from "./rhHardy";
import { rhSample, rhUnavailable, type RHSample } from "./rhPowers";
import { rhDiscrepancy, rhZeta } from "./rhZeta";

export const rhReflect = (s: Complex): Complex => C(1 - s.re, -s.im);

function xiRight(s: Complex, budget: number): RHSample {
  const zeta = rhZeta(s, { budget }).sample;
  const gamma = rhLogGamma(C(s.re / 2, s.im / 2));
  if (zeta.status !== "ok") return zeta;
  if (!gamma) return rhUnavailable("unsupported", "The log-gamma factor is outside the supported half-plane.");
  const product = mul(mul(s, C(s.re - 1, s.im)), zeta.value);
  const weight = exp(C(gamma.re - (s.re / 2) * Math.log(Math.PI) - Math.LN2, gamma.im - (s.im / 2) * Math.log(Math.PI)));
  const combined = mul(product, weight);
  if (weight.re === 0 && weight.im === 0) return rhUnavailable("underflow", "The completed-function weight rounded to zero.");
  return rhSample(combined);
}

export function rhXi(s: Complex, budget = 300): Readonly<{ sample: RHSample; method: string }> {
  if (!isFiniteC(s)) return { sample: rhUnavailable("domain", "Use finite coordinates."), method: "domain" };
  if (s.im === 0 && (s.re === 0 || s.re === 1)) return { sample: rhSample(C(.5)), method: "analytic-limit" };
  if (s.re <= 0) return { sample: xiRight(rhReflect(s), budget), method: "xi-reflection" };
  return { sample: xiRight(s, budget), method: "xi-log-gamma" };
}

export function rhReflectZeta(s: Complex, budget = 300): RHSample {
  if (!isFiniteC(s) || s.re >= 1 || Math.abs(s.im) > 100)
    return rhUnavailable("unsupported", "Regular reflection profile requires Re(s) < 1 and |t| ≤ 100.");
  const reflected = rhReflect(s);
  const zeta = rhZeta(reflected, { budget }).sample;
  if (zeta.status !== "ok") return zeta;
  const gamma = rhLogGamma(reflected);
  const sine = sin(C(Math.PI * s.re / 2, Math.PI * s.im / 2));
  if (!gamma || abs(sine) <= 1e-10 || zeta.modulus <= 1e-10)
    return rhUnavailable("unresolved", "The reflection product is near a zero or singular factor.");
  // 2(2π)^(s−1) sin(πs/2) Γ(1−s) ζ(1−s), grouped in log form.
  const a = log(sine), b = log(zeta.value), scale = Math.log(2 * Math.PI);
  return rhSample(exp(C(Math.LN2 + (s.re - 1) * scale + a.re + gamma.re + b.re,
    s.im * scale + a.im + gamma.im + b.im)));
}

export function rhSymmetry(s: Complex, budget = 300) {
  const reflected = rhReflect(s), conjugate = C(s.re, -s.im);
  const zeta = rhZeta(s, { budget }).sample, reflection = rhReflectZeta(s, budget);
  const xi = rhXi(s, budget), reflectedXi = rhXi(reflected, budget);
  const absolute = rhDiscrepancy(zeta, reflection);
  const scaled = absolute !== null && zeta.status === "ok" && reflection.status === "ok"
    ? absolute / Math.max(1, zeta.modulus, reflection.modulus) : null;
  const other = rhZeta(conjugate, { budget }).sample;
  const conjugation = zeta.status === "ok" && other.status === "ok"
    ? abs(sub(zeta.value, C(other.value.re, -other.value.im))) : null;
  const independentXiPaths = xi.method !== "xi-reflection" && reflectedXi.method !== "xi-reflection";
  return { reflected, conjugate, zeta, reflection, xi, reflectedXi, absolute, scaled,
    conjugation: conjugation !== null && Number.isFinite(conjugation) ? conjugation : null, independentXiPaths,
    xiResidual: independentXiPaths ? rhDiscrepancy(xi.sample, reflectedXi.sample) : null };
}
