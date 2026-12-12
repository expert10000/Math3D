import { describe, expect, it } from "vitest";
import type { SurfaceConvergencePayload } from "./contracts";
import { rasterizeSurfaceConvergenceRegion, recordedSurfaceConvergenceRegion, SURFACE_REGION_PIXELS } from "./surfaceConvergenceRegion";

const domain = { kind: "parameter", u: { min: -2, max: 2 }, v: { min: 10, max: 18 } } as const;
const positions = Float64Array.of(-2, 10, 2, 10, -1, 16, 1, 16, -2, 18, 2, 18);
const study: SurfaceConvergencePayload = {
  kind: "convergence", scope: "selection", method: "chart-midpoint", domain,
  footprint: { parameterCoordinates: positions, selected: Uint8Array.of(1, 0, 1, 0, 1, 0) },
  rows: [], reference: null, notes: [],
};

describe("Recorded convergence region", () => {
  it("distinguishes equal-count patches and projects both axes against the recorded bounds", () => {
    const left = recordedSurfaceConvergenceRegion(study)!;
    const right = recordedSurfaceConvergenceRegion({
      ...study, footprint: { parameterCoordinates: positions, selected: Uint8Array.of(0, 1, 0, 1, 0, 1) },
    })!;
    expect(left.horizontal).toEqual({ label: "u", min: -2, max: 2 });
    expect(left.vertical).toEqual({ label: "v", min: 10, max: 18 });

    const size = SURFACE_REGION_PIXELS;
    const occupied = (pixels: Uint8Array) => Array.from(pixels.keys()).filter(index => pixels[index]);
    const leftRaster = rasterizeSurfaceConvergenceRegion(left);
    const rightRaster = rasterizeSurfaceConvergenceRegion(right);
    // Both patches touch their domain edges. Higher v belongs nearer the top of the raster.
    expect(occupied(leftRaster.pixels)).toEqual([0, (size / 4 - 1) * size + size / 4, (size - 1) * size]);
    expect(occupied(rightRaster.pixels)).toEqual([size - 1, (size / 4 - 1) * size + (3 * size / 4), size ** 2 - 1]);
    expect(leftRaster.extent).toEqual({ minX: -2, maxX: -1, minY: 10, maxY: 18 });
    expect(rightRaster.extent).toEqual({ minX: 1, maxX: 2, minY: 10, maxY: 18 });
  });

  it("uses x/y for graphs and bounds the raster for dense or irregular input", () => {
    const count = 100_000;
    const parameterCoordinates = new Float64Array(count * 2);
    for (let i = 0; i < count; i++) parameterCoordinates.set([0, 14], i * 2);
    parameterCoordinates.set([NaN, 10, 20, 10], 0);
    const region = recordedSurfaceConvergenceRegion({
      ...study, domain: { kind: "graph", x: domain.u, y: domain.v },
      footprint: { parameterCoordinates, selected: new Uint8Array(count).fill(1) },
    })!;
    expect(region.horizontal.label).toBe("x");
    expect(region.vertical.label).toBe("y");
    const { pixels, extent } = rasterizeSurfaceConvergenceRegion(region);
    expect(pixels.length).toBe(SURFACE_REGION_PIXELS ** 2);
    expect(pixels.reduce((sum, pixel) => sum + pixel, 0)).toBe(1);
    expect(extent).toEqual({ minX: 0, maxX: 0, minY: 14, maxY: 14 });
  });

  it("omits a preview for whole-domain or implicit studies and unusable recorded inputs", () => {
    expect(recordedSurfaceConvergenceRegion({ ...study, scope: "whole" })).toBeNull();
    expect(recordedSurfaceConvergenceRegion({ ...study, method: "implicit-isosurface" })).toBeNull();
    expect(recordedSurfaceConvergenceRegion({ ...study, footprint: null })).toBeNull();
    expect(recordedSurfaceConvergenceRegion({
      ...study, footprint: { parameterCoordinates: positions, selected: Uint8Array.of(1) },
    })).toBeNull();
    expect(recordedSurfaceConvergenceRegion({
      ...study, domain: { ...domain, u: { min: 0, max: 0 } },
    })).toBeNull();
  });
});
