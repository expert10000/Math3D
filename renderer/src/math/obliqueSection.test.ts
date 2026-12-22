import { it, expect } from "vitest";
import {
  sectionFrame,
  sectionSweep,
  sectionSurface,
  measurePlane,
  obliqueSection,
} from "@math3d/core";
import {
  createLanguageSession,
  runLanguageCommand,
} from "../../../packages/core/src/languageSession";
it("N135 normalizes the plane, including scaled vectors, and preserves world points", () => {
  expect(sectionFrame([1, 2, 3], 1)).toEqual(sectionFrame([2, 4, 6], 1));
  expect(() => sectionFrame([0, 0, 0], 0)).toThrow();
  const s = measurePlane(sectionSurface("Sphere[3]", 64), [1, 1, 1], 2);
  expect(s.status).toBe("closed");
  expect(s.reference?.area).toBeCloseTo(5 * Math.PI);
  expect(Math.abs(s.area! - 5 * Math.PI)).toBeLessThan(0.12);
  for (const [x, y, z] of s.contours[0].world)
    expect((x + y + z) / Math.sqrt(3)).toBeCloseTo(2, 10);
});
it("N136 separates nested, disjoint, open and degenerate cuts", () => {
  const m = sectionSurface("Torus[3,1]");
  const a = measurePlane(m, [0, 0, 1], 0),
    b = measurePlane(m, [1, 0, 0], 0);
  expect(a.contours.map((x) => x.depth).sort()).toEqual([0, 1]);
  expect(b.contours.map((x) => x.depth)).toEqual([0, 0]);
  expect(b.area).toBeCloseTo(2 * Math.PI, 0);
  expect(a.area).toBeCloseTo(12 * Math.PI, 0);
  expect(measurePlane(m, [0, 0, 1], 2).status).toBe("empty");
  const c = measurePlane(sectionSurface("Cylinder[2]"), [1, 0, 0], 0);
  expect(c.status).toBe("open");
  expect(c.area).toBeNull();
  expect(
    obliqueSection(
      { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] },
      [0, 0, 1],
      0,
    ).area,
  ).toBeNull();
});
it("N137 bounds sweeps, reports topology and cancellation", () => {
  const m = sectionSurface("Sphere[1]");
  const rows = sectionSweep(m, [0, 0, 1], [-2, 2, 1]);
  expect(rows.map((x) => x.status)).toEqual([
    "empty",
    "ambiguous",
    "closed",
    "ambiguous",
    "empty",
  ]);
  expect(rows.filter((x) => x.change)).toHaveLength(4);
  expect(() => sectionSweep(m, [0, 0, 1], [0, 1, 0])).toThrow();
  expect(() => sectionSweep(m, [0, 0, 1], [0, 1, 0.001])).toThrow();
  expect(() =>
    sectionSweep(m, [0, 0, 1], [0, 1, 0.1], AbortSignal.abort()),
  ).toThrow();
});
it("N138 runs nested commands, charts and session references", () => {
  const session = createLanguageSession();
  session.run("section=M3DPlaneSection[Sphere[3],{1,1,1},2]");
  expect(session.run("M3DSectionArea[section]").value).toMatchObject({
    head: "M3DSectionArea",
  });
  for (const cmd of [
    "M3DPlaneSection[Torus[3,1],{1,0,1},0]",
    "M3DSectionSweep[Sphere[2],{1,0,0},{-3,3,0.1}]",
    "M3DSectionContours[M3DPlaneSection[Torus[3,1],{1,0,0},0]]",
    "M3DSectionLength[M3DPlaneSection[Sphere[2],{1,0,0},0]]",
    "M3DPlaneSection[ParametricPlot3D[{u,v,u*v},{u,-1,1},{v,-1,1}],{1,0,0},0]",
  ])
    expect(runLanguageCommand(cmd)).toMatchObject({ kind: "Scientific" });
  expect(() =>
    runLanguageCommand(
      "M3DSectionArea[M3DPlaneSection[Cylinder[2],{1,0,0},0]]",
    ),
  ).toThrow();
});
it("N136 measures supporting torus rings as contacts and keeps free cylinder boundaries", () => {
  const m = sectionSurface("Torus[3,1]");
  for (const h of [1, -1]) {
    const cut = measurePlane(m, [0, 0, 4], h);
    expect(cut.status).toBe("contact");
    expect(cut.area).toBe(0);
    expect(cut.contours[0].area).toBe(0);
    expect(cut.length).toBeCloseTo(6 * Math.PI, 1);
  }
  expect(sectionSweep(m, [0, 0, 1], [-1, 1, 1]).map((x) => x.area)).toEqual([
    0,
    expect.any(Number),
    0,
  ]);
  expect(
    measurePlane(sectionSurface("Cylinder[2]"), [0, 0, 1], 1.25).area,
  ).toBeGreaterThan(12);
});
