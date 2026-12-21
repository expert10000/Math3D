import { parseMathematicalExpression } from "./mathematicalParser";
import { compileMathematicalNumericExpression } from "./mathematicalNumericEvaluator";

export function sectionFormula(source: string) {
  const symbols = ["x", "y"].map((id) => ({ id, name: id }));
  const parsed = parseMathematicalExpression(source, symbols);
  if (!parsed.ok) throw Error(parsed.diagnostic.message);
  return compileMathematicalNumericExpression(parsed.ast);
}
function jet(f: string, x: number, y: number, order: 1 | 2 = 2) {
  const d = sectionFormula(f).differentiate({ x, y }, ["x", "y"], { order });
  if (d.status !== "value") throw Error(d.diagnostic.message);
  return d;
}
export function jacobianXY(f: string, g: string, x: number, y: number) {
  const a = jet(f, x, y, 1),
    b = jet(g, x, y, 1);
  return { values: [a.value, b.value], jacobian: [a.gradient, b.gradient] };
}
export function inspectXY(f: string, x: number, y: number, dx = 1, dy = 0) {
  const { value, gradient, hessian } = jet(f, x, y);
  const norm = Math.hypot(dx, dy);
  if (!hessian || !Number.isFinite(norm) || !norm)
    throw Error("Expected a nonzero finite direction");
  const [[a, b], [, c]] = hessian;
  const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) || 1;
  const det = (a / scale) * (c / scale) - (b / scale) ** 2;
  const [u, v] = gradient;
  const classification =
    u !== 0 || v !== 0
      ? "regular"
      : Math.abs(det) < 1e-12
        ? "inconclusive"
        : det < 0
          ? "saddle"
          : a > 0
            ? "minimum"
            : "maximum";
  const directional = u * (dx / norm) + v * (dy / norm);
  if (!Number.isFinite(directional))
    throw Error("Directional derivative overflow");
  return {
    value,
    gradient,
    hessian,
    classification,
    directional,
    tangent: { point: [x, y, value], normal: [-u, -v, 1] },
  };
}

function ring(R: number, r: number) {
  if (!(R > r && r >= 0.001 && R <= 1000))
    throw Error("Require 0.001 ≤ r < R ≤ 1000");
}
function resolution(n: number) {
  if (!Number.isInteger(n) || n < 8 || n > 1024 || n % 4)
    throw Error("Expected a multiple of 4 from 8 to 1024");
}
// Continue on (rho-R)^2+h^2=r^2 in arclength, so folds in h remain traversable.
export function continueRing(
  R: number,
  r: number,
  n: number,
  signal?: AbortSignal,
) {
  ring(R, r);
  resolution(n);
  const dt = (2 * Math.PI) / n,
    c = Math.cos(dt),
    s = Math.sin(dt);
  let x = r,
    h = 0;
  const samples = Array.from({ length: n + 1 }, (_, i) => {
    signal?.throwIfAborted();
    const row = {
      t: i * dt,
      rho: R + x,
      h,
      residual: Math.abs(x * x + h * h - r * r),
    };
    [x, h] = [c * x - s * h, s * x + c * h];
    return row;
  });
  const folds = samples.filter(
    (p, i) =>
      i > 0 && i < n && (samples[i - 1].h - p.h) * (samples[i + 1].h - p.h) > 0,
  );
  return {
    samples,
    folds,
    method: "meridian rotation / sampled height extrema",
    maxResidual: Math.max(...samples.map((p) => p.residual)),
  };
}

/** x is the state, y the parameter. Stop rather than guess at singular points. */
export function continueEquation(
  f: string,
  x: number,
  y: number,
  step: number,
  n: number,
  signal?: AbortSignal,
) {
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > 512 ||
    !(Math.abs(step) >= 1e-6 && Math.abs(step) <= 1)
  )
    throw Error("Use 1–512 steps of magnitude 1e-6 to 1");
  const plan = sectionFormula(f);
  function at(x: number, y: number) {
    signal?.throwIfAborted();
    const d = plan.differentiate({ x, y }, ["x", "y"], { order: 1, signal });
    if (d.status !== "value") throw Error(d.diagnostic.message);
    const [a, b] = d.gradient;
    return { x, y, a, b, residual: Math.abs(d.value), value: d.value };
  }
  type Point = ReturnType<typeof at>;
  const samples: Point[] = [],
    folds: Point[] = [],
    candidates: Point[] = [];
  let stop = "step limit",
    p = at(x, y);
  if (p.residual > 1e-10) throw Error("Start at a solution of F(x,y)=0");
  for (let i = 0; i <= n; i++) {
    samples.push(p);
    const l = Math.hypot(p.a, p.b);
    if (l <= 1e-9) {
      candidates.push(p);
      stop = "singular candidate";
      break;
    }
    if (i === n) break;
    const u = p.b / l,
      v = -p.a / l;
    const X = p.x + step * u,
      Y = p.y + step * v;
    let delta = 0,
      q = at(X, Y);
    for (let k = 0; k < 12 && q.residual > 1e-10; k++) {
      const den = q.a * v - q.b * u;
      if (Math.abs(den) < 1e-14) break;
      delta -= q.value / den;
      if (Math.abs(delta) > Math.abs(step)) break;
      q = at(X + delta * v, Y - delta * u);
    }
    if (q.residual > 1e-10) {
      stop = "correction failed";
      break;
    }
    if (q.a * p.a + q.b * p.b < 0) {
      candidates.push(q);
      stop = "gradient reversal";
      break;
    }
    if (q.a * p.a < 0 || (q.a === 0 && p.a !== 0))
      folds.push(Math.abs(q.a) < Math.abs(p.a) ? q : p);
    p = q;
  }
  return {
    samples,
    folds,
    candidates,
    stop,
    method: "pseudo-arclength / normal Newton correction",
    maxResidual: Math.max(...samples.map((q) => q.residual)),
  };
}
