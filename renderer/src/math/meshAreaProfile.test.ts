import { expect, it } from "vitest";
import { meshAreaProfile, exampleBox } from "@math3d/core";
import { fieldPolygons } from "../graph2d/fieldClip";
const square = { positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] };
it("MK-N199–200 integrates both branches and retains complementary areas", () => {
  const r = meshAreaProfile(square, [0, 2, 4]);
  expect(r.samples.map((s) => s.area)).toEqual([0, 0.125, 0.5, 0.875, 1]);
  expect(r.samples.map((s) => s.above)).toEqual([1, 0.875, 0.5, 0.125, 0]);
  const m = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0], indices: [0, 1, 2, 0, 2, 3] };
  const p = meshAreaProfile(m, [0, 1, 2]);
  expect(p.flatArea).toBe(0.5);
  expect(p.samples[0].atom).toBe(0.5);
  expect(p.samples[1].area).toBe(0.875);
});
it("MK-N201 verifies scale, swapped pins and unpinned components", () => {
  const m = exampleBox(),
    r = meshAreaProfile(m, [0, 1, 12]);
  expect(r.total).toBeCloseTo(52);
  const s = meshAreaProfile({ ...m, positions: m.positions.map((x) => 3 * x) }, [1, 0, 12]);
  expect(s.total).toBeCloseTo(9 * r.total);
  s.samples.forEach((x, i) => expect(x.fraction + r.samples[12 - i].fraction).toBeCloseTo(1, 8));
  const disconnected = {
    positions: [...square.positions, 3, 0, 0, 4, 0, 0, 3, 1, 0],
    indices: [...square.indices, 4, 5, 6],
  };
  const u = meshAreaProfile(disconnected, [0, 2, 4]);
  expect(u.total).toEqual(1);
  expect(u.excludedFaces).toBe(1);
});
it("MK-N202 validates inputs and clips the overlay at the same threshold", () => {
  for (const n of [1, 2.5, 129]) expect(() => meshAreaProfile(square, [0, 2, n])).toThrow(/intervals/);
  expect(() => meshAreaProfile(square, [0, 2, 8], AbortSignal.abort())).toThrow();
  const p = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const r = meshAreaProfile(square, [0, 2, 4]);
  const polygons = fieldPolygons(square.indices, p, r, 0.25);
  expect(polygons).toHaveLength(2);
  expect(polygons[0].points).toContain("0.5,0");
  expect(polygons[1].points).toContain("0,0.5");
});
