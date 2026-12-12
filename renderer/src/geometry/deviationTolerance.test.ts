import { describe, expect, it } from "vitest";
import { estimateDeviationToleranceAreas } from "./deviationTolerance";

const positions = [0, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1];
const indices = [0, 1, 2, 0, 2, 3];

describe("Geometry deviation tolerance areas", () => {
  it.each([null, NaN, Infinity])("assigns the full triangle with a %s vertex to unqualified area", missing => {
    const areas = estimateDeviationToleranceAreas(positions, indices, [-1, missing, 1, 1], 0.5);
    expect(areas).toEqual({ within: 1, below: 0.125, above: 0.875, unqualified: 2, total: 4 });
  });

  it.each([-0.5, 0.5, 0])("includes a constant field at either bound or zero (%s)", value => {
    const areas = estimateDeviationToleranceAreas(positions, indices, [value, value, value, value], Math.abs(value));
    expect(areas).toEqual({ within: 4, below: 0, above: 0, unqualified: 0, total: 4 });
  });

  it("measures a zero-width band as zero area where the field crosses zero", () => {
    expect(estimateDeviationToleranceAreas(positions, indices, [-1, -1, 1, 1], 0))
      .toEqual({ within: 0, below: 2, above: 2, unqualified: 0, total: 4 });
  });

  it("clips a finite field spanning opposite extremes without overflow", () => {
    const max = Number.MAX_VALUE;
    expect(estimateDeviationToleranceAreas(positions, indices, [-max, -max, max, max], max / 2))
      .toEqual({ within: 2, below: 1, above: 1, unqualified: 0, total: 4 });
  });

  it("withholds the estimate when there is no measurable triangle area or the tolerance is invalid", () => {
    expect(estimateDeviationToleranceAreas(positions, [0, 0, 0], [1, 1, 1, 1], 1)).toBeNull();
    expect(estimateDeviationToleranceAreas(positions, indices, [1, 1, 1, 1], -1)).toBeNull();
    expect(estimateDeviationToleranceAreas(positions, indices, [1, 1, 1, 1], Infinity)).toBeNull();
  });
});
