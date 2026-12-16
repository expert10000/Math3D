import { graph2DPolynomialCoefficients, isolateGraph2DPolynomialRoots } from "./graph2dPolynomialRoots";
import { prepareGraph2DParameterAnalysis, type Graph2DParameterPlaneRequest } from "./graph2dParameterSpace";
import type { Graph2DDocument } from "./graph2dDocument";
import { evaluateGraph2DExpression } from "./graph2dExpression";

type Point = { a: number; b: number };
type Range = { min: number; max: number };
type RootCount = number | "all-x" | "unresolved";
export type Graph2DParameterWindowContour = {
  limit: "lower" | "upper";
  x: number;
  included: boolean;
  segments: [Point, Point][];
};
export type Graph2DParameterPlane = {
  a: Range;
  b: Range;
  interval: Range;
} & (
  | { kind: "cusp"; coefficientAxis: "a" | "b"; sign: 1 | -1 }
  | { kind: "sampled"; size: number; counts: RootCount[]; mergers: [Point, Point][];
      windowContours: Graph2DParameterWindowContour[]; windowContoursLimited: boolean }
);

function prepare(document: Graph2DDocument, request: Graph2DParameterPlaneRequest) {
  const analysis = prepareGraph2DParameterAnalysis(document, request);
  const second = document.source.variables.find(variable => variable.name === request.secondParameterName)?.control;
  if (!second || request.secondParameterName === request.parameterName) throw new TypeError("Choose two distinct slider parameters.");
  const a = { min: analysis.control.min, max: analysis.control.max };
  const b = { min: second.min, max: second.max };
  const overrides = (value: number) => ({ [request.secondParameterName]: value });
  return { ...analysis, a, b, overrides };
}

export function analyzeGraph2DParameterPlaneSlice(document: Graph2DDocument, request: Graph2DParameterPlaneRequest, a: number, b: number) {
  const family = prepare(document, request);
  if (!Number.isFinite(b) || b < family.b.min || b > family.b.max) throw new RangeError("The second value must be in the slider range.");
  return family.slice(a, family.overrides(b));
}

function discriminant(coefficients: readonly number[]) {
  const [d, c, b, a] = coefficients;
  if (a !== undefined) return 18 * a * b * c * d - 4 * b ** 3 * d + b * b * c * c - 4 * a * c ** 3 - 27 * a * a * d * d;
  return c * c - 4 * b * d;
}

const lerp = (min: number, max: number, fraction: number) => min + (max - min) * fraction;

type PolynomialSample = { point: Point; coefficients: number[]; scale: number };
type WindowSample = PolynomialSample & { value: number };
const evaluatePolynomial = (coefficients: readonly number[], x: number) =>
  coefficients.reduceRight((value, coefficient) => value * x + coefficient, 0);

function traceWindowContour(nodes: (PolynomialSample | null)[][], x: number,
  evaluate: (point: Point) => PolynomialSample | null, verify: (sample: PolynomialSample, x: number, tolerance: number) => boolean) {
  const atLimit = (sample: PolynomialSample | null): WindowSample | null => {
    if (!sample) return null;
    const value = evaluatePolynomial(sample.coefficients, x);
    return Number.isFinite(value) ? { ...sample, value } : null;
  };
  const grid = nodes.map(row => row.map(atLimit));
  const segments: [Point, Point][] = [];
  const cache = new WeakMap<WindowSample, WeakMap<WindowSample, Point | null>>();
  const segmentKeys = new Set<string>();
  const sameDegree = (a: WindowSample, b: WindowSample) => a.coefficients.length === b.coefficients.length &&
    Math.sign(a.coefficients.at(-1)!) === Math.sign(b.coefficients.at(-1)!);
  let evaluations = 0, limited = false;
  const findCrossing = (start: WindowSample | null, end: WindowSample | null): Point | null => {
    if (!start || !end || !sameDegree(start, end) || (start.value >= 0) === (end.value >= 0)) return null;
    const probe = (fraction: number) => {
      if (evaluations >= 6500) { limited = true; return null; }
      evaluations++;
      const sample = atLimit(evaluate({
        a: lerp(start.point.a, end.point.a, fraction),
        b: lerp(start.point.b, end.point.b, fraction),
      }));
      return sample && sameDegree(start, sample) ? sample : null;
    };

    let left = 0, right = 1;
    let best = Math.abs(start.value) <= Math.abs(end.value) ? start : end;
    let fraction = best === start ? left : right;
    for (let iteration = 0; iteration < 44 && best.value !== 0; iteration++) {
      const middle = (left + right) / 2;
      const sample = probe(middle);
      if (!sample) return null;
      if (Math.abs(sample.value) < Math.abs(best.value)) { best = sample; fraction = middle; }
      if ((sample.value >= 0) === (start.value >= 0)) left = middle;
      else right = middle;
    }

    const scale = evaluatePolynomial(best.coefficients.map(Math.abs), Math.abs(x));
    const tolerance = 1e-10 * Math.max(1, scale);
    const derivative = best.coefficients.slice(1).map((coefficient, index) => coefficient * (index + 1));
    const slope = evaluatePolynomial(derivative, x);
    const slopeScale = evaluatePolynomial(derivative.map(Math.abs), Math.abs(x));
    if (!Number.isFinite(scale) || !Number.isFinite(slopeScale) || !Number.isFinite(slope) ||
        Math.abs(best.value) > tolerance || Math.abs(slope) <= 1e-10 * slopeScale ||
        !verify(best, x, tolerance)) return null;

    // A simple root in x also needs a crossing along this sampled parameter
    // edge. Two scales reject a flat contact or a jump through a single zero.
    const sides: number[] = [];
    for (const direction of [-1, 1]) {
      const room = direction < 0 ? fraction : 1 - fraction;
      if (room < 1 / 2048) continue;
      const step = direction * Math.min(room, 1 / 256);
      const full = probe(fraction + step), half = probe(fraction + step / 2);
      if (!full || !half) return null;
      const delta = full.value - best.value, halfDelta = half.value - best.value;
      if (Math.abs(delta) <= 1e-12 || Math.abs(2 * halfDelta - delta) > .25 * Math.abs(delta)) return null;
      sides.push(Math.sign(delta) * direction);
    }
    if (sides.length === 2 && sides[0] !== sides[1]) return null;
    return best.point;
  };
  const crossing = (start: WindowSample | null, end: WindowSample | null) => {
    if (!start || !end) return null;
    let edges = cache.get(start);
    if (!edges) { edges = new WeakMap(); cache.set(start, edges); }
    if (!edges.has(end)) edges.set(end, findCrossing(start, end));
    return edges.get(end) ?? null;
  };
  for (let row = 1; row < grid.length; row++) for (let column = 1; column < grid[row].length; column++) {
    const bl = grid[row - 1][column - 1], br = grid[row - 1][column];
    const tl = grid[row][column - 1], tr = grid[row][column];
    const diagonal = crossing(bl, tr);
    for (const edges of [[crossing(bl, br), crossing(br, tr), diagonal], [crossing(bl, tl), crossing(tl, tr), diagonal]]) {
      const points = edges.filter(point => point !== null);
      if (points.length !== 2) continue;
      const [first, second] = points;
      if (first.a === second.a && first.b === second.b) continue;
      const key = [`${first.a},${first.b}`, `${second.a},${second.b}`].sort().join("|");
      if (segmentKeys.has(key)) continue;
      segmentKeys.add(key);
      segments.push([first, second]);
    }
  }
  return { segments, limited };
}

export function analyzeGraph2DParameterPlane(document: Graph2DDocument, request: Graph2DParameterPlaneRequest): Graph2DParameterPlane {
  const family = prepare(document, request);
  const { a, b, interval } = family;
  const expression = family.object.expression.source.replace(/\s+/g, "");
  for (const coefficientAxis of ["a", "b"] as const) {
    const [linear, constant] = coefficientAxis === "a"
      ? [request.parameterName, request.secondParameterName] : [request.secondParameterName, request.parameterName];
    for (const sign of [1, -1] as const) {
      if (expression !== `x^3${sign === 1 ? "-" : "+"}${linear}*x+${constant}`) continue;
      const linearRange = coefficientAxis === "a" ? a : b;
      const constantRange = coefficientAxis === "a" ? b : a;
      const radius = Math.min(-interval.min, interval.max);
      // Outside [-radius, radius] the cubic term dominates both lower terms.
      if (radius > 0 && radius ** 2 > Math.max(Math.abs(linearRange.min), Math.abs(linearRange.max)) +
          Math.max(Math.abs(constantRange.min), Math.abs(constantRange.max)) / radius) {
        return { kind: "cusp", a, b, interval, coefficientAxis, sign };
      }
    }
  }

  const size = 25;
  const point = (column: number, row: number): Point => ({
    a: lerp(a.min, a.max, column / size), b: lerp(b.min, b.max, row / size),
  });
  const polynomial = ({ a, b }: Point) => {
    try { return graph2DPolynomialCoefficients(family.object.expression.ast.root, family.evaluateScope(a, family.overrides(b))); }
    catch { return null; }
  };
  const normalizedAt = (point: Point): PolynomialSample | null => {
    const coefficients = polynomial(point);
    if (!coefficients || coefficients.length < 2) return null;
    const scale = Math.max(...coefficients.map(Math.abs));
    return { point, scale, coefficients: coefficients.map(value => value / scale) };
  };
  const count = (point: Point): RootCount => {
    const coefficients = polynomial(point);
    if (coefficients?.length === 1 && coefficients[0] === 0) return "all-x";
    const roots = coefficients && isolateGraph2DPolynomialRoots(coefficients, interval.min, interval.max);
    if (roots) return roots.filter(root => family.contains(root.x)).length;
    const slice = family.slice(point.a, family.overrides(point.b), 650);
    return slice.status === "resolved" ? slice.roots.length : "unresolved";
  };

  // A vanishing discriminant can also result from degree loss or a repeated root
  // outside the x interval. Verify the stationary root before drawing a contour.
  const mergerSample = (sample: PolynomialSample | null) => {
    if (!sample || (sample.coefficients.length !== 3 && sample.coefficients.length !== 4)) return null;
    const leading = sample.coefficients.at(-1)!;
    if (Math.abs(leading) < 1e-12) return null;
    return { ...sample, leading, value: discriminant(sample.coefficients) };
  };
  type EdgeSample = ReturnType<typeof mergerSample>;
  const findMerger = (start: EdgeSample, end: EdgeSample): Point | null => {
    if (!start || !end || start.coefficients.length !== end.coefficients.length ||
        Math.sign(start.leading) !== Math.sign(end.leading) ||
        (start.value >= 0) === (end.value >= 0)) return null;
    let left = start, right = end;
    for (let iteration = 0; iteration < 45; iteration++) {
      const mid = mergerSample(normalizedAt({ a: lerp(left.point.a, right.point.a, .5), b: lerp(left.point.b, right.point.b, .5) }));
      if (!mid || mid.coefficients.length !== start.coefficients.length || Math.sign(mid.leading) !== Math.sign(start.leading)) return null;
      if ((mid.value >= 0) === (start.value >= 0)) left = mid;
      else right = mid;
    }
    const best = Math.abs(left.value) < Math.abs(right.value) ? left : right;
    const slope = best.coefficients.slice(1).map((coefficient, index) => coefficient * (index + 1));
    const stationary = isolateGraph2DPolynomialRoots(slope, interval.min, interval.max);
    const verified = stationary?.some(({ x }) => {
      if (!(x > interval.min && x < interval.max)) return false;
      const residual = best.coefficients.reduceRight((sum, coefficient) => sum * x + coefficient, 0);
      const scale = best.coefficients.reduceRight((sum, coefficient) => sum * Math.abs(x) + Math.abs(coefficient), 0);
      return Number.isFinite(scale) && Math.abs(residual) <= 1e-10 * scale;
    });
    return verified ? best.point : null;
  };
  const polynomialGrid = Array.from({ length: size + 1 }, (_, row) =>
    Array.from({ length: size + 1 }, (_, column) => normalizedAt(point(column, row))));
  const nodes = polynomialGrid.map(row => row.map(mergerSample));
  const counts: RootCount[] = [];
  const mergers: [Point, Point][] = [];
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    counts.push(count(point(column + .5, row + .5)));
    const lower = nodes[row], upper = nodes[row + 1];
    const bl = lower[column], br = lower[column + 1], tl = upper[column], tr = upper[column + 1];
    const diagonal = findMerger(bl, tr);
    for (const crossings of [
      [findMerger(bl, br), findMerger(br, tr), diagonal],
      [findMerger(bl, tl), findMerger(tl, tr), diagonal],
    ]) {
      const points = crossings.filter(crossing => crossing !== null);
      if (points.length === 2) mergers.push([points[0], points[1]]);
    }
  }
  const verifyWindowRoot = ({ point, scale }: PolynomialSample, x: number, tolerance: number) => {
    try {
      const scope = family.evaluateScope(point.a, family.overrides(point.b));
      const evaluated = evaluateGraph2DExpression(family.object.expression.ast, { ...scope, x });
      return evaluated.ok && Math.abs(evaluated.value / scale) <= tolerance;
    } catch { return false; }
  };
  let windowContoursLimited = false;
  const windowContours = (["lower", "upper"] as const).flatMap(limit => {
    const x = limit === "lower" ? interval.min : interval.max;
    const { segments, limited } = traceWindowContour(polynomialGrid, x, normalizedAt, verifyWindowRoot);
    windowContoursLimited ||= limited;
    return segments.length ? [{ limit, x, included: family.contains(x), segments }] : [];
  });
  return { kind: "sampled", a, b, interval, size, counts, mergers, windowContours, windowContoursLimited };
}
