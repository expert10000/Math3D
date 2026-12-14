import { expect, it } from "vitest";
import { analyzeGraph2DParametricSignedArea, applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument,
  computeGraphReport, graphReportAlgorithmWarning, graphReportPublicationHtml, graphReportResultCurrent, parseProjectGraphReport, validateGraphReportSettings,
  MATH3D_PLATFORM_DISCOVERY, type GraphReportSettings } from "@math3d/core";

const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
const interval = { min: 0, max: 2 * Math.PI };
const settings: GraphReportSettings = { ...interval, tolerance: 1e-6, closureTolerance: 1e-8, maxEvaluations: 12000, fixedX: 0,
  secondObjectId: "", parameter: "", parameterMin: -1, parameterMax: 1, samples: 3 };
const scene = (xExpression = "3*cos(t)", yExpression = "2*sin(t)", includeMin = true) =>
  createGraph2DDocument({ ...applyGraph2DAuthoring(createEmptyGraph2DDocument("parametric-area"), { type: "create-parametric", draft: {
    label: "Loop", xExpression, yExpression, domain: { ...interval, includeMin, includeMax: true }, style } }), stableKey: "parametric-area" });
const measure = (document = scene(), bounds = interval, maxEvaluations = 12000) =>
  analyzeGraph2DParametricSignedArea({ document, objectId: document.source.objects[0]!.id, interval: bounds, tolerance: 1e-6, maxEvaluations });

it("measures oriented and repeated ellipse traversal independently of viewport and plot policy", () => {
  for (const [x, y, expected] of [["3*cos(t)", "2*sin(t)", 6 * Math.PI], ["3*cos(t)", "-2*sin(t)", -6 * Math.PI],
    ["3*cos(2*t)", "2*sin(2*t)", 12 * Math.PI], ["1000+3*cos(t)", "2000+2*sin(t)", 6 * Math.PI]] as const) {
    const doc = scene(x, y), base = measure(doc);
    expect(base.status).toBe("complete"); expect(Math.abs(base.value! - expected)).toBeLessThan(1e-6);
    expect(base.closureState).toBe("closed-within-tolerance"); expect(base.closureResidual!).toBeLessThanOrEqual(base.closureTolerance);
    expect(base.errorEstimate).not.toBeNull(); expect(base.evaluations).toBeLessThanOrEqual(12000);
    const zoomed = { ...doc, display: { ...doc.display, viewport: { ...doc.display.viewport, xMin: -1e6, xMax: 1e6, yMin: -1e6, yMax: 1e6 },
      sampling: { ...doc.display.sampling, maxSamples: 32, tolerancePx: 20 } } };
    const other = measure(zoomed);
    expect([other.value, other.errorEstimate, other.status, other.evaluations, other.resultId]).toEqual([base.value, base.errorEstimate, base.status, base.evaluations, base.resultId]);
  }
});
it("counts cancellation rather than union area and permits zero speed", () => {
  for (const [doc, expected] of [[scene("sin(t)", "sin(2*t)"), 0], [scene("5", "-2"), 0], [scene("3*cos(t)^3", "2*sin(t)^3"), 9 * Math.PI / 4]] as const) {
    const r = measure(doc); expect(r.status).toBe("complete");
    expect(Math.abs(r.value! - expected)).toBeLessThan(1e-6);
    expect(r.publication.warnings.join(" ")).toContain("not geometric union area");
  }
});
it("does not accept phase-locked repeated loops as complete near-zero area", () => {
  for (const turns of [1024, 2048]) {
    const doc = scene(`3*cos(${turns}*t)`, `2*sin(${turns}*t)`), r = measure(doc);
    expect(r.evaluations).toBeLessThanOrEqual(12000);
    expect(r.validation.checks).toBeGreaterThan(0); expect(r.validation.disagreements).toBeGreaterThan(0);
    expect(r.publication.provenance.operation.algorithmVersion).toBe("2");
    expect(r.publication.summary.validation).toEqual(r.validation);
    expect(r.publication.diagnostics.some(d => d.code === "nonuniform-disagreement")).toBe(true);
    if (r.status === "complete") expect(Math.abs(r.value! - turns * 6 * Math.PI)).toBeLessThan(1e-6);
    else { expect(r.status).toBe("incomplete"); expect(r.value).toBeNull(); expect(r.errorEstimate).toBeNull(); }
    const limited = measure(doc, interval, 32);
    expect(limited.status).toBe("incomplete"); expect(limited.value).toBeNull(); expect(limited.errorEstimate).toBeNull();
    const zoomed = { ...doc, display: { ...doc.display, viewport: { ...doc.display.viewport, xMin: -1e6, xMax: 1e6 } } };
    const other = measure(zoomed); expect([other.resultId, other.status, other.value, other.validation, other.evaluations]).toEqual([r.resultId, r.status, r.value, r.validation, r.evaluations]);
  }
});
it("withholds an open half ellipse instead of silently inserting a closing chord", () => {
  const r = measure(scene(), { min: 0, max: Math.PI });
  expect(r.status).toBe("unsupported"); expect(r.closureState).toBe("open"); expect(r.closureResidual).toBeCloseTo(6, 12);
  expect(r.value).toBeNull(); expect(r.errorEstimate).toBeNull(); expect(r.evaluations).toBe(2);
  expect(r.publication.diagnostics.some(d => d.code === "open-loop")).toBe(true);
});
it("keeps closure conditional and restores the endpoint term without adding a chord", () => {
  const document = scene("1+t", "2+t^2"), objectId = document.source.objects[0]!.id, max = 1e-4;
  const r = analyzeGraph2DParametricSignedArea({ document, objectId, interval: { min: 0, max }, closureTolerance: 1e-3, tolerance: 1e-12 });
  expect(r.status).toBe("complete");
  // Original source integral: 1/2 ∫(2t+t²−2)dt. A closing chord would give a different value.
  expect(r.value).toBeCloseTo(max * max / 2 + max ** 3 / 6 - max, 12);
  expect(r.boundaryCorrection).not.toBe(0);
  expect(r.publication.warnings.join(" ")).toContain("not exact closure certification");
});
it("withholds full area and error on budget exhaustion and undefined interior coordinates", () => {
  const limited = measure(scene(), interval, 32);
  expect(limited.status).toBe("incomplete"); expect(limited.evaluations).toBeLessThanOrEqual(32);
  expect(limited.value).toBeNull(); expect(limited.errorEstimate).toBeNull();
  expect(limited.publication.diagnostics.some(d => d.code === "evaluation-limit")).toBe(true);
  const undefinedSource = measure(scene("3*cos(t)", `2*sin(t)+(t-t)/(t-${Math.PI})`));
  expect(undefinedSource.closureState).toBe("closed-within-tolerance"); expect(undefinedSource.status).toBe("incomplete");
  expect(undefinedSource.value).toBeNull(); expect(undefinedSource.errorEstimate).toBeNull();
  expect(undefinedSource.publication.diagnostics.some(d => d.code === "undefined-source")).toBe(true);
});
it("does not clip requested bounds, infer excluded endpoints or invent unsupported derivatives", () => {
  for (const [doc, bounds] of [[scene(), { min: -1, max: interval.max }], [scene("3*cos(t)", "2*sin(t)", false), interval]] as const) {
    const r = measure(doc, bounds); expect(r.status).toBe("unsupported"); expect(r.value).toBeNull(); expect(r.evaluations).toBe(0);
    expect(r.publication.diagnostics.some(d => d.code === "excluded-interval")).toBe(true);
  }
  const r = measure(scene("abs(sin(t))", "cos(t)"));
  expect(r.status).toBe("unsupported"); expect(r.value).toBeNull();
  expect(r.publication.diagnostics.some(d => d.code === "unsupported-derivative")).toBe(true);
});
it("persists and exports the UI's value, closure settings and source; source edits become historical", () => {
  const doc = scene(), id = doc.source.objects[0]!.id, r = computeGraphReport(doc, id, "parametric-area", settings), kernel = measure(doc);
  expect(r.id).toBe(kernel.resultId); expect(r.rows[0]![2]).toBe(kernel.value); expect(r.rows[0]![3]).toBe(kernel.errorEstimate);
  expect(r.rows[0]!.slice(4, 7)).toEqual([kernel.closureResidual, kernel.closureTolerance, kernel.closureState]);
  expect(r.publication?.publication.summary.value).toBe(kernel.value);
  expect(r.publication?.publication.provenance.source.structuralHash).toBe(doc.identity.structuralHash);
  const snapshot = parseProjectGraphReport(JSON.parse(JSON.stringify({ format: "math3d.graph-report.v1", id: "area", name: "Signed loop area", createdAt: 1,
    source: doc.identity, settings, plan: { scope: "selected", objectIds: [id], operations: ["parametric-area"] }, results: [r], figure: null,
    units: { x: "unspecified", y: "unspecified" }, layout: { title: "Area", annotation: "", orientation: "portrait", resultIds: [r.id] } })));
  expect(snapshot.results[0]!.rows).toEqual(r.rows); expect(snapshot.settings.closureTolerance).toBe(1e-8);
  const html = graphReportPublicationHtml(snapshot);
  for (const text of ["18.849556", r.method, "Closure residual", "Closure tolerance", doc.identity.structuralHash, "not geometric union area"]) expect(html).toContain(text);
  expect(graphReportResultCurrent(doc, r)).toBe(true); expect(graphReportResultCurrent(scene("4*cos(t)"), r)).toBe(false);
  const limited = computeGraphReport(doc, id, "parametric-area", { ...settings, maxEvaluations: 32 });
  expect(limited.rows[0]![2]).toBeNull(); expect(limited.publication?.publication.summary.value).toBeNull();
  const outside = computeGraphReport(doc, id, "parametric-area", { ...settings, min: -1 });
  expect(outside.status).toBe("unsupported"); expect(outside.rows[0]![0]).toBe(-1);
  expect(MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", "commands").some(f => f.id === "graph2d.command.report.parametric-area")).toBe(true);
});
it("rejects invalid tolerances, intervals and budgets, while older report settings stay valid", () => {
  const document = scene(), objectId = document.source.objects[0]!.id;
  for (const patch of [{ tolerance: 0 }, { tolerance: NaN }, { closureTolerance: 0 }, { closureTolerance: Infinity },
    { maxEvaluations: 12001 }, { maxEvaluations: 0 }, { interval: { min: 1, max: 1 } }])
    expect(() => analyzeGraph2DParametricSignedArea({ document, objectId, interval, ...patch })).toThrow();
  for (const closureTolerance of [0, -1, NaN, Infinity]) expect(() => validateGraphReportSettings({ ...settings, closureTolerance })).toThrow();
  expect(() => validateGraphReportSettings({ ...settings, closureTolerance: undefined })).not.toThrow();
});
it("marks stored v1 area for rerun without rewriting its recorded values or source currency", () => {
  const doc = scene(), id = doc.source.objects[0]!.id, current = computeGraphReport(doc, id, "parametric-area", settings);
  expect(graphReportAlgorithmWarning(current)).toBeNull();
  const legacy = JSON.parse(JSON.stringify(current));
  legacy.publication.publication.provenance.operation.algorithmVersion = "1";
  delete legacy.publication.publication.summary.validation;
  const before = JSON.stringify(legacy);
  expect(graphReportAlgorithmWarning(legacy)).toContain("v1 requires rerun with v2");
  expect(graphReportResultCurrent(doc, legacy)).toBe(true);
  const snapshot = parseProjectGraphReport({ format: "math3d.graph-report.v1", id: "legacy", name: "Recorded v1 area", createdAt: 1,
    source: doc.identity, settings, plan: { scope: "selected", objectIds: [id], operations: ["parametric-area"] }, results: [legacy], figure: null,
    units: { x: "unspecified", y: "unspecified" }, layout: { title: "Recorded area", annotation: "", orientation: "portrait", resultIds: [legacy.id] } });
  const html = graphReportPublicationHtml(snapshot);
  expect(html).toContain("recorded — rerun required"); expect(html).toContain("v1 requires rerun with v2"); expect(html).toContain("18.849556");
  expect(JSON.stringify(legacy)).toBe(before); expect(snapshot.results[0]!.status).toBe("complete"); expect(snapshot.results[0]!.rows).toEqual(legacy.rows);
  expect(graphReportAlgorithmWarning({ ...current, operation: "integral" })).toBeNull();
  expect(graphReportAlgorithmWarning({ ...current, status: "unsupported", publication: null })).toBeNull();
});
