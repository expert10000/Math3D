import { createAnalysisResultEnvelope, type AnalysisResultEnvelope } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import type { Graph2DDocument } from "./graph2dDocument";
import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import type { ScientificSourceGeneration } from "./scientificJobs";

export const GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION = "2" as const;
export const GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE = 1e-8;
const GRID_CELLS = 256;
// An independently split Simpson rule breaks the uniform quarter-cell sampling lattice.
const AUDIT_SPLIT = (3 - Math.sqrt(5)) / 2;
const VALIDATION_RULE = "nonuniform-split-simpson-agreement-v1" as const;
type Point = Readonly<{ x: number; y: number }>;
export type Graph2DParametricSignedArea = Readonly<{
  resultId: string; objectId: string; source: ScientificSourceGeneration;
  interval: Readonly<{ min: number; max: number }>;
  status: "complete" | "incomplete" | "unsupported";
  value: number | null; errorEstimate: number | null; partialIntegral: number;
  closureState: "closed-within-tolerance" | "open" | "unavailable";
  closureResidual: number | null; closureTolerance: number; tolerance: number;
  start: Point | null; end: Point | null; boundaryCorrection: number | null;
  evaluations: number; unresolvedCells: number;
  validation: Readonly<{ rule: typeof VALIDATION_RULE; checks: number; disagreements: number }>;
  method: "adaptive-simpson-symbolic-parametric-signed-area";
  publication: AnalysisResultEnvelope;
}>;

/** Source integral 1/2 ∫(x y' - y x') dt, conditional on numerical endpoint closure. No closing chord or plot samples. */
export function analyzeGraph2DParametricSignedArea(input: Readonly<{
  document: Graph2DDocument; objectId: string; interval: Readonly<{ min: number; max: number }>;
  tolerance?: number; closureTolerance?: number; maxEvaluations?: number;
}>): Graph2DParametricSignedArea {
  const object = input.document.source.objects.find(o => o.id === input.objectId);
  const tolerance = input.tolerance ?? 1e-6, closureTolerance = input.closureTolerance ?? GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE;
  const maxEvaluations = input.maxEvaluations ?? 12000;
  if (!object || object.kind !== "parametric" || ![input.interval.min, input.interval.max].every(Number.isFinite) || input.interval.min >= input.interval.max ||
    !Number.isFinite(tolerance) || tolerance <= 0 || tolerance > .1 || !Number.isFinite(closureTolerance) || closureTolerance <= 0 ||
    !Number.isSafeInteger(maxEvaluations) || maxEvaluations < 1 || maxEvaluations > 12000) throw new TypeError("Invalid parametric signed-area bounds, tolerances or evaluation budget.");
  const begun = Date.now(), interval = { ...input.interval };
  const source: ScientificSourceGeneration = { documentId: input.document.identity.id, revision: input.document.identity.revision,
    structuralHash: input.document.identity.structuralHash, generation: input.document.identity.revision };
  const resultId = "graph2d.parametric-signed-area." + structuralHash({ source, objectId: object.id, interval, tolerance, closureTolerance,
    maxEvaluations, algorithmVersion: GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION }).slice(7);
  const method = "adaptive-simpson-symbolic-parametric-signed-area" as const;
  const dx = differentiateGraph2DExpression(object.xExpression.ast, 1, "t"), dy = differentiateGraph2DExpression(object.yExpression.ast, 1, "t");
  const variables = Object.fromEntries(input.document.source.variables.map(v => [v.name, v.value]));
  const allowed = (t: number) => (t > object.domain.min || t === object.domain.min && object.domain.includeMin) &&
    (t < object.domain.max || t === object.domain.max && object.domain.includeMax);
  const outside = !allowed(interval.min) || !allowed(interval.max);
  let evaluations = 0, invalidSamples = 0, budgetReached = false;
  const pointCache = new Map<number, Point | null>(), integralCache = new Map<number, number | null>();
  const point = (t: number): Point | null => {
    if (pointCache.has(t)) return pointCache.get(t)!;
    if (evaluations >= maxEvaluations) { budgetReached = true; return null; }
    evaluations++;
    const frame = { ...variables, t }, x = evaluateGraph2DExpression(object.xExpression.ast, frame), y = evaluateGraph2DExpression(object.yExpression.ast, frame);
    const p = allowed(t) && x.ok && y.ok ? { x: x.value, y: y.value } : null;
    if (!p) invalidSamples++;
    pointCache.set(t, p); return p;
  };
  const start = outside ? null : point(interval.min), end = outside ? null : point(interval.max);
  const distance = start && end ? Math.hypot(end.x - start.x, end.y - start.y) : NaN;
  const closureResidual = Number.isFinite(distance) ? distance : null;
  const closureState = closureResidual === null ? "unavailable" : closureResidual <= closureTolerance ? "closed-within-tolerance" : "open";
  // Translate for stable quadrature, then restore the endpoint term so a residual gap never introduces an implicit chord.
  const correction = start && end ? (start.x * (end.y - start.y) - start.y * (end.x - start.x)) / 2 : NaN;
  const boundaryCorrection = Number.isFinite(correction) ? correction : null;
  const integrand = (t: number): number | null => {
    if (integralCache.has(t)) return integralCache.get(t)!;
    const p = point(t); let value: number | null = null;
    if (p && start && dx.ok && dy.ok) {
      const frame = { ...variables, t }, vx = evaluateGraph2DExpression(dx.ast, frame), vy = evaluateGraph2DExpression(dy.ast, frame);
      if (vx.ok && vy.ok) {
        const n = ((p.x - start.x) * vy.value - (p.y - start.y) * vx.value) / 2;
        if (Number.isFinite(n)) value = n;
      }
      if (value === null) invalidSamples++;
    }
    integralCache.set(t, value); return value;
  };
  let auditChecks = 0, auditDisagreements = 0;
  const simpson = (a: number, b: number, fa: number, fm: number, fb: number) => (b - a) * (fa + 4 * fm + fb) / 6;
  const refine = (a: number, b: number, fa: number, fm: number, fb: number, coarse: number, error: number, depth: number): { value: number; error: number } | null => {
    const mid = (a + b) / 2, fl = integrand((a + mid) / 2), fr = integrand((mid + b) / 2);
    if (fl === null || fr === null) return null;
    const l = simpson(a, mid, fa, fl, fm), r = simpson(mid, b, fm, fr, fb), delta = l + r - coarse;
    if (![l, r, delta].every(Number.isFinite)) return null;
    if (Math.abs(delta) <= 15 * error) {
      const split = a + (b - a) * AUDIT_SPLIT;
      if (split === a || split === b) return null;
      const fc = integrand(split), fal = integrand((a + split) / 2), far = integrand((split + b) / 2);
      if (fc === null || fal === null || far === null) return null;
      const candidate = l + r + delta / 15;
      const audit = simpson(a, split, fa, fal, fc) + simpson(split, b, fc, far, fb);
      const discrepancy = Math.abs(audit - candidate);
      auditChecks++;
      if (!Number.isFinite(discrepancy)) return null;
      if (discrepancy <= error) return { value: candidate, error: Math.max(Math.abs(delta) / 15, discrepancy) };
      auditDisagreements++;
    }
    if (!depth || mid === a || mid === b) return null;
    const left = refine(a, mid, fa, fl, fm, l, error / 2, depth - 1);
    if (!left) return null;
    const right = refine(mid, b, fm, fr, fb, r, error / 2, depth - 1);
    return right ? { value: left.value + right.value, error: left.error + right.error } : null;
  };
  let partialIntegral = 0, estimatedError = 0, unresolvedCells = 0;
  const unsupported = outside || closureState === "open" || !dx.ok || !dy.ok;
  if (!unsupported && closureState === "closed-within-tolerance" && boundaryCorrection !== null) {
    for (let i = 0; i < GRID_CELLS; i++) {
      const a = interval.min + (interval.max - interval.min) * i / GRID_CELLS;
      const b = i === GRID_CELLS - 1 ? interval.max : interval.min + (interval.max - interval.min) * (i + 1) / GRID_CELLS;
      const fa = integrand(a), fm = integrand((a + b) / 2), fb = integrand(b);
      if (fa === null || fm === null || fb === null) { unresolvedCells++; continue; }
      const part = refine(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tolerance / GRID_CELLS, 12);
      if (!part || !Number.isFinite(partialIntegral + part.value) || !Number.isFinite(estimatedError + part.error)) { unresolvedCells++; continue; }
      partialIntegral += part.value; estimatedError += part.error;
    }
  } else unresolvedCells = GRID_CELLS;
  const full = boundaryCorrection === null ? NaN : partialIntegral + boundaryCorrection;
  const status = unsupported ? "unsupported" : unresolvedCells || !Number.isFinite(full) ? "incomplete" : "complete";
  const value = status === "complete" ? full : null, errorEstimate = status === "complete" ? estimatedError : null;
  const validation = { rule: VALIDATION_RULE, checks: auditChecks, disagreements: auditDisagreements };
  const diagnostics = [
    ...(outside ? [{ code: "excluded-interval", severity: "warning" as const, message: "Choose an interval wholly inside the authored domain with included finite endpoints. Bounds are not silently clipped; endpoint limits are not inferred." }] : []),
    ...(closureState === "open" ? [{ code: "open-loop", severity: "warning" as const, message: `Endpoint gap ${closureResidual} exceeds closure tolerance ${closureTolerance}. No closing chord or area value was added.` }] : []),
    ...(!dx.ok || !dy.ok ? [{ code: "unsupported-derivative", severity: "warning" as const, message: "Both coordinate first derivatives in t must be supported by the symbolic rules." }] : []),
    ...(budgetReached ? [{ code: "evaluation-limit", severity: "warning" as const, message: `Parameter-sample budget reached at ${evaluations}; the full signed area is withheld.` }] : []),
    ...(auditDisagreements ? [{ code: "nonuniform-disagreement", severity: "warning" as const, message: `${auditDisagreements} candidate cells failed nonuniform quadrature agreement and required refinement.${status === "complete" ? " All final cells passed the agreement check." : " Unresolved integration withholds the full signed area and error estimate."}` }] : []),
    ...(invalidSamples ? [{ code: "undefined-source", severity: "warning" as const, message: `${invalidSamples} coordinate or derivative samples were undefined.` }] : []),
    ...(status === "incomplete" ? [{ code: "unresolved-area", severity: "warning" as const, message: "Closure or quadrature could not be established numerically; the full signed area and error estimate are withheld." }] : [])];
  const warnings = ["Signed coordinate-space area: 1/2 integral of (x y' - y x') dt. Counterclockwise traversal is positive. Repeated traversal counts, and oppositely oriented lobes can cancel; this is not geometric union area.",
    `Signed-area algorithm v${GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION}; nonuniform validation checks ${validation.checks}, disagreements requiring refinement ${validation.disagreements}.`,
    `Closure check: ${closureState}; endpoint gap ${closureResidual ?? "unavailable"}; absolute closure tolerance ${closureTolerance}. Numerical closure is not exact closure certification. No closing chord is inserted.`,
    "Error estimate includes Simpson refinement and nonuniform split-rule disagreement, not endpoint mismatch, floating-point roundoff or undetected oscillations/discontinuities. Finite agreement is not certification. Validation samples share the parameter-sample budget. Source coordinates and supported symbolic derivatives are used independently of plot sampling and viewport.",
    `Declared x unit: ${input.document.display.axes.axisLabels?.xUnit || "unspecified"}; y unit: ${input.document.display.axes.axisLabels?.yUnit || "unspecified"}. Coordinate-space area has product units; no physical-unit validation or conversion is inferred.`,
    ...(status !== "complete" ? ["Partial integral covers resolved cells of the translated integrand only; it is not a full loop area."] : [])];
  const publication = createAnalysisResultEnvelope({ resultId, status: status === "complete" ? "numerical" : status === "unsupported" ? "unsupported" : "heuristic",
    provenance: { source, operation: { type: "graph2d.parametric-signed-area", algorithm: method, algorithmVersion: GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION,
      parameters: { objectId: object.id, interval, tolerance, closureTolerance, maxEvaluations, gridCells: GRID_CELLS,
        validationRule: VALIDATION_RULE, auditSplit: AUDIT_SPLIT,
        budgetUnit: "parameter samples including endpoint checks and nonuniform validation; up to four expression evaluations each" } },
      numericContext: { precision: { binaryBits: 53 }, tolerance: { absolute: tolerance } },
      engine: { name: "math3d-core", version: GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION }, elapsedMs: Math.max(0, Date.now() - begun) },
    summary: { status, interval, value, errorEstimate, partialIntegral, boundaryCorrection, closureState, closureResidual, closureTolerance, start, end, evaluations, unresolvedCells, validation },
    warnings, diagnostics, artifacts: [] });
  return { resultId, objectId: object.id, source, interval, status, value, errorEstimate, partialIntegral, boundaryCorrection, closureState,
    closureResidual, closureTolerance, tolerance, start, end, evaluations, unresolvedCells, validation, method, publication };
}
