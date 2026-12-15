import { describe, expect, it } from "vitest";
import {
  analyzeGraph2DApproximation, analyzeGraph2DCalculusGeometry, analyzeGraph2DImproperIntegral,
  analyzeGraph2DQuadrature, analyzeGraph2DSecant, createEmptyGraph2DDocument,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";

function graph(...commands: string[]) {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("calculus-explorer"));
  commands.forEach(command => adapter.commitMathInput(command));
  return adapter.document();
}

const objectId = "function_1";
const interval = { min: -3, max: 3 };
const integration = { interval: { min: 0, max: 2 }, method: "midpoint" as const, count: 8, absolute: false, tolerance: 1e-6 };

describe("Calculus Explorer", () => {
  it("reproduces the sine Maclaurin lab through degree 11 and compares symbolic rules", () => {
    const document = graph("f(x) = sin(x)");
    const settings = { method: "taylor" as const, center: 0, degree: 5, interval, tolerance: 1e-3, probe: 1, compare: true };
    const approximation = analyzeGraph2DApproximation(document, objectId, settings);
    expect(approximation.coefficients).toEqual([0, 1, 0, -1 / 6, 0, 1 / 120]);
    expect(approximation.probes[0]?.error).toBeCloseTo(1.957e-4, 7);
    expect(approximation.probes[1]?.error).toBeCloseTo(0.38387999, 7);
    expect(approximation.comparison).toMatchObject({ difference: 0 });
    expect(approximation.withinTolerance).toBe(false);
    expect(analyzeGraph2DApproximation(document, objectId, { ...settings, degree: 11 }).withinTolerance).toBe(true);
    const shifted = analyzeGraph2DApproximation(graph("a = 2", "f(x) = (x - a)^3"), objectId,
      { ...settings, degree: 3, center: 2 });
    expect(shifted.coefficients).toEqual([0, 0, 0, 1]);
  });

  it("reconstructs a quadratic by interpolation and Chebyshev projection", () => {
    const document = graph("f(x) = x^2");
    for (const method of ["interpolation", "chebyshev"] as const) {
      const polynomial = analyzeGraph2DApproximation(document, objectId,
        { method, degree: 2, interval, center: 0, probe: 1, tolerance: 1e-8 });
      expect(polynomial.summary.resolved).toBe(polynomial.rows.length);
      expect(polynomial.summary.maxError).toBeLessThan(1e-12);
      expect(polynomial.withinTolerance).toBe(true);
    }
  });

  it("reproduces the eight-interval midpoint example and separates signed and geometric area", () => {
    const document = graph("f(x) = x^2", "g(x) = x");
    const midpoint = analyzeGraph2DQuadrature(document, objectId, integration);
    expect(midpoint.value).toBe(2.65625);
    expect(midpoint.reference).toMatchObject({ method: "polynomial" });
    expect(midpoint.reference.value).toBeCloseTo(8 / 3, 12);
    expect(midpoint.error).toBeCloseTo(0.0104166667, 9);
    expect(midpoint.panels).toHaveLength(8);
    expect(analyzeGraph2DQuadrature(document, objectId, { ...integration, method: "simpson" }).value).toBeCloseTo(8 / 3);
    expect(() => analyzeGraph2DQuadrature(document, objectId, { ...integration, method: "simpson", count: 7 }))
      .toThrow(/even count/);
    const between = { ...integration, againstId: "function_2", method: "simpson" as const };
    expect(analyzeGraph2DQuadrature(document, objectId, between).value).toBeCloseTo(2 / 3);
    expect(analyzeGraph2DQuadrature(document, objectId, { ...between, absolute: true }).value).toBeCloseTo(1);
  });

  it("checks improper pieces independently", () => {
    const root = analyzeGraph2DImproperIntegral(graph("f(x) = 1/sqrt(x)"), objectId,
      { lower: 0, upper: 1, tolerance: 1e-4 });
    expect(root.value).toBeCloseTo(2, 3);
    expect(root.continuation).toBe(false);
    const tail = analyzeGraph2DImproperIntegral(graph("f(x) = exp(-x)"), objectId,
      { lower: 0, upper: "infinity", tolerance: 1e-4 });
    expect(tail.value).toBeCloseTo(1, 3);
    expect(tail.continuation).toBe(true);
    const pole = analyzeGraph2DImproperIntegral(graph("f(x) = 1/x"), objectId,
      { lower: -1, upper: 1, split: 0, tolerance: 1e-4 });
    expect(pole.pieces).toHaveLength(2);
    expect(pole.value).toBeNull();
  });

  it("links secants and high derivatives to the curve and builds planar geometry", () => {
    const document = graph("f(x) = 1 - x^2");
    const secant = analyzeGraph2DSecant(document, objectId, 1, 0.1, 3);
    expect(secant.slope).toBeCloseTo(-2.1);
    expect(secant.local?.differential?.slope).toBeCloseTo(-2);
    expect(secant.higherDerivative).toBe(0);
    const settings = { interval: { min: -2, max: 2 }, x: 0, distance: 0.5 };
    const point = analyzeGraph2DCalculusGeometry(document, objectId, { ...settings, curve: "osculating" });
    expect(point.normal?.y).toBe(-1);
    expect(point.preview.circle).toMatchObject({ center: { x: 0, y: 0.5 }, radius: 0.5 });
    for (const curve of ["evolute", "involute", "offset"] as const) {
      const derived = analyzeGraph2DCalculusGeometry(document, objectId, { ...settings, curve });
      expect(derived.samples.some(sample => sample.point)).toBe(true);
    }
  });
});
