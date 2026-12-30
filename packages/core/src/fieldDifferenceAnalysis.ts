import type { FieldErrorPolicy, VectorField3DClipBounds, VectorField3DOverlayRegion } from "./vectorField3DDocument";
import type { FieldExplorerDifferenceSlice } from "./fieldExplorerDifferenceSlice";

export const defaultPolicy: FieldErrorPolicy = { metric: "absolute", threshold: 0 };

export function errorSample(metric: FieldErrorPolicy["metric"], value: number,
  a: readonly number[], b: readonly number[]) {
  if (metric === "absolute") return Math.abs(value);
  if (metric === "vector") return Math.hypot(...a.map((x, i) => x - b[i]!));
  const ma = Math.hypot(...a), mb = Math.hypot(...b);
  if (!Number.isFinite(ma) || !Number.isFinite(mb)) return null;
  if (metric === "angular") {
    if (!ma || !mb) return null;
    // Half-angle form is well conditioned near both parallel and antiparallel.
    const u = a.map(x => x / ma), v = b.map(x => x / mb);
    return 2 * Math.atan2(Math.hypot(...u.map((x, i) => x - v[i]!)),
      Math.hypot(...u.map((x, i) => x + v[i]!)));
  }
  const delta = Math.hypot(...a.map((x, i) => x - b[i]!));
  const scale = Math.max(ma, mb);
  const ratio = metric === "relative" ? delta / mb : (delta / scale) / (ma / scale + mb / scale);
  return Number.isFinite(ratio) ? ratio : null;
}

export function summarizeErrors(errors: readonly number[], threshold: number) {
  if (!Number.isFinite(threshold) || threshold < 0 || errors.some(x => !Number.isFinite(x) || x < 0))
    throw new RangeError("Errors and threshold must be finite and nonnegative.");
  if (!errors.length) return null;
  const min = Math.min(...errors), max = Math.max(...errors);
  const bins = Array<number>(max === min ? 1 : 10).fill(0);
  let sum = 0, squares = 0;
  for (const x of errors) {
    const scaled = max ? x / max : 0;
    sum += scaled;
    squares += scaled * scaled;
    const bin = max === min ? 0 : Math.min(9, Math.floor((x - min) / (max - min) * 10));
    bins[bin] = bins[bin]! + 1;
  }
  const count = errors.length;
  const above = (t: number) => errors.filter(x => x > t).length;
  return { min, max, count, mean: max * (sum / count), rms: max * Math.sqrt(squares / count),
    exceed: above(threshold), bins, sweep: [...new Set([0, threshold, max / 4, max / 2, max * .75, max])]
      .sort((a, b) => a - b).map(t => ({ threshold: t, count: above(t) })) };
}

export function analyzeDifference(slice: FieldExplorerDifferenceSlice, policy: FieldErrorPolicy,
  clip: VectorField3DClipBounds, region: VectorField3DOverlayRegion | null) {
  const active = region?.visible ? region : null;
  const mismatch = !!active && (active.normalAxis !== slice.normalAxis ||
    Math.abs(active.fixedCoordinate - slice.fixedCoordinate) > 1e-9);
  const inside = (x: number, [lo, hi]: readonly number[]) => x >= lo! && x <= hi!;
  let missing = 0;
  const cells = slice.values.map((value, i) => {
    if (mismatch || !inside(slice.fixedCoordinate, clip[slice.normalAxis]!)) return null;
    const indices = [Math.floor(i / slice.shape[1]), i % slice.shape[1]];
    if (slice.planeAxes.some((axis, j) => {
      const coordinate = slice.coordinates[j]![indices[j]!]!;
      return !inside(coordinate, clip[axis]!) || active && !inside(coordinate, active.bounds[j]!);
    })) return null;
    const error = errorSample(policy.metric, value, slice.live[i]!, slice.baseline[i]!);
    if (error === null) missing++;
    return { error, exceeds: error !== null && error > policy.threshold };
  });
  const errors = cells.flatMap(cell => cell?.error == null ? [] : [cell.error]);
  return { cells, missing, mismatch, summary: summarizeErrors(errors, policy.threshold),
    unit: policy.metric === "absolute" || policy.metric === "vector" ? slice.unit : policy.metric === "angular" ? "rad" : "1" };
}
