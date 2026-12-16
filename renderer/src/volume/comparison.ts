import type { AnalysisIdentity, AnalysisResult, AnalysisResultStore } from "../analysis/contracts";
import { createAnalysisResultStore, getAnalysisResult, upsertAnalysisResult } from "../analysis/resultStore";
import type { VolumeGrid } from "../scene/datasets";
import { sampleVolumeGridAtIndex } from "../scene/volume/volumeSampling";
import type { VolumeObject, VolumeStorageRef } from "./contracts";
import type { IntegerVolumeLabelMap } from "./segmentation";
import { volumeGridIndexToWorld, volumeIndexInside, volumeWorldToGridIndex } from "./spatial";
import { VolumeTypedArrayStore } from "./typedArrayStore";

export type VolumeAlignmentPolicy = "exact-grid" | "resample-b-to-a" | "common-target-grid" | "reject-incompatible";
export type VolumeComparisonView = "a-b" | "a-difference" | "overlay" | "checkerboard" | "synchronized-probe";
export type VolumeComparisonInput = { volume: VolumeObject; grid: VolumeGrid };
export type VolumeComparisonNorms = { l1: number | null; l2: number | null; linfinity: number | null; rmse: number | null };
export const VOLUME_COMPARISON_NORM_LABELS: Record<keyof VolumeComparisonNorms, string> = {
  l1: "L1", l2: "L2", linfinity: "L∞", rmse: "RMSE",
};
export const VOLUME_COMPARISON_CHANGE_MASK = { unchanged: 0, changed: 1, unpaired: 2 } as const;
export const VOLUME_COMPARISON_NO_PAIRS = "No finite A/B pairs on the comparison grid.";
export type VolumeComparisonMetrics = {
  finitePairCount: number;
  missingPairCount: number;
  finitePairFraction: number;
  signedMeanDifference: number | null;
  absoluteMeanDifference: number | null;
  relativeMeanDifference: number | null;
  norms: VolumeComparisonNorms;
  normsOutsideRange: (keyof VolumeComparisonNorms)[];
  correlation: number | null;
  changedVoxelCount: number;
  unchangedVoxelCount: number;
  changedFraction: number | null;
  unavailableReason: string | null;
};
type VolumeComparisonCoordinates = {
  coordinateSystem: string;
  targetPositionUnits: string;
  valueUnits: string;
  volumeA: { positionUnits: string; scaleToTarget: number };
  volumeB: { positionUnits: string; scaleToTarget: number };
};
const PEARSON_METHOD = "centered-scaled-pearson";
export const VOLUME_PEARSON_METHOD_LABEL = "Pearson on centered, scaled finite pairs";
export type VolumeComparisonProvenance = {
  volumeA: { id: string; volumeRevision: number; sampledGridRevision: number };
  volumeB: { id: string; volumeRevision: number; sampledGridRevision: number };
  alignmentPolicy: VolumeAlignmentPolicy;
  interpolation: "none" | "trilinear";
  coordinates: VolumeComparisonCoordinates;
  correlation: { method: typeof PEARSON_METHOD; unavailableReason: string | null };
  changeMaskCodes: typeof VOLUME_COMPARISON_CHANGE_MASK;
  target: { dimensions: [number, number, number]; origin: [number, number, number]; spacing: [number, number, number]; direction: number[] };
  createdAt: number;
};
export type VolumeComparisonFieldRefs = {
  alignedB: VolumeStorageRef;
  signedDifference: VolumeStorageRef;
  absoluteDifference: VolumeStorageRef;
  relativeDifference: VolumeStorageRef;
  changeMask: VolumeStorageRef;
};
export type VolumeComparisonSummary = {
  metrics: VolumeComparisonMetrics;
  fields: VolumeComparisonFieldRefs;
  provenance: VolumeComparisonProvenance;
  changeThreshold: number;
};
export type VolumeLabelOverlap = { label: number; aCount: number; bCount: number; intersection: number; union: number; dice: number; jaccard: number; changedVoxelCount: number };
export type VolumeLabelComparison = {
  totalVoxels: number;
  unchangedVoxels: number;
  changedVoxels: number;
  confusion: Array<{ labelA: number; labelB: number; count: number }>;
  labels: VolumeLabelOverlap[];
  alignmentPolicy: "exact-grid";
};
export type VolumeComparisonIdentity = AnalysisIdentity & {
  volumeAId: string;
  volumeARevision: number;
  volumeBId: string;
  volumeBRevision: number;
};
export type VolumeComparisonResultStore = AnalysisResultStore<"volume-comparison", VolumeComparisonIdentity>;
export type VolumeComparisonResult = AnalysisResult<VolumeComparisonSummary, "volume-comparison", VolumeComparisonIdentity>;

const sameNumbers = (a: readonly number[] | undefined, b: readonly number[] | undefined, fallback: readonly number[],
  tolerance = (_a: number, _b: number) => 1e-12) => {
  const left = a ?? fallback;
  const right = b ?? fallback;
  return left.length === right.length && left.every((value, index) =>
    Number.isFinite(value) && Number.isFinite(right[index]) && Math.abs(value - right[index]) <= tolerance(value, right[index]));
};
// Keep conversion roundoff tolerance proportional to coordinates that may be expressed in very small units.
const positionTolerance = (a: number, b: number) => Math.min(1e-12, (8 * Number.EPSILON) * Math.max(Math.abs(a), Math.abs(b)));
export const volumeGridsExactlyAligned = (a: VolumeGrid, b: VolumeGrid): boolean =>
  a.dims.every((value, index) => value === b.dims[index]) &&
  sameNumbers(a.origin, b.origin, [0, 0, 0], positionTolerance) &&
  sameNumbers(a.spacing, b.spacing, [1, 1, 1], positionTolerance) &&
  sameNumbers(a.direction, b.direction, [1, 0, 0, 0, 1, 0, 0, 0, 1]) &&
  (a.centering ?? "point") === (b.centering ?? "point");

const cloneGridGeometry = (grid: VolumeGrid): Omit<VolumeGrid, "scalars"> => ({
  dims: [...grid.dims],
  origin: [...(grid.origin ?? [0, 0, 0])],
  spacing: [...(grid.spacing ?? [1, 1, 1])],
  direction: [...(grid.direction ?? [1, 0, 0, 0, 1, 0, 0, 0, 1])],
  centering: grid.centering ?? "point",
});
const resampleTo = (source: VolumeGrid, target: Omit<VolumeGrid, "scalars">): Float32Array | Float64Array => {
  const count = target.dims[0] * target.dims[1] * target.dims[2];
  const values = source.scalars instanceof Float64Array ? new Float64Array(count) : new Float32Array(count);
  const targetGrid: VolumeGrid = { ...target, scalars: values };
  for (let z = 0; z < target.dims[2]; z += 1) {
    for (let y = 0; y < target.dims[1]; y += 1) {
      for (let x = 0; x < target.dims[0]; x += 1) {
        const index = x + target.dims[0] * (y + target.dims[1] * z);
        const world = volumeGridIndexToWorld(targetGrid, [x, y, z]);
        const sourceIndex = volumeWorldToGridIndex(source, world);
        values[index] = volumeIndexInside(source.dims, sourceIndex)
          ? sampleVolumeGridAtIndex(source, sourceIndex, "linear", "clamp")
          : Number.NaN;
      }
    }
  }
  return values;
};
export const alignVolumePair = (
  a: VolumeGrid,
  b: VolumeGrid,
  policy: VolumeAlignmentPolicy,
  commonTarget?: Omit<VolumeGrid, "scalars">,
): { target: Omit<VolumeGrid, "scalars">; a: Float32Array | Float64Array; b: Float32Array | Float64Array; interpolation: "none" | "trilinear" } => {
  const exact = volumeGridsExactlyAligned(a, b);
  if (policy === "exact-grid" || policy === "reject-incompatible") {
    if (!exact) throw new Error(`Volume grids are incompatible under ${policy}; choose an explicit resampling policy.`);
    return { target: cloneGridGeometry(a), a: a.scalars.slice(), b: b.scalars.slice(), interpolation: "none" };
  }
  if (policy === "resample-b-to-a") {
    return { target: cloneGridGeometry(a), a: a.scalars.slice(), b: exact ? b.scalars.slice() : resampleTo(b, cloneGridGeometry(a)), interpolation: exact ? "none" : "trilinear" };
  }
  if (!commonTarget) throw new Error("Common-target comparison requires an explicit target grid.");
  const count = commonTarget.dims[0] * commonTarget.dims[1] * commonTarget.dims[2];
  if (!Number.isSafeInteger(count) || count <= 0) throw new Error("Common comparison target dimensions are invalid.");
  return { target: cloneGridGeometry({ ...commonTarget, scalars: new Float32Array(count) }), a: resampleTo(a, commonTarget), b: resampleTo(b, commonTarget), interpolation: "trilinear" };
};

const storage = (handle: string, data: Float32Array | Float64Array | Uint8Array): VolumeStorageRef => ({
  handle,
  byteLength: data.byteLength,
  elementCount: data.length,
  scalarType: data instanceof Uint8Array ? "uint8" : data instanceof Float64Array ? "float64" : "float32",
  components: 1,
  ownership: "managed-memory",
});

const lengthInMetres = new Map([
  ["km", 1e3], ["m", 1], ["cm", 1e-2], ["mm", 1e-3],
  ["µm", 1e-6], ["μm", 1e-6], ["um", 1e-6], ["nm", 1e-9],
]);

function positionScale(from: string, to: string): number {
  if (from === to) return 1;
  const source = lengthInMetres.get(from), target = lengthInMetres.get(to);
  if (source === undefined || target === undefined) {
    throw new Error(`Volume Compare cannot convert position units “${from}” to “${to}”. Use matching units or supported metric lengths.`);
  }
  return source / target;
}

function comparisonCoordinates(a: VolumeObject, b: VolumeObject, targetPositionUnits: string): VolumeComparisonCoordinates {
  const left = a.spatial, right = b.spatial;
  if (left.coordinateSystem !== right.coordinateSystem) {
    throw new Error(`Volume Compare requires matching coordinate systems. A uses “${left.coordinateSystem}” and B uses “${right.coordinateSystem}”.`);
  }
  if (left.valueUnits !== right.valueUnits) {
    throw new Error(`Volume Compare requires matching scalar units. A uses “${left.valueUnits}” and B uses “${right.valueUnits}”.`);
  }
  return {
    coordinateSystem: left.coordinateSystem,
    targetPositionUnits,
    valueUnits: left.valueUnits,
    volumeA: { positionUnits: left.positionUnits, scaleToTarget: positionScale(left.positionUnits, targetPositionUnits) },
    volumeB: { positionUnits: right.positionUnits, scaleToTarget: positionScale(right.positionUnits, targetPositionUnits) },
  };
}

function gridInComparisonUnits(grid: VolumeGrid, scale: number): VolumeGrid {
  if (scale === 1) return grid;
  const convert = (tuple: [number, number, number]) => tuple.map(value => {
    const converted = value * scale;
    if (!Number.isFinite(converted) || (value !== 0 && converted === 0)) {
      throw new Error("The converted Volume grid origin or spacing is outside numeric range.");
    }
    return converted;
  }) as [number, number, number];
  return { ...grid, origin: convert(grid.origin ?? [0, 0, 0]), spacing: convert(grid.spacing ?? [1, 1, 1]) };
}

type PairedRange = { minimum: number; maximum: number };

function normalizePairedRange({ minimum, maximum }: PairedRange) {
  // Halving both endpoints keeps an opposite-sign Float64 span finite.
  const scale = Number.isFinite(maximum - minimum) ? 1 : 0.5;
  const origin = minimum * scale, span = maximum * scale - origin;
  return (value: number) => (value * scale - origin) / span;
}

function pairedPearson(a: Float32Array | Float64Array, b: Float32Array | Float64Array,
  finitePairCount: number, aRange: PairedRange, bRange: PairedRange): { value: number | null; unavailableReason: string | null } {
  if (finitePairCount < 2) return { value: null, unavailableReason: "Pearson correlation requires at least two finite pairs." };
  if (aRange.minimum === aRange.maximum || bRange.minimum === bRange.maximum) {
    return { value: null, unavailableReason: "At least one volume is constant over the finite pairs." };
  }
  const normalizeA = normalizePairedRange(aRange), normalizeB = normalizePairedRange(bRange);
  let count = 0, meanA = 0, meanB = 0, varianceA = 0, varianceB = 0, covariance = 0;
  for (let index = 0; index < a.length; index += 1) {
    const av = a[index], bv = b[index];
    if (!Number.isFinite(av) || !Number.isFinite(bv)) continue;
    const x = normalizeA(av), y = normalizeB(bv);
    count += 1;
    const deltaA = x - meanA, deltaB = y - meanB;
    meanA += deltaA / count;
    meanB += deltaB / count;
    varianceA += deltaA * (x - meanA);
    varianceB += deltaB * (y - meanB);
    covariance += deltaA * (y - meanB);
  }
  const value = covariance / Math.sqrt(varianceA * varianceB);
  if (!Number.isFinite(value)) return { value: null, unavailableReason: "The paired variance is outside the representable range." };
  // The centered products are bounded. Limit only the remaining roundoff at ±1.
  return { value: Math.max(-1, Math.min(1, value)), unavailableReason: null };
}

export const compareVolumes = (args: {
  a: VolumeComparisonInput;
  b: VolumeComparisonInput;
  alignment: VolumeAlignmentPolicy;
  store: VolumeTypedArrayStore;
  /** Common-target geometry is expressed in B's position units unless another target unit is supplied. */
  commonTarget?: Omit<VolumeGrid, "scalars"> & { positionUnits?: string };
  changeThreshold?: number;
  relativeEpsilon?: number;
  now?: number;
}): VolumeComparisonSummary => {
  const targetUnits = args.alignment === "common-target-grid"
    ? args.commonTarget?.positionUnits ?? args.b.volume.spatial.positionUnits
    : args.a.volume.spatial.positionUnits;
  const coordinates = comparisonCoordinates(args.a.volume, args.b.volume, targetUnits);
  const aligned = alignVolumePair(
    gridInComparisonUnits(args.a.grid, coordinates.volumeA.scaleToTarget),
    gridInComparisonUnits(args.b.grid, coordinates.volumeB.scaleToTarget),
    args.alignment,
    args.commonTarget,
  );
  const count = aligned.a.length;
  const signed = aligned.a instanceof Float64Array || aligned.b instanceof Float64Array
    ? new Float64Array(count) : new Float32Array(count);
  const absolute = new Float32Array(count);
  const relative = new Float32Array(count);
  const changeMask = new Uint8Array(count);
  const threshold = Math.max(0, args.changeThreshold ?? 0);
  const epsilon = Math.max(Number.EPSILON, args.relativeEpsilon ?? 1e-12);
  signed.fill(Number.NaN); absolute.fill(Number.NaN); relative.fill(Number.NaN);
  let finitePairCount = 0, missingPairCount = 0, signedSum = 0, relativeSum = 0;
  let scale = 0, scaledSignedSum = 0, scaledAbsoluteSum = 0, scaledSquares = 0;
  let differenceUnit = 1;
  let changedVoxelCount = 0;
  const aRange = { minimum: Infinity, maximum: -Infinity }, bRange = { minimum: Infinity, maximum: -Infinity };
  for (let index = 0; index < count; index += 1) {
    const av = aligned.a[index]; const bv = aligned.b[index];
    if (!Number.isFinite(av) || !Number.isFinite(bv)) {
      changeMask[index] = VOLUME_COMPARISON_CHANGE_MASK.unpaired;
      missingPairCount += 1;
      continue;
    }
    const difference = bv - av;
    const magnitude = Math.abs(difference);
    const denominator = Math.max(Math.abs(av), epsilon);
    const representable = Number.isFinite(difference);
    let workingDifference = difference / differenceUnit;
    if (!representable) {
      // The exact difference of finite operands fits in half units. A norm that
      // averages several pairs may still fit in the original units.
      if (differenceUnit === 1) {
        scale /= 2;
        differenceUnit = 2;
      }
      workingDifference = bv / 2 - av / 2;
    }
    const workingMagnitude = Math.abs(workingDifference);
    if (workingMagnitude > scale) {
      const ratio = scale / workingMagnitude;
      scaledSignedSum *= ratio;
      scaledAbsoluteSum *= ratio;
      scaledSquares *= ratio * ratio;
      scale = workingMagnitude;
    }
    if (scale > 0) {
      const normalized = workingDifference / scale;
      scaledSignedSum += normalized;
      scaledAbsoluteSum += Math.abs(normalized);
      scaledSquares += normalized * normalized;
    }
    const relativeValue = representable ? magnitude / denominator : (workingMagnitude / denominator) * 2;
    if (representable) {
      signed[index] = difference;
      absolute[index] = magnitude;
    }
    relative[index] = relativeValue;
    finitePairCount += 1;
    signedSum += difference;
    relativeSum += relativeValue;
    aRange.minimum = Math.min(aRange.minimum, av);
    aRange.maximum = Math.max(aRange.maximum, av);
    bRange.minimum = Math.min(bRange.minimum, bv);
    bRange.maximum = Math.max(bRange.maximum, bv);
    if (magnitude > threshold) { changeMask[index] = VOLUME_COMPARISON_CHANGE_MASK.changed; changedVoxelCount += 1; }
  }
  const restoreScale = (normalized: number): number | null => {
    const value = (scale * normalized) * differenceUnit;
    return Number.isFinite(value) ? value : null;
  };
  const norms: VolumeComparisonNorms = finitePairCount ? {
    l1: restoreScale(scaledAbsoluteSum), l2: restoreScale(Math.sqrt(scaledSquares)), linfinity: restoreScale(1),
    rmse: restoreScale(Math.sqrt(scaledSquares / finitePairCount)),
  } : { l1: null, l2: null, linfinity: null, rmse: null };
  const normsOutsideRange = finitePairCount
    ? (Object.keys(norms) as (keyof VolumeComparisonNorms)[]).filter(key => norms[key] === null)
    : [];
  const correlation = pairedPearson(aligned.a, aligned.b, finitePairCount, aRange, bRange);
  const stamp = args.now ?? Date.now();
  const prefix = `volume-compare:${args.a.volume.identity.volumeId}@${args.a.volume.identity.volumeRevision}:${args.b.volume.identity.volumeId}@${args.b.volume.identity.volumeRevision}:${stamp}`;
  const bind = (name: string, data: Float32Array | Float64Array | Uint8Array) => { const ref = storage(`${prefix}:${name}`, data); args.store.bind(`${prefix}:${name}`, ref, data); return ref; };
  return {
    metrics: {
      finitePairCount,
      missingPairCount,
      finitePairFraction: count ? finitePairCount / count : 0,
      signedMeanDifference: finitePairCount ? Number.isFinite(signedSum) ? signedSum / finitePairCount
        : restoreScale(scaledSignedSum / finitePairCount) : null,
      absoluteMeanDifference: finitePairCount ? restoreScale(scaledAbsoluteSum / finitePairCount) : null,
      relativeMeanDifference: finitePairCount && Number.isFinite(relativeSum) ? relativeSum / finitePairCount : null,
      norms,
      normsOutsideRange,
      correlation: correlation.value,
      changedVoxelCount,
      unchangedVoxelCount: finitePairCount - changedVoxelCount,
      changedFraction: finitePairCount ? changedVoxelCount / finitePairCount : null,
      unavailableReason: finitePairCount ? null : VOLUME_COMPARISON_NO_PAIRS,
    },
    fields: { alignedB: bind("aligned-b", aligned.b), signedDifference: bind("signed-difference", signed), absoluteDifference: bind("absolute-difference", absolute), relativeDifference: bind("relative-difference", relative), changeMask: bind("change-mask", changeMask) },
    provenance: {
      volumeA: { id: args.a.volume.identity.volumeId, volumeRevision: args.a.volume.identity.volumeRevision, sampledGridRevision: args.a.volume.identity.sampledGridRevision },
      volumeB: { id: args.b.volume.identity.volumeId, volumeRevision: args.b.volume.identity.volumeRevision, sampledGridRevision: args.b.volume.identity.sampledGridRevision },
      alignmentPolicy: args.alignment,
      interpolation: aligned.interpolation,
      coordinates,
      correlation: { method: PEARSON_METHOD, unavailableReason: correlation.unavailableReason },
      changeMaskCodes: VOLUME_COMPARISON_CHANGE_MASK,
      target: { dimensions: [...aligned.target.dims], origin: [...(aligned.target.origin ?? [0,0,0])], spacing: [...(aligned.target.spacing ?? [1,1,1])], direction: [...(aligned.target.direction ?? [1,0,0,0,1,0,0,0,1])] },
      createdAt: stamp,
    },
    changeThreshold: threshold,
  };
};

export const compareVolumeLabels = (a: IntegerVolumeLabelMap, b: IntegerVolumeLabelMap, alignment: VolumeAlignmentPolicy = "exact-grid"): VolumeLabelComparison => {
  if (alignment !== "exact-grid") throw new Error("Categorical label comparisons require exact-grid alignment; interpolation is forbidden.");
  if (a.dimensions.some((value, index) => value !== b.dimensions[index])) throw new Error("Categorical label grids are incompatible.");
  if (a.data.length !== a.dimensions.reduce((product, n) => product * n, 1) || b.data.length !== a.data.length)
    throw new Error("Categorical label payloads do not match the grid dimensions.");
  const confusion = new Map<string, number>(); let unchangedVoxels = 0;
  const labels = new Set<number>();
  const countsA = new Map<number, number>(); const countsB = new Map<number, number>(); const intersections = new Map<number, number>();
  for (let index = 0; index < a.data.length; index += 1) {
    const av = a.data[index]; const bv = b.data[index]; labels.add(av); labels.add(bv); if (av === bv) unchangedVoxels += 1;
    countsA.set(av, (countsA.get(av) ?? 0) + 1); countsB.set(bv, (countsB.get(bv) ?? 0) + 1);
    if (av === bv) intersections.set(av, (intersections.get(av) ?? 0) + 1);
    const key = `${av}:${bv}`; confusion.set(key, (confusion.get(key) ?? 0) + 1);
  }
  const overlap = [...labels].filter(label => label !== 0).sort((left, right) => left - right).map(label => {
    const aCount = countsA.get(label) ?? 0; const bCount = countsB.get(label) ?? 0; const intersection = intersections.get(label) ?? 0;
    const union = aCount + bCount - intersection;
    return { label, aCount, bCount, intersection, union, dice: aCount + bCount ? 2 * intersection / (aCount + bCount) : 1, jaccard: union ? intersection / union : 1, changedVoxelCount: aCount + bCount - 2 * intersection };
  });
  return { totalVoxels: a.data.length, unchangedVoxels, changedVoxels: a.data.length - unchangedVoxels, confusion: [...confusion].map(([key, count]) => { const [labelA, labelB] = key.split(":").map(Number); return { labelA, labelB, count }; }).sort((left, right) => left.labelA - right.labelA || left.labelB - right.labelB), labels: overlap, alignmentPolicy: "exact-grid" };
};

export const createVolumeComparisonIdentity = (a: VolumeObject, b: VolumeObject): VolumeComparisonIdentity => ({
  key: `volume-comparison:${a.identity.volumeId}@${a.identity.volumeRevision}:${b.identity.volumeId}@${b.identity.volumeRevision}`,
  revision: `${a.identity.volumeRevision}:${a.identity.sampledGridRevision}|${b.identity.volumeRevision}:${b.identity.sampledGridRevision}`,
  label: `${a.identity.label} ↔ ${b.identity.label}`,
  sourceLabel: `${a.identity.volumeId}|${b.identity.volumeId}`,
  volumeAId: a.identity.volumeId,
  volumeARevision: a.identity.volumeRevision,
  volumeBId: b.identity.volumeId,
  volumeBRevision: b.identity.volumeRevision,
});
export const createVolumeComparisonResultStore = (): VolumeComparisonResultStore => createAnalysisResultStore<"volume-comparison", VolumeComparisonIdentity>();
export const publishVolumeComparison = (store: VolumeComparisonResultStore, a: VolumeObject, b: VolumeObject, summary: VolumeComparisonSummary): VolumeComparisonResultStore => upsertAnalysisResult(store, { identity: createVolumeComparisonIdentity(a,b), kind: "volume-comparison", parameters: { alignment: summary.provenance.alignmentPolicy, changeThreshold: summary.changeThreshold, volumeARevision: a.identity.volumeRevision, volumeBRevision: b.identity.volumeRevision }, payload: summary, backend: "Math3D Volume Compare", now: summary.provenance.createdAt }, { lineageKey: identity => `${identity.volumeAId}|${identity.volumeBId}`, maxResults: 24, maxHistory: 96 });
export const getVolumeComparisonResult = (store: VolumeComparisonResultStore, a: VolumeObject, b: VolumeObject): VolumeComparisonResult | null => getAnalysisResult<VolumeComparisonSummary,"volume-comparison",VolumeComparisonIdentity>(store,createVolumeComparisonIdentity(a,b),"volume-comparison");
