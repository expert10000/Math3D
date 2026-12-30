import { describe, expect, it } from "vitest";
import {
  complexArithmetic, compileRHDomain, defaultRHStudy, evaluateRHStudy, rhCompareDomainGrids, rhDomainGrid,
  rhHardy, rhRefineBracket, rhRefineComplexCandidate, rhScanHardy, rhZeta, rhZetaPointKind, type RHRegion, type RHSample,
} from "@math3d/core";
import { createLanguageSession } from "../../../packages/core/src/languageSession";
const { C, add, mul, sub } = complexArithmetic;

function xy(sample: RHSample) {
  if (sample.status !== "ok") throw Error(JSON.stringify(sample));
  return sample.value;
}

describe("RH Laboratory domain, critical line and candidates", () => {
  it("RH-S08 preserves cut and singularity masks, winding samples, exact grid compatibility and probe identity", () => {
    const identity = compileRHDomain("z");
    expect(identity(C())).toMatchObject({ status: "ok", phase: null });
    expect(identity(C(-1, 1))).toMatchObject({ status: "ok", phase: 3 * Math.PI / 4 });
    expect(compileRHDomain("1/z")(C()).status).toBe("pole");
    expect(compileRHDomain("z/z")(C()).status).toBe("unresolved");
    expect(compileRHDomain("log(z)")(C(-1)).status).toBe("branch_cut");
    expect(compileRHDomain("sqrt(z)")(C(-1)).status).toBe("branch_cut");
    const square = compileRHDomain("z^2");
    expect(xy(square(C(1, 1))).im).toBeCloseTo(2, 14);
    let turns = 0;
    for (let k = 1; k <= 64; k++) {
      const step = Math.PI / 32;
      const previous = square(C(Math.cos((k - 1) * step), Math.sin((k - 1) * step)));
      const next = square(C(Math.cos(k * step), Math.sin(k * step)));
      if (previous.status !== "ok" || next.status !== "ok") throw Error("Unexpected loop mask");
      const difference = next.phase! - previous.phase!;
      turns += Math.atan2(Math.sin(difference), Math.cos(difference));
    }
    expect(turns / (2 * Math.PI)).toBeCloseTo(2, 13);
    const region = { minRe: -1, maxRe: 1, minIm: -1, maxIm: 1, size: 33 } satisfies RHRegion;
    const grid = rhDomainGrid("1/z", region);
    expect(grid.masked).toBe(1);
    expect(rhCompareDomainGrids(grid, grid)?.every(value => value === 0 || value === null)).toBe(true);
    expect(rhCompareDomainGrids(grid, rhDomainGrid("1/z", { ...region, maxRe: 2 }))).toBeNull();
    expect(() => rhDomainGrid("z", region, 300, AbortSignal.abort())).toThrow(/cancelled/);
    const refined = rhDomainGrid("1/z", region, 300, undefined, true);
    expect(refined.cells).toEqual(grid.cells);
    expect(refined.refined!.length).toBeGreaterThan(0);
    expect(refined.refined!.length).toBeLessThanOrEqual(512);
    expect(refined.revision).not.toBe(grid.revision);
    const source = { ...defaultRHStudy("RH-S08"), sigma: "1", t: "1" } as const;
    const slice = evaluateRHStudy(source);
    expect(slice.probe?.x).toBe(1);
    expect(xy(slice.probe!.sample).im).toBeCloseTo(2, 14);
    const updated = evaluateRHStudy({ ...source, field: { ...source.field!, overlays: false } });
    expect(updated.field?.revision).toBe(slice.field?.revision);
    expect(updated.rows).toEqual(slice.rows);
    const column = evaluateRHStudy({ ...source, sigma: "1/2", t: "3/10", field: { ...source.field!, slice: "vertical" } });
    expect(column.field?.revision).toBe(slice.field?.revision);
    expect(column.probe?.key).toBe(.3);
    expect(xy(column.probe!.sample).im).toBeCloseTo(.3, 14);
    expect(column.rows.find(row => row.x === 1)?.sample).toEqual(square(C(.5, 1)));
    const receipt = createLanguageSession().run('M3DComplexSample["z^2",{1,1}]');
    expect(receipt).toMatchObject({ value: { data: slice.probe?.sample } });
  });

  it("RH-S09 distinguishes the pole, known nonzero region, trivial zeros and a rounded nontrivial ordinate", () => {
    expect(rhZetaPointKind(C(2))).toBe("nonzero_by_euler_product");
    expect(rhZetaPointKind(C(-2))).toBe("trivial_zero");
    expect(rhZetaPointKind(C(1))).toBe("pole");
    const near = rhZeta(C(.5, 14.1347251417)).sample;
    if (near.status !== "ok") throw Error("No zeta sample");
    // Independent mpmath 1.3.0 at the supplied binary64 ordinate, 50 decimal digits.
    expect(Math.hypot(near.value.re - 4.326234228302108e-12, near.value.im + 2.71750505761346e-11)).toBeLessThan(2e-13);
    expect(near.modulus).toBeGreaterThan(0);
    const mirror = xy(rhZeta(C(.5, -14.1347251417)).sample);
    expect(mirror.re).toBeCloseTo(near.value.re, 14);
    expect(mirror.im).toBeCloseTo(-near.value.im, 14);
    const source = defaultRHStudy("RH-S09");
    const view = evaluateRHStudy({ ...source, field: { ...source.field!, centerIm: 14.5, height: 1, candidates: true } });
    expect(view.candidates).toHaveLength(1);
    expect(view.candidates?.[0].t).toBeCloseTo(14.134725141734694, 9);
  });

  it("RH-S10 qualifies continuous theta, Hardy Z and leakage against mpmath", () => {
    for (const [t, theta, value] of [
      [0, 0, -1.4603545088095868], [3, -2.9945646960108252, -.5385471385417072],
      [14, -1.7829487004161499, -.10562626777988261], [30, 8.05780013656399, .596028519239885],
    ]) {
      const sample = rhHardy(t), mirror = rhHardy(-t);
      expect(sample.theta).toBeCloseTo(theta, 11);
      expect(sample.leakage!).toBeLessThan(1e-12);
      expect(xy(sample.hardy).re).toBeCloseTo(value, 11);
      expect(mirror.theta).toBeCloseTo(-theta, 11);
      expect(xy(mirror.hardy).re).toBeCloseTo(value, 11);
    }
  });

  it("RH-S11 refines the first three numerical candidates and separates unresolved cases", () => {
    const scan = rhScanHardy(12, 28, 128);
    expect(scan.certified).toBe(false);
    expect(scan.candidates).toHaveLength(3);
    expect(scan.unresolved).toHaveLength(0);
    // mpmath.zetazero for the first three positive ordinates.
    const reference = [14.134725141734694, 21.022039638771555, 25.01085758014569];
    scan.candidates.forEach((root, index) => {
      expect(Math.abs(root.t! - reference[index])).toBeLessThan(1e-10);
      expect(root.residual!).toBeLessThan(1e-10);
      expect(xy(rhHardy(root.lo).hardy).re * xy(rhHardy(root.hi).hardy).re).toBeLessThan(0);
    });
    expect(rhScanHardy(12, 28, 16, 0).unresolved).toHaveLength(16);
    expect(rhRefineBracket(x => x * x, -1, 1).termination).toBe("no_sign_change");
    expect(rhRefineBracket(x => x === 0 ? null : 1 / x, -1, 1).termination).toBe("unavailable");
    expect(rhRefineBracket(x => x - .2, -1, 1, 1e-10, 0).termination).toBe("budget");
    const polynomial = (z: { re: number; im: number }) => mul(sub(z, C(1)), add(z, C(0, 1)));
    const derivative = (z: { re: number; im: number }) => add(mul(C(2), z), C(-1, 1));
    const real = rhRefineComplexCandidate(polynomial, derivative, C(.8));
    const imaginary = rhRefineComplexCandidate(polynomial, derivative, C(0, -.8));
    expect(real).toMatchObject({ status: "candidate", point: { re: expect.closeTo(1, 10), im: expect.closeTo(0, 10) } });
    expect(imaginary).toMatchObject({ status: "candidate", point: { re: expect.closeTo(0, 10), im: expect.closeTo(-1, 10) } });
    expect(rhRefineComplexCandidate(polynomial, derivative, C(.5, -.5)).reason).toBe("singular_derivative");
  });
});
