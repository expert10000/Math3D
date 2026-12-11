import { describe, expect, it } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { computeVolumeIsoStatistics } from "./analysis";

function reference(grid: VolumeGrid, isoValue: number) {
  const [width, height, depth] = grid.dims;
  const samples = Array.from(grid.scalars).filter(Number.isFinite);
  const sample = (x: number, y: number, z: number) => grid.scalars[x + width * (y + height * z)];
  let crossingEdgeCount = 0;
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const start = sample(x, y, z);
        for (const [endX, endY, endZ] of [[x + 1, y, z], [x, y + 1, z], [x, y, z + 1]]) {
          if (endX >= width || endY >= height || endZ >= depth) continue;
          const end = sample(endX, endY, endZ);
          if (Number.isFinite(start) && Number.isFinite(end) && Math.min(start, end) < isoValue && isoValue < Math.max(start, end))
            crossingEdgeCount++;
        }
      }
    }
  }
  return {
    isoValue, crossingEdgeCount,
    belowCount: samples.filter(value => value < isoValue).length,
    equalCount: samples.filter(value => value === isoValue).length,
    aboveCount: samples.filter(value => value > isoValue).length,
    finiteCount: samples.length,
  };
}

describe("Volume iso edge counts", () => {
  it.each([
    [-1e-200, 1e-200, 0],
    [1e-200, -1e-200, 0],
    [Number.MIN_VALUE, 3 * Number.MIN_VALUE, 2 * Number.MIN_VALUE],
    [-Number.MAX_VALUE, Number.MAX_VALUE, 1e308],
  ])("counts a strict Float64 crossing for %s → %s at %s", (start, end, isoValue) => {
    const grid: VolumeGrid = { dims: [2, 1, 1], scalars: Float64Array.of(start, end) };
    expect(computeVolumeIsoStatistics(grid, isoValue)).toEqual({
      isoValue, belowCount: 1, equalCount: 0, aboveCount: 1, finiteCount: 2, crossingEdgeCount: 1,
    });
  });

  it.each([
    { dims: [5, 4, 3], ArrayType: Float32Array },
    { dims: [5, 4, 3], ArrayType: Float64Array },
    { dims: [1, 1, 9], ArrayType: Float64Array },
    { dims: [1, 10, 1], ArrayType: Float32Array },
    { dims: [12, 1, 1], ArrayType: Float64Array },
    { dims: [1, 1, 1], ArrayType: Float32Array },
  ])("matches a coordinate-based reference for $dims with $ArrayType.name", ({ dims, ArrayType }) => {
    const values = [0, -0, -3, 5, NaN, 2, Infinity, -Infinity, -2, 3, -1e-200, 1e-200];
    const grid: VolumeGrid = {
      dims: dims as VolumeGrid["dims"],
      scalars: ArrayType.from({ length: dims[0] * dims[1] * dims[2] }, (_, index) => values[(index * 7) % values.length]),
    };
    for (const level of [-4, -2, 0, 1e-200, 2.5, 5, 7])
      expect(computeVolumeIsoStatistics(grid, level)).toEqual(reference(grid, level));
  });

  it("counts shared edges once and skips invalid endpoints, equal plateaus and row wraps", () => {
    const grid: VolumeGrid = {
      dims: [2, 2, 2],
      scalars: Float32Array.of(0, -1, 1, NaN, Infinity, 1, -1, 0),
    };
    expect(computeVolumeIsoStatistics(grid, 0)).toEqual({
      isoValue: 0, belowCount: 2, equalCount: 2, aboveCount: 2, finiteCount: 6, crossingEdgeCount: 2,
    });
  });
});
