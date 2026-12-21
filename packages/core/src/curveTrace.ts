import { evaluateGraph2DExpression } from "./graph2dExpression";
import type { Graph2DDocument } from "./graph2dDocument";
type Sample = { t: number; x: number; y: number };

/** Drive a point on a parametric source. A break closes the current run,
 * including in the lower-resolution comparison. No chords across breaks. */
export function traceCurve(document: Graph2DDocument, id: string, steps = 512, reverse = false) {
  if (!Number.isInteger(steps) || steps < 8 || steps > 4096 || steps % 2)
    throw Error("Choose an even resolution from 8 to 4096");
  const point = document.source.constructions?.objects.find((c) => c.id === id);
  if (point && point.kind !== "point-on-curve") throw Error("Select a point on a curve");
  const objectId = point ? point.inputs[0]?.objectId : id;
  const object = document.source.objects.find((o) => o.id === objectId);
  if (!object || object.kind !== "parametric") throw Error("Expected a parametric driver");
  const bindings = Object.fromEntries(document.source.variables.map((v) => [v.name, v.value]));
  const { min, max, includeMin, includeMax } = object.domain;
  const paths: Sample[][] = [],
    gaps: number[] = [];
  let path: Sample[] = [];
  for (let i = 0; i <= steps; i++) {
    const j = reverse ? steps - i : i,
      t = j === steps ? max : min + ((max - min) * j) / steps;
    if ((j === 0 && !includeMin) || (j === steps && !includeMax)) continue;
    const env = { ...bindings, t },
      x = evaluateGraph2DExpression(object.xExpression.ast, env),
      y = evaluateGraph2DExpression(object.yExpression.ast, env);
    if (!x.ok || !y.ok) {
      path = [];
      gaps.push(t);
      continue;
    }
    if (!path.length) paths.push(path);
    path.push({ t, x: x.value, y: y.value });
  }
  if (!paths.length) throw Error("No defined samples");
  function length(stride: number) {
    let sum = 0;
    for (const p of paths)
      for (let i = 0; i < p.length - 1; i += stride) {
        const a = p[i],
          b = p[Math.min(i + stride, p.length - 1)];
        sum += Math.hypot(b.x - a.x, b.y - a.y);
      }
    if (!Number.isFinite(sum)) throw Error("Nonfinite length");
    return sum;
  }
  const distance = length(1);
  return {
    driver: object.id,
    tracked: id,
    domain: object.domain,
    reverse,
    steps,
    paths,
    gaps,
    distance,
    refinementDelta: Math.abs(distance - length(2)),
    method: "nested chords/1",
  };
}

/** Tangents y=2tx-t². Check the original family and its parameter
 * derivative at the candidate. Reachability depends on the interval. */
export function parabolaEnvelope(x: number, min: number, max: number) {
  if (![x, min, max].every(Number.isFinite) || min >= max || Math.abs(x) > 1e100)
    throw Error("Invalid family domain");
  const t = x,
    y = x * x;
  return {
    x,
    y,
    t,
    residual: y - 2 * t * x + t * t,
    derivative: 2 * (t - x),
    reachable: t >= min && t <= max,
  };
}
