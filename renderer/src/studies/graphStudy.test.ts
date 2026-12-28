import { expect, test } from "vitest";
import { inspectGraph2DFunctionPoint } from "@math3d/core";
import { parameterProfile, runGraphStudy, type GraphSettings } from "./graphStudyModel";

const input: GraphSettings = { example: "cubic", coefficient: 3, expression: "x^2", min: -2, max: 2, tolerance: 1e-6, seed: 1 };
test.each([1 / 1024, 1, 1024])("integrates a translated quadratic at output scale %s", gain => {
  const result = runGraphStudy({ ...input, example: "custom", expression: `${gain}*(x-1)^2`, min: 1, max: 3,
    tolerance: 1e-8 * gain });
  if (result.kind !== "function") throw Error();
  expect(result.integral.status).toBe("complete");
  expect(result.integral.value! / gain).toBeCloseTo(8 / 3, 10);
  expect(result.area.value! / gain).toBeCloseTo(8 / 3, 10);
  expect(result.integral.skippedCells).toBe(0);
});
test("coefficient response uses the original probe and separates signed from absolute integrals", () => {
  const settings = { ...input, sweepAt: 1 };
  const r = runGraphStudy(settings);
  if (r.kind !== "function" || !r.sweep) throw Error();
  expect(r.sweep).toHaveLength(13);
  expect(r.sweep[12].value).toBeCloseTo(-2);
  expect(r.sweep[12].slope).toBeCloseTo(0);
  expect(r.sweep[12].signed).toBeCloseTo(0);
  expect(parameterProfile(settings, r.sweep, "absolute").series[0].values[12]).toBeCloseTo(5);
});
test("a moving pole leaves gaps at undefined probes and every intersected integration interval", () => {
  const r = runGraphStudy({ ...input, example: "pole", sweepAt: .5 });
  if (r.kind !== "function" || !r.sweep) throw Error();
  expect(r.sweep[7]).toMatchObject({ value: null, slope: null, signed: null, absolute: null });
  expect(r.sweep.filter(row => row.signed === null)).toHaveLength(9);
  expect(r.sweep[0].signed).toBeCloseTo(Math.log(5));
});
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
test("tangent separates the branches at both poles and withholds an intersected integral", () => {
  const result = runGraphStudy({ ...input, example: "custom", expression: "tan(x)" });
  if (result.kind !== "function") throw Error();
  expect(result.restricted).toBe(true);
  for (const pole of [-Math.PI / 2, Math.PI / 2]) {
    expect(result.series[0].artifact.segments.every(segment =>
      segment.points.at(-1)!.x < pole || segment.points[0].x > pole)).toBe(true);
  }
});
test("studies retain the cusp station and qualify the quadratic derivative and integral separately", () => {
  const corner = runGraphStudy({ ...input, example: "corner", coefficient: 0 });
  const quadratic = runGraphStudy({ ...input, example: "custom", min: 0, max: 2 });
  if (corner.kind !== "function" || quadratic.kind !== "function") throw Error();
  const cusp = inspectGraph2DFunctionPoint(corner.document, corner.objectId, 0);
  expect(cusp?.value).toBe(0);
  expect(cusp?.differential?.slope ?? null).toBeNull();
  expect(quadratic.integral.status).toBe("complete");
  expect(quadratic.integral.value).toBeCloseTo(8 / 3, 6);
  expect(inspectGraph2DFunctionPoint(quadratic.document, quadratic.objectId, 1)?.differential?.slope).toBeCloseTo(2, 6);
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
