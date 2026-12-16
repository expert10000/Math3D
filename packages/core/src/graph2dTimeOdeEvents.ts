import { createAnalysisResultEnvelope, type AnalysisResultEnvelope } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import type { Graph2DDocument } from "./graph2dDocument";
import { GRAPH2D_ODE_BOUNDARY_TIME_TOLERANCE, sampleGraph2DTimeOde,
  type Graph2DTimeOdeStateBoundary, type Graph2DTimeOdeStop } from "./graph2dTimeOde";
import type { Graph2DSampleSegment } from "./graph2dSampling";
import type { ScientificSourceGeneration } from "./scientificJobs";

export const GRAPH2D_TIME_ODE_EVENTS_VERSION = "2" as const;
export type Graph2DTimeOdeEventDirection = "both" | "rising" | "falling";
type Interval = Readonly<{ min: number; max: number }>;
type StateBoundary = Graph2DTimeOdeStateBoundary & { integrationDirection: "backward" | "forward" };
export type Graph2DTimeOdeEvent = Readonly<{
  t: number; state: number; direction: "rising" | "falling";
  bracket: Interval; quality: "interpolated" | "sample-hit" | "one-sided";
  stateBoundary?: "min" | "max";
}>;
export type Graph2DTimeOdeEvents = Readonly<{
  resultId: string; objectId: string; source: ScientificSourceGeneration;
  status: "complete" | "incomplete" | "unsupported";
  requestedInterval: Interval; effectiveInterval: Interval | null; achievedInterval: Interval | null;
  coveredInterval: Interval | null; uncoveredIntervals: readonly Interval[];
  backwardStop: Graph2DTimeOdeStop | "not-run"; forwardStop: Graph2DTimeOdeStop | "not-run";
  stateBoundaries: readonly StateBoundary[];
  direction: Graph2DTimeOdeEventDirection; level: number; evaluations: number;
  events: readonly Graph2DTimeOdeEvent[]; matchingCrossings: number; eventLimitReached: boolean;
  nonIsolatedLevelIntervals: readonly Interval[]; segments: readonly Graph2DSampleSegment[];
  method: "rk4-level-crossings-with-boundary-refinement"; publication: AnalysisResultEnvelope;
}>;

/** One physical scalar IVP: join its two integration directions before extracting level events. */
export function analyzeGraph2DTimeOdeEvents(input: Readonly<{
  document: Graph2DDocument; objectId: string; interval: Interval; level: number;
  direction?: Graph2DTimeOdeEventDirection; maxEvaluations?: number; maxEvents?: number;
}>): Graph2DTimeOdeEvents {
  const object = input.document.source.objects.find(o => o.id === input.objectId);
  const direction = input.direction ?? "both", maxEvaluations = input.maxEvaluations ?? 12000, maxEvents = input.maxEvents ?? 128;
  if (!object || object.kind !== "time-ode" || ![input.interval.min, input.interval.max, input.level].every(Number.isFinite) ||
    input.interval.min >= input.interval.max || !["both", "rising", "falling"].includes(direction) ||
    !Number.isSafeInteger(maxEvaluations) || maxEvaluations < 1 || maxEvaluations > 12000 ||
    !Number.isSafeInteger(maxEvents) || maxEvents < 1 || maxEvents > 128) throw new TypeError("Invalid scalar ODE event search.");
  const started = Date.now(), requestedInterval = { ...input.interval }, level = input.level;
  const source: ScientificSourceGeneration = { documentId: input.document.identity.id, revision: input.document.identity.revision,
    structuralHash: input.document.identity.structuralHash, generation: input.document.identity.revision };
  const resultId = "graph2d.time-ode-events." + structuralHash({ source, objectId: object.id, requestedInterval, level, direction,
    maxEvaluations, maxEvents, algorithmVersion: GRAPH2D_TIME_ODE_EVENTS_VERSION }).slice(7);
  const intersect = (a: Interval, b: Interval): Interval | null => {
    const min = Math.max(a.min, b.min), max = Math.min(a.max, b.max); return min < max ? { min, max } : null;
  };
  const effectiveInterval = intersect(requestedInterval, object.domain);
  const artifact = effectiveInterval ? sampleGraph2DTimeOde({ object, variables: Object.fromEntries(input.document.source.variables.map(v => [v.name, v.value])),
    viewport: { ...input.document.display.viewport, xScale: undefined, yScale: undefined },
    maxSamples: maxEvaluations, locateStateBoundary: true }) : null;
  const backwardStop = artifact?.backward?.stop ?? "not-run", forwardStop = artifact?.forward?.stop ?? "not-run";
  const stateBoundaries: StateBoundary[] = (["backward", "forward"] as const).flatMap(integrationDirection => {
    const boundary = artifact?.[integrationDirection]?.stateBoundary;
    return boundary ? [{ ...boundary, integrationDirection }] : [];
  });
  const achievedInterval = artifact ? { min: artifact.backward?.last.t ?? object.seed.t, max: artifact.forward?.last.t ?? object.seed.t } : null;
  // The integrator declares a time boundary complete within its documented floating-point endpoint proximity.
  const reached = achievedInterval ? { min: backwardStop === "time-boundary" ? object.domain.min : achievedInterval.min,
    max: forwardStop === "time-boundary" ? object.domain.max : achievedInterval.max } : null;
  const coveredInterval = reached ? intersect(requestedInterval, reached) : null;
  const uncoveredIntervals: Interval[] = [];
  if (!coveredInterval) uncoveredIntervals.push(requestedInterval);
  else {
    if (coveredInterval.min > requestedInterval.min) uncoveredIntervals.push({ min: requestedInterval.min, max: coveredInterval.min });
    if (coveredInterval.max < requestedInterval.max) uncoveredIntervals.push({ min: coveredInterval.max, max: requestedInterval.max });
  }
  const pointsByTime = new Map<number, { t: number; state: number }>();
  if (artifact) {
    pointsByTime.set(object.seed.t, { t: object.seed.t, state: object.seed.x });
    artifact.segments.forEach(segment => segment.points.forEach(p => pointsByTime.set(p.x, { t: p.x, state: p.y })));
  }
  const points = [...pointsByTime.values()].sort((a, b) => a.t - b.t), candidates: Graph2DTimeOdeEvent[] = [];
  const nonIsolatedLevelIntervals: Interval[] = [];
  let tangentialContacts = 0;
  const allowed = (t: number) => t >= requestedInterval.min && t <= requestedInterval.max &&
    (t > object.domain.min || t === object.domain.min && object.domain.includeMin) &&
    (t < object.domain.max || t === object.domain.max && object.domain.includeMax);
  const add = (t: number, eventDirection: "rising" | "falling", bracket: Interval, quality: Graph2DTimeOdeEvent["quality"],
    stateBoundary?: Graph2DTimeOdeEvent["stateBoundary"]) => {
    if (allowed(t)) candidates.push({ t, state: level, direction: eventDirection, bracket, quality,
      ...(stateBoundary ? { stateBoundary } : {}) });
  };
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!, b = points[i + 1]!, da = a.state - level, db = b.state - level;
    if (!(da < 0 && db > 0 || da > 0 && db < 0)) continue;
    const t = a.t + (b.t - a.t) * (-da / (db - da));
    if (Number.isFinite(t)) add(t, db > da ? "rising" : "falling", { min: a.t, max: b.t }, "interpolated");
  }
  for (let i = 0; i < points.length; i++) {
    if (points[i]!.state !== level) continue;
    let end = i;
    while (end + 1 < points.length && points[end + 1]!.state === level) end++;
    const first = points[i]!, last = points[end]!, left = points[i - 1], right = points[end + 1];
    if (end > i) {
      const overlap = intersect({ min: first.t, max: last.t }, requestedInterval);
      if (overlap) nonIsolatedLevelIntervals.push(overlap);
    } else if (left && right) {
      if ((left.state < level && right.state > level) || (left.state > level && right.state < level))
        add(first.t, right.state > left.state ? "rising" : "falling", { min: left.t, max: right.t }, "sample-hit");
      else if (allowed(first.t)) tangentialContacts++;
    } else if (left || right) {
      // Initial/end hits have one-sided direction evidence and are labelled, never presented as a two-sided bracket.
      const neighbor = right ?? left!;
      const stateBoundary = stateBoundaries.find(boundary => boundary.t === first.t && boundary.state === level);
      add(first.t, (right ? neighbor.state > level : neighbor.state < level) ? "rising" : "falling",
        stateBoundary?.bracket ?? { min: Math.min(first.t, neighbor.t), max: Math.max(first.t, neighbor.t) },
        "one-sided", stateBoundary?.bound);
    }
    i = end;
  }
  const matching = candidates.sort((a, b) => a.t - b.t).filter(e => direction === "both" || e.direction === direction);
  const eventLimitReached = matching.length > maxEvents, events = matching.slice(0, maxEvents);
  const status = !artifact ? "unsupported" : uncoveredIntervals.length || nonIsolatedLevelIntervals.length || eventLimitReached ? "incomplete" : "complete";
  const method = "rk4-level-crossings-with-boundary-refinement" as const, evaluations = artifact?.samplesEvaluated ?? 0;
  const warnings = ["One scalar IVP is one trajectory. Backward and forward integration share the seed; level crossings are unique and ordered by increasing time.",
    `Crossing filter: ${direction}; state level x(t)=${level}; ${events.length} of ${matching.length} matching sampled crossings published.`,
    "Events are interpolated sampled observations. Crossings or tangencies between samples may be missed; bracket width is not a certified event-time error. RK4 retains its local 1e-6 policy; Report tolerance does not refine event times.",
    "Isolated one-sided initial/end hits are included with a one-sided quality label. Tangential contacts are omitted from crossing counts; constant level intervals are non-isolated and make the search incomplete.",
    ...(stateBoundaries.length ? ["State boundary estimates use accepted RK4 substeps in the evaluation budget. Their brackets describe the numerical exit and do not certify its physical time. Coverage ends at the estimate."] : []),
    `Requested t [${requestedInterval.min}, ${requestedInterval.max}]; achieved t ${achievedInterval ? `[${achievedInterval.min}, ${achievedInterval.max}]` : "unavailable"}. Termination: backward ${backwardStop}; forward ${forwardStop}.`,
    ...(tangentialContacts ? [`${tangentialContacts} sampled tangential contacts omitted from directional crossings.`] : [])];
  const diagnostics = [
    ...(!artifact ? [{ code: "no-time-overlap", severity: "warning" as const, message: "Requested time bounds do not overlap the authored time domain." }] : []),
    ...(artifact && uncoveredIntervals.length ? [{ code: "uncovered-time", severity: "warning" as const, message: `Requested time is not fully covered. Backward: ${backwardStop}; forward: ${forwardStop}. No absence of events is established in uncovered intervals.` }] : []),
    ...(eventLimitReached ? [{ code: "event-limit", severity: "warning" as const, message: `Only the first ${maxEvents} matching sampled crossings are retained; the event table is incomplete.` }] : []),
    ...(nonIsolatedLevelIntervals.length ? [{ code: "non-isolated-level", severity: "warning" as const, message: "The sampled solution stays on the event level over an interval; discrete crossings cannot be isolated there." }] : [])];
  const summary = { status, requestedInterval, effectiveInterval, achievedInterval, coveredInterval, uncoveredIntervals,
    authoredDomain: object.domain, backwardStop, forwardStop, stateBoundaries, level, direction, evaluations, sampledCrossings: candidates.length,
    matchingCrossings: matching.length, publishedCrossings: events.length, eventLimitReached, nonIsolatedLevelIntervals, tangentialContacts, events };
  const publication = createAnalysisResultEnvelope({ resultId, status: status === "complete" ? "numerical" : status === "unsupported" ? "unsupported" : "heuristic",
    provenance: { source, operation: { type: "graph2d.time-ode-events", algorithm: method, algorithmVersion: GRAPH2D_TIME_ODE_EVENTS_VERSION,
      parameters: { objectId: object.id, requestedInterval, level, direction, maxEvaluations, maxEvents,
        stateBoundaryAbsoluteTimeTolerance: GRAPH2D_ODE_BOUNDARY_TIME_TOLERANCE } },
      numericContext: { precision: { binaryBits: 53 }, tolerance: { absolute: 1e-6, relative: 1e-6 } },
      engine: { name: "math3d-core", version: GRAPH2D_TIME_ODE_EVENTS_VERSION }, elapsedMs: Math.max(0, Date.now() - started) },
    summary, warnings, diagnostics, artifacts: [] });
  return { resultId, objectId: object.id, source, status, requestedInterval, effectiveInterval, achievedInterval, coveredInterval, uncoveredIntervals,
    backwardStop, forwardStop, stateBoundaries, direction, level, evaluations, events, matchingCrossings: matching.length, eventLimitReached,
    nonIsolatedLevelIntervals, segments: artifact?.segments ?? [], method, publication };
}
