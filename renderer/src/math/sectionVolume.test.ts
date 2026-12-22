import { it, expect } from "vitest";
import {
  sectionSupport,
  sectionVolume,
  sectionProfile,
  slabTotal,
  sectionSurface,
} from "@math3d/core";
import {
  runLanguageCommand,
  createLanguageSession,
} from "../../../packages/core/src/languageSession";
const sphere = sectionSurface("Sphere[3]"),
  ring = sectionSurface("Torus[3,1]");
it("N139 bounds the closed source in the normalized direction", () => {
  expect(sectionSupport(sphere, [1, 1, 1]).extent).toBe(3);
  expect(sectionSupport(ring, [0, 0, 4]).extent).toBe(1);
  expect(sectionSupport(ring, [-5, 0, 0]).extent).toBe(4);
  expect(sectionSupport(ring, [3, 0, 4]).extent).toBeCloseTo(2.8);
  expect(() =>
    sectionSupport(sectionSurface("Cylinder[1]"), [0, 0, 1]),
  ).toThrow(/closed/);
  expect(() => sectionSupport(sphere, [0, 0, 0])).toThrow();
});
it("N140 samples midpoints, preserves annuli and reverses cuts", () => {
  const a = sectionProfile(ring, [0, 0, 1], 16);
  const b = sectionProfile(ring, [0, 0, -1], 16);
  expect(a.rows[0].distance).toBe(-15 / 16);
  a.rows.forEach((r, i) => {
    expect(r.paths).toBe(2);
    expect(r.holes).toBe(1);
    expect(r.area).toBeCloseTo(b.rows[15 - i].area!, 9);
  });
  expect(() => sectionProfile(sphere, [0, 0, 1], 4096)).toThrow();
  expect(() =>
    sectionProfile(ring, [0, 0, 1], 16, AbortSignal.abort()),
  ).toThrow();
});
it("N141 compares smooth volumes and refuses incomplete sums", () => {
  for (const [mesh, expected] of [
    [sphere, 36 * Math.PI],
    [ring, 6 * Math.PI ** 2],
  ] as const) {
    const v = sectionVolume(mesh, [0, 0, 1], 32);
    expect(v.reference).toBeCloseTo(expected, 10);
    expect(v.absoluteError!).toBeLessThan(expected * 0.025);
    expect(v.volume).toBeGreaterThan(0);
    expect(v.difference).toBeCloseTo(Math.abs(v.volume! - v.coarse!), 10);
    expect(
      slabTotal([{ ...v.rows[0], contribution: null }, v.rows[1]]),
    ).toBeNull();
    expect(slabTotal([{ ...v.rows[0], contribution: 0 }])).toBeNull();
  }
});
it("N142 exposes reproducible native and session results", () => {
  const c = "M3DSectionVolume[Sphere[3],{1,1,1},32]";
  const a = runLanguageCommand(c);
  expect(a).toMatchObject({
    kind: "Scientific",
    data: { grid: 32, slabs: 32, volume: expect.any(Number) },
  });
  expect(createLanguageSession().run(c).value).toEqual(a);
  expect(
    runLanguageCommand("M3DSectionProfile[Torus[3,1],{0,0,1},16]"),
  ).toMatchObject({
    data: {
      rows: expect.arrayContaining([expect.objectContaining({ holes: 1 })]),
    },
  });
  for (const bad of [
    c.replace(",32]", ",8]"),
    c.replace("1,1,1", "0,0,0"),
    c.replace("Sphere", "Cylinder"),
  ])
    expect(() => runLanguageCommand(bad)).toThrow();
});
