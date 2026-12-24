import { expect, it } from "vitest";
import { meshBands, exampleBox } from "@math3d/core";
import { periodicTorus } from "../graph2d/meshFixtures";
import { fieldPolygons } from "../graph2d/fieldClip";
const square = { positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] };
it("MK-N203–204 inverts both quadratic branches and recovers projected area", () => {
  const r = meshBands(square, [0, 2, 4]);
  expect(r.bands[0].upper).toBeCloseTo(Math.sqrt(1 / 8), 12);
  expect(r.bands[1].upper).toBeCloseTo(0.5, 12);
  expect(r.bands[2].upper).toBeCloseTo(1 - Math.sqrt(1 / 8), 12);
  for (const b of r.bands) {
    const polygons = fieldPolygons(
      square.indices,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      r,
      b.upper,
      b.id === 1 ? undefined : b.lower,
    );
    let area = 0;
    for (const polygon of polygons) {
      const p = polygon.points.split(" ").map((x) => x.split(",").map(Number));
      p.forEach(([x, y], i) => {
        const [u, v] = p[(i + 1) % p.length];
        area += (x * v - u * y) / 2;
      });
    }
    expect(area).toBeCloseTo(0.25, 12);
  }
});
it("MK-N205 preserves thresholds under scaling and reconstructs a torus", () => {
  const m = periodicTorus();
  const a = meshBands(m, [0, 21, 16]),
    b = meshBands({ ...m, positions: m.positions.map((v) => v * 2) }, [0, 21, 16]);
  expect(a.bands.reduce((s, c) => s + c.area, 0)).toBeCloseTo(a.total, 9);
  a.bands.forEach((band, i) => {
    expect(band.upper).toBeCloseTo(b.bands[i].upper, 8);
    expect(b.bands[i].area).toBeCloseTo(4 * band.area, 8);
    expect(band.area).toBeCloseTo(a.total / 16, 8);
  });
});
it("MK-N206 assigns equality once and rejects a cut inside a constant face", () => {
  const m = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0], indices: [0, 1, 2, 0, 2, 3] };
  const r = meshBands(m, [0, 1, 2]);
  expect(r.bands[0].upper).toBe(0);
  expect(r.bands[0].area).toBe(0.5);
  expect(() => meshBands(m, [0, 1, 3])).toThrow(/constant face/);
  for (const n of [1, 3.5, 33]) expect(() => meshBands(exampleBox(), [0, 1, n])).toThrow(/bands/);
  expect(() => meshBands(exampleBox(), [0, 1, 2], AbortSignal.abort())).toThrow();
});
