import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import { ParametricGeometry } from "three/examples/jsm/geometries/ParametricGeometry.js";
import { compileGraph2DNumericPreview, compileRealNumericPreview, parseGraph2DExpression, evaluateGraph2DExpression,
  createGraph2DDocument, sampleGraph2DScene, sampleGraph2DExplicit, serializeGraph2DDocument,
  compileExpression, type Graph2DSceneSamplingRequest } from "@math3d/core";
import { compileSurfaceCoordinate, compileSurfacePreviewExpression } from "./surfaceExpressions";
import { maskInvalidSurfaceGeometry } from "./surfaceGeometryValidity";
import { buildSurfaceSampleSetFromViewer } from "./sampling/surfaceSampling";
import { graph2DSceneSamplingKey } from "../graph2d/graph2dSamplingKey";

const parse = (source: string, scope = ["x"]) => {
  const r = parseGraph2DExpression(source, scope); if (!r.ok) throw Error(r.diagnostics[0]?.message);
  return r.ast;
};
const seeded = () => {
  let state = 0x1234abcd;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 2 ** 32; };
};
const domain = { min: -2, max: 2, includeMin: true, includeMax: true };
const viewport = { xMin: -2, xMax: 2, yMin: -4, yMax: 4, aspect: "free" as const };
const policy = { maxSamples: 4096, maxDepth: 10, tolerancePx: .75 };
const sample = (source: string, enabled: boolean) => sampleGraph2DExplicit({
  ast: parse(source), domain, viewport, width: 400, height: 300, policy, nativeNumericPreview: enabled,
});
describe("MK-C01 native preview rollout", () => {
  it.each(["x^2+2*x-3", "sin(2*x)+cos(x)", "sqrt(x+3)", "log(x+3)", "ln(x+3)", "2^-x", "sinh(x)/cosh(x)"])
  ("matches seeded legacy Graph evaluations for %s", source => {
    const ast = parse(source), plan = compileGraph2DNumericPreview(ast, ["x"]);
    expect(plan).not.toBeNull();
    const random = seeded();
    for (let i = 0; i < 128; i++) {
      const x = 4 * random() - 2, legacy = evaluateGraph2DExpression(ast, { x }), native = plan!.evaluate({ x });
      if (!legacy.ok) throw Error(legacy.diagnostic.message);
      expect(native.status).toBe("value");
      expect(native.value as number).toBeCloseTo(legacy.value, 12);
    }
    expect(sample(source, true).segments).toEqual(sample(source, false).segments);
  });
  it("uses the distinct Graph log10 and Surface natural log semantics", () => {
    expect(compileGraph2DNumericPreview(parse("log(100)"), ["x"])?.evaluate()).toMatchObject({ status: "value", value: 2 });
    expect(compileRealNumericPreview("log(e)", ["u", "v"])?.evaluate()).toMatchObject({ status: "value", value: 1 });
  });
  it("uses compile-time legacy fallback for unsupported dialect functions without changing source", () => {
    expect(compileGraph2DNumericPreview(parse("sec(x)+tau"), ["x"])).toBeNull();
    expect(sample("sec(x)+tau", true)).toEqual(sample("sec(x)+tau", false));
    expect(compileRealNumericPreview("min(u,v)", ["u", "v"])).toBeNull();
    expect(compileSurfaceCoordinate("min(u,v)", () => 99, true)(2, 1)).toBe(1);
    expect(compileSurfaceCoordinate("bad(", () => 99, true)(2, 1)).toBeNaN();
  });
  it("preserves observed discontinuities rather than connecting across invalid samples", () => {
    for (const source of ["1/x", "sin(x)/x", "x/x", "x^0"]) {
      const result = sample(source, true);
      expect(result.diagnostics.some(d => d.code === "invalid-sample")).toBe(true);
      expect(result.segments.length).toBeGreaterThanOrEqual(2);
      expect(result.segments.every(s => s.points[0]!.x * s.points.at(-1)!.x >= 0)).toBe(true);
    }
    expect(sample("x^0", false).diagnostics.some(d => d.code === "invalid-sample")).toBe(false);
    expect(sample("sqrt(x)", true).segments.flatMap(s => s.points).every(p => p.x >= 0)).toBe(true);
    // Unsupported expressions are decided at compile time, never per invalid sample.
    expect(compileGraph2DNumericPreview(parse("x^0"), ["x"])?.evaluate({ x: 0 })).toMatchObject({ status: "invalid", code: "singularity" });
  });
  it("does not bridge a quarter-point hole observed at the subdivision depth limit", () => {
    // The radical keeps this hole outside the polynomial exclusion pass so the quarter probe observes it.
    const ast = parse("x^2+0/sqrt((x-0.0625)^2)");
    for (const nativeNumericPreview of [false, true]) {
      const result = sampleGraph2DExplicit({ ast, domain: { ...domain, min: 0, max: 4 },
        viewport: { ...viewport, xMin: 0, xMax: 4 }, width: 96, height: 300,
        policy: { maxSamples: 1024, maxDepth: 1, tolerancePx: .75 }, nativeNumericPreview });
      expect(result.diagnostics.some(d => d.code === "invalid-sample")).toBe(true);
      expect(result.segments.every(s => !(s.points[0]!.x < .0625 && s.points.at(-1)!.x > .0625))).toBe(true);
    }
  });
  it("propagates the flag through scene sampling while deterministic publication stays legacy", () => {
    const document = createGraph2DDocument({ stableKey: "mkc01-preview", source: { objects: [{
      id: "curve", kind: "explicit-cartesian", label: "Curve", domain,
      expression: { source: "x^0", variable: "x", ast: parse("x^0") },
    }], variables: [], assumptions: [] } });
    const bounded = { ...document, display: { ...document.display, sampling: policy } };
    const request: Graph2DSceneSamplingRequest = { document: bounded, viewport, width: 400, height: 300, interaction: false };
    const saved = serializeGraph2DDocument(bounded);
    expect(graph2DSceneSamplingKey(request)).not.toBe(graph2DSceneSamplingKey({ ...request, nativeNumericPreview: true }));
    const preview = sampleGraph2DScene({ ...request, nativeNumericPreview: true })[0]!.artifact;
    expect(preview.diagnostics.some(d => d.code === "invalid-sample")).toBe(true);
    const publication = sampleGraph2DScene({ ...request, deterministic: true, nativeNumericPreview: true });
    expect(publication).toEqual(sampleGraph2DScene({ ...request, deterministic: true }));
    expect(serializeGraph2DDocument(bounded)).toBe(saved);
  });
  it.each(["(2+cos(v))*cos(u)", "(2+cos(v))*sin(u)", "sin(v)", "u^2+2v", "log(u+3)+exp(v/2)"])
  ("matches seeded legacy Surface coordinate %s", expression => {
    const old = compileExpression(expression, ["u", "v"]).fn!;
    expect(compileRealNumericPreview(expression, ["u", "v"])).not.toBeNull();
    const native = compileSurfaceCoordinate(expression, () => NaN, true), random = seeded();
    for (let i = 0; i < 128; i++) {
      const u = 4 * random() - 2, v = 4 * random() - 2;
      expect(native(u, v)).toBeCloseTo(old({ u, v }), 12);
    }
  });
  it("selects the native height-surface preview while preserving its original grammar and diagnostics", () => {
    const old = compileSurfacePreviewExpression("sqrt(x)+2y", ["x", "y"], false);
    const native = compileSurfacePreviewExpression("sqrt(x)+2y", ["x", "y"], true);
    expect(old.previewEvaluator).toBe("legacy");
    expect(native.previewEvaluator).toBe("native-binary64");
    expect(native.fn!({ x: 4, y: 3 })).toEqual(old.fn!({ x: 4, y: 3 }));
    expect(native.fn!({ x: -1, y: 3 })).toBeNaN();
    expect(compileSurfacePreviewExpression("min(x,y)", ["x", "y"], true).previewEvaluator).toBe("legacy-fallback");
    expect(compileSurfacePreviewExpression("bad(", ["x", "y"], true).error)
      .toEqual(compileSurfacePreviewExpression("bad(", ["x", "y"], false).error);
  });
  it("does not render invalid Surface triangles or replace native invalid samples with fallback coordinates", () => {
    const z = compileSurfaceCoordinate("sqrt(u-0.5)", () => 99, true);
    expect(z(0, .2)).toBeNaN(); expect(z(1, .2)).toBeCloseTo(Math.sqrt(.5), 14);
    expect(compileSurfaceCoordinate("u^0", () => 99, true)(0, 0)).toBeNaN();
    const geometry = new ParametricGeometry((u, v, target: Vector3) => target.set(u, v, z(u, v)), 8, 8);
    try {
      maskInvalidSurfaceGeometry(geometry);
      const samples = buildSurfaceSampleSetFromViewer({ geometry, worldMatrix: new Matrix4(), maxSamples: 200, includeUV: true });
      expect(samples.samples.length).toBeGreaterThan(0);
      expect(samples.samples.every(s => s.position.x >= .5 && s.position.toArray().every(Number.isFinite))).toBe(true);
      const validity = geometry.getAttribute("surfaceValidity"), indices = geometry.getIndex()!;
      for (let i = 0; i < indices.count; i++) expect(validity.getX(indices.getX(i))).toBe(1);
    } finally { geometry.dispose(); }
  });
  it("provides a deterministic reusable-plan benchmark fixture", () => {
    const ast = parse("sin(x)*exp(-x^2/4)+cos(2*x)"), plan = compileGraph2DNumericPreview(ast, ["x"])!;
    const random = seeded(), xs = Array.from({ length: 4096 }, () => 10 * random() - 5);
    let nativeSum = 0, legacySum = 0, operations = 0;
    const startNative = performance.now();
    for (const x of xs) { const result = plan.evaluate({ x }); if (result.status !== "value") throw Error(result.message);
      nativeSum += result.value as number; operations += result.operations; }
    const nativeMs = performance.now() - startNative, startLegacy = performance.now();
    for (const x of xs) { const result = evaluateGraph2DExpression(ast, { x }); if (!result.ok) throw Error(result.diagnostic.message); legacySum += result.value; }
    const legacyMs = performance.now() - startLegacy;
    expect(nativeSum).toBeCloseTo(legacySum, 10); expect(operations).toBe(xs.length * plan.instructionCount);
    console.info("MK-C01 benchmark", { samples: xs.length, operations, nativeMs, legacyMs, checksum: nativeSum });
  });
});
