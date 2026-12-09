import { createSplineDefinition } from "@math3d/core/geometry/curve-core/spline/splineCurve";
import { SPLINE_FIT_METHOD, SPLINE_FIT_RESIDUAL_BASIS, SPLINE_FIT_LIMITS, type SplineFitResult } from "@math3d/core/geometry/curve-core/spline/splineFit";
import type { CurveComputationArtifact } from "./curveComputation";

export const SPLINE_FIT_ARTIFACT_FORMAT = "math3d.bspline-fit.f64.v1";
export function packSplineFitResult(fit: SplineFitResult) {
  const d = fit.definition, controls = d.controlPoints.length, samples = fit.residuals.length;
  const knotOffset = controls * 3, parameterOffset = knotOffset + d.knotVector.length, residualOffset = parameterOffset + samples;
  const observationOffset = residualOffset + samples;
  const output = new Float64Array(observationOffset + fit.observations.length);
  d.controlPoints.forEach((p, i) => output.set([p.x, p.y, "z" in p ? p.z : 0], i * 3));
  output.set(d.knotVector, knotOffset); output.set(fit.parameters, parameterOffset); output.set(fit.residuals, residualOffset); output.set(fit.observations, observationOffset);
  return { output, statistics: { format: SPLINE_FIT_ARTIFACT_FORMAT, method: fit.method, residualBasis: fit.residualBasis,
    parameterization: fit.parameterization, sampleCount: samples, controlPoints: controls, degree: d.degree, dimension: d.dimension,
    closed: d.closed, knotOffset, parameterOffset, residualOffset, observationOffset, requestedTolerance: fit.tolerance,
    maximumResidual: fit.maximumResidual, rmsResidual: fit.rmsResidual, residualReported: true, toleranceValidated: true, accepted: fit.accepted }, warnings: fit.warnings };
}

/** Validate the self-describing binary layout before exporting a canonical spline. */
export function unpackSplineFitArtifact(artifact: Pick<CurveComputationArtifact, "statistics" | "output" | "curveId" | "cacheKey" | "warnings">): SplineFitResult {
  const s = artifact.statistics, values = artifact.output;
  const controls = Number(s.controlPoints), count = Number(s.sampleCount), degree = Number(s.degree), dimension = Number(s.dimension);
  if (s.format !== SPLINE_FIT_ARTIFACT_FORMAT || !Number.isSafeInteger(controls) || controls < 2 || controls > SPLINE_FIT_LIMITS.controlPoints
    || !Number.isSafeInteger(count) || count < 2 || count > SPLINE_FIT_LIMITS.samples || !Number.isInteger(degree) || degree < 1 || degree > 3
    || controls <= degree || dimension !== 2 && dimension !== 3 || typeof s.closed !== "boolean"
    || ![s.maximumResidual, s.rmsResidual, s.requestedTolerance].every(v => typeof v === "number" && Number.isFinite(v) && v >= 0)
    || s.method !== SPLINE_FIT_METHOD || s.residualBasis !== SPLINE_FIT_RESIDUAL_BASIS
    || !["provided", "chord-length", "uniform-degenerate"].includes(String(s.parameterization))
    || s.knotOffset !== controls * 3 || s.parameterOffset !== controls * 4 + degree + 1
    || s.residualOffset !== Number(s.parameterOffset) + count || s.observationOffset !== Number(s.residualOffset) + count || values.length !== Number(s.observationOffset) + count * dimension
    || values.some(v => !Number.isFinite(v))) throw new TypeError("Invalid fitted spline artifact.");
  const parameters = values.slice(Number(s.parameterOffset), Number(s.residualOffset)), residuals = values.slice(Number(s.residualOffset), Number(s.observationOffset));
  const observations = values.slice(Number(s.observationOffset));
  if (parameters.some((t, i) => i > 0 && t < parameters[i - 1]) || residuals.some(r => r < 0)) throw new TypeError("Invalid fitted spline residual samples.");
  let maximumResidual = 0, scaledSum = 0;
  residuals.forEach(r => { maximumResidual = Math.max(maximumResidual, r); });
  if (maximumResidual > 0) residuals.forEach(r => { scaledSum += (r / maximumResidual) ** 2; });
  const rmsResidual = maximumResidual * Math.sqrt(scaledSum / count);
  const near = (a: number, b: number) => a === b || Math.abs(a - b) <= Number.EPSILON * 128 * Math.max(a, b);
  if (!near(maximumResidual, Number(s.maximumResidual)) || !near(rmsResidual, Number(s.rmsResidual))
    || s.accepted !== (maximumResidual <= Number(s.requestedTolerance))) throw new TypeError("Fitted spline summary does not match its residual samples.");
  const definition = createSplineDefinition({ id: `${artifact.curveId}:spline-fit:${artifact.cacheKey}`, name: "Fitted B-spline", kind: "b-spline", dimension, degree,
    controlPoints: Array.from({ length: controls }, (_, i) => dimension === 2 ? { x: values[i * 3], y: values[i * 3 + 1] }
      : { x: values[i * 3], y: values[i * 3 + 1], z: values[i * 3 + 2] }), knotVector: Array.from(values.slice(Number(s.knotOffset), Number(s.parameterOffset))), closed: s.closed });
  if (parameters[0] !== definition.domain.tMin || parameters[count - 1] !== definition.domain.tMax) throw new TypeError("Fitted spline sample domain does not match its knots.");
  return { definition, parameters, residuals, observations, maximumResidual, rmsResidual, tolerance: Number(s.requestedTolerance), accepted: s.accepted as boolean,
    parameterization: s.parameterization as SplineFitResult["parameterization"], method: SPLINE_FIT_METHOD, residualBasis: SPLINE_FIT_RESIDUAL_BASIS, warnings: [...artifact.warnings] };
}

export function splineFitExportJson(fit: SplineFitResult, source: Record<string, unknown>): string {
  return JSON.stringify({ schema: "math3d.spline-fit/v1", source, definition: fit.definition, method: fit.method,
    residualBasis: fit.residualBasis, parameterization: fit.parameterization, requestedTolerance: fit.tolerance, accepted: fit.accepted,
    maximumResidual: fit.maximumResidual, rmsResidual: fit.rmsResidual,
    samples: Array.from(fit.parameters, (parameter, i) => ({ parameter, residual: fit.residuals[i], position: Array.from(fit.observations.subarray(i * fit.definition.dimension, (i + 1) * fit.definition.dimension)) })), warnings: fit.warnings }, null, 2);
}

export function downloadSplineFit(fit: SplineFitResult, source: Record<string, unknown>) {
  const url = URL.createObjectURL(new Blob([splineFitExportJson(fit, source)], { type: "application/json" }));
  const link = document.createElement("a"); link.href = url; link.download = "fitted-spline.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
