import { expect, test } from "vitest";
import { closedMeshVolume, exampleBox } from "@math3d/core";

test.each([1 / 1024, 1, 1024])("integrates the scaled, translated box at scale %s", scale => {
  const box = exampleBox();
  const source = { indices: box.indices, positions: box.positions.map((value, i) => (value + (i % 3 + 1) * 4096) * scale) };
  const result = closedMeshVolume(source, [0, 0, 1], 16);
  expect(result.rows).toHaveLength(16);
  expect(result.shell.volume! / scale ** 3).toBeCloseTo(24, 10);
  expect(result.volume! / scale ** 3).toBeCloseTo(24, 10);
  expect(result.relativeDifference).toBeLessThan(1e-10);
});
