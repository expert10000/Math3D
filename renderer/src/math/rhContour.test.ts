import { describe, expect, it } from "vitest";
import {
  createRHManifest, defaultRHStudy, readRHManifest, RH_RECTANGLE_EVIDENCE,
  compileRHDomain, rhContourIntegral, rhDomainGrid, rhMidpointDeviation, rhRectangleContour, rhSampledWinding,
} from "@math3d/core";

const square = (source: string) => rhRectangleContour(source, { re: -1, im: -1 }, { re: 1, im: 1 });

describe("RH contour estimates and separate Arb evidence", () => {
  it("observes positive and negative turns and withholds winding on ambiguous samples", () => {
    for (const [source, expected] of [["z^2", 2], ["1/z", -1]] as const) {
      const observed = rhSampledWinding(square(source), 8);
      expect(observed.status).toBe("approximate");
      if (observed.status === "approximate") expect(observed.turns).toBeCloseTo(expected, 12);
    }
    expect(rhSampledWinding(square("z^2"), 1).status).toBe("ambiguous phase step");
    const throughZero = rhRectangleContour("z", { re: 0, im: 0 }, { re: 1, im: 1 });
    expect(rhSampledWinding(throughZero, 8).status).toBe("unresolved");
  });
  it("recovers analytically known integrals and reverses the signed integral", () => {
    const entire = rhContourIntegral(square("z^2"), 16);
    expect(entire).toMatchObject({ status: "approximate", closed: true });
    expect(Math.hypot(entire.fine!.re, entire.fine!.im)).toBeLessThan(1e-12);
    const pole = square("1/z");
    const forward = rhContourIntegral(pole, 64);
    const reverse = rhContourIntegral({ ...pole, loops: [[...pole.loops[0]].reverse()] }, 64);
    expect(forward.fine!.im).toBeCloseTo(2 * Math.PI, 4);
    expect(reverse.fine!.im).toBeCloseTo(-forward.fine!.im, 12);
    expect(rhContourIntegral({ source: "1/z", loops: [[{ re: -1, im: 0 }, { re: 0, im: 0 }]] }, 8))
      .toMatchObject({ status: "unresolved", closed: false, fine: null });
  });

  it("preserves the contour source and vertices and keeps receipt claims out of approximate output", () => {
    const contour = square("1/z");
    const saved = createRHManifest({ ...defaultRHStudy("RH-S08"), contour });
    expect(readRHManifest(saved)?.state.contour).toEqual(contour);
    expect(readRHManifest({ ...saved, state: { ...saved.state, contour: { ...contour, source: "unknown(z)" } } })).toBeNull();
    expect(RH_RECTANGLE_EVIDENCE.map(row => [row.winding, row.poles, row.zerosWithMultiplicity]))
      .toEqual([[1, 0, 1], [0, 0, 0], [-1, 1, 0], [1, 0, 1]]);
  });

  it("measures midpoint deviation and withholds it at masked corners", () => {
    const grid = rhDomainGrid("1/z", { minRe: -1, maxRe: 1, minIm: -1, maxIm: 1, size: 33 }, 100, undefined, true);
    const diagnostics = grid.refined!.map(cell => rhMidpointDeviation(grid, cell));
    expect(diagnostics).toContain(null);
    const index = 16 * 33 + 18;
    const coordinate = { re: 5 / 32, im: -1 / 32 };
    const sample = compileRHDomain("1/z")(coordinate);
    expect(rhMidpointDeviation(grid, { index, coordinate, sample })).toBeGreaterThan(0);
  });
});
