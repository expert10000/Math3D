import { describe, expect, it } from "vitest";
import {
  complexArithmetic, createRHStudyReport, defaultRHStudy, evaluateRHStudy, readRHStudyReport,
  rhEulerProduct, rhPrimeFunctions, rhPrimesThrough, rhReflectZeta, rhSymmetry, rhXi, type RHSample,
} from "@math3d/core";

const { C } = complexArithmetic;

function xy(sample: RHSample) {
  if (sample.status !== "ok") throw Error(JSON.stringify(sample));
  return sample.value;
}

describe("RH Laboratory primes and reflection", () => {
  it("RH-S12 verifies exact prime identities, finite products and near-zero factors", () => {
    expect(rhPrimesThrough(10)).toEqual([2, 3, 5, 7]);
    expect(xy(rhEulerProduct(C(2), 2).product).re).toBeCloseTo(4 / 3, 14);
    expect(xy(rhEulerProduct(C(2), 3).product).re).toBeCloseTo(1.5, 14);
    const short = rhEulerProduct(C(2), 10), long = rhEulerProduct(C(2), 1000);
    expect(long.referenceDifference!).toBeLessThan(short.referenceDifference!);
    expect(xy(long.product).re).toBeCloseTo(Math.PI ** 2 / 6, 3);
    const complex = rhEulerProduct(C(2, 3), 100);
    expect(xy(complex.product).re).toBeCloseTo(xy(complex.rows.at(-1)!.direct).re, 13);
    expect(xy(complex.product).im).toBeCloseTo(xy(complex.rows.at(-1)!.direct).im, 13);
    expect(rhEulerProduct(C(.5, 3), 100)).toMatchObject({ infiniteIdentityDomain: false, referenceDifference: null });
    expect(rhEulerProduct(C(0, 0), 10).product.status).toBe("unresolved");
    const state = { ...defaultRHStudy("RH-S12"), selected: 7 };
    const result = evaluateRHStudy(state);
    expect(result.probe?.primeIndex).toBe(4);
    expect(evaluateRHStudy({ ...state, end: 5 }).probe).toBeNull();
    expect(readRHStudyReport(JSON.parse(JSON.stringify(createRHStudyReport(state, result))))).toEqual(state);
  });

  it("RH-S13 qualifies reflection, analytic limits and independent ξ paths", () => {
    expect(xy(rhReflectZeta(C(-1))).re).toBeCloseTo(-1 / 12, 12);
    expect(rhXi(C())).toMatchObject({ sample: { status: "ok", value: { re: .5, im: 0 } }, method: "analytic-limit" });
    expect(rhXi(C(1))).toMatchObject({ sample: { status: "ok", value: { re: .5, im: 0 } }, method: "analytic-limit" });
    const independentlyEvaluated = rhSymmetry(C(.4, 3));
    expect(independentlyEvaluated).toMatchObject({ reflected: C(.6, -3), conjugate: C(.4, -3), independentXiPaths: true });
    const xi = xy(independentlyEvaluated.xi.sample);
    // Independent mpmath at 50 decimal digits for ξ(0.4+3i).
    expect(Math.hypot(xi.re - .403222745812160473, xi.im + .005674035673943597)).toBeLessThan(1e-12);
    for (const point of [C(.4, 3), C(.5, 8), C(.7, -5)]) {
      const result = rhSymmetry(point);
      expect(result.absolute!).toBeLessThan(1e-11);
      expect(result.scaled!).toBeLessThan(1e-11);
      expect(result.xiResidual!).toBeLessThan(1e-12);
      expect(result.conjugation).toBe(0);
    }
    expect(rhSymmetry(C(-2)).absolute).toBeNull();
    expect(rhSymmetry(C(1)).absolute).toBeNull();
    expect(rhSymmetry(C(-1, 3))).toMatchObject({ independentXiPaths: false, xiResidual: null });
  });

  it("RH-S14 counts prime powers exactly and records right and left limits at actual thresholds", () => {
    const at10 = rhPrimeFunctions(10), at100 = rhPrimeFunctions(100);
    expect(at10.totals.pi).toBe(4);
    expect(at100.totals.pi).toBe(25);
    expect(at10.totals.theta).toBeCloseTo(Math.log(210), 14);
    expect(at10.totals.psi).toBeCloseTo(Math.log(2520), 14);
    expect(at10.rows.map(row => [row.at, row.p, row.exponent])).toEqual([
      [2, 2, 1], [3, 3, 1], [4, 2, 2], [5, 5, 1], [7, 7, 1], [8, 2, 3], [9, 3, 2],
    ]);
    const step = rhPrimeFunctions(8);
    expect(step.jump?.right.psi).toBeCloseTo(rhPrimeFunctions(8 - 1e-5).totals.psi + Math.log(2), 14);
    expect(step.jump?.left.psi).toBeCloseTo(rhPrimeFunctions(8 - 1e-5).totals.psi, 14);
    expect(rhPrimeFunctions(1.999).totals).toEqual({ pi: 0, theta: 0, psi: 0 });
    expect(rhPrimeFunctions(2).totals.pi).toBe(1);
    expect(rhPrimeFunctions(-20).rows).toHaveLength(0);
    const state = { ...defaultRHStudy("RH-S14"), a: "8" };
    const result = evaluateRHStudy(state);
    expect(result.rows.find(row => row.x === 8)?.prime?.exponent).toBe(3);
    expect(result.probe?.prime?.left.psi).toBe(rhPrimeFunctions(7).totals.psi);
  });
});
