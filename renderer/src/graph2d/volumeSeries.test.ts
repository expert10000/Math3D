import { it, expect } from "vitest";
import {
  Graph2DPointTableStore,
  sectionSurface,
  sectionVolume,
  applyGraph2DAuthoring,
  createEmptyGraph2DDocument,
} from "@math3d/core";
import { profileAction, profileSeries, volumeCsv } from "./volumeSeries";
const run = () =>
  sectionVolume(sectionSurface("Torus[3,1]", 16), [0, 0, 1], 16);
it("GC103–104 orders midpoint quantities and cumulative upper endpoints", () => {
  const r = run();
  const area = profileSeries(r, "area"),
    perimeter = profileSeries(r, "perimeter"),
    sum = profileSeries(r, "cumulative");
  expect(area).toHaveLength(16);
  expect(area[0].x).toBe(-15 / 16);
  expect(sum.at(-1)).toEqual({ x: 1, y: r.volume });
  expect(perimeter[0].y).toBe(r.rows[0].perimeter);
  expect(area.every((p, i) => !i || area[i - 1].x < p.x)).toBe(true);
});
it("GC106–108 stores a detached series and emits a complete CSV", () => {
  const r = run(),
    store = new Graph2DPointTableStore();
  const a = profileAction(r, "area", store);
  if (a.type !== "create-point-series") throw Error();
  const doc = applyGraph2DAuthoring(createEmptyGraph2DDocument("profile"), a);
  expect(doc.source.objects.at(-1)?.kind).toBe("point-series");
  const first = r.rows[0].area;
  r.rows[0].area = null;
  expect(store.resolve(a.draft.table)?.[0].y).toEqual(first);
  expect(() => profileAction(r, "area", store)).toThrow(/incomplete/);
  r.rows[0].contribution = null;
  expect(profileSeries(r, "cumulative").at(-1)?.y).toBeNull();
  const lines = volumeCsv(r).trim().split("\r\n");
  expect(lines).toHaveLength(17);
  expect(lines[1].split(",")).toHaveLength(11);
  expect(lines[1].split(",")[7]).toBe("");
});
import { adaptiveVolume } from "@math3d/core";
it("GC109–114 uses nonuniform slab boundaries and independent seed series", () => {
  const r = adaptiveVolume(
    sectionSurface("Torus[3,1]", 16),
    [1, 0, 0],
    16,
    48,
    0.12,
  );
  const rows = profileSeries(r, "cumulative");
  expect(rows.map((p) => p.x)).toEqual(r.rows.map((p) => p.upper));
  expect(rows.at(-1)?.y).toBe(r.volume);
  expect(new Set(r.rows.map((p) => p.width)).size).toBeGreaterThan(1);
  const csv = volumeCsv(r).trim().split("\n");
  expect(csv).toHaveLength(r.slabs + 1);
  for (const [i, row] of r.rows.entries()) {
    const fields = csv[i + 1].split(",").map(Number);
    expect(fields[3]).toBe(row.width);
    expect(fields[11]).toBe(row.lower);
    expect(fields[12]).toBe(row.seed + 1);
    expect(fields[13]).toBe(row.depth);
  }
  const store = new Graph2DPointTableStore();
  const a = profileAction(r, "area", store),
    b = profileAction(r.initial, "area", store);
  if (a.type !== "create-point-series" || b.type !== "create-point-series")
    throw Error();
  expect(store.resolve(a.draft.table)).toHaveLength(r.slabs);
  expect(store.resolve(b.draft.table)).toHaveLength(16);
  expect(a.draft.label).not.toEqual(b.draft.label);
});
