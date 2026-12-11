import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { measureThresholdRegion } from "./analysis";

const neighborhoods = [6, 18, 26] as const;

function irregularGrid(): VolumeGrid {
  let state = 0x12a53d4b;
  const scalars = Float64Array.from({ length: 9 * 7 * 6 }, (_, index) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return index % 17 === 0 ? NaN : (state % 11) - 3;
  });
  return {
    dims: [9, 7, 6], scalars,
    origin: [9.1, 2.6, -8.9], spacing: [-0.27, 1.43, 2.34],
    direction: [1, 0.26, -0.13, 0.37, 1, 0.11, 0, -0.22, 1],
  };
}

function regionDigest(result: ReturnType<typeof measureThresholdRegion>): string {
  const { mask, labels, ...summary } = result;
  return createHash("sha256")
    .update(mask)
    .update(new Uint8Array(labels.buffer))
    .update(JSON.stringify(summary))
    .digest("hex");
}

// Exact outputs from 5a598dfe. The irregular affine grid exposes traversal
// order changes in centroid and contact-area accumulation.
const reference: Record<number, string> = {
  "6": "fcca8bba44223ae52069c5e0ecbc9c6476b06518c1d303e15ec658595179089c",
  "18": "2c32a54f3019fcb34952a5fd39fff3169def6f3be8f6e70aa7632ce979319e9e",
  "26": "0a287d5ce3ac90fdb8c79b8294ae76eb48d39d74b699c17d363a1a38d6e9a5d7"
};

describe("threshold region measurements", () => {
  it.each(neighborhoods)("preserves masks, labels and summaries for %i-neighbor traversal", neighborhood => {
    const grid = irregularGrid();
    const original = grid.scalars.slice();
    expect(regionDigest(measureThresholdRegion(grid, 2, 4, neighborhood))).toBe(reference[neighborhood]);
    expect(grid.scalars).toEqual(original);
  });

  it("distinguishes face, edge and corner adjacency without wrapping across rows", () => {
    const scalars = new Float64Array(12);
    const low = 2 ** 40, high = low + 1;
    scalars[2] = low; scalars[3] = high; scalars[10] = low;
    scalars[5] = Infinity; scalars[11] = NaN;
    const grid: VolumeGrid = { dims: [3, 2, 2], scalars };
    const results = neighborhoods.map(neighborhood => measureThresholdRegion(grid, low, high, neighborhood));
    expect(results.map(({ labels }) => [labels[2], labels[3], labels[10]])).toEqual([[1, 2, 3], [1, 2, 2], [1, 1, 1]]);
    for (const { mask, voxelCount, surfaceContactArea } of results) {
      expect([mask[5], mask[11], voxelCount, surfaceContactArea]).toEqual([0, 0, 3, 18]);
    }
  });
});
