import { expect, it } from "vitest";
import { rhDomainGrid } from "@math3d/core";
import { rhPhaseContours } from "./rhPhaseContours";

it("traces only the positive real ray for the identity field at zero phase", () => {
  const grid = rhDomainGrid("z", { minRe: -1, maxRe: 1, minIm: -1, maxIm: 1, size: 33 });
  const path = rhPhaseContours(grid, 0);
  const points = Array.from(path.matchAll(/[ML]([\d.]+),([\d.]+)/g), match => match.slice(1).map(Number));
  expect(points.length).toBeGreaterThan(0);
  expect(points.every(([x, y]) => x >= 16 && y === 16)).toBe(true);
  expect(Math.max(...points.map(([x]) => x))).toBe(32);
});
