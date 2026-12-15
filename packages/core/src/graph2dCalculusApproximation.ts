import type { Graph2DDocument } from "./graph2dDocument";
import {
  graph2DCalculusSource, validateGraph2DCalculusInterval, validateGraph2DCalculusTolerance,
  type Graph2DCalculusInterval,
} from "./graph2dCalculusSource";
import { GRAPH2D_MAX_TAYLOR_DEGREE, graph2DTaylorSeries } from "./graph2dTaylor";

type Method = "taylor" | "interpolation" | "chebyshev";
export type Graph2DApproximationSettings = Readonly<{
  method: Method;
  interval: Graph2DCalculusInterval;
  degree: number;
  center: number;
  tolerance: number;
  probe: number;
  compare?: boolean;
}>;
export type Graph2DApproximationRow = Readonly<{
  x: number;
  value: number | null;
  approximation: number | null;
  error: number | null;
}>;

const sampleCount = 129;
const finite = (value: number) => Number.isFinite(value) ? value : null;
export const evaluateGraph2DPolynomial = (coefficients: readonly number[], x: number) =>
  coefficients.reduceRight((sum, coefficient) => coefficient + x * sum, 0);

function interpolate(at: (x: number) => number | null, interval: Graph2DCalculusInterval, degree: number) {
  const { min, max } = interval;
  const x = Array.from({ length: degree + 1 }, (_, i) =>
    degree === 0 ? min / 2 + max / 2 : min + (max - min) * (i / degree));
  const nodes = x.map((coordinate, i) => {
    const value = at(coordinate);
    if (value === null) throw new RangeError("An interpolation node meets an undefined function value.");
    const denominator = x.reduce((total, other, j) => i === j ? total : total * ((coordinate - other) / (max - min)), 1);
    if (denominator === 0) throw new RangeError("The interpolation nodes are indistinguishable at this scale.");
    return { x: coordinate, value, weight: 1 / denominator };
  });
  return {
    nodes,
    at: (coordinate: number) => {
      const match = nodes.find(node => coordinate === node.x);
      if (match) return match.value;
      let numerator = 0, denominator = 0;
      for (const node of nodes) {
        const weight = node.weight / ((coordinate - node.x) / (max - min));
        numerator += weight * node.value;
        denominator += weight;
      }
      return numerator / denominator;
    },
  };
}

function chebyshevProjection(at: (x: number) => number | null, interval: Graph2DCalculusInterval, degree: number) {
  const { min, max } = interval;
  const center = min / 2 + max / 2, radius = (max - min) / 2;
  const nodes = Array.from({ length: 64 }, (_, k) => {
    const angle = Math.PI * (k + 0.5) / 64;
    const x = center + radius * Math.cos(angle), value = at(x);
    if (value === null) throw new RangeError("A Chebyshev sample meets an undefined function value.");
    return { x, value, angle };
  });
  const coefficients = Array.from({ length: degree + 1 }, (_, index) =>
    (index === 0 ? 1 : 2) * nodes.reduce((sum, node) => sum + node.value * Math.cos(index * node.angle) / nodes.length, 0));
  if (coefficients.some(value => !Number.isFinite(value))) throw new RangeError("Chebyshev coefficients exceed finite range.");
  return {
    nodes, coefficients,
    at: (x: number) => {
      const z = (x - center) / radius;
      let next = 0, following = 0;
      for (let k = degree; k >= 1; k--) {
        const value = coefficients[k]! + 2 * z * next - following;
        following = next; next = value;
      }
      return coefficients[0]! + z * next - following;
    },
  };
}

export function analyzeGraph2DApproximation(document: Graph2DDocument, objectId: string, settings: Graph2DApproximationSettings) {
  const source = graph2DCalculusSource(document, objectId);
  const { method, interval, center, degree, tolerance, probe } = settings;
  const width = validateGraph2DCalculusInterval(interval, source.object.domain);
  validateGraph2DCalculusTolerance(tolerance);
  if (!Number.isSafeInteger(degree) || degree < 0 || degree > GRAPH2D_MAX_TAYLOR_DEGREE)
    throw new RangeError("The degree is outside the supported range.");
  if (!Number.isFinite(probe) || probe < interval.min || probe > interval.max)
    throw new RangeError("Place the error probe inside the comparison interval.");
  const create = (order: number) => {
    if (method === "interpolation") {
      const approximation = interpolate(source.at, interval, order);
      return { coefficients: null, ...approximation };
    }
    if (method === "chebyshev") return chebyshevProjection(source.at, interval, order);
    if (source.at(center) === null) throw new RangeError("The expansion center must have a finite source value.");
    const coefficients = graph2DTaylorSeries(source.object.expression.ast, source.variables, center, order);
    return { coefficients, nodes: [], at: (x: number) => evaluateGraph2DPolynomial(coefficients, x - center) };
  };
  const approximation = create(degree);
  const coordinates = Array.from({ length: sampleCount }, (_, index) =>
    index === sampleCount - 1 ? interval.max : interval.min + width * (index / (sampleCount - 1)));
  const exact = coordinates.map(x => source.at(x));
  const row = (x: number, at: (x: number) => number, value: number | null): Graph2DApproximationRow => {
    const approximated = finite(at(x));
    return { x, value, approximation: approximated, error: value === null || approximated === null ?
      null : finite(Math.abs(value - approximated)) };
  };
  const rows = coordinates.map((x, index) => row(x, approximation.at, exact[index]!));
  const summary = (data: readonly Graph2DApproximationRow[]) => {
    const errors = data.flatMap(entry => entry.error === null ? [] : [entry.error]);
    return { maxError: errors.length ? Math.max(...errors) : null, samples: data.length, resolved: errors.length };
  };
  const convergence = [...new Set([1, 3, 5, 7, 11, degree])].sort((a, b) => a - b).map(order => {
    if (order === degree) return { degree: order, ...summary(rows) };
    try {
      const candidate = create(order);
      return { degree: order, ...summary(coordinates.map((x, i) => row(x, candidate.at, exact[i]!))) };
    } catch { return { degree: order, maxError: null, samples: rows.length, resolved: 0 }; }
  });
  let comparison: { coefficients: number[]; difference: number | null } | { error: string } | null = null;
  if (method === "taylor" && settings.compare && approximation.coefficients) {
    try {
      const coefficients = graph2DTaylorSeries(source.object.expression.ast, source.variables, center, degree, "symbolic");
      comparison = { coefficients, difference: finite(Math.max(...coefficients.map((value, i) =>
        Math.abs(value - approximation.coefficients![i]!)))) };
    } catch (error) { comparison = { error: (error as Error).message }; }
  }
  const stats = summary(rows);
  return {
    settings, coefficients: approximation.coefficients, nodes: approximation.nodes, rows, summary: stats, convergence, comparison,
    withinTolerance: stats.resolved === stats.samples && stats.maxError !== null && stats.maxError <= tolerance,
    probes: [...new Set([probe, 1, 3])].filter(x => x >= interval.min && x <= interval.max)
      .sort((a, b) => a - b).map(x => row(x, approximation.at, source.at(x))),
  };
}

export type Graph2DApproximation = ReturnType<typeof analyzeGraph2DApproximation>;
