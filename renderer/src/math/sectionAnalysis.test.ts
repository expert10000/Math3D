import { it, expect } from "vitest";
import {
  inspectXY,
  jacobianXY,
  continueEquation,
  continueRing,
  traceSections,
  ringSection,
  sectionConvergence,
  sectionCheck,
} from "@math3d/core";
import { verifySection } from "../kernel/sectionVerification";
import { defaults, local } from "../kernel/mathRuntime";
it("N123 checks normalized directions, tangent normals and degenerate stationary points", () => {
  expect(jacobianXY("x*y", "x^2+y^2", 2, 1).jacobian).toEqual([
    [1, 2],
    [4, 2],
  ]);
  expect(inspectXY("x*y", 2, 1, 3, 4)).toMatchObject({
    directional: 2.2,
    tangent: { normal: [-1, -2, 1] },
    classification: "regular",
  });
  for (const [f, c] of [
    ["x^2+y^2", "minimum"],
    ["-x^2-y^2", "maximum"],
    ["x*y", "saddle"],
    ["x^4", "inconclusive"],
  ])
    expect(inspectXY(f, 0, 0).classification).toBe(c);
  expect(() => inspectXY("x", 0, 0, 0, 0)).toThrow();
});
it("N124 follows a parabola around a fold without swapping branches", () => {
  const p = continueEquation("y-x^2", -1, 1, 0.05, 60);
  expect(p.folds).toHaveLength(1);
  expect(p.samples.at(-1)!.x).toBeGreaterThan(0.9);
  expect(p.maxResidual).toBeLessThan(1e-9);
  expect(continueEquation("x*y", 0, 0, 0.1, 10).candidates).toHaveLength(1);
  expect(() => continueEquation("x*y", 1, 1, 0.1, 10)).toThrow();
  expect(continueRing(3, 1, 32).folds.map((p) => Math.round(p.h))).toEqual([
    1, -1,
  ]);
});
it("N125 bounds intersections, skips poles and identifies coincident triangles", () => {
  const cut = traceSections("x^2+y^2", "1+x", 3, 24);
  expect(cut.segments.length).toBeGreaterThan(30);
  for (const [x, y, z] of cut.segments.flat()) {
    expect(Math.abs(x * x + y * y - z)).toBeLessThan(1e-7);
    expect(Math.abs(1 + x - z)).toBeLessThan(1e-7);
  }
  expect(traceSections("1/x", "0", 1, 9).segments).toHaveLength(0);
  expect(traceSections("x", "x", 2, 8).flat).toBe(128);
  expect(() => traceSections("x", "0", 1, 120)).toThrow();
  expect(() => traceSections("x", "0", 1, 8, AbortSignal.abort())).toThrow();
});
it("N126 bounds meridian error and distinguishes tangent, empty and invalid cuts", () => {
  const { exact, rows } = sectionConvergence(3, 1, 0.6);
  expect(exact.radii).toEqual([2.2, 3.8]);
  expect(rows.at(-1)!.error).toBeLessThan(rows[0].error!);
  expect(ringSection(3, 1, -1).radii).toEqual([3]);
  expect(ringSection(3, 1, 1.01).radii).toEqual([]);
  expect(() => ringSection(1, 1, 0)).toThrow();
  expect(sectionCheck(1, -0.6).rows[0]).toEqual(["1", "-3/5"]);
});
it("N126 compares exact discriminants with pinned fixture engines and no fallback", async () => {
  const signal = new AbortController().signal,
    engine = { available: true, version: "fixture" };
  const r = await verifySection(
    1,
    0.6,
    { ...defaults, offline: false },
    { ...local, sage: engine, wolfram: engine },
    {
      probe: async () => engine,
      cancel: async () => {},
      run: async (p) => (p === "sage" ? "16/25" : "1"),
    },
    signal,
  );
  expect(r.reference).toBe("16/25");
  expect(r.rows.map((x) => x.status)).toEqual(["match", "mismatch"]);
  expect(
    (await verifySection(1, 0.6, defaults, local, undefined, signal)).rows.map(
      (x) => x.status,
    ),
  ).toEqual(["unverified", "unverified"]);
});
