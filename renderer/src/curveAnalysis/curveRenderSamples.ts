import type { CurveViewerVec3 } from "../components/CurveViewer";

const finite = (point: CurveViewerVec3) => [point.x, point.y, point.z].every(Number.isFinite);
/** Keep original sample indices and invalid gaps through rendering and picking. */
export function curveRenderSegments(samples: readonly CurveViewerVec3[]): { point: CurveViewerVec3; index: number }[][] {
  const segments: { point: CurveViewerVec3; index: number }[][] = [];
  let current: { point: CurveViewerVec3; index: number }[] = [];
  samples.forEach((point, index) => {
    if (finite(point)) current.push({ point, index });
    else if (current.length) { segments.push(current); current = []; }
  });
  if (current.length) segments.push(current);
  return segments;
}

export function curveSampleNormalizedParameter(parameters: readonly number[], index: number, domain: { min: number; max: number }): number | null {
  const t = parameters[index], span = domain.max - domain.min;
  return Number.isFinite(t) && span > 0 ? Math.max(0, Math.min(1, (t - domain.min) / span)) : null;
}

/** Imported section probes historically use normalized distance along their polyline. */
export function curvePolylineSampleParameters(points: readonly CurveViewerVec3[], closed: boolean): number[] {
  if (!points.length) return [];
  if (!points.every(finite)) return points.map(() => NaN);
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z));
  const first = points[0], last = points[points.length - 1];
  const total = lengths[lengths.length - 1] + (closed ? Math.hypot(last.x - first.x, last.y - first.y, last.z - first.z) : 0);
  return lengths.map(length => total > 0 ? length / total : 0);
}
