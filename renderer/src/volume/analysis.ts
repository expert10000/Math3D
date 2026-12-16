import type {
  AnalysisIdentity,
  AnalysisResult,
  AnalysisResultStore,
} from "../analysis/contracts";
import {
  createAnalysisResultStore,
  getAnalysisResult,
  upsertAnalysisResult,
} from "../analysis/resultStore";
import type { VolumeGrid } from "../scene/datasets";
import type { VolumeObject, VolumeStorageRef } from "./contracts";
import { IDENTITY_VOLUME_DIRECTION, volumeGridCellMeasures, volumeGridIndexToWorld, volumeLocalGradientToWorld } from "./spatial";
import type { ManagedVolumeArray } from "./typedArrayStore";
import { VolumeTypedArrayStore } from "./typedArrayStore";

export type VolumeAnalysisResultKind =
  | "volume-statistics"
  | "derivative-fields"
  | "threshold-region"
  | "critical-points"
  | "iso-statistics";

export type VolumeAnalysisIdentity = AnalysisIdentity & {
  volumeId: string;
  volumeRevision: number;
  sampledGridRevision: number;
};

export type VolumeHistogramBin = { min: number; max: number; count: number };
export type VolumeStatistics = {
  sampleCount: number;
  finiteCount: number;
  missingCount: number;
  minimum: number | null;
  maximum: number | null;
  mean: number | null;
  standardDeviation: number | null;
  percentiles: Readonly<Record<"p01" | "p05" | "p25" | "p50" | "p75" | "p95" | "p99", number | null>>;
  histogram: VolumeHistogramBin[];
  componentCorrelations: number[][];
  valueUnits: string;
};

export type VolumeDerivativeMethod = {
  source: "analytic" | "sampled-finite-difference";
  stencilOrder: 2;
  boundaryStencil: "second-order-one-sided";
  positionUnits: string;
  valueUnits: string;
};

export type VolumeDerivativeFields = {
  gradient: Float32Array;
  gradientMagnitude: Float32Array;
  hessian: Float32Array;
  laplacian: Float32Array;
  validMask: Uint8Array;
  boundaryMask: Uint8Array;
  method: VolumeDerivativeMethod;
};

export type VolumeDerivativeFieldRefs = {
  gradient: VolumeStorageRef;
  gradientMagnitude: VolumeStorageRef;
  hessian: VolumeStorageRef;
  laplacian: VolumeStorageRef;
  validMask: VolumeStorageRef;
  boundaryMask: VolumeStorageRef;
  method: VolumeDerivativeMethod;
};

export type VolumeConnectedRegion = {
  label: number;
  voxelCount: number;
  physicalVolume: number;
  centroid: [number, number, number];
  bounds: { min: [number, number, number]; max: [number, number, number] };
  surfaceContactArea: number;
  touchesDomainBoundary: boolean;
};

export type VolumeBoundaryAreas = { known: number; missing: number; exterior: number };

export type VolumeRegionMeasurements = {
  threshold: { low: number; high: number };
  neighborhood: 6 | 18 | 26;
  voxelCount: number;
  physicalVolume: number;
  centroid: [number, number, number] | null;
  bounds: { min: [number, number, number]; max: [number, number, number] } | null;
  surfaceContactArea: number;
  boundaryAreas: VolumeBoundaryAreas;
  components: VolumeConnectedRegion[];
  mask: Uint8Array;
  labels: Uint32Array;
};

export type VolumeCriticalPoint = {
  voxel: [number, number, number];
  world: [number, number, number];
  value: number;
  gradientMagnitude: number;
  classification: "minimum-candidate" | "maximum-candidate" | "saddle-candidate" | "degenerate";
};

type VolumeCriticalClassification = Readonly<{
  method: "world-hessian-eigenvalue-signs";
  relativeEigenvalueTolerance: number;
}>;

const criticalClassification: VolumeCriticalClassification = {
  method: "world-hessian-eigenvalue-signs",
  // Leave near-zero eigenvalues unresolved at the precision of the stored Float32 Hessian.
  relativeEigenvalueTolerance: 1e-6,
};

export type VolumeIsoStatistics = {
  isoValue: number;
  belowCount: number;
  equalCount: number;
  aboveCount: number;
  crossingEdgeCount: number;
  finiteCount: number;
};

export type VolumeAnalysisSummary = {
  statistics: VolumeStatistics;
  derivatives: VolumeDerivativeFieldRefs;
  region: Omit<VolumeRegionMeasurements, "mask" | "labels" | "boundaryAreas"> & {
    mask: VolumeStorageRef;
    labels: VolumeStorageRef;
    boundaryAreas?: VolumeBoundaryAreas;
  };
  criticalPoints: VolumeCriticalPoint[];
  iso: VolumeIsoStatistics;
  criticalTolerance?: number;
  criticalClassification?: VolumeCriticalClassification;
};

export type VolumeAnalysisResultStore = AnalysisResultStore<VolumeAnalysisResultKind, VolumeAnalysisIdentity>;
export type VolumeAnalysisResult<T = VolumeAnalysisSummary> = AnalysisResult<T, VolumeAnalysisResultKind, VolumeAnalysisIdentity>;

const indexOf = (dims: readonly [number, number, number], x: number, y: number, z: number): number => x + dims[0] * (y + dims[1] * z);
const percentile = (sorted: ArrayLike<number>, q: number): number | null => {
  if (!sorted.length) return null;
  const position = Math.max(0, Math.min(sorted.length - 1, q * (sorted.length - 1)));
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const t = position - low;
  return (sorted[low] ?? 0) * (1 - t) + (sorted[high] ?? 0) * t;
};

export const computeVolumeStatistics = (
  values: ArrayLike<number>,
  options: { components?: number; histogramBins?: number; valueUnits?: string } = {},
): VolumeStatistics => {
  const components = Math.max(1, Math.floor(options.components ?? 1));
  const tuples = Math.floor(values.length / components);
  const componentFiniteCounts = Array<number>(components).fill(0);
  let finiteCount = 0, anchor = 0, runningMean = 0, m2 = 0, momentsOverflow = false;
  let minimum: number | null = null, maximum: number | null = null;
  for (let tuple = 0; tuple < tuples; tuple++) {
    const value = values[tuple * components];
    if (Number.isFinite(value)) {
      finiteCount++;
      if (finiteCount === 1) anchor = value;
      // Center first so a large common Float64 offset cannot erase small
      // differences while updating moments or component correlations.
      const centered = value-anchor, delta = centered-runningMean;
      if (!Number.isFinite(centered) || !Number.isFinite(delta)) momentsOverflow = true;
      if (!momentsOverflow) {
        runningMean += delta/finiteCount;
        m2 += delta*(centered-runningMean);
      }
      minimum = minimum == null ? value : Math.min(minimum,value);
      maximum = maximum == null ? value : Math.max(maximum,value);
    }
    for (let component = 1; component < components; component++)
      if (Number.isFinite(values[tuple * components + component])) componentFiniteCounts[component]++;
  }
  componentFiniteCounts[0] = finiteCount;
  let mean: number | null = finiteCount ? anchor+runningMean : null;
  if (momentsOverflow) {
    const scale = Math.max(Math.abs(minimum!),Math.abs(maximum!));
    let sum = 0, correction = 0;
    for (let tuple = 0; tuple < tuples; tuple++) {
      const value = values[tuple*components];
      if (!Number.isFinite(value)) continue;
      const normalized = value/scale, next = sum+normalized;
      correction += Math.abs(sum) >= Math.abs(normalized) ? (sum-next)+normalized : (normalized-next)+sum;
      sum = next;
    }
    mean = ((sum+correction)/finiteCount)*scale;
  }
  if (mean != null && !Number.isFinite(mean)) mean = null;
  // Overflow is unavailable, never a fabricated zero variance.
  const standardDeviation = finiteCount && !momentsOverflow && Number.isFinite(m2) ? Math.sqrt(Math.max(0,m2/finiteCount)) : null;
  const binCount = Math.max(1, Math.min(4096, Math.round(options.histogramBins ?? 64)));
  const counts = new Uint32Array(binCount);
  const hasRange = minimum != null && maximum != null && maximum > minimum;
  // One compact scratch buffer for exact percentiles. Never expand a volume
  // into boxed numbers or per-voxel correlation pairs. Constant fields need none.
  const scratchCount = hasRange ? finiteCount : 0;
  const finite = values instanceof Float32Array ? new Float32Array(scratchCount) : new Float64Array(scratchCount);
  const width = hasRange ? (maximum! - minimum!) / binCount : 0;
  const scaledRange = hasRange && (!Number.isFinite(width) || width === 0);
  const scale = scaledRange ? Math.max(Math.abs(minimum!),Math.abs(maximum!)) : 1;
  let offset = 0;
  for (let tuple = 0; tuple < tuples; tuple++) {
    const value = values[tuple * components];
    if (!Number.isFinite(value)) continue;
    if (hasRange) finite[offset++] = value;
    const bin = !hasRange ? 0 : scaledRange
      ? Math.floor(((value/scale-minimum!/scale)/(maximum!/scale-minimum!/scale))*binCount)
      : Math.floor((value-minimum!)/width);
    counts[Math.min(binCount-1,Math.max(0,bin))]++;
  }
  finite.sort();
  const histogram: VolumeHistogramBin[] = [];
  if (minimum != null && maximum != null) for (let bin = 0; bin < binCount; bin++) histogram.push({
    min: !hasRange ? minimum : scaledRange ? minimum*(1-bin/binCount)+maximum*(bin/binCount) : minimum+bin*width,
    max: !hasRange ? maximum : scaledRange ? minimum*(1-(bin+1)/binCount)+maximum*((bin+1)/binCount) : minimum+(bin+1)*width,
    count: counts[bin],
  });
  const correlations = Array.from({length:components},()=>Array<number>(components).fill(Number.NaN));
  for (let a = 0; a < components; a++) {
    if (componentFiniteCounts[a]) correlations[a][a] = 1;
    for (let b = a+1; b < components; b++) {
      let count = 0, anchorX = 0, anchorY = 0, mx = 0, my = 0, xx = 0, yy = 0, covariance = 0;
      for (let tuple = 0; tuple < tuples; tuple++) {
        const x = values[tuple*components+a], y = values[tuple*components+b];
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        count++;
        if (count === 1) { anchorX=x; anchorY=y; }
        const centeredX=x-anchorX, centeredY=y-anchorY;
        const dx = centeredX-mx, dy = centeredY-my;
        mx += dx/count; my += dy/count;
        xx += dx*(centeredX-mx); yy += dy*(centeredY-my); covariance += dx*(centeredY-my);
      }
      const correlation = count && xx > 0 && yy > 0
        ? Math.max(-1,Math.min(1,(covariance/Math.sqrt(xx))/Math.sqrt(yy))) : Number.NaN;
      correlations[a][b] = correlation; correlations[b][a] = correlation;
    }
  }
  const quantile = (q: number) => hasRange ? percentile(finite,q) : minimum;
  return {
    sampleCount: tuples,
    finiteCount,
    missingCount: tuples - finiteCount,
    minimum,
    maximum,
    mean,
    standardDeviation,
    percentiles: { p01: quantile(0.01), p05: quantile(0.05), p25: quantile(0.25), p50: quantile(0.5), p75: quantile(0.75), p95: quantile(0.95), p99: quantile(0.99) },
    histogram,
    componentCorrelations: correlations,
    valueUnits: options.valueUnits ?? "unitless",
  };
};

type AnalyticDerivatives = (world: [number, number, number]) => {
  gradient: readonly [number, number, number];
  hessian: readonly [number, number, number, number, number, number];
};

export const computeVolumeDerivativeFields = (
  grid: VolumeGrid,
  options: { analytic?: AnalyticDerivatives; positionUnits?: string; valueUnits?: string } = {},
): VolumeDerivativeFields => {
  const [nx, ny, nz] = grid.dims;
  const count = nx * ny * nz;
  const spacing = grid.spacing ?? [1, 1, 1];
  const direction = grid.direction;
  const axisAligned = !direction || IDENTITY_VOLUME_DIRECTION.every((value, i) => value === direction[i]);
  // Columns of D^-T convert physical index-axis derivatives into world axes.
  const gradientAxes = ([0, 1, 2] as const).map(axis =>
    volumeLocalGradientToWorld(grid, [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0]));
  const hessianAxes = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]] as const;
  const hessianWeights = hessianAxes.map(([r, c]) => hessianAxes.map(([a, b]) =>
    gradientAxes[a][r] * gradientAxes[b][c] + (a === b ? 0 : gradientAxes[b][r] * gradientAxes[a][c])));
  const gradient = new Float32Array(count * 3);
  const magnitude = new Float32Array(count);
  const hessian = new Float32Array(count * 6);
  const laplacian = new Float32Array(count);
  const validMask = new Uint8Array(count);
  const boundaryMask = new Uint8Array(count);
  gradient.fill(Number.NaN); magnitude.fill(Number.NaN); hessian.fill(Number.NaN); laplacian.fill(Number.NaN);

  const values = grid.scalars;
  const plane = nx * ny;
  const strides = [1, nx, plane];
  const firstDenominators = spacing.map(h => 2 * h);
  const secondDenominators = spacing.map(h => Math.abs(h) ** 2);
  const [dx, dy, dz] = firstDenominators;
  const [dxx, dyy, dzz] = secondDenominators;
  const dxy = spacing[0] * spacing[1], dxz = spacing[0] * spacing[2], dyz = spacing[1] * spacing[2];
  const hasCenteredInterior = grid.dims.every(n => n >= 4) && secondDenominators.every(h2 => h2 !== 0);
  // Only three reusable tensor-product stencils per axis: lower boundary,
  // interior and upper boundary. Scratch stays constant even for thin grids.
  const mixedStencils = strides.map(stride => [
    [[0, -1.5], [stride, 2], [2 * stride, -.5]],
    [[-stride, -.5], [stride, .5]],
    [[0, 1.5], [-stride, -2], [-2 * stride, .5]],
  ]);
  const first = (index: number, p: number, axis: number): number => {
    const n = grid.dims[axis], denominator = firstDenominators[axis], stride = strides[axis];
    if (n < 3 || denominator === 0) return Number.NaN;
    if (p === 0) return (-3 * values[index] + 4 * values[index + stride] - values[index + 2 * stride]) / denominator;
    if (p === n - 1) return (3 * values[index] - 4 * values[index - stride] + values[index - 2 * stride]) / denominator;
    return (values[index + stride] - values[index - stride]) / denominator;
  };
  const second = (index: number, p: number, axis: number): number => {
    const n = grid.dims[axis], h2 = secondDenominators[axis], stride = strides[axis];
    if (n < 4 || h2 === 0) return Number.NaN;
    if (p === 0 || p === n - 1) {
      const step = p === 0 ? stride : -stride;
      return (2 * values[index] - 5 * values[index + step] + 4 * values[index + 2 * step] - values[index + 3 * step]) / h2;
    }
    return (values[index + stride] - 2 * values[index] + values[index - stride]) / h2;
  };
  const mixed = (index: number, pa: number, pb: number, a: number, b: number): number => {
    if (grid.dims[a] < 3 || grid.dims[b] < 3) return Number.NaN;
    const sa = mixedStencils[a][pa === 0 ? 0 : pa === grid.dims[a] - 1 ? 2 : 1];
    const sb = mixedStencils[b][pb === 0 ? 0 : pb === grid.dims[b] - 1 ? 2 : 1];
    let value = 0;
    // Preserve the original summation order, including one-sided boundaries.
    for (let i = 0; i < sa.length; i++) for (let j = 0; j < sb.length; j++)
      value += sa[i][1] * sb[j][1] * values[index + sa[i][0] + sb[j][0]];
    return value / (spacing[a] * spacing[b]);
  };
  const centeredMixed = (index: number, a: number, b: number, denominator: number): number => {
    // Same four weighted samples in the same order as the general tensor stencil.
    let value = 0;
    value += .25 * values[index - a - b];
    value += -.25 * values[index - a + b];
    value += -.25 * values[index + a - b];
    value += .25 * values[index + a + b];
    return value / denominator;
  };
  const sampledGradient = [0, 0, 0], sampledHessian = [0, 0, 0, 0, 0, 0];
  const transformedGradient = [0, 0, 0], transformedHessian = [0, 0, 0, 0, 0, 0];
  for (let z = 0; z < nz; z += 1) for (let y = 0; y < ny; y += 1) for (let x = 0; x < nx; x += 1) {
    const index = x + nx * (y + ny * z);
    const boundary = x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1;
    boundaryMask[index] = boundary ? 1 : 0;
    const analytic = options.analytic?.(volumeGridIndexToWorld(grid, [x, y, z]));
    const center = values[index];
    if (!Number.isFinite(center)) continue;
    if (!analytic) {
      if (hasCenteredInterior && !boundary) {
        const xLo = values[index - 1], xHi = values[index + 1];
        const yLo = values[index - nx], yHi = values[index + nx];
        const zLo = values[index - plane], zHi = values[index + plane];
        const twiceCenter = 2 * center;
        sampledGradient[0] = (xHi - xLo) / dx;
        sampledGradient[1] = (yHi - yLo) / dy;
        sampledGradient[2] = (zHi - zLo) / dz;
        sampledHessian[0] = (xHi - twiceCenter + xLo) / dxx;
        sampledHessian[1] = (yHi - twiceCenter + yLo) / dyy;
        sampledHessian[2] = (zHi - twiceCenter + zLo) / dzz;
        sampledHessian[3] = centeredMixed(index, 1, nx, dxy);
        sampledHessian[4] = centeredMixed(index, 1, plane, dxz);
        sampledHessian[5] = centeredMixed(index, nx, plane, dyz);
      } else {
        sampledGradient[0] = first(index, x, 0);
        sampledGradient[1] = first(index, y, 1);
        sampledGradient[2] = first(index, z, 2);
        sampledHessian[0] = second(index, x, 0);
        sampledHessian[1] = second(index, y, 1);
        sampledHessian[2] = second(index, z, 2);
        sampledHessian[3] = mixed(index, x, y, 0, 1);
        sampledHessian[4] = mixed(index, x, z, 0, 2);
        sampledHessian[5] = mixed(index, y, z, 1, 2);
      }
    }
    const localGradient = analytic ? analytic.gradient : sampledGradient;
    const localHessian = analytic ? analytic.hessian : sampledHessian;
    if (!localGradient.every(Number.isFinite) || !localHessian.every(Number.isFinite)) continue;
    // Analytic callbacks already return world derivatives.
    let worldGradient = localGradient, worldHessian = localHessian;
    if (!analytic && axisAligned) {
      // The former identity matrix sums started at +0, which normalized -0.
      for (let axis = 0; axis < 3; axis++) sampledGradient[axis] += 0;
      for (let axis = 0; axis < 6; axis++) sampledHessian[axis] += 0;
    } else if (!analytic) {
      for (let axis = 0; axis < 3; axis++) {
        let sum = 0;
        for (let local = 0; local < 3; local++) sum += gradientAxes[local][axis] * localGradient[local];
        transformedGradient[axis] = sum;
      }
      for (let axis = 0; axis < 6; axis++) {
        let sum = 0;
        for (let local = 0; local < 6; local++) sum += hessianWeights[axis][local] * localHessian[local];
        transformedHessian[axis] = sum;
      }
      if (!transformedGradient.every(Number.isFinite) || !transformedHessian.every(Number.isFinite)) continue;
      worldGradient = transformedGradient;
      worldHessian = transformedHessian;
    }
    gradient.set(worldGradient, index * 3);
    magnitude[index] = Math.hypot(worldGradient[0], worldGradient[1], worldGradient[2]);
    hessian.set(worldHessian, index * 6);
    laplacian[index] = worldHessian[0] + worldHessian[1] + worldHessian[2];
    validMask[index] = 1;
  }
  return {
    gradient,
    gradientMagnitude: magnitude,
    hessian,
    laplacian,
    validMask,
    boundaryMask,
    method: { source: options.analytic ? "analytic" : "sampled-finite-difference", stencilOrder: 2, boundaryStencil: "second-order-one-sided", positionUnits: options.positionUnits ?? "unit", valueUnits: options.valueUnits ?? "unitless" },
  };
};

const neighborOffsets = (neighborhood: 6 | 18 | 26): [number, number, number][] => {
  const result: [number, number, number][] = [];
  for (let z = -1; z <= 1; z += 1) for (let y = -1; y <= 1; y += 1) for (let x = -1; x <= 1; x += 1) {
    if (x === 0 && y === 0 && z === 0) continue;
    const manhattan = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (neighborhood === 6 ? manhattan === 1 : neighborhood === 18 ? manhattan <= 2 : true) result.push([x, y, z]);
  }
  return result;
};

export const measureThresholdRegion = (
  grid: VolumeGrid,
  low: number,
  high = Number.POSITIVE_INFINITY,
  neighborhood: 6 | 18 | 26 = 6,
  maximumComponents = Number.POSITIVE_INFINITY,
): VolumeRegionMeasurements => {
  const { voxelVolume, faceAreas: [areaX, areaY, areaZ] } = volumeGridCellMeasures(grid);
  if ([voxelVolume, areaX, areaY, areaZ].some(value => !Number.isFinite(value) || value <= 0))
    throw new RangeError("The Volume grid transform is singular or its cell measures cannot be represented.");
  const [nx, ny, nz] = grid.dims;
  const plane = nx * ny, count = plane * nz;
  const mask = new Uint8Array(count), labels = new Uint32Array(count);
  const values = grid.scalars;
  const knownFaces = [0, 0, 0], missingFaces = [0, 0, 0], exteriorFaces = [0, 0, 0];
  const countFace = (axis: number, hasNeighbor: boolean, neighbor: number) => {
    const faces = !hasNeighbor ? exteriorFaces : Number.isFinite(values[neighbor]) ? knownFaces : missingFaces;
    faces[axis]++;
  };
  let selected = 0;
  for (let i = 0; i < count; i++) {
    const value = values[i];
    if (Number.isFinite(value) && value >= low && value <= high) {
      mask[i] = 1;
      selected++;
    }
  }
  const offsets = neighborhood === 6 ? [] : neighborOffsets(neighborhood);
  const queue = new Uint32Array(selected);
  const [sx, sy, sz] = grid.spacing ?? [1, 1, 1];
  const [ox, oy, oz] = grid.origin ?? [0, 0, 0];
  const [d00, d01, d02, d10, d11, d12, d20, d21, d22] = grid.direction ?? IDENTITY_VOLUME_DIRECTION;
  const seedLimit = selected === 0 ? 0 : count;
  const components: VolumeConnectedRegion[] = []; let label = 0;
  for (let seed = 0; seed < seedLimit; seed += 1) {
    if (!mask[seed] || labels[seed]) continue;
    if (label >= maximumComponents) throw new RangeError("Too many disconnected regions for full Volume analysis. Narrow the threshold or reduce sampling.");
    label += 1; let head = 0; let tail = 0; queue[tail++] = seed; labels[seed] = label;
    let voxels = 0; let sumX = 0; let sumY = 0; let sumZ = 0; let contact = 0; let touches = false;
    const min: [number, number, number] = [Infinity, Infinity, Infinity]; const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    while (head < tail) {
      const current = queue[head++];
      const z = Math.floor(current / plane), rest = current - z * plane;
      const y = Math.floor(rest / nx), x = rest - y * nx;

      // Match volumeGridIndexToWorld's operation order without per-voxel arrays.
      const px = x * sx, py = y * sy, pz = z * sz;
      const wx = ox + (d00 * px + d01 * py + d02 * pz);
      const wy = oy + (d10 * px + d11 * py + d12 * pz);
      const wz = oz + (d20 * px + d21 * py + d22 * pz);
      voxels++; sumX += wx; sumY += wy; sumZ += wz;
      min[0] = Math.min(min[0], wx); max[0] = Math.max(max[0], wx);
      min[1] = Math.min(min[1], wy); max[1] = Math.max(max[1], wy);
      min[2] = Math.min(min[2], wz); max[2] = Math.max(max[2], wz);

      const hasLeft = x > 0, hasRight = x < nx - 1;
      const hasLowerY = y > 0, hasUpperY = y < ny - 1;
      const hasLowerZ = z > 0, hasUpperZ = z < nz - 1;
      touches ||= !(hasLeft && hasRight && hasLowerY && hasUpperY && hasLowerZ && hasUpperZ);
      const left = current - 1, right = current + 1;
      const lowerY = current - nx, upperY = current + nx;
      const lowerZ = current - plane, upperZ = current + plane;
      const fillLeft = hasLeft && mask[left], fillRight = hasRight && mask[right];
      const fillLowerY = hasLowerY && mask[lowerY], fillUpperY = hasUpperY && mask[upperY];
      const fillLowerZ = hasLowerZ && mask[lowerZ], fillUpperZ = hasUpperZ && mask[upperZ];
      // Preserve face-area addition order for the published floating-point result.
      if (!fillLeft) { contact += areaX; countFace(0, hasLeft, left); }
      if (!fillRight) { contact += areaX; countFace(0, hasRight, right); }
      if (!fillLowerY) { contact += areaY; countFace(1, hasLowerY, lowerY); }
      if (!fillUpperY) { contact += areaY; countFace(1, hasUpperY, upperY); }
      if (!fillLowerZ) { contact += areaZ; countFace(2, hasLowerZ, lowerZ); }
      if (!fillUpperZ) { contact += areaZ; countFace(2, hasUpperZ, upperZ); }

      if (neighborhood === 6) {
        // Same breadth-first order as the general offset walk. The adjacency
        // used for face areas also identifies the six candidate neighbors.
        if (fillLowerZ && !labels[lowerZ]) { labels[lowerZ] = label; queue[tail++] = lowerZ; }
        if (fillLowerY && !labels[lowerY]) { labels[lowerY] = label; queue[tail++] = lowerY; }
        if (fillLeft && !labels[left]) { labels[left] = label; queue[tail++] = left; }
        if (fillRight && !labels[right]) { labels[right] = label; queue[tail++] = right; }
        if (fillUpperY && !labels[upperY]) { labels[upperY] = label; queue[tail++] = upperY; }
        if (fillUpperZ && !labels[upperZ]) { labels[upperZ] = label; queue[tail++] = upperZ; }
      } else {
        for (const [dx, dy, dz] of offsets) {
          const xx = x + dx, yy = y + dy, zz = z + dz;
          if (xx < 0 || yy < 0 || zz < 0 || xx >= nx || yy >= ny || zz >= nz) continue;
          const next = xx + nx * (yy + ny * zz);
          if (mask[next] && !labels[next]) { labels[next] = label; queue[tail++] = next; }
        }
      }
    }
    components.push({ label, voxelCount: voxels, physicalVolume: voxels * voxelVolume, centroid: [sumX/voxels,sumY/voxels,sumZ/voxels], bounds: { min, max }, surfaceContactArea: contact, touchesDomainBoundary: touches });
  }
  const voxelCount = components.reduce((sum, component) => sum + component.voxelCount, 0);
  const centroid = voxelCount ? components.reduce<[number,number,number]>((sum,c)=>[sum[0]+c.centroid[0]*c.voxelCount,sum[1]+c.centroid[1]*c.voxelCount,sum[2]+c.centroid[2]*c.voxelCount],[0,0,0]).map(v=>v/voxelCount) as [number,number,number] : null;
  const bounds = components.length ? { min: [Infinity,Infinity,Infinity] as [number,number,number], max: [-Infinity,-Infinity,-Infinity] as [number,number,number] } : null;
  if (bounds) for (const component of components) for (let axis=0;axis<3;axis++) {
    bounds.min[axis]=Math.min(bounds.min[axis],component.bounds.min[axis]);
    bounds.max[axis]=Math.max(bounds.max[axis],component.bounds.max[axis]);
  }
  const physicalVolume = voxelCount * voxelVolume;
  const surfaceContactArea = components.reduce((sum, component) => sum + component.surfaceContactArea, 0);
  const areaFor = ([x, y, z]: number[]) => x * areaX + y * areaY + z * areaZ;
  const boundaryAreas = {
    known: areaFor(knownFaces),
    missing: areaFor(missingFaces),
    exterior: areaFor(exteriorFaces),
  };
  if (![physicalVolume, surfaceContactArea, boundaryAreas.known, boundaryAreas.missing, boundaryAreas.exterior].every(Number.isFinite))
    throw new RangeError("Volume region measurements exceed the finite numeric range.");
  return { threshold: { low, high }, neighborhood, voxelCount, physicalVolume, centroid, bounds, surfaceContactArea, boundaryAreas, components, mask, labels };
};

function classifyHessian(h: Float32Array, offset: number): VolumeCriticalPoint["classification"] {
  const scale = Math.max(Math.abs(h[offset]), Math.abs(h[offset + 1]), Math.abs(h[offset + 2]),
    Math.abs(h[offset + 3]), Math.abs(h[offset + 4]), Math.abs(h[offset + 5]));
  if (!Number.isFinite(scale) || scale === 0) return "degenerate";
  const xx = h[offset] / scale, yy = h[offset + 1] / scale, zz = h[offset + 2] / scale;
  const xy = h[offset + 3] / scale, xz = h[offset + 4] / scale, yz = h[offset + 5] / scale;
  let smallest = Math.min(xx, yy, zz), largest = Math.max(xx, yy, zz);
  if (xy !== 0 || xz !== 0 || yz !== 0) {
    // The characteristic cubic of a traceless symmetric 3x3 matrix has three real roots.
    // Center and normalize it before evaluating the smallest and largest roots.
    const mean = (xx + yy + zz) / 3;
    const spread = Math.hypot(xx - mean, yy - mean, zz - mean, Math.SQRT2 * xy, Math.SQRT2 * xz, Math.SQRT2 * yz) / Math.sqrt(6);
    const a = (xx - mean) / spread, d = (yy - mean) / spread, f = (zz - mean) / spread;
    const b = xy / spread, c = xz / spread, e = yz / spread;
    const halfDeterminant = (a * (d * f - e * e) - b * (b * f - c * e) + c * (b * e - c * d)) / 2;
    const angle = Math.acos(Math.max(-1, Math.min(1, halfDeterminant))) / 3;
    smallest = mean + 2 * spread * Math.cos(angle + 2 * Math.PI / 3);
    largest = mean + 2 * spread * Math.cos(angle);
  }
  const tolerance = criticalClassification.relativeEigenvalueTolerance * Math.max(Math.abs(smallest), Math.abs(largest));
  if (smallest > tolerance) return "minimum-candidate";
  if (largest < -tolerance) return "maximum-candidate";
  if (smallest < -tolerance && largest > tolerance) return "saddle-candidate";
  return "degenerate";
}

export const findVolumeCriticalPoints = (grid: VolumeGrid, derivatives: VolumeDerivativeFields, tolerance: number, maximumCandidates = Number.POSITIVE_INFINITY): VolumeCriticalPoint[] => {
  const result: VolumeCriticalPoint[] = [];
  const [nx, ny, nz] = grid.dims;
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const index = indexOf(grid.dims, x, y, z);
    const gradientMagnitude = derivatives.gradientMagnitude[index];
    if (!derivatives.validMask[index] || !Number.isFinite(gradientMagnitude) || gradientMagnitude > tolerance) continue;
    if (result.length >= maximumCandidates) {
      throw new RangeError("Too many critical-point candidates for full Volume analysis. Reduce sampling or the critical tolerance.");
    }
    const voxel: VolumeCriticalPoint["voxel"] = [x, y, z];
    result.push({ voxel, world: volumeGridIndexToWorld(grid, voxel), value: grid.scalars[index], gradientMagnitude,
      classification: classifyHessian(derivatives.hessian, index * 6) });
  }
  return result;
};

export const computeVolumeIsoStatistics = (grid: VolumeGrid, isoValue: number): VolumeIsoStatistics => {
  const [nx, ny, nz] = grid.dims;
  const scalars = grid.scalars, plane = nx * ny;
  let belowCount = 0, equalCount = 0, aboveCount = 0, crossingEdgeCount = 0, index = 0;
  for (let z = 0; z < nz; z++) {
    const hasNextPlane = z + 1 < nz;
    for (let y = 0; y < ny; y++) {
      const hasNextRow = y + 1 < ny;
      for (let x = 0; x < nx; x++, index++) {
        const value = scalars[index];
        if (!Number.isFinite(value)) continue;
        const below = value < isoValue;
        if (below) belowCount++;
        else if (value > isoValue) aboveCount++;
        else {
          equalCount++;
          continue;
        }

        // Count each undirected edge once. Direct comparisons keep strict
        // crossings even when multiplying the two offsets would yield -0.
        if (x + 1 < nx) {
          const next = scalars[index + 1];
          if ((below ? next > isoValue : next < isoValue) && Number.isFinite(next)) crossingEdgeCount++;
        }
        if (hasNextRow) {
          const next = scalars[index + nx];
          if ((below ? next > isoValue : next < isoValue) && Number.isFinite(next)) crossingEdgeCount++;
        }
        if (hasNextPlane) {
          const next = scalars[index + plane];
          if ((below ? next > isoValue : next < isoValue) && Number.isFinite(next)) crossingEdgeCount++;
        }
      }
    }
  }
  return { isoValue, belowCount, equalCount, aboveCount, crossingEdgeCount, finiteCount: belowCount + equalCount + aboveCount };
};

const storageRef = (handle: string, data: ManagedVolumeArray, components: number): VolumeStorageRef => ({ handle, byteLength: data.byteLength, elementCount: data.length, scalarType: data instanceof Uint32Array ? "uint32" : data instanceof Uint8Array ? "uint8" : "float32", components, ownership: "managed-memory" });
export const createVolumeAnalysisIdentity = (volume: VolumeObject): VolumeAnalysisIdentity => ({ key: `volume-analysis:${volume.identity.volumeId}@${volume.identity.volumeRevision}:${volume.identity.sampledGridRevision}`, revision: `${volume.identity.volumeRevision}:${volume.identity.sampledGridRevision}`, label: volume.identity.label, sourceLabel: volume.identity.volumeId, volumeId: volume.identity.volumeId, volumeRevision: volume.identity.volumeRevision, sampledGridRevision: volume.identity.sampledGridRevision });
export const createVolumeAnalysisResultStore = (): VolumeAnalysisResultStore => createAnalysisResultStore<VolumeAnalysisResultKind, VolumeAnalysisIdentity>();
export const getVolumeAnalysisResult = <T=VolumeAnalysisSummary>(store: VolumeAnalysisResultStore, identity: VolumeAnalysisIdentity, kind: VolumeAnalysisResultKind, variant="default"): VolumeAnalysisResult<T>|null => getAnalysisResult<T,VolumeAnalysisResultKind,VolumeAnalysisIdentity>(store,identity,kind,variant);

export type RunVolumeAnalysisOptions = {
  volume: VolumeObject; grid: VolumeGrid; store: VolumeTypedArrayStore;
  threshold?: number; thresholdHigh?: number; isoValue?: number; criticalTolerance?: number; now?: number;
  maximumComponents?: number; maximumCandidates?: number;
  onProgress?: (progress: number, phase: string) => void;
};

export const runVolumeAnalysis = (args: RunVolumeAnalysisOptions): VolumeAnalysisSummary => {
  const threshold=args.threshold??0, iso=args.isoValue??threshold;
  args.onProgress?.(0.05,"Computing derivatives");
  const derivatives=computeVolumeDerivativeFields(args.grid,{positionUnits:args.volume.spatial.positionUnits,valueUnits:args.volume.spatial.valueUnits});
  args.onProgress?.(0.45,"Measuring threshold regions");
  const region=measureThresholdRegion(args.grid,threshold,args.thresholdHigh??Number.POSITIVE_INFINITY,6,args.maximumComponents);
  args.onProgress?.(0.65,"Computing statistics");
  const statistics=computeVolumeStatistics(args.grid.scalars,{valueUnits:args.volume.spatial.valueUnits});
  const criticalTolerance = args.criticalTolerance ?? Math.max(...(args.grid.spacing ?? [1, 1, 1]).map(Math.abs)) * 1e-3;
  args.onProgress?.(0.8,"Finding critical candidates");
  const criticalPoints=findVolumeCriticalPoints(args.grid,derivatives,criticalTolerance,args.maximumCandidates);
  args.onProgress?.(0.9,"Measuring iso crossings");
  const isoStatistics=computeVolumeIsoStatistics(args.grid,iso);
  const prefix=`volume-analysis:${args.volume.identity.volumeId}@${args.volume.identity.volumeRevision}:${args.volume.identity.sampledGridRevision}:${args.now??Date.now()}`;
  const bind=(suffix:string,data:ManagedVolumeArray,components:number)=>{const ref=storageRef(`${prefix}:${suffix}`,data,components);args.store.bind(`${prefix}:${suffix}`,ref,data);return ref;};
  return {
    statistics,
    derivatives: {
      gradient: bind("gradient", derivatives.gradient, 3),
      gradientMagnitude: bind("gradient-magnitude", derivatives.gradientMagnitude, 1),
      hessian: bind("hessian", derivatives.hessian, 6),
      laplacian: bind("laplacian", derivatives.laplacian, 1),
      validMask: bind("valid-mask", derivatives.validMask, 1),
      boundaryMask: bind("boundary-mask", derivatives.boundaryMask, 1),
      method: derivatives.method,
    },
    region: { ...region, mask: bind("region-mask", region.mask, 1), labels: bind("region-labels", region.labels, 1) },
    criticalPoints,
    iso: isoStatistics,
    criticalTolerance,
    criticalClassification: { ...criticalClassification },
  };
};

export const publishVolumeAnalysis = (store: VolumeAnalysisResultStore, volume: VolumeObject, summary: VolumeAnalysisSummary, now=Date.now()): VolumeAnalysisResultStore => {
  const identity=createVolumeAnalysisIdentity(volume); const common={identity,parameters:{threshold:summary.region.threshold.low,thresholdHigh:Number.isFinite(summary.region.threshold.high)?summary.region.threshold.high:"infinity",isoValue:summary.iso.isoValue,
    sourceFingerprint:volume.provenance.sampledGridFingerprint, dimensions:volume.spatial.dimensions,
    origin:volume.spatial.origin, spacing:volume.spatial.spacing, direction:volume.spatial.direction,
    centering:volume.spatial.centering, positionUnits:volume.spatial.positionUnits, valueUnits:volume.spatial.valueUnits,
    criticalTolerance:summary.criticalTolerance??null,
  },backend:"Math3D finite-difference analysis",now};
  let next=upsertAnalysisResult(store,{...common,kind:"volume-statistics",payload:summary.statistics},{lineageKey:id=>id.volumeId,maxResults:40,maxHistory:120});
  next=upsertAnalysisResult(next,{...common,kind:"derivative-fields",payload:summary.derivatives},{lineageKey:id=>id.volumeId,maxResults:40,maxHistory:120});
  next=upsertAnalysisResult(next,{...common,kind:"threshold-region",payload:summary.region},{lineageKey:id=>id.volumeId,maxResults:40,maxHistory:120});
  next=upsertAnalysisResult(next,{...common,kind:"critical-points",payload:{
    criticalPoints: summary.criticalPoints,
    ...(summary.criticalClassification && { criticalClassification: summary.criticalClassification }),
  }},{lineageKey:id=>id.volumeId,maxResults:40,maxHistory:120});
  return upsertAnalysisResult(next,{...common,kind:"iso-statistics",payload:summary.iso},{lineageKey:id=>id.volumeId,maxResults:40,maxHistory:120});
};

export type VolumeAnalysisLayerState = { visible: Readonly<Record<"gradient"|"gradientMagnitude"|"laplacian"|"thresholdRegion"|"criticalPoints",boolean>>; activeScalar:"source"|"gradientMagnitude"|"laplacian" };
export const createVolumeAnalysisLayerState = (): VolumeAnalysisLayerState => ({visible:{gradient:false,gradientMagnitude:false,laplacian:false,thresholdRegion:false,criticalPoints:false},activeScalar:"source"});
export const setVolumeAnalysisLayerVisibility = (state:VolumeAnalysisLayerState,layer:keyof VolumeAnalysisLayerState["visible"],visible:boolean):VolumeAnalysisLayerState=>({...state,visible:{...state.visible,[layer]:visible}});
