import type { SurfaceChartPayload, SurfaceCurvatureFieldPayload } from "./contracts";

export type ReportCurvatureField = keyof SurfaceCurvatureFieldPayload["statistics"];
export type ReportRangeMode = "automatic" | "percentile" | "symmetric";

export function reportCurvatureRange(field: SurfaceCurvatureFieldPayload | null, scalar: ReportCurvatureField, mode: ReportRangeMode) {
  const statistics = field?.statistics[scalar];
  if (!statistics) return null;
  const { min, max, p05, p95 } = statistics;
  if (mode === "percentile") return { min: p05, max: p95 };
  if (mode === "symmetric") {
    const extent = Math.max(Math.abs(min), Math.abs(max));
    return { min: -extent, max: extent };
  }
  return { min, max };
}

export function reportFieldSample(field: SurfaceCurvatureFieldPayload, scalar: ReportCurvatureField, index: number) {
  if (scalar === "K") return field.gaussianCurvature[index];
  if (scalar === "H") return field.meanCurvature[index];
  if (scalar === "k1") return field.principalCurvatures[index * 2];
  if (scalar === "k2") return field.principalCurvatures[index * 2 + 1];
  return field[scalar][index];
}

/** Reproduce the bins published by summarizeAnalysisScalarField, including its constant-field case. */
export function reportHistogramSamples(field: SurfaceCurvatureFieldPayload, scalar: ReportCurvatureField, mask?: Uint8Array | null) {
  const stats = field.statistics[scalar];
  if (!stats) return [];
  const bins: number[][] = stats.histogram.map(() => []);
  const span = stats.max - stats.min;
  for (let index = 0; index < field.sampleCount; index++) {
    if (!field.validityMask[index] || (mask && !mask[index])) continue;
    const value = reportFieldSample(field, scalar, index);
    if (!Number.isFinite(value)) continue;
    const bin = span > 0 ? Math.min(bins.length - 1, Math.floor(((value - stats.min) / span) * bins.length)) : 0;
    bins[bin]?.push(index);
  }
  return bins;
}

export function reportSamplesAlign(positions: ArrayLike<number>, samples: readonly { position: { x: number; y: number; z: number } }[]) {
  return positions.length === samples.length * 3 && samples.every(({ position }, index) => {
    const offset = index * 3;
    const distance = Math.hypot(position.x - positions[offset], position.y - positions[offset + 1], position.z - positions[offset + 2]);
    return distance <= 1e-7 * Math.max(1, Math.hypot(position.x, position.y, position.z));
  });
}

export function reportChartRegionSamples(chart: SurfaceChartPayload, bounds: { uMin: number; uMax: number; vMin: number; vMax: number }) {
  const indices: number[] = [];
  for (let index = 0; index < chart.sampleCount; index++) {
    const u = chart.parameterCoordinates[index * 2];
    const v = chart.parameterCoordinates[index * 2 + 1];
    if (u >= bounds.uMin && u <= bounds.uMax && v >= bounds.vMin && v <= bounds.vMax) indices.push(index);
  }
  return indices;
}
