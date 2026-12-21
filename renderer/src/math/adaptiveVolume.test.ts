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

// Independent reference for the two closed, consistently oriented fixture meshes.
// This signed tetrahedron sum assumes that winding and closure are already known.
function fixtureVolume({
  indices: f,
  positions: p,
}: ReturnType<typeof sectionSurface>) {
  let signed = 0;
  for (let j = 0; j < f.length; j += 3) {
    const a = 3 * f[j],
      b = 3 * f[j + 1],
      c = 3 * f[j + 2];
    signed +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
      p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return Math.abs(signed) / 6;
}
it("GUX60 measures refinement against the actual triangulation as well as the smooth reference", () => {
  let initial = 0,
    refined = 0,
    comparisons = 0;
  for (const source of ["Sphere[3]", "Torus[3,1]"]) {
    const exact = source === "Sphere[3]" ? 36 * Math.PI : 6 * Math.PI ** 2;
    for (const grid of [16, 32, 64]) {
      const mesh = sectionSurface(source, grid),
        poly = fixtureVolume(mesh);
      expect(Math.abs(poly / exact - 1)).toBeLessThan(0.06);
      for (const direction of [
        [0, 0, 1],
        [1, 0, 0],
        [1, 1, 1],
      ] as const) {
        for (const budget of [48, 128]) {
          const v = adaptiveVolume(mesh, [...direction], 16, budget, 0.12);
          expect(v.evaluations).toBeLessThanOrEqual(budget);
          expect(v.rows.reduce((sum, r) => sum + r.width, 0)).toBeCloseTo(
            2 * v.extent,
            10,
          );
          expect(v.absoluteError).toBeCloseTo(Math.abs(v.volume! - exact), 9);
          initial += Math.abs(v.coarse! / poly - 1);
          refined += Math.abs(v.volume! / poly - 1);
          comparisons++;
        }
      }
    }
  }
  expect(comparisons).toBe(36);
  expect(refined / comparisons).toBeLessThan(0.002);
  expect(refined).toBeLessThan(initial);
}, 60000);
