import { describe, expect, it } from "vitest";
import { buildComplexMapSweep, type ComplexMapSweepSpec } from "./complexMapSweep";
import { complexMapSourceKey, createComplexMapInspector, reprojectComplexMapPin } from "./complexMapInspection";
import { findComplexMapPreimages } from "./complexMapInverse";
import { analyzeComplexMapFeatures, buildComplexMapFeatureGeometry } from "./complexMapFeatures";
import { buildComplexMapPhaseColors, complexMapPhaseColor, DEFAULT_COMPLEX_MAP_PRESENTATION } from "./complexMapPresentation";
import { complexMapTriangleTouchesCut, getComplexMapBranches } from "./complexMapBranches";

const base: ComplexMapSweepSpec = {
  inputMode: "fz", fExpr: "z^2", reExpr: "u", imExpr: "v", uMin: -2, uMax: 2, vMin: -2, vMax: 2,
  nu: 24, nv: 24, sweepAxis: "u", outputMode: "sweep", wScale: 1, clampAbs: null,
  showIsolines: false, isolinesCountU: 7, isolinesCountV: 7,
  mapMode: "standard", sheetCount: 2, sheetMode: "all", sheetIndex: 0, branchCutAngle: 0,
};
describe("Complex map phase colors", () => {
  it("uses a cyclic phase wheel with a neutral zero", () => {
    const red = complexMapPhaseColor({ re: 1, im: 0 });
    expect(red.r).toBeGreaterThan(red.g * 3); expect(red.r).toBeGreaterThan(red.b * 3);
    const upper = complexMapPhaseColor({ re: -1, im: 1e-10 }), lower = complexMapPhaseColor({ re: -1, im: -1e-10 });
    expect(upper.r).toBeCloseTo(lower.r); expect(upper.g).toBeCloseTo(lower.g); expect(upper.b).toBeCloseTo(lower.b);
    const zero = complexMapPhaseColor({ re: 0, im: 0 }); expect(zero.r).toBe(zero.g); expect(zero.g).toBe(zero.b);
  });
  it("colors mathematical values independently of scale and clipping, with magnitude bands", () => {
    const mesh = buildComplexMapSweep(base).build!;
    const colors = buildComplexMapPhaseColors(base, mesh.uvs);
    expect(buildComplexMapPhaseColors({ ...base, wScale: -2, clampAbs: .01 }, mesh.uvs)).toEqual(colors);
    expect(buildComplexMapPhaseColors(base, mesh.uvs, true)).not.toEqual(colors);
    expect(colors.every(n => Number.isFinite(n) && n >= 0 && n <= 1)).toBe(true);
  });
  it("keeps colors aligned with all sheets and both height meshes", () => {
    const spec = { ...base, fExpr: "z", mapMode: "riemann" as const, outputMode: "both" as const, sheetCount: 3 };
    const mesh = buildComplexMapSweep(spec).build!;
    const colors = buildComplexMapPhaseColors(spec, mesh.uvs);
    const block = spec.nu * spec.nv * 3;
    expect(colors.length).toBe(mesh.positions.length);
    expect(colors.slice(0, 3)).not.toEqual(colors.slice(block, block + 3));
    expect(colors.slice(0, block * 3)).toEqual(colors.slice(block * 3));
  });
});

describe("persistent map pins", () => {
  it("retains source coordinates, inverse evidence, and updates all geometry points", () => {
    const pin = createComplexMapInspector(base).evaluate(.5, .25, 0, "w")!;
    pin.inverse = { target: pin.value, residual: 0, converged: true, iterations: 3 };
    const after = { ...base, wScale: 3, clampAbs: .3, outputMode: "both" as const, sweepAxis: "v" as const, nu: 80, nv: 60 };
    expect(complexMapSourceKey(after)).toBe(complexMapSourceKey(base));
    const next = reprojectComplexMapPin(pin, base, after)!;
    expect([next.u, next.v, next.sheet, next.value, next.inverse]).toEqual([pin.u, pin.v, pin.sheet, pin.value, pin.inverse]);
    expect(next.points).toHaveLength(2); expect(next.clipped).toBe(true);
  });
  it("invalidates function, domain, branch, and hidden-sheet pins", () => {
    const pin = createComplexMapInspector(base).evaluate(.5, .25)!;
    for (const change of [{ fExpr: "z+1" }, { uMax: 3 }, { mapMode: "riemann" as const }]) expect(reprojectComplexMapPin(pin, base, { ...base, ...change })).toBeNull();
    const root = { ...base, fExpr: "z", mapMode: "riemann" as const };
    const sheet = createComplexMapInspector(root).evaluate(1, 0, 1)!;
    expect(reprojectComplexMapPin(sheet, root, { ...root, sheetMode: "single" })).toBeNull();
  });
});

describe("refined numerical inverse search", () => {
  it("finds both preimages of z² and qualifies residuals", () => {
    const result = findComplexMapPreimages(base, { re: .7, im: .4 });
    expect(result.solutions).toHaveLength(2);
    expect(result.exhaustive).toBe(false);
    for (const point of result.solutions) {
      expect(point.inverse!.residual).toBeLessThanOrEqual(result.tolerance);
      expect(point.u * point.u - point.v * point.v).toBeCloseTo(.7, 7);
      expect(2 * point.u * point.v).toBeCloseTo(.4, 7);
    }
  });
  it("finds periodic alternatives inside the selected domain", () => {
    const result = findComplexMapPreimages({ ...base, fExpr: "exp(z)", vMin: -8, vMax: 8 }, { re: 1, im: 0 });
    expect(result.solutions).toHaveLength(3);
    expect(result.solutions.map(p => Math.round(p.v / (2 * Math.PI))).sort()).toEqual([-1, 0, 1]);
  });
  it("deduplicates a repeated root and scales tolerance for small-valued functions", () => {
    const repeated = findComplexMapPreimages(base, { re: 0, im: 0 });
    expect(repeated.solutions).toHaveLength(1);
    expect(Math.hypot(repeated.solutions[0].u, repeated.solutions[0].v)).toBeLessThan(1e-6);
    const scaled = findComplexMapPreimages({ ...base, fExpr: "0.000000000001*(z-10)" }, { re: 0, im: 0 });
    expect(scaled.solutions).toHaveLength(0);
    expect(scaled.tolerance).toBeLessThan(1e-18);
  });
  it.each([[1, 0, 0, 0], [1.0000000000003, -4e-13, .3, -.4]])(
    "resolves one source location for a small variation around target %s + %si",
    (re, im, u, v) => {
      const result = findComplexMapPreimages({ ...base, fExpr: "1+1e-12*z" }, { re, im });
      expect(result.solutions).toHaveLength(1);
      const [point] = result.solutions;
      expect(Math.hypot(point.u - u, point.v - v)).toBeLessThan(.005);
      expect(point.positionUncertainty).toBeGreaterThan(0);
      expect(point.positionUncertainty).toBeLessThan(.005);
      expect(point.inverse!.residual).toBeLessThanOrEqual(result.tolerance);
      expect(result.limited).toBe(false);
    },
  );
  it.each(["1+1e-13*z", "1+1e-16*z", "1"])("leaves %s unresolved even when a sampled residual is exactly zero", fExpr => {
    const result = findComplexMapPreimages({ ...base, fExpr }, { re: 1, im: 0 });
    expect(result.precisionLimited).toBe(true);
    expect(result.solutions).toHaveLength(0);
    expect(result.approximation?.inverse).toMatchObject({ residual: 0, converged: false });
  });
  it("normalizes the derivative of a tiny map without an output offset", () => {
    const result = findComplexMapPreimages({ ...base, fExpr: "1e-15*z" }, { re: 3e-16, im: -4e-16 });
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0].u).toBeCloseTo(.3, 10);
    expect(result.solutions[0].v).toBeCloseTo(-.4, 10);
  });
  it("searches visible sheets while respecting the selected principal branch", () => {
    const spec = { ...base, fExpr: "z", mapMode: "riemann" as const };
    expect(findComplexMapPreimages(spec, { re: -1, im: 0 }, { allVisibleSheets: false }).solutions).toHaveLength(0);
    const all = findComplexMapPreimages(spec, { re: -1, im: 0 });
    expect(all.solutions).toHaveLength(1); expect(all.solutions[0].sheet).toBe(1); expect(all.solutions[0].u).toBeCloseTo(1);
  });
  it("does not report nearest samples as converged for unreachable or singular targets", () => {
    const outside = findComplexMapPreimages({ ...base, fExpr: "z" }, { re: 100, im: 0 });
    expect(outside.solutions).toHaveLength(0); expect(outside.approximation?.inverse?.converged).toBe(false);
    const singular = findComplexMapPreimages({ ...base, inputMode: "reim", reExpr: "u", imExpr: "0" }, { re: 0, im: 1 });
    expect(singular.solutions).toHaveLength(0);
    const limited = findComplexMapPreimages(base, { re: .7, im: .4 }, { maximumEvaluations: 10 });
    expect(limited.limited).toBe(true); expect(limited.evaluations).toBe(10);
  });
  it("solves mathematical w even when the displayed values are clipped", () => {
    const result = findComplexMapPreimages({ ...base, wScale: .1, clampAbs: .01 }, { re: 1, im: 0 });
    expect(result.solutions).toHaveLength(2);
    expect(result.solutions.every(p => p.clipped && p.inverse!.converged)).toBe(true);
  });
});

describe("mathematical feature overlays and seams", () => {
  it("locates rational poles and excludes removable factors", () => {
    const poles = analyzeComplexMapFeatures({ ...base, fExpr: "1/(z^2+1)" }).points.filter(p => p.kind === "pole");
    expect(poles).toHaveLength(2); expect(poles.map(p => Math.round(p.z.im)).sort()).toEqual([-1, 1]);
    const removable = analyzeComplexMapFeatures({ ...base, fExpr: "(z-1)/(z^2-1)" }).points;
    expect(removable.filter(p => p.kind === "pole")).toHaveLength(1);
    expect(removable.find(p => p.kind === "pole")!.z.re).toBeCloseTo(-1);
  });
  it("retains repeated rational zeros rather than dropping small root denominators", () => {
    for (const [source, expected] of [["z^2", 0], ["(z-1)^2", 1]] as const) {
      const points = analyzeComplexMapFeatures({ ...base, fExpr: source }).points.filter(p => p.kind === "zero");
      expect(points).toHaveLength(1); expect(points[0].order).toBe(2); expect(points[0].z.re).toBeCloseTo(expected, 4);
    }
  });
  it("pulls shifted branch points and cuts back into the domain", () => {
    const features = analyzeComplexMapFeatures({ ...base, fExpr: "sqrt(z-1)" });
    expect(features.points.find(p => p.kind === "branch")!.z.re).toBeCloseTo(1);
    expect(features.cuts.length).toBeGreaterThan(0);
    expect(features.cuts.every(line => line.every(p => Math.abs(p.im) < 1e-5 && p.re < 1.1))).toBe(true);
  });
  it("estimates branch points for component maps and complex-shifted arguments", () => {
    const components = analyzeComplexMapFeatures({ ...base, inputMode: "reim", reExpr: "u", imExpr: "v", mapMode: "riemann" });
    expect(components.points.some(p => p.kind === "branch" && Math.hypot(p.z.re, p.z.im) < 1e-5)).toBe(true);
    const shifted = analyzeComplexMapFeatures({ ...base, fExpr: "sqrt(z-i)" });
    expect(shifted.points.some(p => p.kind === "branch" && Math.hypot(p.z.re, p.z.im - 1) < 1e-5)).toBe(true);
  });
  it("rotates Riemann cuts with the evaluator and detects branched poles", () => {
    const features = analyzeComplexMapFeatures({ ...base, fExpr: "z", mapMode: "riemann", branchCutAngle: Math.PI / 2 });
    expect(features.cuts.length).toBeGreaterThan(0);
    expect(features.cuts.every(line => line.every(p => Math.abs(p.re) < 1e-5 && p.im < .1))).toBe(true);
    const pole = analyzeComplexMapFeatures({ ...base, fExpr: "1/z", mapMode: "riemann" });
    expect(pole.points.some(p => p.kind === "branch")).toBe(true);
    expect(pole.points.some(p => p.kind === "pole")).toBe(false);
  });
  it("omits mesh triangles touching principal branch cuts", () => {
    for (const spec of [{ ...base, fExpr: "log(z)" }, { ...base, fExpr: "z-1", mapMode: "riemann" as const, branchCutAngle: .4 }]) {
      const mesh = buildComplexMapSweep(spec).build!;
      const branches = getComplexMapBranches(spec);
      for (let i = 0; i < mesh.indices.length; i += 3) for (const branch of branches) {
        const values = Array.from({ length: 3 }, (_, k) => { const vertex = mesh.indices[i + k]; return branch.evaluate(mesh.uvs[vertex * 2], mesh.uvs[vertex * 2 + 1]); });
        expect(complexMapTriangleTouchesCut(values, branch.angle)).toBe(false);
      }
    }
  });
  it("uses finite pole neighborhoods, supports visibility toggles, and qualifies unsupported analysis", () => {
    const spec = { ...base, fExpr: "1/z" }, features = analyzeComplexMapFeatures(spec);
    const geometry = buildComplexMapFeatureGeometry(spec, features, DEFAULT_COMPLEX_MAP_PRESENTATION);
    expect(geometry.polylineGroups.length).toBeGreaterThan(0);
    expect(geometry.polylineGroups.flatMap(g => g.lines.flat()).every(p => [p.x, p.y, p.z].every(Number.isFinite))).toBe(true);
    expect(geometry.pointSets).toHaveLength(0);
    expect(buildComplexMapFeatureGeometry(spec, features, { ...DEFAULT_COMPLEX_MAP_PRESENTATION, showPoles: false }).polylineGroups).toHaveLength(0);
    expect(analyzeComplexMapFeatures({ ...base, fExpr: "exp(z)" }).notes.join(" ")).toContain("General pole classification is unavailable");
  });
});
