import type { Graph2DDocument, Graph2DViewport, Graph2DObjectDisplay } from "./index";
import type { Graph2DSampleSegment, Graph2DSamplingArtifact, Graph2DSamplingRequest } from "./graph2dSampling";
import { sampleGraph2DExplicit } from "./graph2dSampling";
import { sampleGraph2DSavedDerivative } from "./graph2dSavedDerivativeSampling";
import { sampleGraph2DParametric } from "./graph2dParametric";
import { sampleGraph2DPolar } from "./graph2dPolar";
import { sampleGraph2DImplicit } from "./graph2dImplicit";
import { sampleGraph2DInequality } from "./graph2dInequality";
import { sampleGraph2DPointSeries, type Graph2DPointRow } from "./graph2dPointSeries";
import { sampleGraph2DPiecewise } from "./graph2dPiecewise";
import { sampleGraph2DSlopeField } from "./graph2dSlopeField";
import { sampleGraph2DTrajectory } from "./graph2dTrajectory";
import { sampleGraph2DPhasePortrait } from "./graph2dPhasePortrait";
import { sampleGraph2DTimeOde } from "./graph2dTimeOde";
import { graph2DAxisCoordinate, graph2DAxisValue, resolveGraph2DViewport } from "./graph2dViewport";
import type { Graph2DExplicitObject, Graph2DGraphObject, Graph2DSlopeFieldObject } from "./graph2dDocument";

export type Graph2DSceneSamplingRequest = Readonly<{
  document: Graph2DDocument; viewport: Graph2DViewport; width: number; height: number; interaction: boolean;
  pointTables?: Readonly<Record<string, readonly Graph2DPointRow[] | null>>;
  /** Host-provided bounded synchronous quantum. Defaults retain the desktop policy. */
  timeBudgetMs?: number;
  /** Publication-only repeatability: bounded evaluation work, no clock-dependent truncation. */
  deterministic?: boolean;
  /** Interactive host runs phase nullcline/equilibrium analysis in a separate job. */
  separatePhaseAnalysis?: boolean;
  /** Buffer offscreen portions of Cartesian curves for smooth viewport previews. */
  bufferCurves?: boolean;
}>;
export type Graph2DSampledSeries = Readonly<{ objectId: string; style: Graph2DObjectDisplay; artifact: Graph2DSamplingArtifact;
  /** Visual-only outside the authored x domain. Never probed, fitted, analysed or published. */
  continuation?: Graph2DSamplingArtifact;
  /** SVG geometry with offscreen samples. Numerical consumers use artifact.segments. */
  displaySegments?: readonly Graph2DSampleSegment[] }>;

type CartesianCurve = Extract<Graph2DGraphObject, { kind: "explicit-cartesian" | "derivative-curve" | "piecewise" }>;
const isCartesianCurve = (object: Graph2DGraphObject): object is CartesianCurve =>
  object.kind === "explicit-cartesian" || object.kind === "derivative-curve" || object.kind === "piecewise";

type CurveSamplingInputs = Omit<Graph2DSamplingRequest, "ast" | "domain" | "variables"> & {
  variables: Readonly<Record<string, number>>;
};
const sampleCartesianCurve = (document: Graph2DDocument, object: CartesianCurve, input: CurveSamplingInputs) =>
  object.kind === "explicit-cartesian" ? sampleGraph2DExplicit({ ...input, ast: object.expression.ast, domain: object.domain }) :
    object.kind === "piecewise" ? sampleGraph2DPiecewise({ ...input, object }) :
    sampleGraph2DSavedDerivative({ ...input, object, source: document.source.objects.find(entry =>
      entry.kind === "explicit-cartesian" && entry.id === object.sourceObjectId) as Graph2DExplicitObject });

/** Join only at the artificial viewport seam, keeping gaps and authored endpoints intact. */
const joinCurveSegments = (left: readonly Graph2DSampleSegment[], right: readonly Graph2DSampleSegment[], seam: number) => {
  const end = left.at(-1), start = right[0];
  const last = end?.points.at(-1), first = start?.points[0];
  if (!end || !start || end.openEnd || start.openStart ||
      last?.x !== seam || first?.x !== seam || last.y !== first.y) return [...left, ...right];
  return [...left.slice(0, -1), { points: [...end.points, ...start.points.slice(1)],
    openStart: end.openStart, openEnd: start.openEnd }, ...right.slice(1)];
};

function bufferCartesianCurves(document: Graph2DDocument, series: readonly Graph2DSampledSeries[],
  input: CurveSamplingInputs, remaining: number): readonly Graph2DSampledSeries[] {
  const curveCount = document.source.objects.filter((object, index) =>
    isCartesianCurve(object) && document.display.objects[index]?.visible).length;
  if (!curveCount) return series;
  const { viewport, width } = input;
  const xScale = viewport.xScale;
  const left = graph2DAxisCoordinate(viewport.xMin, xScale), right = graph2DAxisCoordinate(viewport.xMax, xScale);
  const span = right - left;
  const leftLimit = graph2DAxisValue(xScale === "log10" ? Math.max(-100, left - 2 * span) : left - 2 * span, xScale);
  const rightLimit = graph2DAxisValue(xScale === "log10" ? Math.min(100, right + 2 * span) : right + 2 * span, xScale);
  let budget = Math.min(4096, remaining);
  const deadlineMs = Math.min(input.deadlineMs ?? Infinity, Date.now() + 40);
  const sideBudget = Math.min(512, Math.max(32, Math.floor(budget / (curveCount * 2))));
  return series.map(item => {
    const object = document.source.objects.find(entry => entry.id === item.objectId);
    if (!object || !isCartesianCurve(object)) return item;
    const domain = object.kind === "piecewise" ?
      { min: object.pieces[0]!.domain.min, max: object.pieces.at(-1)!.domain.max } : object.domain;
    const sampleSide = (min: number, max: number) => {
      if (!(min < max) || max <= domain.min || min >= domain.max ||
          !Number.isFinite(min) || !Number.isFinite(max) || budget < 32 || Date.now() > deadlineMs) return [];
      const axisSpan = graph2DAxisCoordinate(max, xScale) - graph2DAxisCoordinate(min, xScale);
      const artifact = sampleCartesianCurve(document, object, { ...input, deadlineMs,
        viewport: { ...viewport, xMin: min, xMax: max, aspect: "free" },
        width: Math.max(1, width * axisSpan / span), policy: { ...input.policy, maxSamples: Math.min(sideBudget, budget) } });
      budget -= artifact.samplesEvaluated;
      return artifact.converged ? artifact.segments : [];
    };
    const before = sampleSide(leftLimit, viewport.xMin), after = sampleSide(viewport.xMax, rightLimit);
    if (!before.length && !after.length) return item;
    const throughViewport = joinCurveSegments(before, item.artifact.segments, viewport.xMin);
    return { ...item, displaySegments: joinCurveSegments(throughViewport, after, viewport.xMax) };
  });
}

export const sampleGraph2DScene = (request: Graph2DSceneSamplingRequest): readonly Graph2DSampledSeries[] => {
  const { document, width, height } = request;
  const viewport = resolveGraph2DViewport(request.viewport, { width, height });
  const variables = Object.fromEntries(document.source.variables.map((entry) => [entry.name, entry.value]));
  const visibleCount = Math.max(1, document.display.objects.filter((style) => style.visible).length);
  const totalBudget = request.interaction ? Math.min(4000, document.display.sampling.maxSamples) : document.display.sampling.maxSamples;
  const policy = { ...document.display.sampling, maxSamples: Math.max(32, Math.floor(totalBudget / visibleCount)),
    maxDepth: request.interaction ? Math.min(8, document.display.sampling.maxDepth) : document.display.sampling.maxDepth,
    tolerancePx: request.interaction ? Math.max(2, document.display.sampling.tolerancePx) : document.display.sampling.tolerancePx };
  if (request.timeBudgetMs !== undefined && (!Number.isFinite(request.timeBudgetMs) || request.timeBudgetMs < 1 || request.timeBudgetMs > 1500))
    throw new TypeError("Graph2D scene time budget must be 1–1500 milliseconds.");
  if (request.deterministic && (document.display.sampling.maxSamples > 4096 || document.display.sampling.maxDepth > 16))
    throw new TypeError("Deterministic publication sampling requires at most 4096 samples and depth 16.");
  const deadlineMs = request.deterministic ? Number.POSITIVE_INFINITY : Date.now() + (request.timeBudgetMs ?? (request.interaction ? 250 : 1500));
  let remaining = totalBudget;
  const series: Graph2DSampledSeries[] = document.source.objects.flatMap((object, index) => {
    const style = document.display.objects[index];
    if (!style?.visible) return [];
    if (Date.now() > deadlineMs) return [{ objectId: object.id, style, artifact: object.kind === "time-ode" ?
      sampleGraph2DTimeOde({ object, variables, viewport, maxSamples: 1, deadlineMs: Date.now() - 1 }) :
      { samplerVersion: 1 as const, segments: [], samplesEvaluated: 0, converged: false,
        diagnostics: [{ code: "deadline" as const, count: 1 }] } }];
    if (remaining < 32) return [{ objectId: object.id, style, artifact: object.kind === "time-ode" ?
      sampleGraph2DTimeOde({ object, variables, viewport, maxSamples: 1 }) :
      { samplerVersion: 1 as const, segments: [], samplesEvaluated: 0, converged: false,
        diagnostics: [{ code: "sample-limit" as const, count: 1 }] } }];
    const common = { variables, viewport, width, height, policy: { ...policy, maxSamples: Math.min(remaining, policy.maxSamples) }, deadlineMs };
    const artifact = isCartesianCurve(object) ? sampleCartesianCurve(document, object, common) :
      object.kind === "parametric" ? sampleGraph2DParametric({ ...common, object }) :
      object.kind === "polar" ? sampleGraph2DPolar({ ...common, object }) :
      object.kind === "implicit" ? sampleGraph2DImplicit({ ...common, object }) :
      object.kind === "inequality" ? sampleGraph2DInequality({ ...common, object }) :
      object.kind === "slope-field" ? sampleGraph2DSlopeField({ ...common, object, maxSamples: common.policy.maxSamples }) :
      object.kind === "trajectory" ? sampleGraph2DTrajectory({ ...common, object,
        field: document.source.objects.find(entry => entry.id === object.sourceFieldId && entry.kind === "slope-field") as
          Graph2DSlopeFieldObject,
        maxSamples: common.policy.maxSamples }) :
      object.kind === "phase-portrait" ? sampleGraph2DPhasePortrait({ ...common, object,
        maxSamples: common.policy.maxSamples, includeAnalysis: !request.separatePhaseAnalysis }) :
      object.kind === "time-ode" ? sampleGraph2DTimeOde({ ...common, object,
        maxSamples: common.policy.maxSamples }) :
      sampleGraph2DPointSeries(object, request.pointTables?.[object.table.id] ?? null, common.policy.maxSamples);
    remaining -= artifact.samplesEvaluated;
    return [{ objectId: object.id, style, artifact }];
  });
  const visibleSeries = !request.deterministic && viewport.continuation ? series.map<Graph2DSampledSeries>(item => {
    const object = document.source.objects.find(o => o.id === item.objectId);
    if (object?.kind !== "explicit-cartesian") return item;
    const domains = [{ min: viewport.xMin, max: Math.min(viewport.xMax, object.domain.min) },
      { min: Math.max(viewport.xMin, object.domain.max), max: viewport.xMax }].filter(d => d.min < d.max);
    const parts: Graph2DSamplingArtifact[] = [];
    for (const domain of domains) {
      if (remaining < 32 || Date.now() > deadlineMs) break;
      const artifact = sampleGraph2DExplicit({ ast: object.expression.ast, variables, viewport, width, height, deadlineMs,
        domain: { ...domain, includeMin: true, includeMax: true }, policy: { ...policy, maxSamples: Math.min(512, remaining) } });
      remaining -= artifact.samplesEvaluated; parts.push(artifact);
    }
    return parts.length ? { ...item, continuation: { samplerVersion: 1, segments: parts.flatMap(p => p.segments),
      samplesEvaluated: parts.reduce((n, p) => n + p.samplesEvaluated, 0), converged: parts.every(p => p.converged), diagnostics: parts.flatMap(p => p.diagnostics) } } : item;
  }) : series;
  if (!request.bufferCurves || request.interaction || request.deterministic || remaining < 32) return visibleSeries;
  return bufferCartesianCurves(document, visibleSeries, { variables, viewport, width, height, policy, deadlineMs }, remaining);
};
