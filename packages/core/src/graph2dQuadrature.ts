import { integrateGraph2DSimpsonCell } from "./graph2dAdaptiveSimpson";
import {
  graph2DCalculusSource, validateGraph2DCalculusInterval, validateGraph2DCalculusTolerance,
  type Graph2DCalculusInterval, type Graph2DCalculusPoint,
} from "./graph2dCalculusSource";
import { evaluateGraph2DPolynomial } from "./graph2dCalculusApproximation";
import type { Graph2DDocument } from "./graph2dDocument";
import { GRAPH2D_MAX_TAYLOR_DEGREE, graph2DPolynomialDegree, graph2DTaylorSeries } from "./graph2dTaylor";

export const GRAPH2D_QUADRATURE_METHODS = ["left", "midpoint", "right", "trapezoid", "simpson"] as const;
export type Graph2DQuadratureMethod = (typeof GRAPH2D_QUADRATURE_METHODS)[number];
export type Graph2DQuadratureSettings = Readonly<{
  interval: Graph2DCalculusInterval;
  method: Graph2DQuadratureMethod;
  count: number;
  againstId?: string;
  absolute: boolean;
  tolerance: number;
}>;
type Scalar = (x: number) => number | null;
type Cell = Readonly<{ min: number; max: number; contribution: number | null; polygon: readonly Graph2DCalculusPoint[] }>;

const finite = (value: number) => Number.isFinite(value) ? value : null;

function adaptiveReference(evaluate: Scalar, min: number, max: number, tolerance: number) {
  const cells = 64;
  let value = 0, errorEstimate = 0, evaluations = 0, unresolved = 0;
  const sample = (x: number) => ++evaluations <= 3600 ? evaluate(x) : null;
  for (let i = 0; i < cells; i++) {
    const a = min + (max - min) * (i / cells), b = i === cells - 1 ? max : min + (max - min) * ((i + 1) / cells);
    const fa = sample(a), fm = sample(a / 2 + b / 2), fb = sample(b);
    const cell = fa === null || fm === null || fb === null ? null :
      integrateGraph2DSimpsonCell(sample, a, b, fa, fm, fb, tolerance / cells);
    if (!cell || !Number.isFinite(cell.value)) { unresolved++; continue; }
    value += cell.value; errorEstimate += cell.error;
  }
  return { value: unresolved ? null : finite(value), errorEstimate: unresolved ? null : finite(errorEstimate), unresolved };
}

function composite(interval: Graph2DCalculusInterval, method: Graph2DQuadratureMethod, count: number,
  height: Scalar, baseline: Scalar | null) {
  const { min, max } = interval;
  const h = (max - min) / count;
  const group = method === "simpson" ? 2 : 1;
  let sum = 0, unresolved = 0;
  const panels: Cell[] = [];
  for (let i = 0; i < count; i += group) {
    const a = min + i * h, b = i + group === count ? max : min + (i + group) * h;
    const nodes = method === "simpson" ? [a, a / 2 + b / 2, b] : method === "trapezoid" ? [a, b] :
      [method === "left" ? a : method === "right" ? b : a / 2 + b / 2];
    const values = nodes.map(height);
    if (values.some(value => value === null)) {
      unresolved++;
      if (baseline) panels.push({ min: a, max: b, contribution: null, polygon: [] });
      continue;
    }
    const [left, middle, right] = values as number[];
    const mean = method === "simpson" ? (left! + 4 * middle! + right!) / 6 :
      method === "trapezoid" ? (left! + middle!) / 2 : left!;
    const contribution = (b - a) * mean;
    if (!Number.isFinite(contribution)) { unresolved++; continue; }
    sum += contribution;
    if (!baseline) continue;
    const offsets = method === "simpson" ? [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] : [0, 1];
    const samples = offsets.map(t => {
      const x = t === 1 ? b : a + (b - a) * t;
      const base = baseline(x);
      const displacement = method === "simpson" ?
        (1 - 2 * t) * (1 - t) * left! + 4 * t * (1 - t) * middle! + t * (2 * t - 1) * right! :
        method === "trapezoid" ? (1 - t) * left! + t * middle! : left!;
      return { x, base, top: base === null ? null : finite(base + displacement) };
    });
    const polygon = samples.some(item => item.base === null || item.top === null) ? [] :
      [...samples.map(item => ({ x: item.x, y: item.top! })), ...samples.reverse().map(item => ({ x: item.x, y: item.base! }))];
    panels.push({ min: a, max: b, contribution, polygon });
  }
  return { value: unresolved ? null : finite(sum), panels, unresolved };
}

export function analyzeGraph2DQuadrature(document: Graph2DDocument, objectId: string, settings: Graph2DQuadratureSettings) {
  const source = graph2DCalculusSource(document, objectId);
  const against = settings.againstId ? graph2DCalculusSource(document, settings.againstId) : null;
  const { interval, method, count, tolerance, absolute } = settings;
  validateGraph2DCalculusInterval(interval, source.object.domain);
  if (against) validateGraph2DCalculusInterval(interval, against.object.domain);
  validateGraph2DCalculusTolerance(tolerance);
  if (!GRAPH2D_QUADRATURE_METHODS.includes(method) || !Number.isSafeInteger(count) || count < 1 || count > 256 ||
      method === "simpson" && count % 2 !== 0)
    throw new RangeError("Choose 1–256 intervals. Simpson’s method requires an even count.");
  const other: Scalar = against ? against.at : () => 0;
  const height: Scalar = x => {
    const high = source.at(x), low = other(x);
    if (high === null || low === null) return null;
    return finite(absolute ? Math.abs(high - low) : high - low);
  };
  const baseline: Scalar = absolute ? x => {
    const a = source.at(x), b = other(x);
    return a === null || b === null ? null : Math.min(a, b);
  } : other;
  const result = composite(interval, method, count, height, baseline);
  let reference: { method: "polynomial" | "adaptive"; value: number | null; errorEstimate: number | null } | null = null;
  if (!absolute) {
    // Both polynomial antiderivatives share the midpoint origin and the same finite interval.
    const polynomialIntegral = (entry: typeof source) => {
      const ast = entry.object.expression.ast;
      const degree = graph2DPolynomialDegree(ast.root);
      if (degree === null || degree > GRAPH2D_MAX_TAYLOR_DEGREE ||
          entry.at(interval.min) === null || entry.at(interval.max) === null) return null;
      const center = interval.min / 2 + interval.max / 2;
      const anti = [0, ...graph2DTaylorSeries(ast, entry.variables, center, degree).map((value, i) => value / (i + 1))];
      return finite(evaluateGraph2DPolynomial(anti, interval.max - center) - evaluateGraph2DPolynomial(anti, interval.min - center));
    };
    try {
      const a = polynomialIntegral(source), b = against ? polynomialIntegral(against) : 0;
      const value = a === null || b === null ? null : finite(a - b);
      if (value !== null) reference = { method: "polynomial", value, errorEstimate: null };
    } catch { /* A bounded adaptive reference is still available for well-behaved samples. */ }
  }
  if (!reference) {
    const adaptive = adaptiveReference(height, interval.min, interval.max, tolerance / 10);
    reference = { method: "adaptive", value: adaptive.value, errorEstimate: adaptive.errorEstimate };
  }
  const errorOf = (value: number | null) => value === null || reference.value === null ?
    null : finite(Math.abs(value - reference.value));
  const convergence = [...new Set([2, 4, 8, 16, 32, 64, 128, count])].sort((a, b) => a - b).map(n => {
    const estimate = n === count ? result : composite(interval, method, n, height, null);
    return { count: n, value: estimate.value, error: errorOf(estimate.value), unresolved: estimate.unresolved };
  });
  return { settings, ...result, reference, error: errorOf(result.value), convergence };
}

export type Graph2DQuadrature = ReturnType<typeof analyzeGraph2DQuadrature>;
export type Graph2DImproperSettings = Readonly<{
  lower: number | "-infinity";
  upper: number | "infinity";
  split?: number;
  tolerance: number;
}>;

/** Integrate each piece independently so symmetric cancellation cannot certify an improper integral. */
export function analyzeGraph2DImproperIntegral(document: Graph2DDocument, objectId: string, settings: Graph2DImproperSettings) {
  const source = graph2DCalculusSource(document, objectId);
  const { lower, upper, tolerance } = settings;
  validateGraph2DCalculusTolerance(tolerance);
  const a = lower === "-infinity" ? -Infinity : lower, b = upper === "infinity" ? Infinity : upper;
  if (a >= b || typeof lower === "number" && !Number.isFinite(lower) || typeof upper === "number" && !Number.isFinite(upper))
    throw new RangeError("Enter increasing bounds. Use −∞ and +∞ for unbounded sides.");
  const continuation = !Number.isFinite(a) || !Number.isFinite(b);
  if (!continuation) validateGraph2DCalculusInterval({ min: a, max: b }, source.object.domain);
  const split = settings.split ?? (!Number.isFinite(a) && !Number.isFinite(b) ? 0 : undefined);
  if (split !== undefined && (!Number.isFinite(split) || split <= a || split >= b))
    throw new RangeError("The split point must be strictly between the bounds.");
  const pieces = split === undefined ? [[a, b]] : [[a, split], [split, b]];
  const results = pieces.map(([min, max]) => {
    const at = (t: number) => {
      let x: number, jacobian: number;
      if (min === -Infinity) { x = max! - (1 - t) / t; jacobian = 1 / (t * t); }
      else if (max === Infinity) { x = min! + t / (1 - t); jacobian = 1 / ((1 - t) ** 2); }
      else {
        const width = max! - min!;
        // Evaluate from the nearest endpoint to retain precision close to a singularity.
        const u = Math.min(t, 1 - t);
        const offset = width * u * u * (3 - 2 * u);
        x = t <= 0.5 ? min! + offset : max! - offset;
        jacobian = 6 * width * t * (1 - t);
      }
      const value = source.at(x, continuation);
      return value === null ? null : finite(value * jacobian);
    };
    const accuracy = tolerance / pieces.length;
    const steps: { trim: number; value: number | null; change: number | null; errorEstimate: number | null }[] = [];
    for (let k = 0; k < 18; k++) {
      const trim = 2 ** (-k - 4);
      const result = adaptiveReference(at, trim, 1 - trim, accuracy / 8);
      const previous = steps.at(-1), change = result.value === null || previous?.value == null ?
        null : finite(Math.abs(result.value - previous.value));
      steps.push({ trim, value: result.value, change, errorEstimate: result.errorEstimate });
      if (change !== null && change <= accuracy / 2 && previous?.change != null &&
          previous.change <= accuracy / 2 && result.errorEstimate !== null && result.errorEstimate <= accuracy / 4) {
        return { steps, value: result.value, errorEstimate: change + result.errorEstimate };
      }
    }
    return { steps, value: null, errorEstimate: null };
  });
  const converged = results.every(piece => piece.value !== null);
  const value = converged ? finite(results.reduce((sum, piece) => sum + piece.value!, 0)) : null;
  return { settings, continuation, split: split ?? null, pieces: results, value,
    errorEstimate: value === null ? null : finite(results.reduce((sum, piece) => sum + piece.errorEstimate!, 0)) };
}

export type Graph2DImproperIntegral = ReturnType<typeof analyzeGraph2DImproperIntegral>;
