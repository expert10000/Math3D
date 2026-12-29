import { expect, it } from "vitest";
import { errorSample, summarizeErrors } from "./fieldDifferenceAnalysis";

it("counts strict exceedance, conserves bins and produces a decreasing sensitivity curve", () => {
  const result = summarizeErrors([0, 3, 4, 5], 3)!;
  expect(result).toMatchObject({ min: 0, max: 5, mean: 3, exceed: 2, count: 4 });
  expect(result.rms).toBeCloseTo(Math.sqrt(12.5), 12);
  expect(result.bins.reduce((a, b) => a + b)).toBe(4);
  expect(result.sweep.every((s, i) => !i || s.count <= result.sweep[i - 1]!.count)).toBe(true);
  expect(summarizeErrors([], 0)).toBeNull();
  expect(summarizeErrors([1e300, 1e300], 1e300)).toMatchObject({ rms: 1e300, bins: [2], exceed: 0 });
  for (const t of [-1, NaN, Infinity]) expect(() => summarizeErrors([1], t)).toThrow();
});

it("uses B as reference and vector norms for dimensionless errors", () => {
  const a = [3, 0, 0], b = [0, 4, 0], z = [0, 0, 0];
  expect(errorSample("absolute", -3, a, b)).toBe(3);
  expect(errorSample("vector", -3, a, b)).toBe(5);
  expect(errorSample("vector", 0, a, b)).toBe(5);
  expect(errorSample("relative", -3, a, b)).toBe(1.25);
  expect(errorSample("normalized", 0, a, b)).toBeCloseTo(5 / 7, 14);
  expect(errorSample("normalized", 0, a, z)).toBe(1);
  expect(errorSample("normalized", 0, z, z)).toBeNull();
  expect(errorSample("relative", 0, a, z)).toBeNull();
  expect(errorSample("angular", 0, a, z)).toBeNull();
  expect(errorSample("angular", 0, a, b)).toBeCloseTo(Math.PI / 2, 14);
  expect(errorSample("angular", 0, a, a)).toBe(0);
  expect(errorSample("angular", 0, a, [-3, 0, 0])).toBe(Math.PI);
});
