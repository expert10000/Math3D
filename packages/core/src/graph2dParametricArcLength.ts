import { createAnalysisResultEnvelope, type AnalysisResultEnvelope } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import type { Graph2DDocument } from "./graph2dDocument";
import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import type { ScientificSourceGeneration } from "./scientificJobs";

export const GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION = "2" as const;
export const GRAPH2D_PARAMETRIC_ARC_LENGTH_MAX_EVALUATIONS = 12000;
const GRID_CELLS = 256;
const AUDIT_SPLIT = (3 - Math.sqrt(5)) / 2;
const VALIDATION_RULE = "nonuniform-split-simpson-agreement-v1" as const;
export type Graph2DParametricArcLengthAnalysis = Readonly<{
  objectId: string; resultId: string; source: ScientificSourceGeneration;
  interval: Readonly<{ min: number; max: number }>;
  status: "complete" | "incomplete" | "unsupported";
  value: number | null; partialValue: number; errorEstimate: number | null;
  tolerance: number; evaluations: number; unresolvedCells: number;
  validation: Readonly<{ rule: typeof VALIDATION_RULE; checks: number; disagreements: number }>;
  method: "adaptive-simpson-symbolic-parametric-speed";
  publication: AnalysisResultEnvelope;
}>;

/** Integrates authored speed, never screen-space paths. Unresolved cells withhold the full length. */
export function analyzeGraph2DParametricArcLength(input: Readonly<{
  document: Graph2DDocument; objectId: string; interval: Readonly<{ min: number; max: number }>;
  tolerance?: number; maxEvaluations?: number;
}>): Graph2DParametricArcLengthAnalysis {
  const object = input.document.source.objects.find(o => o.id === input.objectId);
  if (!object || object.kind !== "parametric" || !Number.isFinite(input.interval.min) || !Number.isFinite(input.interval.max) || input.interval.min >= input.interval.max)
    throw new TypeError("Invalid Graph2D parametric arc-length request.");
  const tolerance = input.tolerance ?? 1e-6, maxEvaluations = input.maxEvaluations ?? GRAPH2D_PARAMETRIC_ARC_LENGTH_MAX_EVALUATIONS;
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance > .1 || !Number.isSafeInteger(maxEvaluations) || maxEvaluations < 1 || maxEvaluations > GRAPH2D_PARAMETRIC_ARC_LENGTH_MAX_EVALUATIONS)
    throw new TypeError("Choose a positive tolerance up to 0.1 and 1–12000 speed evaluations.");
  const started = Date.now(), interval = { ...input.interval };
  const source: ScientificSourceGeneration = { documentId: input.document.identity.id, revision: input.document.identity.revision,
    structuralHash: input.document.identity.structuralHash, generation: input.document.identity.revision };
  const resultId = "graph2d.parametric-arc-length." + structuralHash({ source, objectId: object.id, interval, tolerance, maxEvaluations,
    algorithmVersion: GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION }).slice(7);
  const method = "adaptive-simpson-symbolic-parametric-speed" as const;
  const dx = differentiateGraph2DExpression(object.xExpression.ast, 1, "t"), dy = differentiateGraph2DExpression(object.yExpression.ast, 1, "t");
  const variables = Object.fromEntries(input.document.source.variables.map(v => [v.name, v.value]));
  let evaluations = 0, budgetReached = false, invalidSamples = 0;
  const cache = new Map<number, number | null>();
  const speed = (t: number): number | null => {
    if (cache.has(t)) return cache.get(t)!;
    if (evaluations >= maxEvaluations) { budgetReached = true; return null; }
    evaluations++;
    let value: number | null = null;
    if (dx.ok && dy.ok && t >= object.domain.min && t <= object.domain.max &&
      (t !== object.domain.min || object.domain.includeMin) && (t !== object.domain.max || object.domain.includeMax)) {
      const frame = { ...variables, t }, x = evaluateGraph2DExpression(object.xExpression.ast, frame), y = evaluateGraph2DExpression(object.yExpression.ast, frame);
      // Check coordinates too: a simplified finite derivative does not establish that the source exists.
      if (x.ok && y.ok) {
        const vx = evaluateGraph2DExpression(dx.ast, frame), vy = evaluateGraph2DExpression(dy.ast, frame);
        if (vx.ok && vy.ok) { const n = Math.hypot(vx.value, vy.value); if (Number.isFinite(n)) value = n; }
      }
    }
    if (value === null) invalidSamples++;
    cache.set(t, value); return value;
  };
  let auditChecks = 0, auditDisagreements = 0;
  const simpson = (a: number, b: number, fa: number, fm: number, fb: number) => (b - a) * (fa + 4 * fm + fb) / 6;
  const refine = (a: number, b: number, fa: number, fm: number, fb: number, coarse: number, allowedError: number, depth: number): { value: number; error: number } | null => {
    const mid = (a + b) / 2, fl = speed((a + mid) / 2), fr = speed((mid + b) / 2);
    if (fl === null || fr === null) return null;
    const left = simpson(a, mid, fa, fl, fm), right = simpson(mid, b, fm, fr, fb), delta = left + right - coarse;
    if (![left, right, delta].every(Number.isFinite)) return null;
    if (Math.abs(delta) <= 15 * allowedError) {
      // Check speed magnitude off the uniform quarter-cell lattice before accepting a cell.
      const split = a + (b - a) * AUDIT_SPLIT;
      if (split === a || split === b) return null;
      const fc = speed(split), fal = speed((a + split) / 2), far = speed((split + b) / 2);
      if (fc === null || fal === null || far === null) return null;
      const candidate = left + right + delta / 15;
      const audit = simpson(a, split, fa, fal, fc) + simpson(split, b, fc, far, fb);
      const discrepancy = Math.abs(audit - candidate);
      auditChecks++;
      if (!Number.isFinite(discrepancy)) return null;
      if (candidate >= 0 && discrepancy <= allowedError) return { value: candidate, error: Math.max(Math.abs(delta) / 15, discrepancy) };
      auditDisagreements++;
    }
    if (!depth || mid === a || mid === b) return null;
    const l = refine(a, mid, fa, fl, fm, left, allowedError / 2, depth - 1);
    if (!l) return null;
    const r = refine(mid, b, fm, fr, fb, right, allowedError / 2, depth - 1);
    return r ? { value: l.value + r.value, error: l.error + r.error } : null;
  };
  let partialValue = 0, error = 0, unresolvedCells = 0;
  if (dx.ok && dy.ok) {
    for (let i = 0; i < GRID_CELLS; i++) {
      const a = interval.min + (interval.max - interval.min) * i / GRID_CELLS;
      const b = i === GRID_CELLS - 1 ? interval.max : interval.min + (interval.max - interval.min) * (i + 1) / GRID_CELLS;
      const fa = speed(a), fm = speed((a + b) / 2), fb = speed(b);
      if (fa === null || fm === null || fb === null) { unresolvedCells++; continue; }
      const part = refine(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tolerance / GRID_CELLS, 12);
      if (!part || !Number.isFinite(part.value) || !Number.isFinite(partialValue + part.value) || !Number.isFinite(error + part.error)) { unresolvedCells++; continue; }
      partialValue += part.value; error += part.error;
    }
  } else unresolvedCells = GRID_CELLS;
  const status = !dx.ok || !dy.ok ? "unsupported" : unresolvedCells ? "incomplete" : "complete";
  const value = status === "complete" ? partialValue : null, errorEstimate = status === "complete" ? error : null;
  const validation = { rule: VALIDATION_RULE, checks: auditChecks, disagreements: auditDisagreements };
  const diagnostics = [
    ...(!dx.ok || !dy.ok ? [{ code: "unsupported-derivative", severity: "warning" as const, message: "Both coordinate expressions need supported symbolic first derivatives in t. No plotted-length or finite-difference fallback was used." }] : []),
    ...(budgetReached ? [{ code: "evaluation-limit", severity: "warning" as const, message: `Speed evaluation budget reached at ${evaluations}; the full interval length is unavailable.` }] : []),
    ...(auditDisagreements ? [{ code: "nonuniform-disagreement", severity: "warning" as const, message: `${auditDisagreements} candidate cells failed nonuniform speed quadrature agreement and required refinement.${status === "complete" ? " All final cells passed the agreement check." : " Unresolved integration withholds the full traversal length and error estimate."}` }] : []),
    ...(invalidSamples ? [{ code: "undefined-speed", severity: "warning" as const, message: `${invalidSamples} speed samples had undefined coordinates, derivatives or excluded domain endpoints. Improper endpoint limits are not inferred.` }] : []),
    ...(status === "incomplete" ? [{ code: "unresolved-cells", severity: "warning" as const, message: `${unresolvedCells} parameter cells remain unresolved; partial length does not establish total traversal length.` }] : []),
  ];
  const publication = createAnalysisResultEnvelope({ resultId, status: status === "complete" ? "numerical" : status === "unsupported" ? "unsupported" : "heuristic",
    provenance: { source, operation: { type: "graph2d.parametric-arc-length", algorithm: method,
      algorithmVersion: GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION,
      parameters: { objectId: object.id, interval, tolerance, gridCells: GRID_CELLS, maxEvaluations, validationRule: VALIDATION_RULE, auditSplit: AUDIT_SPLIT,
        budgetUnit: "speed samples including nonuniform validation (up to four expression evaluations each)" } },
      numericContext: { precision: { binaryBits: 53 }, tolerance: { absolute: tolerance } },
      engine: { name: "math3d-core", version: GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION }, elapsedMs: Math.max(0, Date.now() - started) },
    summary: { interval, status, value, partialValue, errorEstimate, evaluations, unresolvedCells, validation, method },
    warnings: ["Coordinate-space traversal length integrates sqrt(x′(t)^2 + y′(t)^2) over the authored parameter interval. Repeated traversal is counted.",
      `Traversal-length algorithm v${GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION}; nonuniform validation checks ${validation.checks}, disagreements requiring refinement ${validation.disagreements}.`,
      "Error estimate includes Simpson refinement and nonuniform split-rule disagreement. Finite agreement is not certification; oscillations/discontinuities and roundoff can remain undetected. Validation shares the speed-sample budget. No coordinate-unit conversion is inferred.",
      ...(status !== "complete" ? ["The full interval length and its error estimate are withheld. Any partial length covers resolved cells only."] : [])], diagnostics, artifacts: [] });
  return { objectId: object.id, resultId, source, interval, status, value, partialValue, errorEstimate, tolerance, evaluations, unresolvedCells, validation, method, publication };
}
