import { it, expect } from "vitest";
import { boundImplicitArea } from "./implicitArea";
import { integrateRegion, extrudeRegion, saveRegion, reopenRegion, type Extrusion } from "./regionStudy";
const region = (s: string, depth = 6) =>
  integrateRegion(boundImplicitArea(s, { xmin: -2, xmax: 2, ymin: -2, ymax: 2, depth }), "negative");
function watertight({ indices, positions }: Extrusion) {
  const edges = new Set<number>(),
    n = positions.length / 3;
  for (let k = 0; k < indices.length; k++) {
    const a = indices[k],
      b = indices[k - (k % 3) + ((k + 1) % 3)];
    edges.add(a * n + b);
  }
  expect(edges.size).toBe(indices.length);
  expect([...edges].every((e) => edges.has((e % n) * n + Math.floor(e / n)))).toBe(true);
}
it("GC-49 integrates translated ellipse area and centroid within certified bounds", () => {
  const r = region("4*(x-1)^2+y^2-1", 7);
  expect(r.measures.area).toBeCloseTo(Math.PI / 2, 2);
  expect(r.measures.centroid).toEqual([1, 0]);
  expect(r.reference?.area).toBeCloseTo(Math.PI / 2);
  expect(r.measures.area).toBeGreaterThanOrEqual(r.summary.negative.min);
  expect(r.measures.area).toBeLessThanOrEqual(r.summary.negative.max);
  expect(region("x^2+1").measures.centroid).toBeNull();
});
it("GC-50 includes within-cell inertia and the product moment", () => {
  const r = region("x+1");
  expect(r.measures).toMatchObject({ area: 4, centroid: [-1.5, 0], intX: -6, Ixy: 0 });
  expect(r.measures.Ixx).toBeCloseTo(16 / 3, 10);
  expect(r.measures.Iyy).toBeCloseTo(28 / 3, 10);
  expect(region("x*y").measures.Ixy).toBeCloseTo(-8, 10);
});
it("GC-51 adapts over confirmed rectangles and refines uncertain cells", () => {
  const r = region("x^2+y^2-1", 8);
  expect(r.measures.probes).toBeLessThan(2000);
  expect(r.measures.Ixx).toBeCloseTo(Math.PI / 4, 2);
  expect(r.measures.Iyy).toBeCloseTo(Math.PI / 4, 2);
  expect(integrateRegion(boundImplicitArea("1-x^2-y^2", r.summary.window), "positive").mask).toEqual(r.mask);
});
it("GC-52 separates clipped window edges and rejects corner-only contacts", () => {
  const r = region("x");
  expect(r.edges.filter((e) => e.clipped)).toHaveLength(128);
  expect(r.measures.length).toBe(12);
  expect(r.reference).toBeNull();
  expect(() => extrudeRegion(region("x*y"), 1)).toThrow(/corner/);
});
it("GC-53 closes annular walls with consistent winding and measures triangle volume", () => {
  const r = region("(4*x^2+4*y^2-1)*(x^2+y^2-1)");
  const mesh = extrudeRegion(r, 2.5);
  watertight(mesh);
  expect(mesh.report.volume).toBeCloseTo(2.5 * r.measures.area, 8);
  expect(mesh.report.volume).toBeCloseTo(2.5 * 0.75 * Math.PI, 1);
  for (const bad of [0, NaN, -1, 1001]) expect(() => extrudeRegion(r, bad)).toThrow();
});
it("GC-54 regenerates every vertex, face and probe on cold replay and rejects altered evidence", () => {
  const r = region("x^2+y^2-1"),
    mesh = extrudeRegion(r, 3),
    raw = saveRegion(r, mesh, 7);
  const restored = reopenRegion(raw);
  expect(restored.mesh).toEqual(mesh);
  expect(restored.edge).toBe(7);
  expect(restored.mesh.report.analyticVolume).toBeCloseTo(3 * Math.PI);
  for (const key of ["mask", "measures", "mesh", "format"])
    expect(() => reopenRegion(JSON.stringify({ ...JSON.parse(raw), [key]: 0 }))).toThrow();
});
