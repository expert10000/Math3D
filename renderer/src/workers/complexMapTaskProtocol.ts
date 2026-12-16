import type { ComplexMapTask } from '../math/complexMapTasks';
import { SNAPSHOT_BREAK_REASONS } from '../math/complexMapSnapshotGaps';
export const COMPLEX_MAP_TASK_VERSION = 'complex-map-calculation/16';
export type ComplexMapTaskRequest = { version: string; requestId: number; key: string; task: ComplexMapTask };

const validSlice = (slice: Record<string,any> | null) => Number.isFinite(slice?.imaginary) && Array.isArray(slice?.intervals)
  && slice.intervals.every((range: Record<string,any>) => Number.isFinite(range?.start) && Number.isFinite(range?.end)
    && range.start <= range.end && Array.isArray(range.reasons) && range.reasons.length > 0
    && range.reasons.every(reason => SNAPSHOT_BREAK_REASONS.includes(reason)));

const validContourComparisonSide = (side: Record<string,any> | null) => Array.isArray(side?.path)
  && typeof side?.integral?.qualified === 'boolean' && typeof side?.notes === 'string'
  && (side.winding === null || Number.isInteger(side.winding));

const validSeriesData = (series: Record<string, any> | null) => {
  if (series === null) return true;
  if (!Array.isArray(series?.coefficients) || 'evaluate' in series) return false;
  const resolution = series.taylorResolution;
  return resolution === null || (Number.isFinite(resolution?.amplitude) && resolution.amplitude >= 0
    && Array.isArray(resolution.modeUncertainty) && resolution.modeUncertainty.length >= 2 && resolution.modeUncertainty.length <= 17
    && resolution.modeUncertainty.every((term: unknown) => typeof term === 'number' && Number.isFinite(term) && term >= 0));
};

const validPositionUncertainty = (point: Record<string, unknown> | null) => point
  && (point.positionUncertainty === undefined || (typeof point.positionUncertainty === 'number'
    && Number.isFinite(point.positionUncertainty) && point.positionUncertainty >= 0));

/** Cheap envelope checks; numerical validation stays inside the worker kernels. */
export function validComplexMapTaskResult(kind: ComplexMapTask['kind'], value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, any>;
  switch (kind) {
    case 'colors': return data.colors instanceof Float32Array && data.colors.length % 3 === 0;
    case 'mesh': return data.positions instanceof Float32Array && data.positions.length % 3 === 0 && data.indices instanceof Uint32Array && data.indices.length > 0 && data.indices.length % 3 === 0 && data.uvs instanceof Float32Array && data.uvs.length * 3 === data.positions.length * 2 && data.preparedMesh?.positions === data.positions && data.preparedMesh.indices === data.indices && data.preparedMesh.normals instanceof Float32Array && data.preparedMesh.normals.length === data.positions.length && Array.isArray(data.preparedMesh.adjacency);
    case 'grid': {
      const index=data.hoverIndex;
      return Array.isArray(data.zLines) && Array.isArray(data.wLines) && Array.isArray(data.candidates) && Number.isFinite(data.extent) && data.extent > 0 && !!index && index.points instanceof Float64Array && index.bounds instanceof Float64Array && index.children instanceof Int32Array && index.samples instanceof Uint32Array && index.points.length===index.samples.length*2 && index.bounds.length===index.samples.length*4 && index.children.length===index.samples.length*2;
    }
    case 'tools': return 'contourResult' in data && 'seriesData' in data && 'continuation' in data && Array.isArray(data.snapshotFeatures) && validSeriesData(data.seriesData);
    case 'contour-comparison': return validContourComparisonSide(data.a) && validContourComparisonSide(data.b)
      && (data.difference === null || (data.a.integral.qualified && data.b.integral.qualified
        && Number.isFinite(data.difference?.value?.re) && Number.isFinite(data.difference?.value?.im)
        && Number.isFinite(data.difference?.error) && data.difference.error >= 0));
    case 'contour-preimages': return (data.winding === null || Number.isSafeInteger(data.winding))
      && Number.isSafeInteger(data.windingSamples) && data.windingSamples >= 0
      && (data.poleMultiplicity === null || (Number.isSafeInteger(data.poleMultiplicity) && data.poleMultiplicity >= 0))
      && (data.excludedHoleMultiplicity === null
        || (Number.isSafeInteger(data.excludedHoleMultiplicity) && data.excludedHoleMultiplicity >= 0))
      && (data.count === null || (Number.isSafeInteger(data.count) && data.count >= 0
        && data.winding !== null && data.poleMultiplicity !== null
        && data.count === data.winding + data.poleMultiplicity - (data.excludedHoleMultiplicity ?? 0)))
      && (data.issue === undefined || typeof data.issue === 'string');
    case 'contour-boundary-approach': return Number.isSafeInteger(data.samples) && data.samples > 0
      && Number.isSafeInteger(data.unavailableSamples) && data.unavailableSamples >= 0 && data.unavailableSamples <= data.samples
      && (data.closest === null ? data.unavailableSamples === data.samples : data.unavailableSamples < data.samples
        && Number.isFinite(data.closest?.gap) && data.closest.gap >= 0
        && [data.closest.z?.re, data.closest.z?.im, data.closest.w?.re, data.closest.w?.im].every(Number.isFinite));
    case 'contour-preimage-locations': return Array.isArray(data.candidates)
      && typeof data.limited === 'boolean' && typeof data.precisionLimited === 'boolean' && typeof data.boundaryUncertain === 'boolean'
      && typeof data.evidenceConflict === 'boolean' && Number.isSafeInteger(data.remaining) && data.remaining >= 0
      && data.candidates.every((point: Record<string, any> | null) => point
        && Number.isFinite(point.u) && Number.isFinite(point.v) && point.inverse?.converged === true
        && Number.isFinite(point.inverse.residual) && point.inverse.residual >= 0 && validPositionUncertainty(point)
        && Number.isFinite(point.radius) && point.radius > 0 && Number.isSafeInteger(point.count) && point.count > 0);
    case 'overlays': return !!data.visuals && ['zLines', 'wLines', 'surfaceLines'].every(key => Array.isArray(data.visuals[key])) && Array.isArray(data.errorTiles) && Array.isArray(data.snapshotGaps) && data.snapshotGaps.every(gaps => Array.isArray(gaps) && gaps.every(validSlice));
    case 'snapshot-slice': return Number.isFinite(data.imaginary) && Array.isArray(data.slices) && data.slices.length >= 1 && data.slices.length <= 2
      && data.slices.every(slice => slice === null || (validSlice(slice) && slice.imaginary === data.imaginary));
    case 'inverse': return Array.isArray(data.solutions) && Number.isFinite(data.tolerance) && data.tolerance > 0
      && typeof data.precisionLimited === 'boolean'
      && data.solutions.every(validPositionUncertainty);
  }
}
