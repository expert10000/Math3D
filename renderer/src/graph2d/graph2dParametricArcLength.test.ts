import { expect, it } from "vitest";
import { analyzeGraph2DParametricArcLength, applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument,
  computeGraphReport, graphReportAlgorithmWarning, graphReportPublicationHtml, graphReportResultCurrent, parseProjectGraphReport, structuralHash, type GraphReportSettings } from "@math3d/core";

const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
const interval = { min: 0, max: 2 * Math.PI };
const settings: GraphReportSettings = { ...interval, tolerance: 1e-6, maxEvaluations: 12000, fixedX: 0,
  secondObjectId: "", parameter: "", parameterMin: -1, parameterMax: 1, samples: 3 };
const scene = (xExpression = "cos(t)", yExpression = "sin(t)", min = 0, max = 2 * Math.PI, includeMin = true) =>
  createGraph2DDocument({ ...applyGraph2DAuthoring(createEmptyGraph2DDocument("parametric-length"), { type: "create-parametric", draft: {
    label: "Traversal", xExpression, yExpression, domain: { min, max, includeMin, includeMax: true }, style } }), stableKey: "parametric-length" });
const measure = (document = scene(), bounds = interval, maxEvaluations = 12000) =>
  analyzeGraph2DParametricArcLength({ document, objectId: document.source.objects[0]!.id, interval: bounds, tolerance: 1e-6, maxEvaluations });

it("measures one and 128 circle traversals to absolute tolerance, independent of viewport and plot policy", () => {
  for (const turns of [1, 128, -128]) {
    const doc = scene(`cos(${turns}*t)`, `sin(${turns}*t)`), expected = Math.abs(turns) * 2 * Math.PI;
    const base = measure(doc);
    expect(base.status).toBe("complete"); expect(Math.abs(base.value! - expected)).toBeLessThan(1e-6);
    expect(base.errorEstimate).not.toBeNull(); expect(base.evaluations).toBeLessThanOrEqual(12000);
    const zoomed = { ...doc, display: { ...doc.display, viewport: { ...doc.display.viewport, xMin: -1e6, xMax: 1e6, yMin: -1e6, yMax: 1e6 },
      sampling: { ...doc.display.sampling, maxSamples: 32, tolerancePx: 20 } } };
    const other = measure(zoomed);
    expect([other.value, other.errorEstimate, other.status, other.evaluations, other.resultId]).toEqual([base.value, base.errorEstimate, base.status, base.evaluations, base.resultId]);
  }
});
it("counts retracing, permits finite zero-speed points and measures a stationary curve as zero", () => {
  const bounds = { min: -1, max: 1 };
  for (const expression of ["t^2", "t^3"]) {
    const result = measure(scene(expression, "0", -1, 1), bounds);
    expect(result.status).toBe("complete"); expect(result.value).toBeCloseTo(2, 6);
  }
  expect(measure(scene("5", "-2")).value).toBe(0);
  for (const expression of ["sin(t)", "-sin(t)"]) {
    const r = measure(scene(expression, "0")); expect(r.status).toBe("complete"); expect(r.value).toBeCloseTo(4, 6);
  }
});
it("guards aliased sine retracing with nonuniform speed-magnitude validation inside the shared budget", () => {
  for (const cycles of [512, 1024, -1024]) {
    const doc = scene(`sin(${cycles}*t)`, "0"), r = measure(doc);
    expect(r.evaluations).toBeLessThanOrEqual(12000); expect(r.validation.disagreements).toBeGreaterThan(0);
    expect(r.publication.provenance.operation.algorithmVersion).toBe("2"); expect(r.publication.summary.validation).toEqual(r.validation);
    expect(r.publication.diagnostics.some(d => d.code === "nonuniform-disagreement")).toBe(true);
    if (r.status === "complete") expect(Math.abs(r.value! - Math.abs(cycles) * 4)).toBeLessThan(1e-6);
    else { expect(r.status).toBe("incomplete"); expect(r.value).toBeNull(); expect(r.errorEstimate).toBeNull(); expect(r.publication.status).toBe("heuristic"); }
    const limited = measure(doc, interval, 32); expect(limited.status).toBe("incomplete"); expect(limited.value).toBeNull(); expect(limited.errorEstimate).toBeNull();
    const zoomed = { ...doc, display: { ...doc.display, viewport: { ...doc.display.viewport, xMin: -1e6, xMax: 1e6 }, sampling: { ...doc.display.sampling, maxSamples: 32, tolerancePx: 20 } } };
    const other = measure(zoomed); expect([other.resultId, other.status, other.value, other.evaluations, other.validation]).toEqual([r.resultId, r.status, r.value, r.evaluations, r.validation]);
    const report = computeGraphReport(doc, doc.source.objects[0]!.id, "parametric-length", settings);
    expect(report.rows[0]![2]).toBe(r.value); expect(report.rows[0]![3]).toBe(r.errorEstimate);
  }
});
it("integrates nonconstant speed and respects clipped Report parameter bounds", () => {
  const doc = scene("t", "t^2", -2, 2), bounds = { min: -1, max: 1 };
  const exact = Math.sqrt(5) + Math.asinh(2) / 2;
  const result = measure(doc, bounds); expect(result.status).toBe("complete"); expect(Math.abs(result.value! - exact)).toBeLessThan(1e-6);
  const report = computeGraphReport(doc, doc.source.objects[0]!.id, "parametric-length", { ...settings, min: -3, max: 3 });
  expect(report.rows[0]!.slice(0, 2)).toEqual([-2, 2]);
});
it("withholds full length and error when budget is exhausted or a coordinate is undefined", () => {
  const limited = measure(scene(), interval, 32);
  expect(limited.status).toBe("incomplete"); expect(limited.evaluations).toBeLessThanOrEqual(32);
  expect(limited.value).toBeNull(); expect(limited.errorEstimate).toBeNull();
  expect(limited.publication.diagnostics.some(d => d.code === "evaluation-limit")).toBe(true);
  for (const doc of [scene("t", "1/(t-0.5)", 0, 1), scene("t/t", "0", -1, 1)]) {
    const r = measure(doc, { min: doc.source.objects[0]!.kind === "parametric" ? doc.source.objects[0]!.domain.min : 0, max: 1 });
    expect(r.status).toBe("incomplete"); expect(r.value).toBeNull(); expect(r.errorEstimate).toBeNull();
    expect(r.publication.diagnostics.some(d => d.code === "undefined-speed")).toBe(true);
  }
});
it("does not infer excluded endpoint limits or unsupported symbolic derivatives", () => {
  const excluded = measure(scene("t", "t^2", 0, 1, false), { min: 0, max: 1 });
  expect(excluded.status).toBe("incomplete"); expect(excluded.value).toBeNull();
  const unsupported = measure(scene("abs(t)", "0"));
  expect(unsupported.status).toBe("unsupported"); expect(unsupported.value).toBeNull(); expect(unsupported.evaluations).toBe(0);
  expect(unsupported.publication.diagnostics[0]?.code).toBe("unsupported-derivative");
});
it("publishes the same source, value, tolerance and method as Report without exposing a partial length as full", () => {
  const doc = scene("cos(128*t)", "sin(128*t)"), id = doc.source.objects[0]!.id;
  const r = computeGraphReport(doc, id, "parametric-length", settings), kernel = measure(doc);
  expect(r.id).toBe(kernel.resultId); expect(r.rows[0]![2]).toBe(kernel.value); expect(r.rows[0]![3]).toBe(kernel.errorEstimate);
  expect(r.publication?.publication.summary.value).toBe(kernel.value);
  expect(r.publication?.publication.provenance.source.structuralHash).toBe(doc.identity.structuralHash);
  expect(r.publication?.publication.provenance.numericContext?.tolerance?.absolute).toBe(1e-6);
  const snapshot = parseProjectGraphReport({ format: "math3d.graph-report.v1", id: "length", name: "Traversal length", createdAt: 1,
    source: doc.identity, settings, plan: { scope: "selected", objectIds: [id], operations: ["parametric-length"] }, results: [r], figure: null,
    units: { x: "unspecified", y: "unspecified" }, layout: { title: "Length", annotation: "", orientation: "portrait", resultIds: [r.id] } });
  const html = graphReportPublicationHtml(snapshot);
  expect(html).toContain("804.24772"); expect(html).toContain(r.method); expect(html).toContain("Estimated quadrature error");
  const limited = computeGraphReport(doc, id, "parametric-length", { ...settings, maxEvaluations: 32 });
  expect(limited.rows[0]![2]).toBeNull(); expect(limited.publication?.publication.summary.value).toBeNull();
});
it("rejects invalid tolerances, intervals and budgets", () => {
  const document = scene(), objectId = document.source.objects[0]!.id;
  for (const patch of [{ tolerance: 0 }, { tolerance: NaN }, { maxEvaluations: 12001 }, { maxEvaluations: 0 }, { interval: { min: 1, max: 1 } }])
    expect(() => analyzeGraph2DParametricArcLength({ document, objectId, interval, ...patch })).toThrow();
});
it("flags stored v1 traversal length for rerun without changing the original numerical record", () => {
  const doc = scene(), id = doc.source.objects[0]!.id, current = computeGraphReport(doc, id, "parametric-length", settings);
  expect(graphReportAlgorithmWarning(current)).toBeNull();
  const legacy = JSON.parse(JSON.stringify(current)), source = measure(doc).source;
  legacy.id = "graph2d.parametric-arc-length." + structuralHash({ source, objectId: id, interval, tolerance: settings.tolerance,
    maxEvaluations: settings.maxEvaluations, algorithmVersion: "1" }).slice(7);
  legacy.publication.publication.resultId = legacy.id;
  legacy.publication.publication.provenance.operation.algorithmVersion = "1";
  delete legacy.publication.publication.summary.validation;
  const before = JSON.stringify(legacy);
  expect(legacy.id).not.toBe(current.id); expect(graphReportResultCurrent(doc, legacy)).toBe(true);
  expect(graphReportAlgorithmWarning(legacy)).toContain("Traversal-length algorithm v1 requires rerun with v2");
  const saved = parseProjectGraphReport({ format: "math3d.graph-report.v1", id: "legacy-length", name: "Recorded v1 traversal", createdAt: 1,
    source: doc.identity, settings, plan: { scope: "selected", objectIds: [id], operations: ["parametric-length"] }, results: [legacy], figure: null,
    units: { x: "unspecified", y: "unspecified" }, layout: { title: "Recorded length", annotation: "", orientation: "portrait", resultIds: [legacy.id] } });
  const html = graphReportPublicationHtml(saved); expect(html).toContain("recorded — rerun required"); expect(html).toContain("Traversal-length algorithm v1 requires rerun with v2"); expect(html).toContain("6.2831853");
  expect(JSON.stringify(legacy)).toBe(before); expect(saved.results[0]!.rows).toEqual(legacy.rows);
});
