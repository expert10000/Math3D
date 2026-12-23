import { it, expect } from "vitest";
import { discreteSurface as field, exampleBox, combineIndexedMeshes } from "@math3d/core";
import { surfaceOperators } from "../../../packages/core/src/discreteSurface";
import { periodicTorus } from "../graph2d/meshFixtures";
const box = exampleBox();
const oct = {
  positions: [1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1],
  indices: [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 1, 0, 5, 2, 1, 5, 3, 2, 5, 0, 3, 5],
};
it("MK-N175–178 verifies the unit octahedron and rescaling", () => {
  const a = field(oct),
    b = field({ ...oct, positions: oct.positions.map((x) => 3 * x + 10) });
  expect(a.area).toBeCloseTo(4 * Math.sqrt(3), 11);
  expect(a.checks[0].interior).toBeCloseTo(4 * Math.PI, 11);
  a.vertices.forEach((p, i) => {
    expect(p.meanMagnitude).toBeCloseTo(1, 11);
    expect(p.defect).toBeCloseTo((2 * Math.PI) / 3, 11);
    expect(b.vertices[i].meanMagnitude).toBeCloseTo(1 / 3, 11);
    expect(b.vertices[i].gaussian).toBeCloseTo(p.gaussian! / 9, 11);
  });
});
it("keeps boundary turning separate from interior curvature on a planar disk", () => {
  const disk = {
    positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0.5, 0.5, 0],
    indices: [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4],
  };
  const r = field(disk);
  expect(r.checks[0].boundary).toBeCloseTo(2 * Math.PI, 11);
  expect(r.vertices[4].gaussian).toBeCloseTo(0, 11);
  expect(r.vertices[4].meanMagnitude).toBeCloseTo(0, 11);
  expect(r.vertices[0].gaussian).toBeNull();
  expect(r.vertices[0].meanMagnitude).toBeNull();
});
it("checks Gauss–Bonnet by component and retains obtuse weights", () => {
  const f = field(combineIndexedMeshes(box, periodicTorus(), [8, 0, 0]));
  expect(f.checks).toHaveLength(2);
  expect(f.checks[1].expected).toBe(0);
  expect(f.checks.every((c) => Math.abs(c.residual) < 1e-10)).toBe(true);
  expect(
    surfaceOperators({ positions: [0, 0, 0, 3, 0, 0, 1, 0.5, 0], indices: [0, 1, 2] }).edges.some(
      (e) => e.weight < 0,
    ),
  ).toBe(true);
});
it("refuses pinched, degenerate and cancelled computations", () => {
  expect(() => field({ ...box, indices: [0, 1, 2, 0, 3, 4] })).toThrow(/manifold/);
  expect(() => field({ positions: [0, 0, 0, 1, 0, 0, 2, 0, 0], indices: [0, 1, 2] })).toThrow(/face/);
  expect(() => field(box, AbortSignal.abort())).toThrow();
});
