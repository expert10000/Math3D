import { describe, expect, it } from "vitest";
import { buildComplexMapSweep, type ComplexMapSweepSpec } from "./complexMapSweep";
import { complexMapBounds, complexMapSheetAtFace, createComplexMapInspector } from "./complexMapInspection";

const base: ComplexMapSweepSpec = {
  inputMode: "fz", fExpr: "z^2", reExpr: "u", imExpr: "v", uMin: -2, uMax: 2, vMin: -2, vMax: 2,
  nu: 9, nv: 7, sweepAxis: "u", outputMode: "sweep", wScale: 1, clampAbs: null,
  showIsolines: false, isolinesCountU: 7, isolinesCountV: 7,
  mapMode: "standard", sheetCount: 2, sheetMode: "all", sheetIndex: 0, branchCutAngle: 0,
};

describe("Complex map linked inspection", () => {
  it("keeps mathematical values distinct from scaled and clipped display values", () => {
    const point = createComplexMapInspector({ ...base, wScale: 2, clampAbs: 1 }).evaluate(1, 1)!;
    expect(point.value.re).toBeCloseTo(0); expect(point.value.im).toBeCloseTo(2);
    expect(point.displayed.im).toBeCloseTo(1); expect(point.clipped).toBe(true);
    expect(point.points[0].x).toBe(1); expect(point.points[0].y).toBeCloseTo(0); expect(point.points[0].z).toBeCloseTo(1);
  });

  for (const outputMode of ["sweep", "re", "im", "both"] as const) for (const sweepAxis of ["u", "v"] as const) {
    it(`locates the correct sheet and embedding for ${outputMode}/${sweepAxis}`, () => {
      const spec = { ...base, fExpr: "z", mapMode: "riemann" as const, sheetCount: 3, outputMode, sweepAxis, wScale: 0.7, clampAbs: 1.5, branchCutAngle: 0.3 };
      const mesh = buildComplexMapSweep(spec).build!;
      const inspector = createComplexMapInspector(spec);
      const seen = new Set<number>();
      for (let face = 0; face < mesh.indices.length / 3; face += 7) {
        const vertex = mesh.indices[face * 3];
        const u = mesh.uvs[vertex * 2], v = mesh.uvs[vertex * 2 + 1];
        const sheet = complexMapSheetAtFace(spec, mesh.indices, face); seen.add(sheet);
        const point = inspector.evaluate(u, v, sheet)!;
        const component = outputMode === "both" && vertex >= spec.nu * spec.nv * spec.sheetCount ? 1 : 0;
        const expected = point.points[component];
        expect(mesh.positions[vertex * 3]).toBeCloseTo(expected.x, 5);
        expect(mesh.positions[vertex * 3 + 1]).toBeCloseTo(expected.y, 5);
        expect(mesh.positions[vertex * 3 + 2]).toBeCloseTo(expected.z, 5);
      }
      expect([...seen].sort()).toEqual([0, 1, 2]);
    });
  }

  it("respects a single nonprincipal sheet", () => {
    const spec = { ...base, fExpr: "z", mapMode: "riemann" as const, sheetMode: "single" as const, sheetIndex: 1 };
    const mesh = buildComplexMapSweep(spec).build!;
    expect(complexMapSheetAtFace(spec, mesh.indices, 0)).toBe(1);
    expect(createComplexMapInspector(spec).evaluate(1, 0)!.value.re).toBeCloseTo(-1);
  });

  it("rejects poles, invalid expressions, and points outside the sampled domain", () => {
    const inspector = createComplexMapInspector({ ...base, fExpr: "1/z" });
    expect(inspector.evaluate(0, 0)).toBeNull();
    expect(inspector.evaluate(3, 0)).toBeNull();
    expect(inspector.evaluate(NaN, 0)).toBeNull();
    expect(createComplexMapInspector({ ...base, fExpr: "sin(" }).evaluate(1, 0)).toBeNull();
  });

  it("frames referenced vertices, ignoring unused pole samples and nonfinite coordinates", () => {
    const bounds = complexMapBounds({ positions: [0, 0, 0, 10, 20, 30, 12, 24, 36, NaN, 1, 1], indices: [1, 2, 3] })!;
    expect(bounds.center).toEqual({ x: 11, y: 22, z: 33 });
    expect(bounds.radius).toBeCloseTo(Math.sqrt(56) / 2);
    expect(complexMapBounds({ positions: [0, 0, 0], indices: [] })).toBeNull();
  });
});
