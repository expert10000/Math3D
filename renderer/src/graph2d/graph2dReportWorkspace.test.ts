import { describe, expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, createGraph2DWorkspaceProject,
  computeGraphReport, graphReportResultCurrent, parseProjectGraphReport, graphReportPublicationHtml,
  createMath3DProject, parseMath3DProject, serializeMath3DProject, upsertMath3DProjectGraphReport,
  replaceMath3DProjectWorkspace, renameMath3DProject, removeMath3DProjectGraphReport,
  getGraph2DPresetCatalog, instantiateGraph2DPreset, type GraphReportSettings, type ProjectGraphReport } from "@math3d/core";

const settings: GraphReportSettings = { min: -1, max: 1, tolerance: 1e-6, maxEvaluations: 12000,
  secondObjectId: "", parameter: "a", parameterMin: -1, parameterMax: 1, samples: 9, fixedX: .5 };
const scene = () => instantiateGraph2DPreset(getGraph2DPresetCatalog().get("parabola-tangent")!, "report-work").document;
const areaScene = (secondExpression = "x^2", secondMin = -2, includeMin = true) => {
  const first = createEmptyGraph2DDocument("area-between-test");
  const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
  const add = (document: typeof first, label: string, expression: string, min: number, includeMin: boolean) =>
    createGraph2DDocument({ ...applyGraph2DAuthoring(document, { type: "create", draft: {
      label, expression, domain: { min, max: 2, includeMin, includeMax: true }, style } }), stableKey: label });
  return add(add(first, "Line", "x", -2, true), "Comparison function", secondExpression, secondMin, includeMin);
};
const snapshot = (): ProjectGraphReport => {
  const document = scene(), result = computeGraphReport(document, document.source.objects[0]!.id, "integral", settings);
  return { format: "math3d.graph-report.v1", id: "report_one", name: "Integral study", createdAt: 1,
    source: document.identity, settings, plan: { scope: "selected", objectIds: [document.source.objects[0]!.id], operations: ["integral"] }, results: [result], figure: null, units: { x: "m", y: "N" },
    layout: { title: "Integral study", annotation: "Approximate result", orientation: "portrait", resultIds: [result.id] } };
};
describe("Graph Report workspace", () => {
  it("retains three-function envelope evidence independently of display scales", () => {
    const base = areaScene("-x");
    const make = (expression: string) => {
      const authored = applyGraph2DAuthoring(base, { type: "create", draft: { label: "Third function", expression,
        domain: { min: -2, max: 2, includeMin: true, includeMax: true },
        style: { color: "#004466", visible: true, lineWidth: 2, lineStyle: "solid" },
      } });
      const document = createGraph2DDocument({ ...authored, stableKey: "envelope" });
      return { ...document, display: { ...document.display,
        axes: { ...document.display.axes, axisLabels: { x: "x", y: "y", xUnit: "m", yUnit: "N" } },
        viewport: { ...document.display.viewport, xMin: .1, xMax: 10, xScale: "log10" as const },
      } };
    };
    const document = make("0.5");
    const [first, second, third] = document.source.objects;
    const options = { ...settings, secondObjectId: second.id, thirdObjectId: third.id };
    const area = computeGraphReport(document, first.id, "area-between", options);
    expect(area.status).toBe("complete");
    expect(area.rows[0][0]).toBeCloseTo(2.25, 6);
    expect(area.publication?.publication.provenance.operation.parameters).toMatchObject({
      thirdObjectId: third.id, coordinateFrame: "authored Cartesian x and y", xUnit: "m", yUnit: "N",
    });
    const inspector = inspectGraph2DFunctionRange(document, { mode: "region", objectId: first.id,
      secondObjectId: second.id, thirdObjectId: third.id, interval: { min: -1, max: 1 } });
    if (inspector.mode !== "region" || !inspector.pair) throw Error();
    expect(inspector.pair.value).toBe(area.rows[0][0]);
    expect(inspector.pair.comparison.unresolved).toEqual([]);
    const compared = inspector.pair.comparison;
    if (!("envelopeChanges" in compared)) throw Error("Missing envelope observations");
    for (const x of [-.5, 0, .5]) expect(compared.envelopeChanges?.some(b => b.min <= x && x <= b.max)).toBe(true);
    const report = { ...snapshot(), source: document.identity, settings: options,
      plan: { scope: "selected" as const, objectIds: [first.id], operations: ["area-between" as const] },
      results: [area], layout: { ...snapshot().layout, resultIds: [area.id] } };
    expect(parseProjectGraphReport(JSON.parse(JSON.stringify(report))).results[0].rows).toEqual(area.rows);
    const pole = computeGraphReport(make("1/(x-0.123)"), first.id, "area-between", options);
    expect(pole).toMatchObject({ status: "incomplete", rows: [[null, null, -1, 1, expect.any(Number)]] });
    const exhausted = computeGraphReport(document, first.id, "area-between", { ...options, maxEvaluations: 32 });
    expect(exhausted.rows[0][0]).toBeNull();
    expect(exhausted.rows[0][4]).toBeLessThanOrEqual(32);
  });

  it("measures absolute area between functions independently of source order and viewport", () => {
    const document = areaScene(), [first, second] = document.source.objects;
    const run = (doc: typeof document, objectId: string, secondObjectId: string) =>
      computeGraphReport(doc, objectId, "area-between", { ...settings, secondObjectId });
    const area = run(document, first!.id, second!.id);
    expect(area.status).toBe("complete");
    const [value, error, min, max, evaluations] = area.rows[0]!;
    expect(value).toBeCloseTo(1, 6);
    expect(error).toBeGreaterThanOrEqual(0);
    expect(error).toBeLessThanOrEqual(settings.tolerance);
    expect([min, max]).toEqual([-1, 1]);
    expect(evaluations).toBeLessThanOrEqual(settings.maxEvaluations);
    expect(area.publication?.publication.summary).toMatchObject({ comparison: { sides: {
      firstAbove: expect.closeTo(1 / 6, 6), secondAbove: expect.closeTo(5 / 6, 6),
    } } });
    const reversed = run(document, second!.id, first!.id);
    expect(reversed.rows).toEqual(area.rows);
    expect(reversed.publication?.publication.summary).toMatchObject({ comparison: { sides: {
      firstAbove: expect.closeTo(5 / 6, 6), secondAbove: expect.closeTo(1 / 6, 6),
    } } });
    const zoomed = { ...document, display: { ...document.display, viewport: { ...document.display.viewport, xMin: 5, xMax: 7 } } };
    expect(run(zoomed, first!.id, second!.id).rows).toEqual(area.rows);
    expect(computeGraphReport(document, first!.id, "area-between", { ...settings, secondObjectId: first!.id }).status).toBe("unsupported");
  });

  it("withholds the area and error at a pole, excluded endpoint, or exhausted shared budget", () => {
    for (const [document, maxEvaluations, diagnostic] of [
      [areaScene("1/(x-0.123)"), 12000, "domain-boundary"],
      [areaScene("x^2", 0, false), 12000, "excluded-endpoint"],
      [areaScene(), 32, "evaluation-limit"],
    ] as const) {
      const [first, second] = document.source.objects;
      const area = computeGraphReport(document, first!.id, "area-between", { ...settings, secondObjectId: second!.id, maxEvaluations });
      expect(area.status).toBe("incomplete");
      expect(area.rows[0]!.slice(0, 2)).toEqual([null, null]);
      expect(area.rows[0]![4]).toBeLessThanOrEqual(maxEvaluations);
      expect(area.publication?.publication.diagnostics[0]?.code).toBe(diagnostic);
      expect(area.publication?.publication.summary).toMatchObject({ comparison: { sides: null } });
    }
  });

  it.each([
    ["0", -1, "crossing", 0], ["x+x^2", -1, "contact", 0],
    ["0", 0, "endpoint", 0], ["x", -1, "coincident samples", null],
  ] as const)("reports %s on [%s, 1] as %s in authored units", (formula, min, kind, x) => {
    const source = areaScene(formula);
    const document = { ...source, display: { ...source.display,
      axes: { ...source.display.axes, axisLabels: { x: "x", y: "y", xUnit: "m", yUnit: "N" } },
      viewport: { ...source.display.viewport, xMin: .1, xMax: 10, yMin: .1, yMax: 10, xScale: "log10" as const, yScale: "log10" as const },
    } };
    const [first, second] = document.source.objects;
    const result = computeGraphReport(document, first.id, "area-between", { ...settings, min, secondObjectId: second.id });
    expect(result.status).toBe("complete");
    expect(result.publication?.publication.summary).toMatchObject({ comparison: {
      xUnit: "m", yUnit: "N", branches: { observations: [{ kind, x }], truncated: false },
      splits: kind === "crossing" ? [0] : [],
    } });
    expect(result.targets[0]?.interval).toEqual({ min, max: 1 });
    expect(computeGraphReport(document, first.id, "area-between", { ...result.settings, thirdObjectId: undefined })).toMatchObject({
      id: result.id, status: result.status, rows: result.rows,
    });
  });

  it("checks the shifted grid before publishing an area for oscillations hidden on the uniform grid", () => {
    const document = areaScene("x+sin(512*pi*x)"), [first, second] = document.source.objects;
    const area = computeGraphReport(document, first!.id, "area-between", { ...settings, secondObjectId: second!.id });
    if (area.status === "complete") expect(area.rows[0]![0]).toBeCloseTo(4 / Math.PI, 6);
    else {
      expect(area.status).toBe("incomplete");
      expect(area.rows[0]!.slice(0, 2)).toEqual([null, null]);
    }
  });

  it("preserves both function IDs, requested and effective x bounds, and area on Project reopen", () => {
    const document = areaScene("x^2", 0), [first, second] = document.source.objects;
    const configured = { ...settings, secondObjectId: second!.id };
    const result = computeGraphReport(document, first!.id, "area-between", configured);
    expect(result.status).toBe("complete");
    expect(result.rows[0]![0]).toBeCloseTo(1 / 6, 6);
    expect(result.rows[0]!.slice(2, 4)).toEqual([0, 1]);
    const base = snapshot();
    const report: ProjectGraphReport = { ...base, source: document.identity, settings: configured,
      plan: { scope: "selected", objectIds: [first!.id], operations: ["area-between"] }, results: [result],
      layout: { ...base.layout, resultIds: [result.id] } };
    const project = upsertMath3DProjectGraphReport(createMath3DProject(createGraph2DWorkspaceProject(document), {
      stableKey: "paired-area-project", title: "Area Project",
    }), report);
    const reopened = parseMath3DProject(serializeMath3DProject(project)).graphReports![0]!;
    const evidence = reopened.results[0]!;
    expect(evidence.rows).toEqual(result.rows);
    expect(evidence.publication?.publication.provenance.operation.parameters).toMatchObject({
      objectId: first!.id, secondObjectId: second!.id, requested: { min: -1, max: 1 }, interval: { min: 0, max: 1 },
    });
    expect(evidence.publication?.publication.summary).toMatchObject({ comparison: { sides: {
      firstAbove: expect.closeTo(1 / 6, 6), secondAbove: 0,
    } } });
    expect(graphReportPublicationHtml(reopened)).toContain("Effective x min");
  });

  it("reuses bounded analysis kernels and produces source linked plot targets", () => {
    const document = scene(), objectId = document.source.objects[0]!.id;
    const integral = computeGraphReport(document, objectId, "integral", settings);
    expect(integral.status).toBe("complete"); expect(integral.rows[0]![0]).toBeCloseTo(2 / 3, 5);
    expect(integral.targets[0]?.interval).toEqual({ min: -1, max: 1 });
    const critical = computeGraphReport(document, objectId, "critical", settings);
    expect(critical.targets.some(t => t.point && Math.abs(t.point.x) < 1e-5)).toBe(true);
    expect(graphReportResultCurrent(document, integral)).toBe(true);
    expect(graphReportResultCurrent({ ...document, identity: { ...document.identity, revision: 99 } }, integral)).toBe(false);
    expect(computeGraphReport(document, objectId, "arc-length", settings).rows[0]![0]).toBeCloseTo(2.9578857, 4);
    expect(() => computeGraphReport(document, objectId, "integral", { ...settings, maxEvaluations: 999999 })).toThrow();
  });
  it("shows unsupported states and creates bounded difference/sweep curves with gaps", () => {
    const empty = createEmptyGraph2DDocument("compare-work");
    const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
    const create = (d: typeof empty, label: string, expression: string) => createGraph2DDocument({ ...applyGraph2DAuthoring(d,
      { type: "create", draft: { label, expression, domain: { min: -2, max: 2, includeMin: true, includeMax: true }, style } }), stableKey: label });
    const first = create(empty, "First", "x"), document = create(first, "Second", "-x");
    const compared = computeGraphReport(document, document.source.objects[0]!.id, "comparison", { ...settings, secondObjectId: document.source.objects[1]!.id });
    expect(compared.targets[0]?.point?.x).toBeCloseTo(0, 5);
    expect(compared.segments.flatMap(s => s.points).at(-1)?.y).toBeCloseTo(2, 4);
    const polar = createGraph2DDocument({ ...applyGraph2DAuthoring(empty, { type: "create-polar", draft: {
      label: "Ring", rExpression: "1", domain: { min: 0, max: 6.28, includeMin: true, includeMax: true }, style } }), stableKey: "ring" });
    expect(computeGraphReport(polar, polar.source.objects[0]!.id, "critical", settings).status).toBe("unsupported");
    const parameterized = createGraph2DDocument({ ...applyGraph2DAuthoring(first, { type: "parameter-create",
      draft: { name: "a", value: 0, min: -1, max: 1, step: .1, unit: "s" } }), stableKey: "sweep" });
    const configured = createGraph2DDocument({ ...applyGraph2DAuthoring(parameterized, { type: "edit", objectId: parameterized.source.objects[0]!.id,
      draft: { label: "Measured", expression: "a*x", domain: { min: -2, max: 2, includeMin: true, includeMax: true }, style } }), stableKey: "sweep" });
    const swept = computeGraphReport(configured, configured.source.objects[0]!.id, "sweep", settings);
    expect(swept.rows).toHaveLength(9); expect(swept.rows[0]![1]).toBe(-.5); expect(swept.rows.at(-1)![1]).toBe(.5);
    const derived = createGraph2DDocument({ ...applyGraph2DAuthoring(configured, { type: "parameter-expression-create", name: "b", expression: "2*a" }), stableKey: "derived" });
    const derivedFunction = create(derived, "Derived", "b*x");
    expect(computeGraphReport(derivedFunction, derivedFunction.source.objects.at(-1)!.id, "sweep", settings).rows[0]![1]).toBe(-1);
    const gap = create(document, "Pole", "1/x");
    const difference = computeGraphReport(gap, gap.source.objects.at(-1)!.id, "comparison", { ...settings, secondObjectId: gap.source.objects[0]!.id });
    expect(difference.segments.every(s => !(s.points[0]!.x < 0 && s.points.at(-1)!.x > 0))).toBe(true);
  });
  it("persists named reports in Project hashes and preserves them through workspace and title updates", () => {
    const report = snapshot(), document = scene();
    const project = createMath3DProject(createGraph2DWorkspaceProject(document), { stableKey: "report-project", title: "Report Project" });
    const saved = upsertMath3DProjectGraphReport(project, report);
    expect(saved.identity.structuralHash).not.toBe(project.identity.structuralHash);
    expect(parseMath3DProject(serializeMath3DProject(saved)).graphReports).toEqual([report]);
    expect(replaceMath3DProjectWorkspace(saved, saved.workspace).graphReports).toEqual([report]);
    expect(parseMath3DProject(serializeMath3DProject(renameMath3DProject(saved, "Renamed"))).graphReports).toEqual([report]);
    expect(removeMath3DProjectGraphReport(saved, report.id).graphReports).toBeUndefined();
    expect(() => parseMath3DProject(JSON.stringify({ ...saved, graphReports: [{ ...report, name: "tampered" }] }))).toThrow();
  });
  it("validates saved evidence, refuses executable figures and escapes publication annotations", () => {
    const report = snapshot(); expect(parseProjectGraphReport(report)).toEqual(report);
    for (const bad of [{ ...report, figure: "data:image/svg+xml,<script/>" }, { ...report, results: [{ ...report.results[0]!, rows: [[Infinity]] }] },
      { ...report, settings: { ...settings, samples: 999 } }, { ...report, layout: { ...report.layout, resultIds: ["missing"] } }])
      expect(() => parseProjectGraphReport(bad)).toThrow();
    const html = graphReportPublicationHtml({ ...report, layout: { ...report.layout, annotation: "<script>alert(1)</script>" } });
    expect(html).toContain("&lt;script&gt;"); expect(html).not.toContain("<script>");
    expect(html).toContain(report.source.structuralHash); expect(html).toContain("not mathematical certification");
  });
});

import {inspectGraph2DFunctionRange} from "@math3d/core";
it("GC-14 retains ordered signed differences, common bounds and sampled splits",()=>{
  const doc=areaScene("-x"),[a,b]=doc.source.objects.map(o=>o.id);
  const run=(objectId:string,secondObjectId:string,min:number)=>{
    const r=inspectGraph2DFunctionRange(doc,{mode:"region",objectId,secondObjectId,interval:{min,max:1}});
    if(r.mode!=="region"||!r.pair)throw Error("missing comparison");
    return r.pair;
  };
  expect(run(a,b,-1)).toMatchObject({value:2,comparison:{signed:0,splits:[0]}});
  expect(run(a,b,0)).toMatchObject({value:1,comparison:{signed:1}});
  expect(run(b,a,0)).toMatchObject({value:1,comparison:{signed:-1}});
});
