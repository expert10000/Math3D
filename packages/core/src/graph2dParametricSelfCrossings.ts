import { createAnalysisResultEnvelope } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import type { Graph2DDocument } from "./graph2dDocument";
import { graph2DExpressionPossibleDomainBoundary } from "./graph2dInterval";
import { evaluateGraph2DParametric, sampleGraph2DPath } from "./graph2dParametric";
import type { ScientificSourceGeneration } from "./scientificJobs";

const VERSION = "1";
const METHOD = "bounded-parametric-branch-refinement";
const PAIR_LIMIT = 128_000;
const RESULT_LIMIT = 64;
const PILOT_CELLS = 16;
const PAIR_EPSILON = 1e-10;
const MIN_CROSSING_SINE = 1e-4;
const MIN_RELATIVE_SPEED = 1e-6;
const SAMPLING_SIZE = 1024;
const SAMPLING_TOLERANCE_PX = .4;

type Point = { x: number; y: number };
type PathPoint = Point & { parameter: number };
type Edge = { start: PathPoint; end: PathPoint; vector: Point; length: number };
type Crossing = Point & { firstParameter: number; secondParameter: number; residual: number };
type Interval = { min: number; max: number };

const difference = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const length = ({ x, y }: Point) => Math.hypot(x, y);
const clamp = (fraction: number) => Math.max(0, Math.min(1, fraction));
const parameterAt = (edge: Edge, fraction: number) =>
  fraction === 1 ? edge.end.parameter : edge.start.parameter + fraction * (edge.end.parameter - edge.start.parameter);

function chordPair(a: Edge, b: Edge): [number, number] | "overlap" | null {
  const delta = difference(b.start, a.start);
  const determinant = cross(a.vector, b.vector);
  if (Math.abs(determinant) <= PAIR_EPSILON * a.length * b.length) {
    if (Math.abs(cross(delta, a.vector)) > PAIR_EPSILON * a.length) return null;
    const from = dot(delta, a.vector) / a.length ** 2;
    const to = dot(difference(b.end, a.start), a.vector) / a.length ** 2;
    const overlap = Math.min(1, Math.max(from, to)) - Math.max(0, Math.min(from, to));
    return overlap * a.length > PAIR_EPSILON ? "overlap" : null;
  }
  const u = cross(delta, b.vector) / determinant;
  const v = cross(delta, a.vector) / determinant;
  return u >= -PAIR_EPSILON && u <= 1 + PAIR_EPSILON && v >= -PAIR_EPSILON && v <= 1 + PAIR_EPSILON ?
    [clamp(u), clamp(v)] : null;
}

/** Chords seed the search. Evaluate and refine both branches on the authored curve. */
function refinePair(a: Edge, b: Edge, seed: [number, number], sample: (t: number) => PathPoint | null,
  parameterEpsilon: number, normalizedTolerance: number): [PathPoint, PathPoint] | null {
  const at = (edge: Edge, fraction: number) => sample(parameterAt(edge, fraction));
  const secant = (edge: Edge, fraction: number, step: number): Point | null => {
    const left = clamp(fraction - step), right = clamp(fraction + step);
    const start = at(edge, left), end = at(edge, right);
    if (!start || !end) return null;
    return { x: (end.x - start.x) / (right - left), y: (end.y - start.y) / (right - left) };
  };
  const tangent = (edge: Edge, fraction: number): Point | null => {
    // Keep both probes inside the validated cell. Two scales reduce the bias
    // of one-sided secants at its endpoints.
    const coarse = secant(edge, fraction, .001), fine = secant(edge, fraction, .0005);
    if (!coarse || !fine) return null;
    const estimate = { x: 2 * fine.x - coarse.x, y: 2 * fine.y - coarse.y };
    const speed = length(estimate);
    return Number.isFinite(speed) && speed > MIN_RELATIVE_SPEED * edge.length ? estimate : null;
  };
  let [u, v] = seed;
  for (let iteration = 0; iteration < 16; iteration++) {
    const first = at(a, u), second = at(b, v);
    const firstTangent = tangent(a, u), secondTangent = tangent(b, v);
    if (!first || !second || !firstTangent || !secondTangent ||
        second.parameter - first.parameter <= parameterEpsilon) return null;
    const determinant = cross(firstTangent, secondTangent);
    if (Math.abs(determinant) <= MIN_CROSSING_SINE * length(firstTangent) * length(secondTangent)) return null;
    const residual = difference(second, first);
    if (length(residual) <= normalizedTolerance) return [first, second];
    const nextU = clamp(u + cross(residual, secondTangent) / determinant);
    const nextV = clamp(v + cross(residual, firstTangent) / determinant);
    if (nextU === u && nextV === v) return null;
    [u, v] = [nextU, nextV];
  }
  return null;
}

export function analyzeGraph2DParametricSelfCrossings({ document, objectId, interval, tolerance, maxEvaluations }: {
  document: Graph2DDocument; objectId: string; interval: Interval; tolerance: number; maxEvaluations: number;
}) {
  const object = document.source.objects.find(o => o.id === objectId);
  const span = interval.max - interval.min;
  if (object?.kind !== "parametric" || !Number.isFinite(span) || span <= 0 ||
      interval.min < object.domain.min || interval.max > object.domain.max ||
      !Number.isFinite(tolerance) || tolerance <= 0 || !Number.isInteger(maxEvaluations) ||
      maxEvaluations < 32 || maxEvaluations > 12000) throw new RangeError("Invalid parametric self-crossing source, bounds, tolerance or budget.");
  const started = Date.now();
  const source: ScientificSourceGeneration = { documentId: document.identity.id, revision: document.identity.revision,
    structuralHash: document.identity.structuralHash, generation: document.identity.revision };
  const variables = Object.fromEntries(document.source.variables.map(v => [v.name, v.value]));
  const cache = new Map<number, PathPoint | null>();
  let evaluationLimit = false;
  const evaluate = (parameter: number): PathPoint | null => {
    const cached = cache.get(parameter);
    if (cached !== undefined) return cached;
    if (cache.size >= maxEvaluations) { evaluationLimit = true; return null; }
    const point = evaluateGraph2DParametric(object, variables, parameter);
    const sample = point && { x: point.x, y: point.y, parameter };
    cache.set(parameter, sample);
    return sample;
  };

  const pilot = Array.from({ length: PILOT_CELLS + 1 }, (_, i) =>
    evaluate(i === PILOT_CELLS ? interval.max : interval.min + span * (i / PILOT_CELLS))).filter(p => p !== null);
  const reference = pilot[0] ?? { x: 0, y: 0 };
  const extent = Math.max(0, ...pilot.map(p => length(difference(p, reference))));
  const scale = extent || 1;
  const sample = (t: number): PathPoint | null => {
    const point = evaluate(t);
    if (!point) return null;
    const x = (point.x - reference.x) / scale, y = (point.y - reference.y) / scale;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y, parameter: t } : null;
  };

  // Fixed source coordinates make the candidate scan independent of pan, zoom and axis scales.
  const samplingBudget = Math.floor(maxEvaluations * .75);
  const sampled = samplingBudget >= 32 && Number.isFinite(extent) ? sampleGraph2DPath({
    domain: { ...interval, includeMin: true, includeMax: true },
    viewport: { xMin: -1, xMax: 1, yMin: -1, yMax: 1, aspect: "free" },
    width: SAMPLING_SIZE, height: SAMPLING_SIZE,
    policy: { maxSamples: samplingBudget, maxDepth: 12, tolerancePx: SAMPLING_TOLERANCE_PX },
    evaluate: sample,
  }) : null;
  const edges: Edge[] = [];
  let degenerate = 0, domainGaps = 0;
  for (const segment of sampled?.segments ?? []) {
    for (let i = 1; i < segment.points.length; i++) {
      const start = segment.points[i - 1]!, end = segment.points[i]!;
      if (start.parameter === undefined || end.parameter === undefined) continue;
      const bounds = [start.parameter, end.parameter] as const;
      if (graph2DExpressionPossibleDomainBoundary(object.xExpression.ast, bounds, variables, "t") ||
          graph2DExpressionPossibleDomainBoundary(object.yExpression.ast, bounds, variables, "t")) {
        domainGaps++;
        continue;
      }
      const vector = difference(end, start), edgeLength = length(vector);
      if (edgeLength <= 16 * Number.EPSILON) { degenerate++; continue; }
      edges.push({ start: { ...start, parameter: start.parameter }, end: { ...end, parameter: end.parameter }, vector, length: edgeLength });
    }
  }
  const parameterEpsilon = Math.max(span * 1e-9, 8 * Number.EPSILON * Math.max(Math.abs(interval.min), Math.abs(interval.max)));
  const normalizedTolerance = Math.min(tolerance / scale, 1e-11);
  const crossings: Crossing[] = [];
  let pairs = 0, overlaps = 0, unresolved = 0, pairLimit = false, resultLimit = false;
  scan: for (let i = 0; i < edges.length; i++) {
    const a = edges[i]!;
    for (let j = i + 1; j < edges.length; j++) {
      if (pairs >= PAIR_LIMIT) { pairLimit = true; break scan; }
      pairs++;
      const b = edges[j]!;
      const seed = chordPair(a, b);
      if (seed === "overlap") { overlaps++; continue; }
      if (!seed || b.start.parameter <= a.end.parameter) continue;
      // The meeting of the two ends of the requested closed traversal is its seam.
      if (parameterAt(a, seed[0]) - interval.min <= parameterEpsilon &&
          interval.max - parameterAt(b, seed[1]) <= parameterEpsilon) continue;
      const refined = refinePair(a, b, seed, sample, parameterEpsilon, normalizedTolerance);
      if (evaluationLimit) break scan;
      if (!refined) { unresolved++; continue; }
      const [first, second] = refined;
      if (first.parameter - interval.min <= parameterEpsilon && interval.max - second.parameter <= parameterEpsilon) continue;
      if (crossings.some(c => Math.abs(c.firstParameter - first.parameter) <= parameterEpsilon &&
          Math.abs(c.secondParameter - second.parameter) <= parameterEpsilon)) continue;
      const p = evaluate(first.parameter)!, q = evaluate(second.parameter)!;
      const residual = length(difference(p, q));
      if (residual > tolerance) { unresolved++; continue; }
      if (crossings.length >= RESULT_LIMIT) { resultLimit = true; break scan; }
      crossings.push({ firstParameter: first.parameter, secondParameter: second.parameter,
        x: p.x + (q.x - p.x) / 2, y: p.y + (q.y - p.y) / 2, residual });
    }
  }
  crossings.sort((a, b) => a.firstParameter - b.firstParameter || a.secondParameter - b.secondParameter);
  const warnings = [
    "This finite scan reports transverse crossing candidates over the effective parameter interval. Narrow crossings and tangencies can be missed.",
    "The residual is the Euclidean separation of the two evaluated curve points in raw graph coordinates. It does not bound parameter error or convert units.",
  ];
  const diagnostics = [
    ...(!sampled ? [{ code: "scan-unavailable", severity: "warning" as const,
      message: "There was insufficient sampling budget or coordinate range to start the candidate scan." }] : []),
    ...(sampled && !sampled.converged ? [{ code: "sampling-incomplete", severity: "warning" as const,
      message: `Unresolved parameter cells were excluded as gaps. ${sampled.diagnostics.map(d => `${d.code}: ${d.count}`).join(", ")}.` }] : []),
    ...(domainGaps ? [{ code: "possible-domain-boundary", severity: "warning" as const,
      message: `${domainGaps} chords contain possible source domain boundaries and were excluded.` }] : []),
    ...(overlaps || degenerate ? [{ code: "possible-retracing", severity: "warning" as const,
      message: `${overlaps} overlapping chord pairs and ${degenerate} stationary chords remain unresolved. Possible retracing does not define isolated crossings.` }] : []),
    ...(unresolved ? [{ code: "unresolved-candidate", severity: "warning" as const,
      message: `${unresolved} chord candidates could not be refined to distinct transverse branches.` }] : []),
    ...(evaluationLimit || pairLimit || resultLimit ? [{ code: "work-limit", severity: "warning" as const,
      message: `The ${evaluationLimit ? "evaluation" : pairLimit ? "segment-pair" : "result"} limit stopped the scan.` }] : []),
  ];
  const status = diagnostics.length ? "incomplete" as const : "complete" as const;
  const parameters = { objectId, interval, tolerance, maxEvaluations, pairLimit: PAIR_LIMIT, resultLimit: RESULT_LIMIT,
    minimumCrossingSine: MIN_CROSSING_SINE };
  const resultId = `graph2d.parametric-self-crossings.${structuralHash({ source, parameters, version: VERSION }).slice(7)}`;
  const publication = createAnalysisResultEnvelope({ resultId, status: status === "complete" ? "numerical" : "heuristic",
    provenance: { source, operation: { type: "graph2d.parametric-self-crossings", algorithm: METHOD, algorithmVersion: VERSION, parameters },
      numericContext: { precision: { binaryBits: 53 }, tolerance: { absolute: tolerance } },
      engine: { name: "math3d-core", version: VERSION }, elapsedMs: Math.max(0, Date.now() - started) },
    summary: { status, interval, crossings, evaluations: cache.size, pairs }, warnings, diagnostics, artifacts: [] });
  return { resultId, method: METHOD, status, interval, crossings, evaluations: cache.size, pairs, publication };
}
