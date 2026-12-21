import { it, expect } from "vitest";
import { surfaceMeshStudy, surfaceMeshExamples } from "@math3d/core";
it("N107 distinguishes nonunique directions and unit principal lines", () => {
  const sphere = surfaceMeshStudy(surfaceMeshExamples[0]);
  const c = sphere.differential(sphere.levels[0].cells[40].point).curvature;
  expect(c.directionStatus).toBe("umbilic");
  expect(c.principalDirections).toBeNull();
  const s = surfaceMeshStudy(surfaceMeshExamples[2]).differential([
    0, 0,
  ]).curvature;
  expect(s.k1).toBeCloseTo(1);
  expect(s.k2).toBeCloseTo(-1);
  for (const line of s.principalDirections!)
    expect(Math.hypot(...line)).toBeCloseTo(1);
});
import { meshSection } from "@math3d/core";
it("N108 resolves chart-line geodesic curvature independently from normal curvature", () => {
  const j = surfaceMeshStudy(
    "M3DSurfaceMeshStudy[ParametricPlot3D[{u,v+u^2,u^2},{u,-1,1},{v,-1,1}],9]",
  ).differential([0, 0]);
  expect(meshSection(j, 0)).toMatchObject({ kn: 2, kg: 2, normalSectionKg: 0 });
  expect(meshSection(j, Math.PI / 2)?.kn).toBeCloseTo(0);
  expect(meshSection(j, NaN)).toBeNull();
});
it("N109 keeps the boundary term for disks, cylinders and all welded sphere poles", () => {
  for (const [index, chi] of [2, 0, 1].entries()) {
    const { summary } = surfaceMeshStudy(surfaceMeshExamples[index]).report;
    for (const { gaussBonnet: g } of summary) {
      expect(g.chi).toBe(chi);
      expect(g.residual).toBeCloseTo(0, 9);
      if (index === 2) {
        expect(g.interior).toBeLessThan(0);
        expect(g.turning).toBeGreaterThan(2 * Math.PI);
      }
    }
    if (index === 0)
      expect(summary[2].gaussBonnet.integral).toBeCloseTo(4 * Math.PI, 1);
  }
});
it("N110 reports measured order on common probes without infinite rates", () => {
  const { summary } = surfaceMeshStudy(surfaceMeshExamples[0]).report;
  expect(summary[0].orderK).toBeNull();
  expect(summary[2].orderK).toBeCloseTo(2, 1);
  expect(Math.abs(summary[2].areaError!)).toBeLessThan(
    Math.abs(summary[1].areaError!),
  );
  expect(
    surfaceMeshStudy("M3DSurfaceMeshStudy[Plot3D[0,{x,0,1},{y,0,1}],17]").report
      .summary[1].orderK,
  ).toBeNull();
});
