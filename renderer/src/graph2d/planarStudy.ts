import {
  parseGraph2DExpression,
  evaluateGraph2DExpression,
  type Graph2DAuthoringAction,
} from "@math3d/core";
export type XY = [number, number];
export function planarStudy(p: string, q: string, seed: XY) {
  const component = (s: string) => {
    if (s.length > 128) throw Error("Use at most 128 characters per component");
    const a = parseGraph2DExpression(s, ["x", "y"]);
    if (!a.ok) throw Error("Use real expressions in x and y.");
    return (x: number, y: number) => {
      const n = evaluateGraph2DExpression(a.ast, { x, y });
      return n.ok ? n.value : NaN;
    };
  };
  const P = component(p),
    Q = component(q);
  const inside = (a: XY) =>
    a.length === 2 && a.every((v) => Number.isFinite(v) && Math.abs(v) <= 2);
  const field = ([x, y]: XY): XY => [P(x, y), Q(x, y)];
  function step(a: XY) {
    const add = (v: XY, h: number): XY => [a[0] + h * v[0], a[1] + h * v[1]];
    const k = field(a);
    if (!(Math.hypot(...k) > 1e-10)) return;
    const h = Math.min(0.05, 0.06 / Math.hypot(...k));
    const at = (v: XY, d: number): XY => {
      const b = add(v, d);
      return inside(b) ? field(b) : [NaN, NaN];
    };
    const b = at(k, h / 2),
      c = at(b, h / 2),
      d = at(c, h);
    const next = add(
      [0, 1].map((i) => k[i] + 2 * b[i] + 2 * c[i] + d[i]) as XY,
      h / 6,
    );
    if (inside(next) && Math.hypot(next[0] - a[0], next[1] - a[1]) <= 0.15)
      return next;
  }
  const arrows = Array.from({ length: 121 }, (_, i) => {
    const a: XY = [((i % 11) - 5) * 0.4, (Math.floor(i / 11) - 5) * 0.4];
    return { a, v: field(a) };
  }).filter(({ v }) => Number.isFinite(Math.hypot(...v)));
  const samples: { a: XY; v: XY; speed: number; s: number }[] = [];
  let a: XY | undefined = seed,
    s = 0;
  while (a && inside(a) && samples.length < 161) {
    const v = field(a),
      speed = Math.hypot(...v);
    if (!Number.isFinite(speed)) break;
    samples.push({ a, v, speed, s });
    const next = step(a);
    if (next) s += Math.hypot(next[0] - a[0], next[1] - a[1]);
    a = next;
  }
  if (!samples.length) throw Error("Undefined seed or seed outside [−2, 2]².");
  const domain = { min: -2, max: 2, includeMin: true, includeMax: true };
  const action: Graph2DAuthoringAction = {
    type: "create-phase-portrait",
    draft: {
      label: "Planar field",
      xDerivative: p,
      yDerivative: q,
      domain,
      yDomain: domain,
      timeSpan: 8,
      seeds: [{ x: seed[0], y: seed[1] }],
      style: {
        color: "#0d9488",
        lineWidth: 2,
        lineStyle: "solid",
        visible: true,
      },
    },
  };
  return { arrows, samples, action };
}
