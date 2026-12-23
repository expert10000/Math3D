import { expect, it } from "vitest";
import { meshContour, exampleBox } from "@math3d/core";
const square = { positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] };
it("MK-N195–196 stitches intersections by original edge", () => {
  const r = meshContour(square, [0, 2, 0.5]);
  expect(r.nodes).toHaveLength(3);
  expect(r.segments).toHaveLength(2);
  expect(r.components[0].type).toBe("open");
  expect(r.length).toBeCloseTo(Math.SQRT2);
  expect(meshContour(square, [1, 3, 0.5]).segments[0].faces).toEqual([0, 1]);
  expect(meshContour(square, [1, 3, 0.5]).length).toBeCloseTo(Math.SQRT2);
});
it("MK-N197 distinguishes a loop, an isolated maximum and an empty level", () => {
  expect(meshContour(exampleBox(), [0, 1, 0.5]).components.map((c) => c.type)).toEqual(["loop"]);
  expect(meshContour(square, [0, 2, 1]).components[0].type).toBe("point");
  expect(meshContour(square, [0, 2, 2]).components).toEqual([]);
});
it("MK-N198 withholds length for a plateau and handles cancellation", () => {
  const m = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0], indices: [0, 1, 2, 0, 2, 3] };
  const r = meshContour(m, [0, 1, 0]);
  expect(r.plateau).toEqual([1]);
  expect(r.length).toBeNull();
  expect(() => meshContour(m, [0, 1, NaN])).toThrow(/finite/);
  expect(() => meshContour(m, [0, 1, 0.5], AbortSignal.abort())).toThrow();
});
