import { buildSplineCurve, type AnyCurve } from "@math3d/core";
import { buildCurveFromPreset } from "../math/curvePresetFactory";
import { curveFromSceneDefinition } from "./curveScene";
import type { CanonicalCurveDefinition } from "./contracts";
import { analyzeCurveReport, curveReportReliability, reportSettings, type CurveReportAnalysis, type CurveReportReliability, type ReportSettings } from "./curveReportAnalysis";
import type { CurveReportSource } from "./curveReportSource";

export const CURVE_REPORT_JOB_LIMITS = { inputBytes: 4 * 1024 * 1024, outputBytes: 16 * 1024 * 1024, timeoutMs: 45_000 } as const;
export type CurveReportOperation = "analysis" | "reliability";
export type CurveReportRequest = {
  requestId: string; operation: CurveReportOperation; fingerprint: string;
  definition: CanonicalCurveDefinition; source: CurveReportSource; settings: ReportSettings;
};
export type CurveReportProgress = { type: "progress"; requestId: string; operation: CurveReportOperation; fingerprint: string; fraction: number; phase: string };
export type CurveReportResponse =
  | { type: "result"; requestId: string; operation: "analysis"; fingerprint: string; analysis: CurveReportAnalysis; runtimeMs: number }
  | { type: "result"; requestId: string; operation: "reliability"; fingerprint: string; reliability: CurveReportReliability; runtimeMs: number }
  | { type: "error"; requestId: string; operation: CurveReportOperation; fingerprint: string; message: string };

export function restoreCurveReportSource(source: CurveReportSource): AnyCurve | null {
  switch (source.kind) {
    case "polyline": return null;
    case "spline": return buildSplineCurve(source.definition);
    case "definition": return curveFromSceneDefinition(source.definition);
    case "preset": {
      const built = buildCurveFromPreset(source.input);
      if (!built.curve) throw new Error(built.errors.join(" ") || "Curve preset cannot be evaluated.");
      return built.curve;
    }
    default: throw new Error("Unsupported background Curve report source.");
  }
}

/** Runs unchanged report mathematics inside the dedicated worker. Cancellation
 * terminates the worker, including synchronous native sampling/evaluation. */
export function executeCurveReportRequest(request: CurveReportRequest, progress: (value: CurveReportProgress) => void): CurveReportResponse {
  const started = performance.now();
  if (!["analysis", "reliability"].includes(request.operation) || request.fingerprint !== request.definition.fingerprint) throw new Error("Curve report source or operation does not match the request.");
  if (JSON.stringify(request).length * 2 > CURVE_REPORT_JOB_LIMITS.inputBytes) throw new Error("Curve report source exceeds the 4 MiB input budget.");
  const emit = (fraction: number, phase: string) => progress({ type: "progress", requestId: request.requestId, operation: request.operation, fingerprint: request.fingerprint, fraction, phase });
  emit(0.02, "Restoring source evaluator");
  const curve = restoreCurveReportSource(request.source), settings = reportSettings(request.settings);
  let response: CurveReportResponse;
  if (request.operation === "analysis") {
    emit(0.1, "Computing Curve Core report");
    const analysis = analyzeCurveReport(request.definition, curve, settings, request.source.kind === "polyline" ? request.source.points : []);
    if (analysis.samples.length > 8192) throw new Error("Curve report exceeds 8192 retained samples, including source knots. Trim the source or reduce its report sampling budget.");
    response = { type: "result", requestId: request.requestId, operation: "analysis", fingerprint: request.fingerprint, analysis, runtimeMs: performance.now() - started };
  } else {
    const reliability = curveReportReliability(request.definition, curve, settings, (completed, total, phase) => emit(0.1 + 0.85 * completed / total, phase));
    response = { type: "result", requestId: request.requestId, operation: "reliability", fingerprint: request.fingerprint, reliability, runtimeMs: performance.now() - started };
  }
  if (JSON.stringify(response).length * 2 > CURVE_REPORT_JOB_LIMITS.outputBytes) throw new Error("Curve report exceeds the 16 MiB result budget.");
  emit(1, "Report computation complete");
  return response;
}
