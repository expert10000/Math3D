import { analyzeCurveDifferentialGeometry, type AnyCurve, type CurveDifferentialPoint } from "@math3d/core";
import { createScalarColorScale } from "../math/colorMaps";

export const CURVE_COLOR_LABELS = {
  signedCurvature: "Signed curvature",
  curvature: "Curvature magnitude",
  radius: "Curvature radius",
  speed: "Parametric speed",
  acceleration: "Acceleration",
} as const;
export type CurveColorMetric = keyof typeof CURVE_COLOR_LABELS;

const curveValue = (row: CurveDifferentialPoint, metric: CurveColorMetric): number | null => {
  if (metric === "radius") return row.radiusOfCurvature;
  if (metric === "acceleration") {
    const vector = row.secondDerivative;
    return vector ? Math.hypot(vector.x, vector.y, vector.z) : null;
  }
  return row[metric];
};

/** Reuse the Curves differential field, then align its bounded samples to the rendered line. */
export function curveScalarColors(curve: AnyCurve, parameters: readonly number[], metric: CurveColorMetric) {
  if (metric === "signedCurvature" && curve.dimension !== 2) return null;
  const stride = Math.max(1, Math.ceil(parameters.length / 512));
  const anchors = parameters.filter((parameter, index) => Number.isFinite(parameter) &&
    (index % stride === 0 || !Number.isFinite(parameters[index - 1]) || !Number.isFinite(parameters[index + 1])));
  if (!anchors.length) return null;
  const { points } = analyzeCurveDifferentialGeometry(curve, { parameters: anchors });
  const values = points.map(row => curveValue(row, metric));
  const scale = createScalarColorScale(values, metric === "signedCurvature");
  if (!scale) return null;
  let upper = 0;
  const colors = parameters.map(parameter => {
    if (!Number.isFinite(parameter)) return scale.color(null);
    while (upper < points.length - 1 && points[upper].t < parameter) upper++;
    const first = points[upper - 1], last = points[upper];
    if (parameter === last.t) return scale.color(values[upper]);
    if (!first || parameter < first.t || parameter > last.t) return scale.color(null);
    const a = values[upper - 1], b = values[upper];
    if (a === null || b === null) return scale.color(null);
    const weight = (parameter - first.t) / (last.t - first.t);
    return scale.color(a * (1 - weight) + b * weight);
  });
  return { colors, scale };
}
