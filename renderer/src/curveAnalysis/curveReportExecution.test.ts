import { describe, expect, it } from "vitest";
import { buildSplineCurve, DEFAULT_NURBS_QUARTER_ARC, type AnyCurve } from "@math3d/core";
import { buildCurveFromPreset, type CurvePresetInput } from "../math/curvePresetFactory";
import { curveFromSceneDefinition } from "./curveScene";
import { adaptCurveDefinition } from "./infrastructure";
import { captureCurveReportSource, type CurveReportSource } from "./curveReportSource";
import { analyzeCurveReport, curveReportReliability, DEFAULT_REPORT_SETTINGS } from "./curveReportAnalysis";
import { executeCurveReportRequest, type CurveReportProgress, type CurveReportRequest } from "./curveReportExecution";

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
