import { abs, C, mul, sub, type Complex } from "./complexArithmetic";
import { parseComplexExpressionAst } from "./complexExpressionAst";
import { RHAccumulator } from "./rhDirichlet";
import { compileRHDomain } from "./rhDomain";
import { rhZeta } from "./rhZeta";

export type RHContour = Readonly<{
  source: string;
  loops: readonly (readonly Complex[])[];
}>;

export function validRHContour(value: unknown): value is RHContour {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2) return false;
  const { source, loops } = value as RHContour;
  if (typeof source !== "string" || source.length > 256 ||
      (source !== "ζ" && !parseComplexExpressionAst(source, ["z"]).ast)) return false;
  if (!Array.isArray(loops) || loops.length < 1 || loops.length > 8) return false;
  let total = 0;
  for (const loop of loops) {
    if (!Array.isArray(loop) || loop.length < 2) return false;
    total += loop.length;
    if (total > 2048) return false;
    for (const p of loop) {
      if (!p || typeof p !== "object" || Object.keys(p).length !== 2 ||
          ![p.re, p.im].every(v => Number.isFinite(v) && Math.abs(v) <= 400)) return false;
    }
  }
  return true;
}

export function rhRectangleContour(source: string, a: Complex, b: Complex): RHContour {
  return { source, loops: [[a, C(b.re, a.im), b, C(a.re, b.im), a]] };
}

/** Polygonal image of sampled paths. Unobserved turns between samples are possible. */
export function rhSampledWinding(contour: RHContour, intervals: number) {
  if (!validRHContour(contour) || !Number.isInteger(intervals) || intervals < 1 || intervals > 64 ||
      contour.loops.reduce((n, loop) => n + 1 + (loop.length - 1) * intervals, 0) > 16000)
    throw Error("Invalid contour or winding sample budget.");
  const evaluate = contour.source === "ζ" ? (z: Complex) => rhZeta(z).sample : compileRHDomain(contour.source);
  const total = new RHAccumulator();
  let maxStep = 0, minModulus = Infinity;
  for (const loop of contour.loops) {
    const first = loop[0], last = loop[loop.length - 1];
    if (first.re !== last.re || first.im !== last.im) return { status: "open" } as const;
    let previous: number | undefined;
    for (let i = 1; i < loop.length; i++) {
      const a = loop[i - 1], b = loop[i];
      for (let j = i === 1 ? 0 : 1; j <= intervals; j++) {
        const u = j / intervals;
        const sample = evaluate(j === intervals ? b : C(a.re + (b.re - a.re) * u, a.im + (b.im - a.im) * u));
        if (sample.status !== "ok" || sample.phase === null || !(sample.modulus > 1e-12)) return { status: "unresolved" } as const;
        minModulus = Math.min(minModulus, sample.modulus);
        if (previous !== undefined) {
          const delta = sample.phase - previous;
          const step = Math.atan2(Math.sin(delta), Math.cos(delta));
          if (Math.abs(step) >= Math.PI - 1e-10) return { status: "ambiguous phase step" } as const;
          maxStep = Math.max(maxStep, Math.abs(step));
          total.add(step);
        }
        previous = sample.phase;
      }
    }
  }
  return { status: "approximate", turns: total.value() / (2 * Math.PI), maxStep, minModulus } as const;
}

/** Composite midpoint estimates and their observed difference.
 * The samples cannot certify analyticity, a winding, or a zero count. */
export function rhContourIntegral(contour: RHContour, intervals: number) {
  if (!validRHContour(contour) || ![1, 2, 4, 8, 16, 32, 64].includes(intervals))
    throw Error("Invalid contour or integration budget.");
  if (contour.loops.reduce((n, loop) => n + loop.length - 1, 0) * (intervals * 3 + 4) > 16000)
    throw Error("Reduce substeps to fit the 16,000 evaluation budget.");
  const fn = contour.source === "ζ" ? (z: Complex) => rhZeta(z).sample : compileRHDomain(contour.source);
  const integrate = (count: number) => {
    const re = new RHAccumulator(), im = new RHAccumulator();
    for (const loop of contour.loops) {
      for (let i = 1; i < loop.length; i++) {
        const a = loop[i - 1], b = loop[i], delta = sub(b, a);
        const dz = C(delta.re / count, delta.im / count);
        if (fn(a).status !== "ok" || fn(b).status !== "ok") return null;
        for (let n = 0; n < count; n++) {
          const u = (n + .5) / count;
          const value = fn(C(a.re + u * delta.re, a.im + u * delta.im));
          if (value.status !== "ok") return null;
          const product = mul(value.value, dz);
          if (![product.re, product.im].every(Number.isFinite)) return null;
          re.add(product.re);
          im.add(product.im);
        }
      }
    }
    return C(re.value(), im.value());
  };
  const fine = integrate(intervals * 2), coarse = integrate(intervals);
  const closed = contour.loops.every(loop => loop[0].re === loop.at(-1)!.re && loop[0].im === loop.at(-1)!.im);
  return { fine, coarse, discrepancy: fine && coarse ? abs(sub(fine, coarse)) : null, closed,
    status: fine && coarse ? "approximate" : "unresolved" } as const;
}
