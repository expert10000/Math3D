import { describe, expect, it } from "vitest";
import { evaluateSpline, fitSplineToPoints, type CurvePoint } from "@math3d/core";

describe("measured endpoint-constrained spline fitting", () => {
  it("recovers a cubic polynomial from many samples with four controls", () => {
    const points = Array.from({ length: 61 }, (_, i) => { const t = i / 60; return { x: t, y: t ** 3 - 2 * t ** 2 + t, z: 2 * t ** 3 }; });
    const fit = fitSplineToPoints(points, { id: "cubic", name: "Cubic fit", dimension: 3, degree: 3, controlPoints: 4,
      parameters: points.map(p => p.x), tolerance: 1e-12 });
    expect(fit.accepted).toBe(true); expect(fit.maximumResidual).toBeLessThan(1e-13);
    expect(fit.definition.controlPoints).toHaveLength(4);
    expect(fit.definition.controlPoints[0]).toEqual(points[0]); expect(fit.definition.controlPoints.at(-1)).toEqual(points.at(-1));
    const mid = evaluateSpline(fit.definition, 0.37);
    expect(mid.y).toBeCloseTo(0.37 ** 3 - 2 * 0.37 ** 2 + 0.37, 12);
  });

  it("fits a nonuniform parameter grid and measures the actual canonical spline", () => {
    const parameters = [2, 2.01, 2.08, 2.4, 2.7, 3], points = parameters.map(t => ({ x: t, y: t * t }));
    const fit = fitSplineToPoints(points, { id: "nonuniform", name: "Nonuniform", dimension: 2, degree: 2, controlPoints: 3, parameters, tolerance: 1e-11 });
    expect(fit.accepted).toBe(true); expect(fit.definition.domain).toEqual({ tMin: 2, tMax: 3 });
    points.forEach((p, i) => {
      const actual = evaluateSpline(fit.definition, parameters[i]);
      expect(fit.residuals[i]).toBe(Math.hypot(actual.x - p.x, actual.y - p.y));
    });
  });

  it("reports an unmet tolerance while retaining a usable fitted curve and residuals", () => {
    const points = Array.from({ length: 81 }, (_, i) => ({ x: i / 80, y: Math.sin(i / 80 * Math.PI * 4) }));
    const fit = fitSplineToPoints(points, { id: "oscillation", name: "Low-budget fit", dimension: 2, degree: 3, controlPoints: 4, tolerance: 1e-4 });
    expect(fit.accepted).toBe(false); expect(fit.maximumResidual).toBeGreaterThan(0.5);
    expect(fit.rmsResidual).toBeGreaterThan(0); expect(fit.warnings.join(" ")).toContain("exceeds");
    expect(fit.residualBasis).toContain("recorded sample parameters"); expect(fit.residuals).toHaveLength(points.length);
  });

  it("uses knot spans efficiently for interpolation and tolerates repeated positions", () => {
    const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 2 }, { x: 0, y: 0 }];
    const fit = fitSplineToPoints(points, { id: "loop", name: "Loop", dimension: 2, degree: 1, controlPoints: 4, closed: true, tolerance: 1e-12 });
    expect(fit.accepted).toBe(true); expect(fit.definition.closed).toBe(true); expect(fit.residuals[1]).toBe(fit.residuals[2]);
    expect(fit.warnings.join(" ")).toContain("periodic derivative continuity");
    const constant = fitSplineToPoints(Array.from({ length: 8 }, () => ({ x: 7, y: -3 })), { id: "constant", name: "Constant", dimension: 2, degree: 3, controlPoints: 4, tolerance: 1e-12 });
    expect(constant.parameterization).toBe("uniform-degenerate"); expect(constant.maximumResidual).toBeLessThan(1e-12);
  });

  it("keeps sample residuals relative to coordinate scale", () => {
    for (const scale of [1e-100, 1e100]) {
      const points = Array.from({ length: 21 }, (_, i) => ({ x: scale * i / 20, y: scale * (i / 20) ** 2 }));
      const fit = fitSplineToPoints(points, { id: "scaled", name: "Scaled", dimension: 2, degree: 2, controlPoints: 3,
        parameters: points.map((_, i) => i / 20), tolerance: scale * 1e-12 });
      expect(fit.accepted).toBe(true); expect(fit.maximumResidual / scale).toBeLessThan(1e-12);
    }
  });

  it("rejects invalid values, excessive controls, and ambiguous parameter order", () => {
    const points: CurvePoint[] = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }];
    const options = { id: "invalid", name: "Invalid", dimension: 2 as const, degree: 1, controlPoints: 2, tolerance: 0.001 };
    expect(() => fitSplineToPoints(points, { ...options, parameters: [0, 0, 1] })).toThrow(/strictly increasing/);
    expect(() => fitSplineToPoints(points, { ...options, controlPoints: 9 })).toThrow(/control count/);
    expect(() => fitSplineToPoints(points, { ...options, tolerance: NaN })).toThrow(/tolerance/);
    expect(() => fitSplineToPoints([{ x: NaN, y: 0 }, points[1]], options)).toThrow(/finite/);
  });
});

import {compareFits} from "./fitComparison";
it("GC-17 retains repeated observations, 3D vectors and fit-specific parameters",()=>{
  const arc=[0,.01,.1,.4,.4,.9,1.3,1.6].map(t=>({x:Math.cos(t),y:Math.sin(t),z:t*t}));
  const fits=compareFits(arc,{id:"arc",name:"arc",dimension:3,controlPoints:4,tolerance:.1},"m");
  for(const {rows,worst,rms} of fits){
    expect(rows).toHaveLength(arc.length);
    expect(rows[3].source).toEqual(rows[4].source);
    expect(rows[3].id).not.toBe(rows[4].id);
    expect(rows[worst.id-1]).toEqual(worst);
    expect(worst.error).toEqual(Math.max(...rows.map(r=>Math.hypot(...r.residual))));
    expect(rms).toBeCloseTo(Math.sqrt(rows.reduce((n,r)=>n+r.error**2,0)/rows.length),12);
    expect(worst.spatial).not.toEqual(worst.projected);
  }
  expect(fits[0].rows[2].t).not.toBeCloseTo(fits[1].rows[2].t);
});
