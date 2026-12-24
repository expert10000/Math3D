import { expect, test } from "vitest";
import { inspectGraph2DFunctionPoint } from "@math3d/core";
import { runGraphStudy, type GraphSettings } from "./graphStudyModel";

const input: GraphSettings = { example: "cubic", coefficient: 3, expression: "x^2", min: -2, max: 2, tolerance: 1e-6, seed: 1 };
test("the native study finds both extrema and separates signed and absolute integrals", () => {
  const result = runGraphStudy(input);
  if (result.kind !== "function") throw Error();
  expect(result.critical.candidates.filter(c => c.kind === "minimum" || c.kind === "maximum").map(c => c.x))
    .toEqual([expect.closeTo(-1, 5), expect.closeTo(1, 5)]);
  expect(result.integral.value).toBeCloseTo(0, 6);
  expect(result.area.value).toBeCloseTo(5, 4);
  expect(inspectGraph2DFunctionPoint(result.document, result.objectId, 0)?.differential?.slope).toBeCloseTo(-3);
});
test("an off-grid pole suppresses unqualified scalar integrals and the display segment through the hole", () => {
  const result = runGraphStudy({ ...input, example: "pole", coefficient: .147 });
  if (result.kind !== "function") throw Error();
  expect(result.restricted).toBe(true);
  expect(result.series[0].artifact.segments.every(s => s.points.at(-1)!.x < .147 || s.points[0].x > .147)).toBe(true);
});
test("withholds undersampled oscillations and allows regular intervals away from a pole", () => {
  const aliased = runGraphStudy({ ...input, example: "custom", expression: "sin(1000000*x)" });
  if (aliased.kind !== "function") throw Error();
  expect(aliased.restricted).toBe(true);
  const regular = runGraphStudy({ ...input, example: "pole", coefficient: 0, min: 1, max: 2 });
  if (regular.kind !== "function") throw Error();
  expect(regular.restricted).toBe(false);
  expect(regular.integral.value).toBeCloseTo(Math.log(2), 6);
});
test("the decay study compares the last integrated time with the exact reference", () => {
  const result = runGraphStudy({ ...input, example: "decay", coefficient: 1 });
  if (result.kind !== "decay") throw Error();
  expect(result.ode.forward?.last.t).toBeCloseTo(4);
  expect(result.expected).toBeCloseTo(Math.exp(-4), 8);
  expect(result.error).toBeLessThan(1e-5);
});
test("the phase portrait contains vectors, an orbit and the origin equilibrium", () => {
  const result = runGraphStudy({ ...input, example: "spiral", coefficient: .2 });
  if (result.kind !== "spiral") throw Error();
  expect(result.field.fieldSegments.length).toBeGreaterThan(0);
  expect(result.field.orbits[0].acceptedSteps).toBeGreaterThan(0);
  expect(result.field.equilibria[0].residual).toBeLessThan(1e-6);
});
