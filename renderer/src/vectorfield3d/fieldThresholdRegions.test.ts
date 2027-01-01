import { expect, it } from "vitest";
import { thresholdRegions } from "./fieldThresholdRegions";
it("preserves row boundaries, holes and diagonal separation on a non-square grid", () => {
  const values = [0, 3, 5, 6, null, 2, null, 4, 0, 7, 0, 0];
  const cells: Parameters<typeof thresholdRegions>[0][number][] = values.map(value => value === null ? null : { error: value, exceeds: value > 2 });
  cells[6] = { error: null, exceeds: false };
  const result = thresholdRegions(cells, [4, 3]);
  expect(Array.from(result.labels)).toEqual([0, 1, 1, 2, 0, 0, 0, 3, 0, 4, 0, 0]);
  expect(result.sizes).toEqual([2, 1, 1, 1]);
  expect(result.peaks).toEqual([2, 3, 7, 9]);
  expect(result.selected).toBe(11); expect(result.valid).toBe(10);
});
