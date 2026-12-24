import { describe, expect, it } from "vitest";
import { exampleBox } from "@math3d/core";
import { meshReferenceFixture } from "../mesh/meshReportVerification";
import { runMeshStudy, sectionPath } from "./meshStudyModel";

function box() {
  const data = exampleBox();
  return { label: "2 × 3 × 4", positions: Float32Array.from(data.positions), indices: Uint32Array.from(data.indices) };
}

describe("Indexed mesh study", () => {
  it("counts original triangles and edges, bins each valid angle exactly once", () => {
    const r = runMeshStudy({ source: box(), stage: "quality" });
    if (r.stage !== "quality") throw Error();
    expect(r.summary).toMatchObject({ area: 52, vertices: 8, edges: 18, faces: 12, euler: 2, boundaryEdgeCount: 0 });
    expect(r.counts.reduce((a, b) => a + b)).toBe(12);
    expect(r.angles[r.worst]).toBeCloseTo(180 / Math.PI * Math.atan(.5));
    expect(r.integratedK).toBeCloseTo(4 * Math.PI, 5);
    expect(r.peak).toBe(-1); // Sharp corners fail smooth principal-curvature consistency.
  });
  it("checks torus curvature against Euler characteristic with finite interior face probes", () => {
    const r = runMeshStudy({ source: meshReferenceFixture("torus"), stage: "quality" });
    if (r.stage !== "quality") throw Error();
    expect(r.summary.euler).toBe(0);
    expect(r.integratedK).toBeCloseTo(0, 5);
    expect(r.H[r.peak]).toBeGreaterThan(1);
    expect(Math.min(...r.K)).toBeLessThan(0);
    expect(Math.max(...r.K)).toBeGreaterThan(0);
  });
  it("masks boundary curvature and excludes degenerate faces from statistics", () => {
    const source = { ...box(), indices: Uint32Array.of(0, 1, 2, 3, 3, 3) };
    const r = runMeshStudy({ source, stage: "quality" });
    if (r.stage !== "quality") throw Error();
    expect(r.summary).toMatchObject({ area: 3, degenerateFaceCount: 1, euler: null });
    expect(r.counts.reduce((a, b) => a + b)).toBe(1);
    expect(r.peak).toBe(-1);
    expect(r.integratedK).toBeNull();
    expect(r.H[0]).toBeNaN();
  });
  it.each([["z", 6, 10], ["y", 8, 12]] as const)("preserves %s plane coordinates and closes the recorded section once", (axis, area, length) => {
    const r = runMeshStudy({ source: box(), stage: "slice", axis, fraction: .25 });
    if (r.stage !== "slice") throw Error();
    const path = sectionPath(r, 0)!;
    expect(path).toMatchObject({ area, length, closed: true });
    expect(path.points[0]).toEqual(path.points.at(-1));
    expect(path.points).toHaveLength(r.paths[0].vertices.length + 1);
    expect(path.points.every(p => p[axis] === (axis === "y" ? .75 : 1) && p.z >= 0)).toBe(true);
  });
  it("preserves the source and face ancestry during conforming refinement", () => {
    const source = box();
    const r = runMeshStudy({ source, stage: "edit", operation: "refine", face: 1, ring: true });
    if (r.stage !== "edit") throw Error();
    expect(r.after.area).toBeCloseTo(r.before.area);
    expect(r.after.boundaryEdgeCount).toBe(0);
    expect(r.parents?.filter(p => p === 1)).toHaveLength(4);
    expect(source).toEqual(box());
  });
  it("repairs a reversed face with the existing shell solver and requalifies the copy", () => {
    const source = box();
    source.indices.set([0, 1, 2]);
    const r = runMeshStudy({ source, stage: "edit", operation: "winding", face: 0, ring: false });
    if (r.stage !== "edit") throw Error();
    expect(r.affected).toBe(1);
    expect(source.indices[1]).toBe(1);
    const checked = runMeshStudy({ source: r.output, stage: "solid", budget: 1000 });
    expect(checked).toMatchObject({ report: { volume: 24, status: "valid" } });
  });
  it("does not infer a closed solid from seams or incomplete pair tests", () => {
    const data = box();
    const source = { ...data, indices: null, positions: Float32Array.from(Array.from(data.indices).flatMap(i =>
      Array.from(data.positions.slice(3 * i, 3 * i + 3)))) };
    expect(runMeshStudy({ source, stage: "solid", budget: 1000 })).toMatchObject({ report: { status: "invalid", volume: null } });
    const r = runMeshStudy({ source, stage: "edit", operation: "seams", face: 0, ring: false });
    if (r.stage !== "edit") throw Error();
    expect(r.before.boundaryEdgeCount).toBe(36);
    expect(r.after.boundaryEdgeCount).toBe(0);
    expect(runMeshStudy({ source: r.output, stage: "solid", budget: 1 })).toMatchObject({ report: { status: "unresolved", volume: null } });
  });
});
