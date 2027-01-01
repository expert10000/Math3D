import { describe, expect, it } from "vitest";
import { defaultRHStudy, evaluateRHStudy, rhDomainGrid } from "@math3d/core";
import { rhComplexExponentSurface, rhDirichletSurface, rhFieldSurface, rhRealPowerSurface, rhSurfaceColors } from "./rhSurfaceMesh";

describe("native RH surface transfer", () => {
  it("maps every selectable height to the same analytic source coordinate", () => {
    const grid = rhDomainGrid("z^2", { minRe: 0, maxRe: 2, minIm: 0, maxIm: 4, size: 33 });
    // (1 + 2i)^2 = -3 + 4i.
    const heights = { re: -3, im: 4, modulus: 5, "log-modulus": Math.log(5), phase: Math.atan2(4, -3) };
    for (const mode of Object.keys(heights) as (keyof typeof heights)[]) {
      const vertex = rhFieldSurface(grid, mode)?.vertices.find(v => v.coordinate.re === 1 && v.coordinate.im === 2);
      expect(vertex?.height).toBeCloseTo(heights[mode], 12);
    }
  });
  it("uses the original Dirichlet magnitudes at each discrete n and family parameter", () => {
    const state = { ...defaultRHStudy("RH-S04"), start: 5, end: 14, selected: 11,
      sigma: "7/4", familyParameters: ["1/2", "2", "7/4"] };
    const result = evaluateRHStudy(state);
    const patch = rhDirichletSurface(result)!;
    expect(patch.vertices).toHaveLength(30);
    expect(patch.vertices.find(v => v.coordinate.re === 11 && v.coordinate.im === 1.75)?.height)
      .toBe(result.probe?.sample.status === "ok" && result.probe.sample.modulus);
    expect(new Set(patch.vertices.map(v => v.coordinate.im))).toEqual(new Set([.5, 1.75, 2]));
    expect(rhDirichletSurface(evaluateRHStudy({ ...state, familyParameters: ["1/2"] }))).toBeNull();
  });
  it("uses the original grid coordinates and excludes cells straddling a pole", () => {
    const region = { minRe: 0, maxRe: 2, minIm: -.95, maxIm: 1, size: 33 };
    const grid = rhDomainGrid("ζ", region);
    expect(grid.masked).toBe(0);
    const surface = rhFieldSurface(grid, "modulus")!;
    expect(surface.hiddenCells).toBeGreaterThan(0);
    expect(surface.mesh.indices!.length).toBe((32 * 32 - surface.hiddenCells) * 6);
    for (const index of surface.mesh.indices!) {
      const { coordinate } = surface.vertices[index];
      expect(grid.cells.some(cell => cell.coordinate === coordinate)).toBe(true);
    }
    for (let i = 0; i < surface.mesh.indices!.length; i += 3) {
      const points = [0, 1, 2].map(offset => surface.vertices[surface.mesh.indices![i + offset]].coordinate);
      const coversPole = Math.min(...points.map(p => p.re)) <= 1 && Math.max(...points.map(p => p.re)) >= 1 &&
        Math.min(...points.map(p => p.im)) <= 0 && Math.max(...points.map(p => p.im)) >= 0;
      expect(coversPole).toBe(false);
    }
  });

  it("keeps cuts, undefined log modulus and the zero-argument seam out of the mesh", () => {
    const region = { minRe: -1, maxRe: 1, minIm: -.9, maxIm: 1.1, size: 33 };
    expect(rhFieldSurface(rhDomainGrid("sqrt(z)", region), "re")!.hiddenCells).toBeGreaterThan(0);
    const square = rhDomainGrid("z^2", { ...region, minIm: -1, maxIm: 1 });
    expect(rhFieldSurface(square, "phase")!.hiddenCells).toBeGreaterThan(0);
    expect(rhFieldSurface(square, "log-modulus")!.vertices.every(point => point.coordinate.re || point.coordinate.im))
      .toBe(true);
  });

  it("supports real and complex power surfaces with source-coordinate probes", () => {
    const real = rhRealPowerSurface();
    expect(real.hiddenCells).toBe(0);
    const colors = rhSurfaceColors(real, false);
    expect(colors.length).toBe(real.mesh.positions.length);
    expect(colors.every(Number.isFinite)).toBe(true);
    expect(new Set(colors).size).toBeGreaterThan(32);
    expect(real.position({ re: 2, im: 3 }, 8)?.[2]).toBeCloseTo(8 / 64, 15);
    expect(real.position({ re: -.1, im: 3 }, -1)).toBeUndefined();
    const expSurface = rhComplexExponentSurface({ re: 2, im: 0 }, 0)!;
    expect(expSurface.vertices.find(v => v.coordinate.re === 3 && v.coordinate.im === 0)?.height).toBe(8);
    expect(rhComplexExponentSurface({ re: 0, im: 0 }, 0)).toBeNull();
  });
});
