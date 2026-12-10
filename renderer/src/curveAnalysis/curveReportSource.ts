import type { AnyCurve, CanonicalSplineDefinition } from "@math3d/core";
import type { CurvePresetInput } from "../math/curvePresetFactory";
import type { CanonicalCurveDefinition } from "./contracts";
import type { ReportVector } from "./curveReportAnalysis";

/** Declarative evaluator provenance. Callbacks themselves never cross a worker boundary. */
export type CurveReportSource =
  | { kind: "preset"; input: CurvePresetInput }
  | { kind: "definition"; definition: CanonicalCurveDefinition }
  | { kind: "spline"; definition: CanonicalSplineDefinition }
  | { kind: "polyline"; points: ReportVector[] };

const registered = new WeakMap<AnyCurve, CurveReportSource>();
export function registerCurveReportSource<T extends AnyCurve>(curve: T, source: CurveReportSource): T {
  registered.set(curve, source);
  return curve;
}

export function captureCurveReportSource(curve: AnyCurve | null, polyline: readonly ReportVector[]): CurveReportSource {
  if (!curve || curve.kind === "polyline") return { kind: "polyline", points: polyline.map(p => ({ ...p })) };
  const source = registered.get(curve);
  if (source) return source;
  const spline = (curve as AnyCurve & { spline?: CanonicalSplineDefinition }).spline;
  if (spline && spline.id === curve.id && spline.domain.tMin === curve.domain.tMin && spline.domain.tMax === curve.domain.tMax) return { kind: "spline", definition: spline };
  throw new Error("This callback Curve has no portable evaluator for background reports. Open a stored Curve definition or preset; saved reports remain readable.");
}
