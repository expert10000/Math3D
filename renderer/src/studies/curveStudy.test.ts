import { expect, test } from "vitest";
import type { Curve3D } from "@math3d/core";
import { curveStudy, curveProfile, frameQuality, integratedCurveProfile, recordedStations } from "./curveStudy";

test("links section vertices by distance including one closing edge and masks undefined turns", () => {
  const box = recordedStations([[0,0], [2,0], [2,1], [0,1], [0,0]], true);
  expect(box.total).toBe(6);
  expect(box.fractions[1]).toBeCloseTo(1/3);
  expect(box.turns).toEqual([90, 90, 90, 90, 90]);
  const open = recordedStations([[0,0], [1,0], [1,0], [1,1], [1,1,1]], false);
  expect(open.turns).toEqual([null, null, null, 90, null]);
  expect(() => recordedStations([[0,0],[0,0]], false)).toThrow(/length/);
});

test.each([0, .2])("compares analytic circular and helical frames at pitch %s", pitch => {
  const curve: Curve3D = {
    id: "helix", name: "Helix", kind: "parametric", family: "parametric", dimension: 3,
    domain: { tMin: 0, tMax: 2 * Math.PI, closed: !pitch, periodic: !pitch },
    eval: t => ({ x: Math.cos(t), y: Math.sin(t), z: pitch * t }),
    derivative: t => ({ x: -Math.sin(t), y: Math.cos(t), z: pitch }),
    secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }),
  };
  const result = curveStudy(curve, 128, pitch ? "helix3d" : "circle2d");
  expect(result.errors!.curvature).toBeLessThan(1e-10);
  expect(result.errors!.torsion).toBeLessThan(1e-3);
  expect(result.errors!.length).toBeLessThan(.001);
  expect(result.singular).toHaveLength(0);
  const profile = integratedCurveProfile(result, "revision", "mm");
  const factor = 2 * Math.PI / Math.hypot(1, pitch);
  expect(profile.series[0].values.at(-1)).toBeCloseTo(factor, 2);
  expect(profile.series[1].values.at(-1)).toBeCloseTo(pitch * factor, 2);
  const p = result.field.points[45];
  const quality = frameQuality({ tangent: p.tangent, normal: p.frenetNormal, binormal: p.frenetBinormal });
  expect(quality?.residual).toBeLessThan(1e-8);
  expect(quality?.determinant).toBeCloseTo(1);
  expect(result.field.points.every(p => p.frenetDefined)).toBe(true);
  expect(curveStudy(curve, 32).length).toBeLessThan(result.length);
});

test("a semicubical cusp creates a gap in both differential series", () => {
  const result = curveStudy({
    id: "cusp", name: "Cusp", kind: "parametric", family: "parametric", dimension: 2,
    domain: { tMin: -1, tMax: 1, closed: false, periodic: false },
    eval: t => ({ x: t*t, y: t**3 }),
    derivative: t => ({ x: 2*t, y: 3*t*t }), secondDerivative: t => ({ x: 2, y: 6*t }),
  }, 64);
  expect(result.singular).toEqual([32]);
  expect(curveProfile(result, "r1", "mm").series.map(s => s.values[32])).toEqual([null, null]);
  expect(result.field.points[32].frenetDefined).toBe(false);
  expect(integratedCurveProfile(result, "r1", "mm").series[0].values.at(-1)).toBeNull();
  expect(frameQuality({ normal: null })).toBeNull();
});
