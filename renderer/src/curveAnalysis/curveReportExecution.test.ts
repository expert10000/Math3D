import { describe, expect, it } from "vitest";
import { buildSplineCurve, DEFAULT_NURBS_QUARTER_ARC, type AnyCurve } from "@math3d/core";
import { buildCurveFromPreset, type CurvePresetInput } from "../math/curvePresetFactory";
import { curveFromSceneDefinition, identifySceneDefinition } from "./curveScene";
import { adaptCurveDefinition } from "./infrastructure";
import { captureCurveReportSource, type CurveReportSource } from "./curveReportSource";
import { analyzeCurveReport, curveReportReliability, DEFAULT_REPORT_SETTINGS } from "./curveReportAnalysis";
import { executeCurveReportRequest, type CurveReportProgress, type CurveReportRequest } from "./curveReportExecution";
import { curveReportChartModel } from "./curveReportChart";
import { curveReportPublicationCsv, curveReportPublicationHtml } from "./curveReportPublication";
import { createCurveReportSnapshot, parseCurveReportSnapshot } from "./curveReportSnapshot";
import type { CurveRecipe } from "./curveRecipe";

const definition = () => adaptCurveDefinition({ id: "report", revision: 1, label: "Report", representation: "parametric", dimension: 2,
  domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false }, expressions: { x: "t", y: "t^2" } });
const input = (source: CurveReportSource): CurveReportRequest => ({ requestId: "report", operation: "analysis", fingerprint: definition().fingerprint,
  definition: definition(), source: structuredClone(source), settings: DEFAULT_REPORT_SETTINGS });

describe("background Curve report evaluator fidelity", () => {
  it.each([
    { id: "circle", label: "Circle", kind: "parametric", dimension: 2, formulas: { x: "cos(t)", y: "sin(t)" }, domain: { tMin: 0, tMax: 2 * Math.PI, closed: true } },
    { id: "helix", label: "Helix", kind: "parametric", dimension: 3, formulas: { x: "cos(t)", y: "sin(t)", z: "t/4" }, domain: { tMin: 0, tMax: 2 * Math.PI } },
    { id: "bSplineDemo", label: "B-spline", kind: "bspline", dimension: 3, formulas: { x: "display-only", y: "display-only" }, domain: { tMin: 0, tMax: 1 } },
    { id: "nurbsQuarterArc", label: "NURBS", kind: "nurbs", dimension: 2, formulas: { x: "display-only", y: "display-only" }, domain: { tMin: 0, tMax: 1 } },
    { id: "polar", label: "Polar", kind: "parametric", dimension: 2, formulas: { x: "cos(4*t)*cos(t)", y: "cos(4*t)*sin(t)" }, domain: { tMin: 0, tMax: 6.28 } },
  ] as CurvePresetInput[])("preserves $id evaluation and derivative policy across a structured clone", preset => {
    const curve = buildCurveFromPreset(preset).curve!;
    const d = { ...definition(), dimension: preset.dimension, domain: { ...definition().domain, min: preset.domain.tMin, max: preset.domain.tMax, closed: !!preset.domain.closed } };
    const request = { ...input(captureCurveReportSource(curve, [])), definition: d, fingerprint: d.fingerprint };
    const result = executeCurveReportRequest(request, () => {});
    expect(result.type).toBe("result");
    if (result.type === "result" && result.operation === "analysis") expect(result.analysis).toEqual(analyzeCurveReport(d, curve));
  });

  it("uses an edited canonical spline instead of reconstructing a preset fixture", () => {
    const spline = { ...DEFAULT_NURBS_QUARTER_ARC, weights: [1, 0.4, 1] }, curve = buildSplineCurve(spline);
    const result = executeCurveReportRequest(input(captureCurveReportSource(curve, [])), () => {});
    if (result.type !== "result" || result.operation !== "analysis") throw new Error("Missing analysis");
    expect(result.analysis).toEqual(analyzeCurveReport(definition(), curve));
  });

  it("rebuilds stored source definitions and retained evaluator recipes", () => {
    const d = definition(), curve = curveFromSceneDefinition(d);
    const result = executeCurveReportRequest(input(captureCurveReportSource(curve, [])), () => {});
    if (result.type !== "result" || result.operation !== "analysis") throw new Error("Missing analysis");
    expect(result.analysis).toEqual(analyzeCurveReport(d, curve));
    const recipe = { ...d, representation: "derived" as const, source: { familyId: "reverse", settings: { recipe: JSON.stringify({ version: 1, operation: "reverse", branch: 0, parameters: {}, inputs: [d] }) } } };
    const derived = curveFromSceneDefinition(recipe), request = { ...input(captureCurveReportSource(derived, [])), definition: recipe };
    const report = executeCurveReportRequest(request, () => {});
    if (report.type !== "result" || report.operation !== "analysis") throw new Error("Missing derived analysis");
    expect(report.analysis).toEqual(analyzeCurveReport(recipe, derived));
  });

  it("retains polyline gaps and declines fake reliability evidence", () => {
    const points = [{ x: 0, y: 0, z: 0 }, { x: NaN, y: NaN, z: 0 }, { x: 1, y: 0, z: 0 }];
    const request = input(captureCurveReportSource(null, points)), report = executeCurveReportRequest(request, () => {});
    if (report.type !== "result" || report.operation !== "analysis") throw new Error("Missing polyline analysis");
    expect(report.analysis.samples[1].position).toBeNull(); expect(report.analysis.lengthCoverage).toBe(0);
    expect(() => executeCurveReportRequest({ ...request, operation: "reliability" }, () => {})).toThrow(/evaluable/);
  });

  it("withholds path measurements across an archived join in either direction and preserves a continuous trim", () => {
    const line = (label: string, x: string) => adaptCurveDefinition({ id: label, label, revision: 1, representation: "parametric", dimension: 2,
      domain: definition().domain, units: { position: "m", parameter: "unitless" }, expressions: { x, y: "0" } });
    const derived = (recipe: Omit<CurveRecipe, "version" | "branch">, min: number, max: number) => {
      const base = recipe.inputs[0];
      return identifySceneDefinition({ ...base, representation: "derived", domain: { ...base.domain, min, max },
        source: { familyId: `derived:${recipe.operation}`, settings: { recipe: JSON.stringify({ version: 1, branch: 0, ...recipe }) } },
      }, recipe.operation, recipe.operation, 1);
    };
    const joined = derived({ operation: "join", inputs: [line("A", "t"), line("B", "3+t")], parameters: { tolerance: 1e-5 } }, 0, 2);
    const reversed = derived({ operation: "reverse", inputs: [joined], parameters: {} }, 0, 2);
    const trimmed = derived({ operation: "trim", inputs: [joined], parameters: { interval: [1.25, 2] } }, 1.25, 2);
    const run = (d: typeof joined, operation: CurveReportRequest["operation"] = "analysis") =>
      executeCurveReportRequest({ ...input({ kind: "definition", definition: d }), definition: d, fingerprint: d.fingerprint, operation }, () => {});

    for (const d of [joined, reversed]) {
      const response = run(d);
      if (response.type !== "result" || response.operation !== "analysis") throw new Error("Missing analysis.");
      const { analysis } = response;
      expect(analysis).toMatchObject({ length: null, chordLength: null, lengthCoverage: 0, joinGap: { gap: 2, tolerance: 1e-5 } });
      expect(analysis.warnings).toContain(analysis.joinGap!.message);
      expect(analysis.samples.every(sample => sample.s === null)).toBe(true);
      expect(analysis.samples.filter(sample => sample.position).length).toBeGreaterThan(2);
      expect(curveReportChartModel(analysis, "speed", "arc-length").points).toEqual([]);
      expect(curveReportChartModel(analysis, "speed", "parameter").points.length).toBeGreaterThan(2);
      const reliability = run(d, "reliability");
      if (reliability.type !== "result" || reliability.operation !== "reliability") throw new Error("Missing reliability response.");
      expect(reliability.reliability).toMatchObject({ convergence: [], tolerance: [], note: analysis.joinGap!.message });
      const snapshot = createCurveReportSnapshot({ id: "gap-snapshot", name: "Gap", createdAt: 1000, definition: d, analysis,
        results: [], viewerImage: null, reliability: reliability.reliability,
        publication: { title: "Gap", author: "", notes: "", landscape: false, chartAxis: "arc-length" } });
      const reopened = parseCurveReportSnapshot(JSON.parse(JSON.stringify(snapshot)));
      expect(reopened).toEqual(snapshot);
      const csv = curveReportPublicationCsv(reopened), html = curveReportPublicationHtml(reopened);
      expect(csv).toContain('"summary","length","","","m","false"');
      expect(csv).toContain('"diagnostic","join gap","","2","m","true"');
      expect(html).toContain("Endpoint gap 2 m · Tolerance 0.00001 m");
      expect(html).not.toContain("Arc length (sampled chord sum)");
      expect(html).not.toContain("Successive sample grids");
    }

    const response = run(trimmed);
    if (response.type !== "result" || response.operation !== "analysis") throw new Error("Missing analysis.");
    expect(response.analysis.joinGap).toBeUndefined();
    expect(response.analysis.length).toBeCloseTo(.75, 6);
    expect(response.analysis.samples.at(-1)?.s).toBeCloseTo(.75, 6);
  });

  it("recomputes reliability grids with progress and unchanged numerical results", () => {
    const curve = curveFromSceneDefinition(definition()), progress: CurveReportProgress[] = [];
    const result = executeCurveReportRequest({ ...input(captureCurveReportSource(curve, [])), operation: "reliability" }, p => progress.push(p));
    if (result.type !== "result" || result.operation !== "reliability") throw new Error("Missing study");
    expect(result.reliability).toEqual(curveReportReliability(definition(), curve, DEFAULT_REPORT_SETTINGS));
    expect(progress.some(p => p.phase === "Sample-grid study 3 of 3")).toBe(true);
    expect(progress.some(p => p.phase === "Tolerance study 3 of 3")).toBe(true);
    expect(progress.at(-1)?.fraction).toBe(1);
  });

  it("does not sample or stringify opaque callbacks to imitate a transferable evaluator", () => {
    let evaluations = 0;
    const curve: AnyCurve = { id: "opaque", name: "Opaque", kind: "parametric", dimension: 2, domain: { tMin: 0, tMax: 1 }, eval: t => { evaluations++; return { x: t, y: t }; } };
    expect(() => captureCurveReportSource(curve, [])).toThrow(/portable evaluator/); expect(evaluations).toBe(0);
  });
});
