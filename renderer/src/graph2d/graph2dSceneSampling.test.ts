import { describe, expect, it } from "vitest";
import { createGraph2DDocument, parseGraph2DExpression, sampleGraph2DScene, sampleGraph2DCurveExtensions, sampleGraph2DPath,
  sampleGraph2DPiecewise, type Graph2DPiecewiseObject } from "@math3d/core";
const domain = { min: -1, max: 1, includeMin: true, includeMax: true };
const ast = parseGraph2DExpression("sin(10000*x)", ["x"]); if (!ast.ok) throw new Error("parse");
const expression = { source: "sin(10000*x)", variable: "x" as const, ast: ast.ast };
describe("bounded scene sampling", () => {
  it("buffers a Cartesian curve past both plot edges without changing viewport samples", () => {
    const parsed = parseGraph2DExpression("x", ["x"]); if (!parsed.ok) throw new Error("parse");
    const graph = createGraph2DDocument({ stableKey: "curve-buffer", source: { objects: [{
      id: "line", kind: "explicit-cartesian", label: "Line", domain,
      expression: { source: "x", variable: "x", ast: parsed.ast },
    }], variables: [], assumptions: [] } });
    const document = { ...graph, display: { ...graph.display,
      sampling: { maxSamples: 1024, maxDepth: 12, tolerancePx: .75 } } };
    const request = { document, viewport: { xMin: -.5, xMax: .5, yMin: -2, yMax: 2, aspect: "free" as const },
      width: 800, height: 600, interaction: false };
    const [normal] = sampleGraph2DScene(request);
    const [buffered] = sampleGraph2DScene({ ...request, bufferCurves: true });
    expect(buffered!.artifact).toEqual(normal!.artifact);
    const segments = buffered!.displaySegments!;
    expect(segments).toHaveLength(1);
    expect(segments[0]!.points.at(0)?.x).toBe(domain.min);
    expect(segments[0]!.points.at(-1)?.x).toBe(domain.max);
    expect(segments[0]!.points.filter(point => point.x >= -.5 && point.x <= .5))
      .toEqual(normal!.artifact.segments[0]!.points);
    expect(sampleGraph2DScene({ ...request, bufferCurves: true, deterministic: true })[0]!.displaySegments).toBeUndefined();
  });

  it("keeps an authored open piece boundary at the seam on a log axis", () => {
    const parsed = parseGraph2DExpression("x", ["x"]); if (!parsed.ok) throw new Error("parse");
    const line = { source: "x", variable: "x" as const, ast: parsed.ast };
    const document = createGraph2DDocument({ stableKey: "buffer-piecewise-log", source: { objects: [{
      id: "pieces", kind: "piecewise", label: "Pieces", pieces: [
        { expression: line, domain: { ...domain, min: 0.1, max: 1, includeMax: false } },
        { expression: line, domain: { ...domain, min: 1, max: 100 } },
      ],
    }], variables: [], assumptions: [] } });
    const [sampled] = sampleGraph2DScene({ document, viewport: { xMin: 1, xMax: 10, yMin: .1, yMax: 100,
      aspect: "free", xScale: "log10", yScale: "log10" }, width: 800, height: 600, interaction: false, bufferCurves: true });
    const segments = sampled!.displaySegments!;
    expect(segments).toHaveLength(2);
    expect(segments[0]!.openEnd).toBe(true);
    expect(segments[0]!.points.at(-1)?.x).toBe(1);
    expect(segments[1]!.points[0]?.x).toBe(1);
    expect(segments[1]!.points.at(-1)?.x).toBe(100);
  });

  it("samples only the requested edge strips and stops at authored bounds", () => {
    const parsed = parseGraph2DExpression("x", ["x"]); if (!parsed.ok) throw new Error("parse");
    const document = createGraph2DDocument({ stableKey: "curve-extensions", source: { objects: [{
      id: "line", kind: "explicit-cartesian", label: "Line", domain,
      expression: { source: "x", variable: "x", ast: parsed.ast },
    }], variables: [], assumptions: [] } });
    const extensions = sampleGraph2DCurveExtensions({ document, width: 800, height: 600,
      viewport: { xMin: -.75, xMax: .75, yMin: -2, yMax: 2, aspect: "free" },
      ranges: [{ objectId: "line", min: -2, max: -.5 }, { objectId: "line", min: .5, max: 2 }] });
    expect(extensions.map(({ segments }) => [segments[0]?.points[0]?.x, segments[0]?.points.at(-1)?.x]))
      .toEqual([[-1, -.5], [.5, 1]]);
  });

  it("enforces a whole-scene budget and marks skipped work unresolved", () => {
    const graph = createGraph2DDocument({ stableKey: "budget", source: { objects: Array.from({ length: 12 }, (_, index) => ({
      id: `f${index}`, kind: "explicit-cartesian" as const, label: `f${index}`, expression, domain })), variables: [], assumptions: [] } });
    const document = { ...graph, display: { ...graph.display, sampling: { ...graph.display.sampling, maxSamples: 64 } } };
    const series = sampleGraph2DScene({ document, viewport: graph.display.viewport, width: 600, height: 400, interaction: true });
    expect(series.reduce((total, item) => total + item.artifact.samplesEvaluated, 0)).toBeLessThanOrEqual(64);
    expect(series.some((item) => !item.artifact.converged)).toBe(true);
  });
  it("bounds all piecewise branches including endpoint evaluations", () => {
    const object: Graph2DPiecewiseObject = { id: "p", kind: "piecewise", label: "p", pieces: [
      { expression, domain: { ...domain, min: -1, max: 0, includeMax: false } },
      { expression, domain: { ...domain, min: 0, max: 1 } }] };
    const artifact = sampleGraph2DPiecewise({ object, viewport: { xMin: -1, xMax: 1, yMin: -1, yMax: 1, aspect: "free" },
      width: 600, height: 400, policy: { maxSamples: 32, maxDepth: 8, tolerancePx: 1 } });
    expect(artifact.samplesEvaluated).toBeLessThanOrEqual(32); expect(artifact.converged).toBe(false);
  });
  it("checks the shared deadline in parametric/polar path evaluation", () => {
    const artifact = sampleGraph2DPath({ domain, viewport: { xMin: -1, xMax: 1, yMin: -1, yMax: 1, aspect: "free" },
      width: 600, height: 400, policy: { maxSamples: 1024, maxDepth: 8, tolerancePx: 1 }, deadlineMs: Date.now() - 1,
      evaluate: (parameter) => ({ x: parameter, y: parameter, parameter }) });
    expect(artifact.samplesEvaluated).toBe(0); expect(artifact.converged).toBe(false);
    expect(artifact.diagnostics.some((item) => item.code === "deadline")).toBe(true);
  });
});
