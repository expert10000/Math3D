import type { SurfaceChartPayload, SurfaceCurvatureFieldPayload } from "./contracts";
import { reportFieldSample, type ReportCurvatureField } from "./surfaceReportInteraction";

export const SURFACE_CHART_FIELDS = {
  metricDeterminant: "Metric determinant",
  areaScale: "Area scale",
  areaDistortion: "Area distortion",
  angleDistortion: "Angle distortion",
  K: "Gaussian curvature (K)",
  H: "Mean curvature (H)",
  k1: "First principal curvature",
  k2: "Second principal curvature",
  shapeIndex: "Shape index",
  curvedness: "Curvedness",
} as const;
export type SurfaceChartField = keyof typeof SURFACE_CHART_FIELDS;
export type SurfaceChartLandmark = "minimum" | "maximum" | "zero";
export type SurfaceChartCrossing = { u: number; v: number; samples: readonly [number, number] };

export function isCurvatureChartField(field: SurfaceChartField): field is ReportCurvatureField {
  return field !== "metricDeterminant" && field !== "areaScale" && field !== "areaDistortion" && field !== "angleDistortion";
}

export function surfaceChartLandmarks(chart: SurfaceChartPayload, field: SurfaceChartField, curvature?: SurfaceCurvatureFieldPayload | null) {
  const curvatureField = isCurvatureChartField(field);
  const count = chart.sampleCount;
  const uv = chart.parameterCoordinates;
  const values = new Float64Array(count).fill(NaN);
  let min = Infinity;
  let max = -Infinity;
  for (let index = 0; index < count; index++) {
    if (!Number.isFinite(uv[index * 2]) || !Number.isFinite(uv[index * 2 + 1])) continue;
    // The determinant can remain meaningful at a sampled rank loss.
    const value = curvatureField ? curvature?.validityMask[index] && chart.validityMask[index] ? reportFieldSample(curvature, field, index) : NaN
      : chart[field][index];
    if (!Number.isFinite(value)) continue;
    values[index] = value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const minimum: number[] = [], maximum: number[] = [], zero: number[] = [];
  const crossings: SurfaceChartCrossing[] = [];
  if (!Number.isFinite(min)) return { values, range: null, tolerance: 0, minimum, maximum, zero, crossings };
  const tolerance = 1e-10 * Math.max(Math.abs(min), Math.abs(max));
  values.forEach((value, index) => {
    if (!Number.isFinite(value)) return;
    if (value - min <= tolerance) minimum.push(index);
    if (max - value <= tolerance) maximum.push(index);
    if (Math.abs(value) <= tolerance) zero.push(index);
  });
  if (min < -tolerance && max > tolerance) for (const axis of [0, 1]) {
    const lines = new Map<number, number[]>();
    const coordinates = new Set<number>();
    for (let index = 0; index < count; index++) {
      const along = uv[index * 2 + axis], across = uv[index * 2 + 1 - axis];
      if (!Number.isFinite(along) || !Number.isFinite(across)) continue;
      const line = lines.get(across) ?? [];
      line.push(index);
      lines.set(across, line);
      coordinates.add(along);
    }
    const ranks = new Map([...coordinates].sort((a, b) => a - b).map((value, rank) => [value, rank]));
    for (const line of lines.values()) {
      line.sort((a, b) => uv[a * 2 + axis] - uv[b * 2 + axis]);
      for (let index = 1; index < line.length; index++) {
        const a = line[index - 1], b = line[index];
        const first = values[a], second = values[b];
        const adjacent = ranks.get(uv[b * 2 + axis])! - ranks.get(uv[a * 2 + axis])! === 1;
        if (!adjacent || !((first < -tolerance && second > tolerance) || (second < -tolerance && first > tolerance))) continue;
        const t = Math.abs(first) / (Math.abs(first) + Math.abs(second));
        crossings.push({ u: uv[2 * a] + t * (uv[2 * b] - uv[2 * a]), v: uv[2 * a + 1] + t * (uv[2 * b + 1] - uv[2 * a + 1]), samples: [a, b] });
      }
    }
  }
  return { values, range: { min, max }, tolerance, minimum, maximum, zero, crossings };
}
