import { graph2DCalculusSource, type Graph2DCalculusPreview } from "./graph2dCalculusSource";
import type { Graph2DDocument } from "./graph2dDocument";
import { inspectGraph2DFunctionPoint } from "./graph2dFunctionInspector";
import { graph2DTaylorSeries } from "./graph2dTaylor";

export function analyzeGraph2DSecant(document: Graph2DDocument, objectId: string, x: number, step: number, order: number) {
  const source = graph2DCalculusSource(document, objectId);
  const local = inspectGraph2DFunctionPoint(document, objectId, x);
  const anchor = local?.value === null || !local ? null : { x, y: local.value };
  const targetX = x + step;
  const targetY = step !== 0 && targetX !== x ? source.at(targetX) : null;
  const target = targetY === null ? null : { x: targetX, y: targetY };
  const quotient = target && anchor ? (target.y - anchor.y) / (target.x - anchor.x) : NaN;
  const slope = Number.isFinite(quotient) ? quotient : null;
  const tangentSlope = local?.differential?.slope ?? null;
  const strokes: NonNullable<Graph2DCalculusPreview["strokes"]>[number][] = [];
  if (anchor) {
    const span = (source.object.domain.max - source.object.domain.min) / 8;
    const a = Math.max(source.object.domain.min, Math.min(x - span, target?.x ?? x));
    const b = Math.min(source.object.domain.max, Math.max(x + span, target?.x ?? x));
    const line = (gradient: number) => [{ x: a, y: anchor.y + (a - x) * gradient }, { x: b, y: anchor.y + (b - x) * gradient }];
    if (slope !== null) strokes.push({ label: "Secant", style: "secant", points: line(slope) });
    if (tangentSlope !== null) strokes.push({ label: "Tangent", style: "tangent", points: line(tangentSlope) });
  }
  let higherDerivative: number | null = null, derivativeMethod = "", derivativeError: string | null = null;
  const existing = order === 1 || order === 2 ? local?.differential?.derivatives[order - 1] : undefined;
  if (existing?.value != null) {
    higherDerivative = existing.value;
    derivativeMethod = existing.method === "finite-difference" ? "Finite differences" : "Symbolic rules";
  } else if (anchor && order >= 3 && local?.differential?.state === "differentiable") {
    try {
      const coefficients = graph2DTaylorSeries(source.object.expression.ast, source.variables, x, order);
      let derivative = coefficients[order]!;
      for (let k = 2; k <= order; k++) derivative *= k;
      if (!Number.isFinite(derivative)) throw new RangeError("The derivative exceeds finite range.");
      higherDerivative = derivative;
      derivativeMethod = "Truncated power series";
    } catch (error) { derivativeError = (error as Error).message; }
  }
  return { local, step, slope, higherDerivative, derivativeMethod, derivativeError,
    preview: { strokes, points: [anchor, target].filter(point => point !== null) } satisfies Graph2DCalculusPreview };
}
