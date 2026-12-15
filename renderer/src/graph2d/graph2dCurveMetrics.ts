import {
  differentiateGraph2DExpression, evaluateGraph2DExpression, numericalGraph2DDerivative,
  type Graph2DGraphObject, type Graph2DDocument, type Graph2DDomain, type Graph2DExpressionAst,
  type Graph2DPointSeriesArtifact, type Graph2DSamplePoint, type Graph2DSampleSegment, type Graph2DSampledSeries,
} from "@math3d/core";
import { createScalarColorScale, type ScalarColorScale } from "../math/colorMaps";

type Point = Pick<Graph2DSamplePoint, "x" | "y">;
type Scope = Readonly<Record<string, number>>;
export type GraphMetricSource = Extract<Graph2DGraphObject, { kind: "explicit-cartesian" | "parametric" | "polar" | "implicit" }>;
export type LinkedMetricSource = Exclude<GraphMetricSource, { kind: "implicit" }>;

export const GRAPH_CURVE_METRICS = {
  slope: { label: "Slope", formula: "f′(x)", signed: true },
  convexity: { label: "Convexity", formula: "f″(x)", signed: true },
  curvature: { label: "Signed curvature", formula: "κ", signed: true },
  radius: { label: "Curvature radius", formula: "1 / |κ|", signed: false },
  magnitude: { label: "Function magnitude", formula: "|f(x)|", signed: false },
  speed: { label: "Parametric speed", formula: "‖r′‖", signed: false },
  acceleration: { label: "Acceleration", formula: "‖r″‖", signed: false },
  approximation: { label: "Approximation error", formula: "|f(x) − g(x)|", signed: false, note: "Evaluated at the same x." },
  residual: { label: "Root residual", formula: "|F(x, y)|", signed: false, note: "Evaluated at the sampled chord midpoint." },
  distance: { label: "Distance from another object", formula: "d(P, C)", signed: false, note: "Distance to the reference’s sampled polyline." },
  sensitivity: { label: "Parameter sensitivity", formula: "∂f / ∂a", signed: true, note: "Other parameters are held fixed." },
  numericalError: { label: "Numerical error", formula: "Midpoint chord error", signed: false, note: "Local geometric estimate in graph units." },
} as const;
export type GraphCurveMetric = keyof typeof GRAPH_CURVE_METRICS;
export type GraphColorSetting = { metric: GraphCurveMetric; referenceId?: string; parameter?: string };
export type GraphColorRun = { points: readonly Graph2DSamplePoint[]; value: number | null; startsSegment: boolean };
export type GraphCurveColor = { setting: GraphColorSetting; runs: readonly GraphColorRun[]; scale: ScalarColorScale | null };

export function graphMetricSource(object: Graph2DGraphObject | undefined): object is GraphMetricSource {
  return object?.kind === "explicit-cartesian" || object?.kind === "parametric" || object?.kind === "polar" || object?.kind === "implicit";
}

export const graphMetricOptions = (source: GraphMetricSource): GraphCurveMetric[] => {
  if (source.kind === "implicit") return ["residual", "distance"];
  if (source.kind === "explicit-cartesian")
    return ["slope", "convexity", "curvature", "radius", "magnitude", "approximation", "residual", "distance", "sensitivity", "numericalError"];
  return ["curvature", "radius", "speed", "acceleration", "residual", "distance", "numericalError"];
};

export const graphMetricReferenceKind = (metric: GraphCurveMetric, source: GraphMetricSource) =>
  metric === "approximation" ? "explicit-cartesian"
    : metric === "residual" && source.kind !== "implicit" ? "implicit"
    : metric === "distance" ? "any" : null;

const inDomain = (value: number, domain: Graph2DDomain) => Number.isFinite(value)
  && (value > domain.min || value === domain.min && domain.includeMin)
  && (value < domain.max || value === domain.max && domain.includeMax);
const finite = (value: number) => Number.isFinite(value) ? value : null;
const abs = (value: number | null) => value === null ? null : Math.abs(value);
const evaluate = (ast: Graph2DExpressionAst, variables: Scope) => {
  const result = evaluateGraph2DExpression(ast, variables);
  return result.ok ? finite(result.value) : null;
};
const derivative = (ast: Graph2DExpressionAst, scope: Scope, domain: Graph2DDomain, variable: string, order: 1 | 2) => {
  const symbolic = differentiateGraph2DExpression(ast, order, variable);
  return (value: number, additional: Scope = {}) => {
    if (!inDomain(value, domain)) return null;
    const variables = { ...scope, ...additional };
    const exact = symbolic.ok ? evaluate(symbolic.ast, { ...variables, [variable]: value }) : null;
    if (exact !== null) return exact;
    const approx = numericalGraph2DDerivative(ast, variables, domain, value, order, 1e-5, variable);
    return "value" in approx ? approx.value : null;
  };
};

export function graphCurveMetricEvaluator(source: LinkedMetricSource, scope: Scope) {
  const variable = source.kind === "explicit-cartesian" ? "x" : source.kind === "polar" ? "theta" : "t";
  const ast = source.kind === "explicit-cartesian" ? source.expression.ast
    : source.kind === "polar" ? source.rExpression.ast : source.yExpression.ast;
  const domain = source.domain;
  const yFirst = derivative(ast, scope, domain, variable, 1);
  const ySecond = derivative(ast, scope, domain, variable, 2);
  const xFirst = source.kind === "parametric" ? derivative(source.xExpression.ast, scope, domain, variable, 1) : null;
  const xSecond = source.kind === "parametric" ? derivative(source.xExpression.ast, scope, domain, variable, 2) : null;
  const at = (u: number) => inDomain(u, domain) ? evaluate(ast, { ...scope, [variable]: u }) : null;
  const point = (u: number): Point | null => {
    const y = at(u);
    if (y === null) return null;
    if (source.kind === "explicit-cartesian") return { x: u, y };
    if (source.kind === "polar") return { x: y * Math.cos(u), y: y * Math.sin(u) };
    const x = evaluate(source.xExpression.ast, { ...scope, t: u });
    return x === null ? null : { x, y };
  };
  const values = (u: number) => {
    const position = point(u);
    if (!position) return null;
    const yp = yFirst(u), ypp = ySecond(u);
    if (source.kind === "explicit-cartesian") {
      const speed = yp === null ? null : Math.hypot(1, yp);
      const curvature = speed === null || ypp === null ? null : finite(ypp / speed / speed / speed);
      return { position, slope: yp, convexity: ypp, speed, acceleration: abs(ypp), curvature };
    }
    if (source.kind === "polar") {
      const radius = at(u);
      if (radius === null) return null;
      const speed = yp === null ? null : Math.hypot(radius, yp);
      const acceleration = yp === null || ypp === null ? null : finite(Math.hypot(ypp - radius, 2 * yp));
      const curvature = speed && yp !== null && ypp !== null
        ? finite((radius / speed) ** 2 / speed + 2 * (yp / speed) ** 2 / speed - (radius / speed) * (ypp / speed) / speed) : null;
      return { position, slope: null, convexity: null, speed, acceleration, curvature };
    }
    const xp = xFirst?.(u) ?? null, xpp = xSecond?.(u) ?? null;
    const speed = xp === null || yp === null ? null : finite(Math.hypot(xp, yp));
    const acceleration = xpp === null || ypp === null ? null : finite(Math.hypot(xpp, ypp));
    const curvature = speed && xp !== null && yp !== null && xpp !== null && ypp !== null
      ? finite(((xp / speed) * (ypp / speed) - (yp / speed) * (xpp / speed)) / speed) : null;
    return { position, slope: null, convexity: null, speed, acceleration, curvature };
  };
  return { point, values, variable };
}

const midpoint = (a: Point, b: Point) => ({ x: a.x / 2 + b.x / 2, y: a.y / 2 + b.y / 2 });
const coordinate = (source: LinkedMetricSource, point: Graph2DSamplePoint) =>
  source.kind === "explicit-cartesian" ? point.x : point.parameter ?? NaN;
const distanceToSegment = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const along = length > 0 ? Math.max(0, Math.min(length, (p.x - a.x) * (dx / length) + (p.y - a.y) * (dy / length))) : 0;
  return length > 0 ? Math.hypot(p.x - a.x - along * (dx / length), p.y - a.y - along * (dy / length)) : Math.hypot(p.x - a.x, p.y - a.y);
};

export const graphMetricSegments = (series: Graph2DSampledSeries | undefined): readonly Graph2DSampleSegment[] =>
  series?.displaySegments ?? series?.artifact.segments ?? [];

function metricAtChord(source: GraphMetricSource, setting: GraphColorSetting, scope: Scope, reference?: Graph2DGraphObject, referenceSeries?: Graph2DSampledSeries) {
  const evaluator = source.kind === "implicit" ? null : graphCurveMetricEvaluator(source, scope);
  const referenceFunction = reference?.kind === "explicit-cartesian" ? graphCurveMetricEvaluator(reference, scope) : null;
  const referenceImplicit = source.kind === "implicit" ? source : reference?.kind === "implicit" ? reference : null;
  const referenceSegments = setting.metric === "distance" ? graphMetricSegments(referenceSeries) : [];
  const referenceArtifact = referenceSeries?.artifact;
  const pointArtifact = referenceArtifact && "kind" in referenceArtifact && referenceArtifact.kind === "point-series"
    ? referenceArtifact as Graph2DPointSeriesArtifact : null;
  const pointReference = pointArtifact?.mode === "points" ? pointArtifact.points : null;
  const referenceSize = pointReference?.length ?? referenceSegments.reduce((sum, segment) => sum + segment.points.length, 0);
  const parameter = setting.parameter;
  const sensitivity = source.kind === "explicit-cartesian" && parameter && Object.hasOwn(scope, parameter)
    ? derivative(source.expression.ast, scope, {
      min: scope[parameter] - Math.max(1, Math.abs(scope[parameter])),
      max: scope[parameter] + Math.max(1, Math.abs(scope[parameter])),
      includeMin: true, includeMax: true,
    }, parameter, 1) : null;
  return (a: Graph2DSamplePoint, b: Graph2DSamplePoint): number | null => {
    const chord = midpoint(a, b);
    const u = source.kind === "implicit" ? NaN : coordinate(source, a) / 2 + coordinate(source, b) / 2;
    if (setting.metric === "residual") {
      return referenceImplicit && inDomain(chord.x, referenceImplicit.domain) && inDomain(chord.y, referenceImplicit.yDomain)
        ? abs(evaluate(referenceImplicit.expression.ast, { ...scope, ...chord })) : null;
    }
    if (setting.metric === "distance") {
      if (!referenceSize || referenceSize > 12000) return null;
      const point = evaluator ? evaluator.point(u) : chord;
      if (!point) return null;
      let minimum = Infinity;
      if (pointReference) {
        for (const reference of pointReference) minimum = Math.min(minimum, Math.hypot(point.x - reference.x, point.y - reference.y));
        return finite(minimum);
      }
      for (const segment of referenceSegments) {
        const points = segment.points;
        if (points.length === 1) minimum = Math.min(minimum, distanceToSegment(point, points[0], points[0]));
        for (let i = 1; i < points.length; i++) minimum = Math.min(minimum, distanceToSegment(point, points[i - 1], points[i]));
      }
      return finite(minimum);
    }
    if (!evaluator || source.kind === "implicit") return null;
    const position = evaluator.point(u);
    if (!position) return null;
    if (setting.metric === "numericalError") return finite(Math.hypot(position.x - chord.x, position.y - chord.y));
    if (setting.metric === "magnitude") return Math.abs(position.y);
    if (setting.metric === "sensitivity") return sensitivity && parameter ? sensitivity(scope[parameter], { x: u }) : null;
    if (setting.metric === "approximation") {
      const comparison = referenceFunction?.point(u);
      return comparison ? finite(Math.abs(position.y - comparison.y)) : null;
    }
    const values = evaluator.values(u);
    if (!values) return null;
    if (setting.metric === "radius") return values.curvature ? finite(1 / Math.abs(values.curvature)) : null;
    return values[setting.metric];
  };
}

export function graphCurveColor(document: Graph2DDocument, series: Graph2DSampledSeries, setting: GraphColorSetting,
  allSeries: readonly Graph2DSampledSeries[]): GraphCurveColor | null {
  const source = document.source.objects.find(object => object.id === series.objectId);
  if (!graphMetricSource(source) || !graphMetricOptions(source).includes(setting.metric)) return null;
  const segments = graphMetricSegments(series);
  const referenceId = setting.referenceId !== source.id ? setting.referenceId : undefined;
  const reference = document.source.objects.find(object => object.id === referenceId);
  const referenceSeries = allSeries.find(item => item.objectId === referenceId);
  const scope = Object.fromEntries(document.source.variables.map(entry => [entry.name, entry.value]));
  const read = metricAtChord(source, setting, scope, reference, referenceSeries);
  const edgeCount = segments.reduce((sum, segment) => sum + Math.max(0, segment.points.length - 1), 0);
  const stride = Math.max(1, Math.ceil(edgeCount / 640));
  const runs: GraphColorRun[] = [];
  for (const { points } of segments) {
    for (let start = 0; start + 1 < points.length; start += stride) {
      const end = Math.min(start + stride, points.length - 1);
      const index = start + Math.floor((end - start - 1) / 2);
      runs.push({ points: points.slice(start, end + 1), value: read(points[index], points[index + 1]), startsSegment: start === 0 });
    }
  }
  return { setting, runs, scale: createScalarColorScale(runs.map(run => run.value), GRAPH_CURVE_METRICS[setting.metric].signed) };
}
