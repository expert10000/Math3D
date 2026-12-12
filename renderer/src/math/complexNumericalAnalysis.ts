import {
  createAnalysisResultEnvelope,
  structuralHash,
  normalizeAnalysisResultRecord,
  type AnalysisArtifactHandle,
  type AnalysisResultEnvelope,
  type ComplexAnalysisDocument,
  type ComplexContourRecord,
  type ComplexPoint,
  type LegacyLimitedAnalysisResult,
  type ScientificSourceGeneration,
} from "@math3d/core";
import { abs, add, C, isFiniteC, scale, sub, type Complex } from "./complex";
import { complexContourPreflight, createComplexContourBudget, integrateComplexPath, estimateComplexPathWinding, selectComplexContours } from "./complexContourAnalysis";
import { compileComplexExpressionAstPreview } from "./complexExpr";
import { inspectRationalFunction } from "./rationalInspector";

export const COMPLEX_NUMERICAL_ALGORITHM_VERSION = "complex-numerical-lab@2" as const;

export type ComplexNumericalAnalysisOptions = Readonly<{
  document: ComplexAnalysisDocument;
  contourIds?: readonly string[];
  probe?: ComplexPoint;
  tolerance?: number;
  artifacts?: readonly AnalysisArtifactHandle[];
  now?: number;
}>;

const finite = (value: Complex): boolean => Number.isFinite(value.re) && Number.isFinite(value.im);
const sourceOf = (document: ComplexAnalysisDocument): ScientificSourceGeneration => ({
  documentId: document.identity.id,
  revision: document.identity.revision,
  structuralHash: document.identity.structuralHash,
  generation: document.identity.revision,
});

/**
 * Publishes compact F06 evidence for the current C04 source. This deliberately
 * remains numerical: neither a small error nor a recognized rational pole upgrades
 * the record to exact or certified status.
 */
export const publishComplexNumericalAnalysis = (options: ComplexNumericalAnalysisOptions): AnalysisResultEnvelope => {
  const started = options.now ?? performance.now();
  const tolerance = options.tolerance ?? options.document.sampling.tolerance;
  const compiled = compileComplexExpressionAstPreview(options.document.function.normalizedAst, options.document.function.allowedVariables);
  if (!compiled.fn) throw new TypeError(compiled.error?.message ?? "Complex expression cannot be evaluated numerically.");
  const evaluate = (point: ComplexPoint) => compiled.fn!({ z: C(point.re, point.im), u: point.re, v: point.im });
  const probe = options.probe ?? { re: 0.5 * (options.document.domain.re.min + options.document.domain.re.max), im: 0.5 * (options.document.domain.im.min + options.document.domain.im.max) };
  const step = Math.max(1e-6, Math.sqrt(Math.max(tolerance, 1e-14)));
  const derivativeX = scale(sub(evaluate({ re: probe.re + step, im: probe.im }), evaluate({ re: probe.re - step, im: probe.im })), 1 / (2 * step));
  const derivativeYRaw = scale(sub(evaluate({ re: probe.re, im: probe.im + step }), evaluate({ re: probe.re, im: probe.im - step })), 1 / (2 * step));
  const derivativeY = C(derivativeYRaw.im, -derivativeYRaw.re);
  const derivativeDisagreement = finite(derivativeX) && finite(derivativeY) ? abs(sub(derivativeX, derivativeY)) : Number.MAX_VALUE;

  const inspection = inspectRationalFunction(options.document.function.sourceText);
  const poles = inspection?.error ? [] : inspection?.poles ?? [];
  const contourRecords = selectComplexContours(options.document, options.contourIds);
  const contourIds = contourRecords.map(record => record.contourId);
  const preflight = complexContourPreflight(options.document, contourRecords);
  const { nearPole, branchCutCrossings: branchCrossings } = preflight;
  const budget = createComplexContourBudget();
  let refined = C(), quadratureError = 0, complete = contourRecords.length > 0;
  let windingValue = 0, windingCount = 0;
  for (let i = 0; i < contourRecords.length; i++) {
    const contour = contourRecords[i]!;
    const part = integrateComplexPath(preflight.paths[i]!, evaluate, tolerance / contourRecords.length, budget);
    if (part.value && part.error != null) { refined = add(refined, part.value); quadratureError += part.error; }
    else complete = false;
    const aroundOrigin = contour.closed ? estimateComplexPathWinding(preflight.paths[i]!, z => z) : null;
    if (aroundOrigin != null) { windingValue += aroundOrigin; windingCount++; }
  }
  const finiteAggregate = isFiniteC(refined) && Number.isFinite(quadratureError);
  const qualified = complete && finiteAggregate && !nearPole && branchCrossings === 0;
  const samples = budget.evaluations, validSamples = budget.validEvaluations;
  const warnings: string[] = [];
  if (!contourRecords.length) warnings.push("No committed contour is available; contour fields are not computed.");
  if (nearPole) warnings.push("A contour passes near a pole candidate; quadrature may be unstable.");
  if (branchCrossings > 0) warnings.push(`Committed contour crosses the active branch cut ${branchCrossings} time(s).`);
  if (validSamples < samples) warnings.push(`${samples - validSamples} contour samples were non-finite.`);
  if (budget.limited) warnings.push("Contour integration reached its evaluation or subdivision limit; no complete integral is available.");
  if (!finiteAggregate) warnings.push("The aggregate contour estimate exceeds the finite numerical range; no complete integral is available.");
  if (contourRecords.some(contour => !contour.closed)) warnings.push("Open paths are integrated without a closing edge; winding requires a closed contour.");
  const elapsedMs = Math.max(0, (options.now ?? performance.now()) - started);
  return createAnalysisResultEnvelope({
    resultId: `complex-numerical:${options.document.identity.revision}:${options.document.identity.structuralHash.slice(-12)}:${structuralHash({ probe, tolerance, contourIds }).slice(-12)}`,
    status: "numerical",
    provenance: {
      source: sourceOf(options.document),
      operation: {
        type: "complex.numerical-analysis",
        algorithm: "centered finite differences and bounded adaptive Simpson contour quadrature",
        algorithmVersion: COMPLEX_NUMERICAL_ALGORITHM_VERSION,
        parameters: { probe, derivativeStep: step, contourIds, contourCount: contourRecords.length, maximumEvaluations: budget.maximum },
      },
      numericContext: { precision: { decimalDigits: 15 }, tolerance: { absolute: tolerance, relative: tolerance } },
      engine: { name: "Math3D TypeScript numerical kernel", version: "1.0.0" },
      elapsedMs,
    },
    summary: {
      evidence: "numerical-not-proof",
      derivative: { probe, dx: derivativeX, dyAsComplexDerivative: derivativeY, disagreement: derivativeDisagreement },
      poleCandidates: poles.map((pole) => ({ point: pole.point, order: pole.order })),
      contour: {
        count: contourRecords.length,
        samples,
        validSamples,
        qualified,
        integral: qualified ? refined : null,
        errorEstimate: qualified ? quadratureError : null,
        windingAroundOrigin: windingCount === contourRecords.length && windingCount > 0 ? windingValue : null,
        branchCutCrossings: branchCrossings,
        nearPole,
      },
      artifactAvailability: options.artifacts?.length ?? 0,
    },
    warnings,
    diagnostics: [
      { code: "complex.numerical-status", severity: "info", message: "Numerical evidence is approximate and is not an exact proof." },
      ...(nearPole ? [{ code: "complex.near-pole", severity: "warning" as const, message: "Contour proximity to a pole candidate can amplify quadrature error." }] : []),
      ...(branchCrossings ? [{ code: "complex.branch-cut-crossing", severity: "warning" as const, message: "The contour crosses the active branch cut." }] : []),
    ],
    artifacts: options.artifacts ?? [],
  });
};

/** Makes old inline lab values displayable but incapable of claiming F06 authority. */
export const qualifyLegacyComplexNumericalValues = (value: unknown): LegacyLimitedAnalysisResult => {
  const normalized = normalizeAnalysisResultRecord(value);
  if (!normalized.ok || normalized.value.kind !== "legacy-limited") throw new TypeError("Expected an unversioned legacy result.");
  return normalized.value;
};

export const contourRecordFromPoints = (
  contourId: string,
  kind: ComplexContourRecord["kind"],
  points: readonly ComplexPoint[]
): ComplexContourRecord => ({
  contourId,
  kind,
  points,
  center: null,
  radius: null,
  innerRadius: null,
  closed: points.length >= 3 && Math.hypot(points[0]!.re - points[points.length - 1]!.re, points[0]!.im - points[points.length - 1]!.im) <= 1e-8,
  winding: Math.round(estimateComplexPathWinding(points, z => z) ?? 0),
});
