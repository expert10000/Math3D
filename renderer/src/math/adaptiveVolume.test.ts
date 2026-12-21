import { it, expect } from "vitest";
import {
  adaptiveVolume,
  sectionProfile,
  sectionSurface,
  refinementPairs,
  seedSlabs,
  runLanguageCommand,
} from "@math3d/core";
const ring = sectionSurface("Torus[3,1]", 16),
  sphere = sectionSurface("Sphere[3]", 16);
it("N143 retains the original grid and partitions full support without overlap", () => {
  const a = adaptiveVolume(sphere, [1, 1, 1], 16, 48, 0.1);
  expect(a.initial).toEqual(sectionProfile(sphere, [1, 1, 1], 16));
  expect(a.rows.length).toBeGreaterThan(16);
  expect(a.rows[0].lower).toBe(-3);
  expect(a.rows.at(-1)?.upper).toBe(3);
  for (const [i, row] of a.rows.entries()) {
    if (i) expect(a.rows[i - 1].upper).toBe(row.lower);
    expect(row.distance).toBe((row.lower + row.upper) / 2);
    expect(row.contribution).toBe(row.area! * row.width);
  }
  expect(a.rows.reduce((x, r) => x + r.contribution!, 0)).toEqual(a.volume);
  expect(a.absoluteError!).toBeLessThan(5);
});
it("N144 ranks topology before smooth change and marks inconclusive neighbors", () => {
  const r = adaptiveVolume(ring, [1, 0, 0], 16, 25, 0.15);
  expect(r.splits[0].reason).toEqual("topology");
  expect(r.pending.some((p) => p.reason === "topology")).toBe(true);
  const rows = seedSlabs(r.initial);
  rows[0].area = null;
  expect(refinementPairs(rows, 0.1)[0].reason).toBe("unresolved");
});
it("N145 respects odd budgets, threshold and depth limits", () => {
  const a = adaptiveVolume(ring, [1, 0, 0], 16, 25, 0.15);
  expect(a.evaluations).toBe(24);
  expect(a.evaluations).toBe(16 + 2 * a.splits.length);
  expect(a.stop).toBe("budget");
  expect(a).toEqual(adaptiveVolume(ring, [1, 0, 0], 16, 25, 0.15));
  expect(adaptiveVolume(sphere, [1, 0, 0], 16, 48, 1).stop).toBe("threshold");
  const b = adaptiveVolume(ring, [1, 0, 0], 16, 128, 1);
  expect(b.stop).toBe("depth");
  expect(Math.max(...b.rows.map((p) => p.depth))).toBe(6);
  for (const budget of [15, 129, 20.5])
    expect(() => adaptiveVolume(ring, [1, 0, 0], 16, budget, 0.1)).toThrow();
  expect(() =>
    adaptiveVolume(ring, [1, 0, 0], 16, 48, 0.1, AbortSignal.abort()),
  ).toThrow();
});
it("N146 exposes adaptive volume with bounded input", () => {
  const command = "M3DAdaptiveVolume[Torus[3,1],{1,0,0},{16,48,0.12}]";
  expect(runLanguageCommand(command)).toMatchObject({
    kind: "Scientific",
    data: { budget: 48, initial: { slabs: 16 }, volume: expect.any(Number) },
  });
  for (const invalid of ["16,48,0", "16,48", "16,1000,1"])
    expect(() =>
      runLanguageCommand(command.replace("16,48,0.12", invalid)),
    ).toThrow();
});
