import type { Graph2DDocument } from "./graph2dDocument";
import { evaluateGraph2DExpression } from "./graph2dExpression";

export type Graph2DCalculusPoint = Readonly<{ x: number; y: number }>;
export type Graph2DCalculusInterval = Readonly<{ min: number; max: number }>;
export type Graph2DCalculusStroke = Readonly<{
  label: string;
  points: readonly (Graph2DCalculusPoint | null)[];
  style: "approximation" | "secant" | "tangent" | "normal" | "derived";
  arrow?: boolean;
}>;
export type Graph2DCalculusPreview = Readonly<{
  strokes?: readonly Graph2DCalculusStroke[];
  fills?: readonly (readonly Graph2DCalculusPoint[])[];
  points?: readonly Graph2DCalculusPoint[];
  boundaries?: readonly number[];
  circle?: Readonly<{ center: Graph2DCalculusPoint; radius: number }> | null;
}>;

export function graph2DCalculusSource(document: Graph2DDocument, objectId: string) {
  const object = document.source.objects.find(item => item.id === objectId);
  if (object?.kind !== "explicit-cartesian") throw new TypeError("Select an explicit Cartesian function.");
  const { domain } = object;
  const variables = Object.fromEntries(document.source.variables.map(item => [item.name, item.value]));
  return {
    object, variables,
    at(x: number, continuation = false) {
      if (!Number.isFinite(x) || !continuation && (x < domain.min || x > domain.max ||
          x === domain.min && !domain.includeMin || x === domain.max && !domain.includeMax)) return null;
      const evaluated = evaluateGraph2DExpression(object.expression.ast, { ...variables, x });
      return evaluated.ok ? evaluated.value : null;
    },
  };
}

export function validateGraph2DCalculusInterval(interval: Graph2DCalculusInterval, domain: Graph2DCalculusInterval) {
  const width = interval.max - interval.min;
  if (!Number.isFinite(width) || width <= 0 || interval.min < domain.min || interval.max > domain.max)
    throw new RangeError("Choose finite increasing bounds inside the saved domain.");
  return width;
}

export function validateGraph2DCalculusTolerance(tolerance: number) {
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance > 0.1)
    throw new RangeError("Choose a positive tolerance up to 0.1.");
}
