import type { CurvePoint } from "../model";
import { createSplineDefinition, evaluateSpline, evaluateSplineBasisLocal, type CanonicalSplineDefinition } from "./splineCurve";

export const SPLINE_FIT_METHOD = "endpoint-constrained B-spline least squares / banded Givens QR";
export const SPLINE_FIT_RESIDUAL_BASIS = "Euclidean distance at recorded sample parameters";
export const SPLINE_FIT_LIMITS = { samples: 100_001, controlPoints: 25_000, degree: 3 } as const;
export type SplineFitOptions = {
  id: string; name: string; dimension: 2 | 3; degree?: number; controlPoints?: number;
  spacing?:"chord-length"|"centripetal"; tolerance: number; parameters?: readonly number[]; closed?: boolean;
};
export type SplineFitProgress = { fraction: number; phase: string };
export type SplineFitResult = {
  definition: CanonicalSplineDefinition; parameters: Float64Array; residuals: Float64Array; observations: Float64Array;
  maximumResidual: number; rmsResidual: number; tolerance: number; accepted: boolean;
  parameterization: "provided" | "chord-length" | "centripetal" | "uniform-degenerate";
  method: typeof SPLINE_FIT_METHOD; residualBasis: typeof SPLINE_FIT_RESIDUAL_BASIS; warnings: string[];
};
const valueAt = (p: CurvePoint, axis: number) => axis === 0 ? p.x : axis === 1 ? p.y : "z" in p ? p.z : 0;
const pointAt = (values: number[], dimension: 2 | 3): CurvePoint => dimension === 2
  ? { x: values[0], y: values[1] } : { x: values[0], y: values[1], z: values[2] };

/** Fixed-parameter least squares, not nearest-point fitting or a global error bound.
 * Sorted B-spline supports keep QR banded; no dense N-by-M matrix or normal
 * equations are formed. The generator lets worker callers yield and cancel. */
export function* fitSplineToPointsSteps(points: readonly CurvePoint[], options: SplineFitOptions): Generator<SplineFitProgress, SplineFitResult> {
  const n = points.length, dim = options.dimension;
  if (n < 2 || n > SPLINE_FIT_LIMITS.samples) throw new Error(`Spline fitting requires 2–${SPLINE_FIT_LIMITS.samples} samples.`);
  if (dim !== 2 && dim !== 3) throw new Error("Spline fitting dimension must be two or three.");
  if (!Number.isFinite(options.tolerance) || options.tolerance < 0) throw new Error("Spline fit tolerance must be finite and nonnegative.");
  if (options.closed && Math.hypot(...Array.from({ length: dim }, (_, axis) => valueAt(points[0], axis) - valueAt(points[n - 1], axis))) > options.tolerance) throw new Error("Closed spline fitting requires matching endpoint observations within tolerance.");
  const observations = new Float64Array(n * dim);
  const min = new Array<number>(dim).fill(Infinity), max = new Array<number>(dim).fill(-Infinity);
  for (let i = 0; i < n; i++) {
    for (let axis = 0; axis < dim; axis++) {
      const value = valueAt(points[i], axis);
      if (!Number.isFinite(value) || dim === 3 && !("z" in points[i])) throw new Error("Spline fit positions must be finite and match the dimension.");
      observations[i * dim + axis] = value;
      min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value);
    }
    if (i % 1024 === 0) yield { fraction: 0.05 * i / n, phase: "validating fit samples" };
  }
  const center = min.map((value, axis) => value / 2 + max[axis] / 2);
  let scale = 0;
  for (let axis = 0; axis < dim; axis++) scale = Math.max(scale, Math.abs(max[axis] - center[axis]), Math.abs(min[axis] - center[axis]));
  if (scale === 0) scale = 1;
  const coordinates = new Float64Array(n * dim);
  for (let i = 0; i < n; i++) for (let axis = 0; axis < dim; axis++) coordinates[i * dim + axis] = (observations[i * dim + axis] - center[axis]) / scale;
  const parameters = new Float64Array(n), us = new Float64Array(n);
  let parameterization: SplineFitResult["parameterization"] = options.spacing ?? "chord-length";
  if (options.parameters) {
    if (options.parameters.length !== n || options.parameters.some((t, i) => !Number.isFinite(t) || i > 0 && t <= options.parameters![i - 1])) throw new Error("Spline fit parameters must be finite, strictly increasing, and match the samples.");
    parameters.set(options.parameters); parameterization = "provided";
    const span = parameters[n - 1] - parameters[0];
    if (!Number.isFinite(span) || span <= 0) throw new Error("Spline fit parameter extent is not representable.");
    parameters.forEach((t, i) => { us[i] = (t - parameters[0]) / span; });
  } else {
    for (let i = 1; i < n; i++) {
      let squared = 0;
      for (let axis = 0; axis < dim; axis++) squared += (coordinates[i * dim + axis] - coordinates[(i - 1) * dim + axis]) ** 2;
      us[i] = us[i - 1] + (options.spacing==="centripetal"?Math.sqrt(Math.sqrt(squared)):Math.sqrt(squared));
    }
    const total = us[n - 1];
    if (total === 0) parameterization = "uniform-degenerate";
    for (let i = 0; i < n; i++) parameters[i] = us[i] = total > 0 ? us[i] / total : i / (n - 1);
  }
  us[0] = 0; us[n - 1] = 1;
  const distinct = Array.from(us).filter((t, i) => i === 0 || t > us[i - 1]);
  const degree = options.degree ?? Math.min(3, distinct.length - 1, (options.controlPoints ?? Infinity) - 1);
  if (!Number.isInteger(degree) || degree < 1 || degree > SPLINE_FIT_LIMITS.degree) throw new Error("Spline fit degree must be an integer from one to three.");
  const count = options.controlPoints ?? Math.min(distinct.length, Math.max(degree + 1, Math.min(64, Math.ceil(Math.sqrt(n)))));
  if (!Number.isInteger(count) || count <= degree || count > Math.min(distinct.length, SPLINE_FIT_LIMITS.controlPoints)) throw new Error("Spline control count must be at least degree + 1, no greater than distinct sample parameters, and within the fit budget.");
  const knots = Array.from({ length: count + degree + 1 }, (_, i) => {
    if (i <= degree) return 0;
    if (i >= count) return 1;
    if (count === distinct.length) {
      // Standard averaged interpolation knots avoid ill-conditioning when every
      // distinct observation has its own control point on an irregular grid.
      let sum = 0;
      for (let j = i - degree; j < i; j++) sum += distinct[j];
      return sum / degree;
    }
    const source = (i - degree) / (count - degree) * (distinct.length - 1), left = Math.floor(source), alpha = source - left;
    return distinct[left] * (1 - alpha) + distinct[Math.min(distinct.length - 1, left + 1)] * alpha;
  });
  const shell = createSplineDefinition({ id: options.id, name: options.name, kind: "b-spline", dimension: dim, degree,
    controlPoints: Array.from({ length: count }, () => pointAt(new Array(dim).fill(0), dim)), knotVector: knots });
  const free = count - 2, width = degree + 1;
  const r = new Float64Array(free * width), rhs = new Float64Array(free * dim);
  for (let i = 0; i < n; i++) {
    const local = evaluateSplineBasisLocal(shell, us[i]);
    const target = Array.from(coordinates.subarray(i * dim, (i + 1) * dim));
    local.values.forEach((coefficient, j) => {
      const control = local.start + j;
      if (control === 0 || control === count - 1) for (let axis = 0; axis < dim; axis++) target[axis] -= coefficient * coordinates[(control === 0 ? 0 : n - 1) * dim + axis];
    });
    const lo = Math.max(1, local.start), hi = Math.min(count - 2, local.start + degree);
    const row = Array.from({ length: Math.max(0, hi - lo + 1) }, (_, j) => local.values[lo + j - local.start]);
    // Previously accumulated rows never extend beyond this sorted row's support.
    for (let control = lo; control <= hi; control++) {
      const j = control - 1, entry = row[control - lo];
      if (entry === 0) continue;
      const diagonal = r[j * width], magnitude = Math.hypot(diagonal, entry), cosine = diagonal / magnitude, sine = entry / magnitude;
      for (let column = control; column <= hi; column++) {
        const index = j * width + column - control, old = r[index], incoming = row[column - lo];
        r[index] = cosine * old + sine * incoming; row[column - lo] = -sine * old + cosine * incoming;
      }
      for (let axis = 0; axis < dim; axis++) {
        const index = j * dim + axis, old = rhs[index];
        rhs[index] = cosine * old + sine * target[axis]; target[axis] = -sine * old + cosine * target[axis];
      }
    }
    if (i % 512 === 0) yield { fraction: 0.05 + 0.6 * i / n, phase: "solving banded spline least squares" };
  }
  let maxDiagonal = 0;
  for (let j = 0; j < free; j++) maxDiagonal = Math.max(maxDiagonal, Math.abs(r[j * width]));
  const controls = new Float64Array(count * dim);
  controls.set(coordinates.subarray(0, dim)); controls.set(coordinates.subarray((n - 1) * dim), (count - 1) * dim);
  for (let j = free - 1; j >= 0; j--) {
    if (Math.abs(r[j * width]) <= Number.EPSILON * 64 * maxDiagonal) throw new Error("Spline fit is rank deficient; reduce the control count or revise the sample parameters.");
    for (let axis = 0; axis < dim; axis++) {
      let value = rhs[j * dim + axis];
      for (let k = 1; k <= degree && j + k < free; k++) value -= r[j * width + k] * controls[(j + k + 1) * dim + axis];
      controls[(j + 1) * dim + axis] = value / r[j * width];
    }
    if (j % 1024 === 0) yield { fraction: 0.65 + 0.05 * (free - j) / Math.max(1, free), phase: "recovering spline controls" };
  }
  const first = parameters[0], last = parameters[n - 1];
  const definition = createSplineDefinition({ id: options.id, name: options.name, kind: "b-spline", dimension: dim, degree,
    controlPoints: Array.from({ length: count }, (_, i) => pointAt(Array.from({ length: dim }, (_, axis) => center[axis] + scale * controls[i * dim + axis]), dim)),
    knotVector: knots.map(u => u === 0 ? first : u === 1 ? last : first + (last - first) * u), closed: options.closed });
  // Retain exact endpoint positions after normalization and reconstruction.
  definition.controlPoints[0] = pointAt(Array.from(observations.subarray(0, dim)), dim);
  definition.controlPoints[count - 1] = pointAt(Array.from(observations.subarray((n - 1) * dim)), dim);
  const residuals = new Float64Array(n);
  let maximumResidual = 0;
  for (let i = 0; i < n; i++) {
    const point = evaluateSpline(definition, parameters[i]);
    const differences = Array.from({ length: dim }, (_, axis) => valueAt(point, axis) - observations[i * dim + axis]);
    const error = Math.hypot(...differences);
    if (!Number.isFinite(error)) throw new Error("Spline residual is not representable; rescale the source coordinates.");
    residuals[i] = error; maximumResidual = Math.max(maximumResidual, error);
    if (i % 512 === 0) yield { fraction: 0.7 + 0.3 * i / n, phase: "measuring spline residuals" };
  }
  const sumScaledSquared = maximumResidual === 0 ? 0 : residuals.reduce((sum, error) => sum + (error / maximumResidual) ** 2, 0);
  const rmsResidual = maximumResidual * Math.sqrt(sumScaledSquared / n);
  if (!Number.isFinite(rmsResidual)) throw new Error("Spline RMS residual is not representable.");
  const accepted = maximumResidual <= options.tolerance;
  const warnings = ["Residuals are measured at recorded sample parameters; they are not a global curve-error or nearest-point bound."];
  if (!accepted) warnings.push(`Measured maximum residual ${maximumResidual} exceeds requested tolerance ${options.tolerance}.`);
  if (definition.closed) warnings.push("The fitted basis is clamped; periodic derivative continuity at the seam is not constrained.");
  yield { fraction: 1, phase: "spline fit measured" };
  return { definition, parameters, residuals, observations, maximumResidual, rmsResidual, tolerance: options.tolerance, accepted,
    parameterization, method: SPLINE_FIT_METHOD, residualBasis: SPLINE_FIT_RESIDUAL_BASIS, warnings };
}

export function fitSplineToPoints(points: readonly CurvePoint[], options: SplineFitOptions): SplineFitResult {
  const steps = fitSplineToPointsSteps(points, options);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}
