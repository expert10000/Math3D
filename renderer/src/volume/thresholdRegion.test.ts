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
  const { mask, labels, physicalVolume, surfaceContactArea, boundaryAreas, components, ...summary } = result;
  return createHash("sha256")
    .update(mask)
    .update(new Uint8Array(labels.buffer))
    .update(JSON.stringify({...summary,components:components.map(({physicalVolume,surfaceContactArea,...rest})=>rest)}))
    .digest("hex");
}

// Reference from c1d4fef4, excluding the volume and area corrected below.
const reference: Record<number, string> = {
  "6": "2a159113ec9b7147d6f538e33156c04388405c8f270264178546ecef90d49074",
  "18": "9e54ed8f9e350775742d4ee6642bc8ae1b4be27ee79725a3f8b83abba6f67ae9",
  "26": "52646c977d574ab2f3c3b01adc40301bfcfbfc01f845cd2dca12dd90db1d722e"
};
const pairGrid: VolumeGrid = {
  dims:[4,3,2], spacing:[-1,2,3], origin:[10,20,30], centering:"cell",
  scalars:Float64Array.from({length:24},(_,index)=>index<2?5:0),
};

describe("threshold region measurements", () => {
  it("measures physical volume and exposed area on a sheared, signed grid", () => {
    const region=measureThresholdRegion({...pairGrid,direction:[2,1,0,0,1,0,0,0,1]},1);
    expect(region.physicalVolume).toBe(24);
    // Two YZ faces of area 6√2, four XZ faces of area 6, four XY faces of area 4.
    expect(region.surfaceContactArea).toBeCloseTo(40+12*Math.sqrt(2),12);
    expect(region.boundaryAreas.known).toBeCloseTo(20+6*Math.sqrt(2),12);
    expect(region.boundaryAreas.exterior).toBeCloseTo(20+6*Math.sqrt(2),12);
    expect(region.boundaryAreas.missing).toBe(0);
    expect(region.components).toHaveLength(1);
    expect(region.components[0]).toMatchObject({voxelCount:2,physicalVolume:24,centroid:[9,20,30]});
    expect(region.components[0].surfaceContactArea).toBe(region.surfaceContactArea);
  });

  it.each([NaN, Infinity, 0])("classifies an in-bounds boundary neighbor with value %s", neighbor => {
    const scalars = new Float64Array(27);
    scalars[12] = 2;
    scalars[13] = neighbor;
    const region = measureThresholdRegion({ dims: [3, 3, 3], spacing: [2, 3, 4], centering: "cell", scalars }, 1);
    expect(region).toMatchObject({
      voxelCount: 1,
      physicalVolume: 24,
      surfaceContactArea: 52,
      boundaryAreas: Number.isFinite(neighbor)
        ? { known: 40, missing: 0, exterior: 12 }
        : { known: 28, missing: 12, exterior: 12 },
    });
  });

  it.each([
    {label:"identity",direction:undefined},
    {label:"rotation",direction:[0,-1,0,1,0,0,0,0,1]},
    {label:"reflection",direction:[-1,0,0,0,1,0,0,0,1]},
  ] satisfies {label:string;direction:VolumeGrid["direction"]}[])("retains the orthogonal reference for $label", ({direction}) => {
    const region=measureThresholdRegion({...pairGrid,direction},1);
    expect(region.physicalVolume).toBe(12);
    expect(region.surfaceContactArea).toBe(32);
    expect([...region.labels]).toEqual([1,1,...new Array(22).fill(0)]);
  });

  it("refuses singular cell geometry and measures outside the finite numeric range", () => {
    expect(()=>measureThresholdRegion({...pairGrid,direction:[1,1,0,0,0,0,0,0,1]},1)).toThrow(/grid transform/i);
    expect(()=>measureThresholdRegion({...pairGrid,spacing:[1e200,1e200,1]},1)).toThrow(/grid transform/i);
    expect(()=>measureThresholdRegion({...pairGrid,spacing:[1e100,1e100,1e108]},1)).toThrow(/measurements exceed/i);
    expect(()=>measureThresholdRegion({...pairGrid,spacing:[1e154,1e154,1e-154]},1)).toThrow(/measurements exceed/i);
  });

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
