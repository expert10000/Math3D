import { describe, expect, it } from "vitest";
import { sampleCurveRobust, type Curve2D } from "@math3d/core";
import { curveRenderSegments, curveSampleNormalizedParameter, curvePolylineSampleParameters } from "./curveRenderSamples";

describe("Curve render gaps and parameter correspondence", () => {
  it("keeps invalid samples as boundaries and retains original picking indices", () => {
    const segments = curveRenderSegments([{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 2, y: NaN, z: 0 }, { x: 3, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }]);
    expect(segments.map(segment => segment.map(entry => entry.index))).toEqual([[0, 1], [3, 4]]);
    expect(curveSampleNormalizedParameter([0, 0.1, 0.2, 0.8, 1], segments[1][0].index, { min: 0, max: 1 })).toBe(0.8);
  });
  it("resolves adaptive and seam-deduplicated samples by parameter rather than index", () => {
    const curve: Curve2D = { id: "localized", name: "localized", kind: "parametric", dimension: 2, domain: { tMin: 0, tMax: 1 }, eval: t => ({ x: t, y: Math.exp(-400 * (t - 0.2) ** 2) }) };
    const rows = sampleCurveRobust(curve, { minimumSamples: 8, tolerance: 0.001, maximumSamples: 1000 }).renderSamples;
    const parameters = rows.map(row => row.t);
    rows.forEach((row, i) => expect(curveSampleNormalizedParameter(parameters, i, { min: 0, max: 1 })).toBe(row.t));
    expect(rows.some((row, i) => Math.abs(row.t - i / (rows.length - 1)) > 0.5)).toBe(true);
    expect(curveSampleNormalizedParameter([0, 0.25, 0.5, 0.75], 3, { min: 0, max: 1 })).toBe(0.75);
    expect(curveSampleNormalizedParameter(parameters, -1, { min: 0, max: 1 })).toBeNull();
  });
});

it("maps imported section samples using their recorded distance convention", () => {
  const points = [{x:0,y:0,z:0},{x:1,y:0,z:0},{x:4,y:0,z:0}];
  expect(curvePolylineSampleParameters(points, false)).toEqual([0, 0.25, 1]);
  expect(curvePolylineSampleParameters(points, true)).toEqual([0, 0.125, 0.5]);
});
