import { it, expect } from "vitest";
import { boundImplicitArea } from "./implicitArea";
import { integrateRegion, extrudeRegion, reopenRegion, saveRegion } from "./regionStudy";
import { regionOps } from "./regionBoolean";
const bounds = (s: string) => boundImplicitArea(s, { xmin: -2, xmax: 2, ymin: -2, ymax: 2, depth: 6 });
const annulus = integrateRegion(bounds("x^2+y^2-1"), "negative", {
  source: "4*x^2+4*y^2-1",
  operation: "difference",
  sign: "negative",
});
it("GC-55 combines signs, encloses area and rejects altered operations", () => {
  regionOps.forEach((operation, i) => {
    const r = integrateRegion(bounds("x"), "negative", { source: "y", operation, sign: "positive" });
    const area = [12, 4, 4, 8][i];
    expect(r.measures.area).toBe(area);
    expect(r.areaBounds.min).toBeLessThanOrEqual(area);
    expect(r.areaBounds.max).toBeGreaterThanOrEqual(area);
    expect(r.reference).toBeNull();
  });
  const raw = saveRegion(annulus, extrudeRegion(annulus, 2), 1);
  expect(reopenRegion(raw).region.mask).toEqual(annulus.mask);
  expect(() => reopenRegion(raw.replace("difference", "union"))).toThrow();
});
import { labelCells } from "./regionTopology";
it("GC-56 excludes exterior and refuses ambiguous holes", () => {
  expect(labelCells(annulus)).toMatchObject({ holes: 1, chi: 0 });
  expect(labelCells(integrateRegion(bounds("x*y"), "positive")).holes).toBeNull();
  expect(labelCells(integrateRegion(bounds("x"), "positive")).holes).toBe(0);
});
import { componentEdges } from "./regionTopology";
it("GC-57 associates exposed walls with each connected component", () => {
  const r = integrateRegion(bounds("x^2-1"), "positive");
  const { parts, labels } = labelCells(r);
  expect(parts.map((p) => p.centroid)).toEqual([
    [-1.5, 0],
    [1.5, 0],
  ]);
  expect(new Set(componentEdges(r, labels))).toEqual(new Set([1, 2]));
});
import { traceLoops } from "./regionTopology";
it("GC-58 traverses every edge once with opposite hole orientation", () => {
  const loops = traceLoops(annulus);
  expect(loops).toHaveLength(2);
  expect(loops[0].signedArea * loops[1].signedArea).toBeLessThan(0);
  expect(loops.reduce((s, l) => s + l.signedArea, 0)).toBeCloseTo(annulus.measures.area);
  expect(new Set(loops.flatMap((l) => l.path)).size).toBe(annulus.edges.length);
  expect(loops.reduce((s, l) => s + l.length, 0)).toBeCloseTo(annulus.measures.length);
});
