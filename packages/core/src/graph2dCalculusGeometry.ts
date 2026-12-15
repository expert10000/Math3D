import { graph2DCalculusSource, validateGraph2DCalculusInterval, type Graph2DCalculusInterval,
  type Graph2DCalculusPoint, type Graph2DCalculusPreview } from "./graph2dCalculusSource";
import { differentiateGraph2DExpression, numericalGraph2DDerivative, GRAPH2D_DERIVATIVE_TOLERANCE } from "./graph2dDerivatives";
import type { Graph2DDocument } from "./graph2dDocument";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { inspectGraph2DFunctionPoint } from "./graph2dFunctionInspector";
import { createDerivedCurveCollection } from "./geometry/curve-core/derived/derivedOperations";
import type { Curve2D } from "./geometry/curve-core/model/Curve2D";

export type Graph2DCalculusCurve = "osculating" | "evolute" | "involute" | "offset";
export type Graph2DCalculusGeometrySettings = Readonly<{
  interval: Graph2DCalculusInterval; x: number; curve: Graph2DCalculusCurve; distance: number;
}>;
const offset = (point: Graph2DCalculusPoint, vector: Graph2DCalculusPoint, length: number) =>
  ({ x: point.x + length * vector.x, y: point.y + length * vector.y });

export function analyzeGraph2DCalculusGeometry(document: Graph2DDocument, objectId: string, settings: Graph2DCalculusGeometrySettings) {
  const source = graph2DCalculusSource(document, objectId);
  const { interval, x, distance, curve } = settings;
  const span = validateGraph2DCalculusInterval(interval, source.object.domain);
  if (!Number.isFinite(distance) || x < interval.min || x > interval.max)
    throw new RangeError("Choose a finite offset and a frame point inside the analysis interval.");
  const local = inspectGraph2DFunctionPoint(document, objectId, x);
  const point = local?.differential?.point ?? null;
  const slope = local?.differential?.slope ?? null;
  const curvature = local?.differential?.curvature ?? null;
  const norm = slope === null ? null : Math.hypot(1, slope);
  const tangent = slope === null || norm === null ? null : { x: 1 / norm, y: slope / norm };
  const left = tangent ? { x: -tangent.y, y: tangent.x } : null;
  const normal = left && curvature ? { x: Math.sign(curvature) * left.x, y: Math.sign(curvature) * left.y } : null;
  const radius = curvature ? 1 / Math.abs(curvature) : null;
  const circle = point && normal && radius !== null && Number.isFinite(radius) ?
    { center: offset(point, normal, radius), radius } : null;
  const strokes: NonNullable<Graph2DCalculusPreview["strokes"]>[number][] = [];
  const frameLength = span / 5;
  if (point && tangent) strokes.push({ label: "Unit tangent direction", points: [point, offset(point, tangent, frameLength)], style: "tangent", arrow: true });
  if (point && normal) strokes.push({ label: "Frenet normal direction", points: [point, offset(point, normal, frameLength)], style: "normal", arrow: true });
  let warning: string | null = null;
  let samples: { t: number; point: Graph2DCalculusPoint | null }[] = [];
  if (curve === "osculating") {
    if (!circle) warning = "A finite osculating circle requires nonzero resolved curvature.";
  } else {
    const ast = source.object.expression.ast;
    const derivatives = [differentiateGraph2DExpression(ast, 1), differentiateGraph2DExpression(ast, 2)] as const;
    const d = (t: number, order: 1 | 2): number => {
      if (source.at(t) === null) return NaN;
      const symbolic = derivatives[order - 1];
      if (symbolic.ok) {
        const result = evaluateGraph2DExpression(symbolic.ast, { ...source.variables, x: t });
        if (result.ok) return result.value;
      }
      const numerical = numericalGraph2DDerivative(ast, source.variables, source.object.domain, t, order, GRAPH2D_DERIVATIVE_TOLERANCE);
      return "value" in numerical ? numerical.value : NaN;
    };
    const planar: Curve2D = {
      id: objectId, name: source.object.label, kind: "custom", dimension: 2,
      domain: { tMin: interval.min, tMax: interval.max, periodic: false, closed: false },
      eval: t => ({ x: t, y: source.at(t) ?? NaN }),
      derivative: t => ({ x: 1, y: d(t, 1) }),
      secondDerivative: t => ({ x: 0, y: d(t, 2) }),
    };
    // The Curves involute uses cumulative arc length; a gap invalidates the length beyond it.
    const involuteGap = curve === "involute" && Array.from({ length: 1025 }, (_, i) =>
      source.at(i === 1024 ? interval.max : interval.min + span * (i / 1024))).some(value => value === null);
    if (involuteGap) warning = "The involute is unavailable across a sampled source gap.";
    else {
      const derived = createDerivedCurveCollection({ id: "graph-calculus", operation: curve,
        sources: [{ curve: planar, curveId: objectId, revision: document.identity.revision }],
        parameters: { distance, startParameter: interval.min } });
      warning = derived.warnings[0]?.message ?? null;
      const branch = derived.branches[0];
      if (branch) {
        const points: (Graph2DCalculusPoint | null)[] = [];
        let previousBend = 0;
        samples = Array.from({ length: 161 }, (_, i) => {
          const t = i === 160 ? interval.max : interval.min + span * (i / 160);
          const bend = curve === "evolute" ? Math.sign(d(t, 2)) : 0;
          if (previousBend && bend && bend !== previousBend) points.push(null);
          previousBend = bend;
          const sample = branch.eval(t);
          const point = Number.isFinite(sample.x) && Number.isFinite(sample.y) ? { x: sample.x, y: sample.y } : null;
          points.push(point);
          return { t, point };
        });
        strokes.push({ label: curve, points, style: "derived" });
      }
    }
  }
  return { local, tangent, normal, radius, samples, warning,
    preview: { strokes, points: point ? [point] : [], circle: curve === "osculating" ? circle : null } satisfies Graph2DCalculusPreview };
}
