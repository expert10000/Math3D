import { evaluateGraph2DExpression, GRAPH2D_EXPRESSION_MAX_NODES,
  type Graph2DExpressionAst, type Graph2DExpressionNode } from "./graph2dExpression";
import { graph2DPolynomialCoefficients, isolateGraph2DPolynomialRoots } from "./graph2dPolynomialRoots";
import { compileGraph2DNumericPreview } from "./mathematicalNumericPreview";
import type { Graph2DDomain, Graph2DDisplay } from "./graph2dDocument";
import { graph2DAxisCoordinate, graph2DAxisValue } from "./graph2dViewport";
import type { Graph2DUnresolvedInterval, Graph2DUnresolvedReason } from "./graph2dUnresolvedCoverage";

export const GRAPH2D_SAMPLER_VERSION = 1 as const;
export const GRAPH2D_MAX_SEGMENTS = 10000;
export const GRAPH2D_MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
export type Graph2DSamplePoint = Readonly<{ x: number; y: number; parameter?: number; rowId?: string }>;
export type Graph2DSampleSegment = Readonly<{
  points: readonly Graph2DSamplePoint[];
  openStart: boolean;
  openEnd: boolean;
}>;
export type Graph2DSamplingDiagnostic = Readonly<{
  code: "empty-domain" | "invalid-sample" | "unsupported-scale" | "suspected-jump" | "depth-limit" | "sample-limit" | "segment-limit" | "output-limit" | "deadline" | "ambiguous-cell" | "unresolved-cell" | "missing-table";
  count: number;
}>;
export type Graph2DSamplingArtifact = Readonly<{
  samplerVersion: typeof GRAPH2D_SAMPLER_VERSION;
  segments: readonly Graph2DSampleSegment[];
  samplesEvaluated: number;
  converged: boolean;
  diagnostics: readonly Graph2DSamplingDiagnostic[];
  /** Explicit x intervals left unverified by subdivision, in ascending order. */
  unresolvedIntervals?: readonly Graph2DUnresolvedInterval[];
  unresolvedIntervalsTruncated?: boolean;
}>;
export type Graph2DSamplingRequest = Readonly<{
  ast: Graph2DExpressionAst;
  variables?: Readonly<Record<string, number>>;
  domain: Graph2DDomain;
  viewport: Graph2DDisplay["viewport"];
  width: number;
  height: number;
  policy: Graph2DDisplay["sampling"];
  deadlineMs?: number;
  /** Opt-in approximate preview only; not a publication authority. */
  nativeNumericPreview?: boolean;
}>;

type ObservedPoint = Graph2DSamplePoint | null;
type Leaf = Readonly<{ left: ObservedPoint; right: ObservedPoint; split: boolean }>;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const pixelsY = (point: Graph2DSamplePoint, request: Graph2DSamplingRequest): number =>
  (graph2DAxisCoordinate(request.viewport.yMax, request.viewport.yScale) - graph2DAxisCoordinate(point.y, request.viewport.yScale)) /
  (graph2DAxisCoordinate(request.viewport.yMax, request.viewport.yScale) - graph2DAxisCoordinate(request.viewport.yMin, request.viewport.yScale)) * request.height;

// Heights alone cannot distinguish a pole from a steep line or detect whole
// periods between probes. Supplement the pixel tests for these supported forms.
function explicitFeatures(request: Graph2DSamplingRequest, min: number, max: number) {
  const scope = request.variables ?? {};
  const exclusions: number[] = [];
  const corners = new Set<number>();
  const poleFamilies: { slope: number; offset: number }[] = [];
  let frequency = 0;
  let visited = 0;
  const expired = () => request.deadlineMs !== undefined && Date.now() > request.deadlineMs;

  const visit = (node: Graph2DExpressionNode) => {
    // Keep preprocessing bounded even for programmatically constructed trees.
    if (++visited > GRAPH2D_EXPRESSION_MAX_NODES || expired()) return;
    if (node.kind === "unary") visit(node.operand);
    if (node.kind === "binary") {
      visit(node.left);
      visit(node.right);
      if (node.operator === "/" && visited <= GRAPH2D_EXPRESSION_MAX_NODES && !expired()) {
        const coefficients = graph2DPolynomialCoefficients(node.right, scope);
        if (coefficients) {
          for (const root of isolateGraph2DPolynomialRoots(coefficients, min, max) ?? []) exclusions.push(root.x);
        }
      }
    }
    if (node.kind !== "call") return;
    visit(node.argument);
    if (node.secondArgument) visit(node.secondArgument);
    if (visited > GRAPH2D_EXPRESSION_MAX_NODES || expired()) return;
    if (!["abs", "sin", "cos", "tan", "sec", "cot", "csc"].includes(node.functionName)) return;
    const coefficients = graph2DPolynomialCoefficients(node.argument, scope);
    if (coefficients?.length !== 2) return;
    const offset = coefficients[0]!, slope = coefficients[1]!;
    if (node.functionName === "abs") {
      const x = -offset / slope;
      if (min < x && x < max) corners.add(x);
      return;
    }
    frequency = Math.max(frequency, Math.abs(slope));
    if (node.functionName === "tan" || node.functionName === "sec")
      poleFamilies.push({ slope, offset: offset - Math.PI / 2 });
    if (node.functionName === "cot" || node.functionName === "csc")
      poleFamilies.push({ slope, offset });
  };
  visit(request.ast.root);
  const crossesExclusion = (a: number, b: number) =>
    exclusions.some(x => a <= x && x <= b) || poleFamilies.some(({ slope, offset }) => {
      // Test for an integer phase directly. Enumerating all poles can be unbounded.
      const u = (slope * a + offset) / Math.PI, v = (slope * b + offset) / Math.PI;
      return Math.ceil(Math.min(u, v)) <= Math.floor(Math.max(u, v));
    });
  return { corners, frequency, crossesExclusion };
}

/** Pure sample artifact: callers key it by exact source generation, viewport, and policy. */
export const sampleGraph2DExplicit = (request: Graph2DSamplingRequest): Graph2DSamplingArtifact => {
  if (!finite(request.width) || !finite(request.height) || request.width <= 0 || request.height <= 0 ||
      !finite(request.domain.min) || !finite(request.domain.max) || request.domain.min >= request.domain.max ||
      !finite(request.viewport.xMin) || !finite(request.viewport.xMax) || request.viewport.xMin >= request.viewport.xMax ||
      !finite(request.viewport.yMin) || !finite(request.viewport.yMax) || request.viewport.yMin >= request.viewport.yMax ||
      !Number.isSafeInteger(request.policy.maxSamples) || request.policy.maxSamples < 32 || request.policy.maxSamples > 200000 ||
      !Number.isSafeInteger(request.policy.maxDepth) || request.policy.maxDepth < 1 || request.policy.maxDepth > 24 ||
      !finite(request.policy.tolerancePx) || request.policy.tolerancePx < 0.1 || request.policy.tolerancePx > 16)
    throw new TypeError("Invalid Graph2D sampling request.");

  const min = Math.max(request.domain.min, request.viewport.xMin);
  const max = Math.min(request.domain.max, request.viewport.xMax);
  if (min >= max) return { samplerVersion: GRAPH2D_SAMPLER_VERSION, segments: [], samplesEvaluated: 0,
    converged: true, diagnostics: [{ code: "empty-domain", count: 1 }] };

  const counts = new Map<Graph2DSamplingDiagnostic["code"], number>();
  const note = (code: Graph2DSamplingDiagnostic["code"]) => counts.set(code, (counts.get(code) ?? 0) + 1);
  const cache = new Map<number, ObservedPoint>();
  const nativePlan = request.nativeNumericPreview === true
    ? compileGraph2DNumericPreview(request.ast, [...new Set(["x", ...Object.keys(request.variables ?? {})])]) : null;
  let samplesEvaluated = 0;
  let budgetEnded = false;
  const evaluate = (x: number): ObservedPoint => {
    if (cache.has(x)) return cache.get(x)!;
    if (samplesEvaluated >= request.policy.maxSamples) { note("sample-limit"); budgetEnded = true; return null; }
    if (request.deadlineMs !== undefined && Date.now() > request.deadlineMs) { note("deadline"); budgetEnded = true; return null; }
    samplesEvaluated += 1;
    const bindings = { ...request.variables, x };
    const native = nativePlan?.evaluate(bindings, { deadlineMs: request.deadlineMs });
    // Once a native recipe was selected, invalid samples are gaps, never retried with legacy semantics.
    const result = native ? null : evaluateGraph2DExpression(request.ast, bindings, { deadlineMs: request.deadlineMs });
    const y = native ? native.status === "value" && typeof native.value === "number" ? native.value : null
      : result?.ok ? result.value : null;
    if (native?.status === "limit") { note("deadline"); budgetEnded = true; }
    const point = y !== null && (request.viewport.yScale !== "log10" || y > 0) ? { x, y } : null;
    if (!point) note("invalid-sample");
    cache.set(x, point);
    return point;
  };

  const leaves: Leaf[] = [];
  const features = explicitFeatures(request, min, max);
  const unresolvedIntervals: Graph2DUnresolvedInterval[] = [];
  let unresolvedIntervalsTruncated = false;
  const unresolved = (a: number, b: number, reason: Graph2DUnresolvedReason) => {
    const last = unresolvedIntervals.at(-1);
    if (last && last.max === a && last.reason === reason) unresolvedIntervals[unresolvedIntervals.length - 1] = { ...last, max: b };
    else if (unresolvedIntervals.length < 64) unresolvedIntervals.push({ min: a, max: b, reason });
    else unresolvedIntervalsTruncated = true;
  };
  const subdivide = (left: ObservedPoint, right: ObservedPoint, a: number, b: number, depth: number): void => {
    const skip = (reason: Graph2DUnresolvedReason = "work-limit") => {
      unresolved(a, b, reason);
      leaves.push({ left, right, split: true });
    };
    if (budgetEnded) return skip();
    const excluded = features.crossesExclusion(a, b);
    const undersampled = features.frequency * (b - a) > Math.PI / 2;
    const between = (left: number, right: number, f: number) => graph2DAxisValue(graph2DAxisCoordinate(left, request.viewport.xScale) +
      (graph2DAxisCoordinate(right, request.viewport.xScale) - graph2DAxisCoordinate(left, request.viewport.xScale)) * f, request.viewport.xScale);
    const middleX = between(a, b, .5);
    if (middleX === a || middleX === b) {
      if (excluded || undersampled) { note("unresolved-cell"); return skip("refinement-limit"); }
      leaves.push({ left, right, split: !left || !right }); return;
    }
    const middle = evaluate(middleX);
    if (budgetEnded) return skip();
    const pixelWidth = (graph2DAxisCoordinate(b, request.viewport.xScale) - graph2DAxisCoordinate(a, request.viewport.xScale)) /
      (graph2DAxisCoordinate(request.viewport.xMax, request.viewport.xScale) - graph2DAxisCoordinate(request.viewport.xMin, request.viewport.xScale)) * request.width;
    // Do not exhaust the scene budget subdividing an entirely undefined screen cell.
    // A bounded scan can miss narrow valid islands: retain a gap and report uncertainty.
    if (!left && !right && !middle && pixelWidth <= Math.max(1, request.policy.tolerancePx * 4)) {
      note("unresolved-cell"); return skip("undefined");
    }
    let invalid = !left || !right || !middle;
    let deviation = 0;
    let jump = false;
    if (left && right && middle) {
      const linearY = (pixelsY(left, request) + pixelsY(right, request)) / 2;
      deviation = Math.abs(pixelsY(middle, request) - linearY);
      if (!excluded && !undersampled && deviation <= request.policy.tolerancePx && pixelWidth > 4 && !budgetEnded) {
        const firstQuarter = evaluate(between(a, b, .25));
        const thirdQuarter = evaluate(between(a, b, .75));
        if (budgetEnded) return skip();
        if (!firstQuarter || !thirdQuarter) { invalid = true; deviation = Number.POSITIVE_INFINITY; }
        else deviation = Math.max(deviation,
          Math.abs(pixelsY(firstQuarter, request) - (3 * pixelsY(left, request) + pixelsY(right, request)) / 4),
          Math.abs(pixelsY(thirdQuarter, request) - (pixelsY(left, request) + 3 * pixelsY(right, request)) / 4));
      }
      const verticalSpan = Math.abs(pixelsY(right, request) - pixelsY(left, request));
      jump = pixelWidth <= 1 && verticalSpan > Math.max(12, request.height * 0.03);
    }
    const refine = invalid || deviation > request.policy.tolerancePx || jump || excluded || undersampled;
    if (refine && depth < request.policy.maxDepth && !budgetEnded) {
      subdivide(left, middle, a, middleX, depth + 1);
      subdivide(middle, right, middleX, b, depth + 1);
      return;
    }
    if (undersampled || (refine && !invalid && !jump && !excluded)) {
      note("depth-limit");
      unresolved(a, b, "refinement-limit");
    } else if (invalid) unresolved(a, b, "undefined");
    else if (jump || excluded) unresolved(a, b, "discontinuity");
    if (jump || excluded) note("suspected-jump");
    leaves.push({ left, right, split: invalid || jump || excluded || undersampled });
  };

  const seeds = Math.min(64, Math.max(8, Math.floor(request.width / 12)), Math.floor(request.policy.maxSamples / 4));
  const seed = (fraction: number) => graph2DAxisValue(graph2DAxisCoordinate(min, request.viewport.xScale) +
    (graph2DAxisCoordinate(max, request.viewport.xScale) - graph2DAxisCoordinate(min, request.viewport.xScale)) * fraction, request.viewport.xScale);
  const stops = new Set([min, max, ...features.corners]);
  for (let index = 1; index < seeds; index += 1) stops.add(seed(index / seeds));
  const ordered = [...stops].sort((a, b) => a - b);
  for (let index = 1; index < ordered.length; index += 1) {
    const a = ordered[index - 1]!, b = ordered[index]!;
    subdivide(evaluate(a), evaluate(b), a, b, 0);
  }

  const segments: Graph2DSampleSegment[] = [];
  let current: Graph2DSamplePoint[] = [];
  let outputBytes = 0;
  let outputEnded = false;
  const append = (point: Graph2DSamplePoint) => {
    if (outputEnded || current.at(-1)?.x === point.x) return;
    outputBytes += JSON.stringify(point).length + 1;
    if (outputBytes > GRAPH2D_MAX_OUTPUT_BYTES) { note("output-limit"); outputEnded = true; return; }
    current.push(point);
  };
  const flush = () => {
    if (current.length >= 2) {
      if (segments.length >= GRAPH2D_MAX_SEGMENTS) { note("segment-limit"); outputEnded = true; }
      else segments.push({ points: current, openStart: current[0]!.x === request.domain.min && !request.domain.includeMin,
        openEnd: current.at(-1)!.x === request.domain.max && !request.domain.includeMax });
    }
    current = [];
  };
  for (const leaf of leaves) {
    if (outputEnded) break;
    if (leaf.split) { flush(); continue; }
    if (leaf.left && leaf.right) { append(leaf.left); append(leaf.right); }
  }
  flush();
  const diagnostics = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([code, count]) => ({ code, count }));
  const incomplete = diagnostics.some((item) => ["depth-limit", "sample-limit", "segment-limit", "output-limit", "deadline", "unresolved-cell"].includes(item.code));
  return { samplerVersion: GRAPH2D_SAMPLER_VERSION, segments, samplesEvaluated, converged: !incomplete, diagnostics,
    ...(unresolvedIntervals.length ? { unresolvedIntervals } : {}),
    ...(unresolvedIntervalsTruncated ? { unresolvedIntervalsTruncated } : {}) };
};
