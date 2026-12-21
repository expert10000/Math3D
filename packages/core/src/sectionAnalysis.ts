import { orderedSections } from "./sectionPaths";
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
    const residual = Math.abs(d.value);
    return {
      x,
      y,
      a,
      b,
      residual,
      value: d.value,
      scaledResidual: residual / Math.max(1, Math.hypot(a, b)),
      arc: 0,
      step: 0,
      corrections: 0,
    };
  }
  type Point = ReturnType<typeof at>;
  const samples: Point[] = [],
    folds: Point[] = [],
    candidates: Point[] = [];
  let stop = "step limit",
    p = at(x, y);
  if (p.residual > 1e-10) throw Error("Start at a solution of F(x,y)=0");
  const attempts: { index: number; step: number; reason: string }[] = [];
  let ds = step;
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
    let accepted: Point | undefined;
    for (let retry = 0; retry <= 10; retry++, ds /= 2) {
      signal?.throwIfAborted();
      const X = p.x + ds * u,
        Y = p.y + ds * v;
      let delta = 0,
        k = 0,
        reason = "correction failed";
      try {
        let q = at(X, Y);
        while (k < 12 && q.residual > 1e-10) {
          const den = q.a * v - q.b * u;
          if (Math.abs(den) < 1e-14) break;
          delta -= q.value / den;
          if (Math.abs(delta) > Math.abs(ds)) break;
          q = at(X + delta * v, Y - delta * u);
          k++;
        }
        const length = Math.hypot(q.x - p.x, q.y - p.y),
          lq = Math.hypot(q.a, q.b);
        if (q.residual <= 1e-10 && length > 0) {
          if (lq > 1e-9 && (q.a * p.a + q.b * p.b) / (l * lq) < 0.8)
            reason = "excess turn";
          else if (Math.abs(delta) > Math.abs(ds) * 0.35)
            reason = "large correction";
          else {
            accepted = { ...q, step: ds, arc: p.arc + length, corrections: k };
            if (k < 4 && Math.abs(delta) < 0.15 * Math.abs(ds))
              ds =
                Math.sign(step) * Math.min(Math.abs(step), Math.abs(ds) * 1.5);
            break;
          }
        }
      } catch {
        signal?.throwIfAborted();
        reason = "outside domain";
      }
      attempts.push({ index: i, step: ds, reason });
      if (Math.abs(ds) <= 1e-8) break;
    }
    if (!accepted) {
      stop = "step refinement exhausted";
      break;
    }
    p = accepted;
  }
  const events: {
    kind: "fold" | "stationary" | "unresolved" | "singular";
    from: number;
    to: number;
    point: Point;
    condition: number;
    reason: string;
  }[] = [];
  for (let i = 1; i < samples.length; i++) {
    const left = samples[i - 1],
      right = samples[i];
    if (!left.a || left.a * right.a > 0 || Math.hypot(right.a, right.b) <= 1e-9)
      continue;
    let q = Math.abs(left.a) < Math.abs(right.a) ? left : right;
    const span = right.arc - left.arc;
    let condition = 0,
      reason = "refinement limit";
    let kind: "fold" | "stationary" | "unresolved" = "unresolved";
    for (let k = 0; k < 12; k++) {
      signal?.throwIfAborted();
      const d = plan.differentiate({ x: q.x, y: q.y }, ["x", "y"], {
        order: 2,
        signal,
      });
      if (d.status !== "value" || !d.hessian) {
        reason = "second derivatives unavailable";
        break;
      }
      const [xx, xy] = d.hessian[0],
        det = q.a * xy - q.b * xx;
      condition =
        Math.abs(det) /
        (Math.max(1, Math.hypot(q.a, q.b)) * Math.max(1, Math.hypot(xx, xy)));
      if (condition < 1e-10) {
        if (!right.a && left.a * (samples[i + 1]?.a ?? 0) > 0) {
          kind = "stationary";
          reason = "no tangent sign change";
        } else reason = "degenerate fold test";
        break;
      }
      if (Math.abs(q.a) < 1e-10 && q.residual <= 1e-10) {
        kind = "fold";
        reason = "regular zero of F and Fx";
        folds.push(q);
        break;
      }
      const x = q.x + (q.a * q.b - q.value * xy) / det,
        y = q.y + (xx * q.value - q.a * q.a) / det;
      if (
        Math.max(
          Math.hypot(x - left.x, y - left.y),
          Math.hypot(x - right.x, y - right.y),
        ) >
        1.1 * span
      ) {
        reason = "outside sample bracket";
        break;
      }
      try {
        q = {
          ...at(x, y),
          arc: left.arc + Math.hypot(x - left.x, y - left.y),
          step: right.step,
          corrections: k + 1,
        };
      } catch {
        signal?.throwIfAborted();
        reason = "outside domain";
        break;
      }
    }
    events.push({ kind, from: i - 1, to: i, point: q, condition, reason });
  }
  for (const point of candidates) {
    const i = samples.indexOf(point);
    events.push({
      kind: "singular",
      point,
      condition: 0,
      from: i,
      to: i,
      reason: "small gradient, branch identity uncertain",
    });
  }
  signal?.throwIfAborted();
  return {
    samples,
    events,
    folds,
    candidates,
    stop,
    attempts,
    orientation: Math.sign(step),
    acceptedSteps: samples.length - 1,
    method: "adaptive pseudo-arclength / normal Newton correction",
    maxResidual: Math.max(...samples.map((q) => q.residual)),
  };
}

export function ringSection(R: number, r: number, h: number) {
  ring(R, r);
  if (!Number.isFinite(h)) throw Error("Non-finite plane");
  const a = Math.abs(h);
  const d = Math.sqrt(Math.max(0, (r - a) * (r + a)));
  const radii = a > r ? [] : a === r ? [R] : [R - d, R + d];
  return {
    R,
    r,
    h,
    radii,
    kind: a > r ? "empty" : a === r ? "tangent" : "two circles",
    residual: Math.max(
      0,
      ...radii.map((q) => Math.abs((q - R) ** 2 + h * h - r * r)),
    ),
  };
}

export type SectionPoint = [number, number, number];
/** Piecewise linear zero set of f-g on a bounded triangulation. No joining across missing data. */
export function traceSections(
  f: string,
  g: string,
  bound: number,
  n: number,
  signal?: AbortSignal,
  limits?: {
    min: number;
    max: number;
    includeMin: boolean;
    includeMax: boolean;
  },
) {
  if (!(bound > 0 && bound <= 1000 && Number.isInteger(n) && n >= 4 && n <= 96))
    throw Error("Use a positive half-width ≤ 1000 and 4–96 cells");
  if (f.length + g.length > 512) throw Error("Expression too long");
  const min = Math.max(-bound, limits?.min ?? -bound),
    max = Math.min(bound, limits?.max ?? bound);
  if (!(min < max)) throw Error("Section has no visible domain");
  const [a, b] = [f, g].map(sectionFormula);
  const isolated = new Set<string>();
  let unresolved = 0;
  let missing = 0,
    flat = 0,
    rejected = 0,
    maxResidual = 0;
  function sample(x: number, y: number) {
    const z = a.evaluate({ x, y }),
      w = b.evaluate({ x, y });
    if (
      z.status === "value" &&
      w.status === "value" &&
      typeof z.value === "number" &&
      typeof w.value === "number" &&
      Number.isFinite(z.value - w.value)
    )
      return { x, y, z: z.value, d: z.value - w.value };
  }
  type P = NonNullable<ReturnType<typeof sample>>;
  const segments: [SectionPoint, SectionPoint][] = [];
  const seen = new Set<string>();
  function edge(u: P, v: P): SectionPoint | undefined {
    if (!u.d) return [u.x, u.y, u.z];
    if (!v.d) return [v.x, v.y, v.z];
    if (Math.sign(u.d) === Math.sign(v.d)) return;
    if (u.d > 0) [u, v] = [v, u];
    for (let i = 0; i < 34; i++) {
      const t = i === 0 ? -u.d / (v.d - u.d) : 0.5;
      const p = sample(u.x + (v.x - u.x) * t, u.y + (v.y - u.y) * t);
      if (!p) break;
      if (Math.abs(p.d) <= 1e-8) {
        maxResidual = Math.max(maxResidual, Math.abs(p.d));
        return [p.x, p.y, p.z];
      }
      if (p.d < 0) u = p;
      else v = p;
    }
    rejected++;
  }
  function triangle(u?: P, v?: P, w?: P) {
    if (!u || !v || !w) {
      missing++;
      return;
    }
    if (!u.d && !v.d && !w.d) {
      flat++;
      return;
    }
    const points = [edge(u, v), edge(v, w), edge(w, u)].filter(
      (p): p is SectionPoint => !!p,
    );
    const [first, last] = Array.from(
      new Map(points.map((p) => [p.join(), p])).values(),
    );
    if (!last) {
      if (first) isolated.add(first.join());
      return;
    }
    const key = [first.join(), last.join()].sort().join(";");
    if (seen.has(key)) return;
    seen.add(key);
    if (segments.length >= 4096)
      throw Error("Too many segments. Reduce the grid.");
    segments.push([first, last]);
  }
  const coord = (i: number) => bound * ((2 * i) / n - 1);
  const row = (j: number) =>
    Array.from({ length: n + 1 }, (_, i) =>
      sample(i === n ? max : min + (max - min) * (i / n), coord(j)),
    );
  signal?.throwIfAborted();
  let prev = row(0);
  for (let j = 1; j <= n; j++) {
    signal?.throwIfAborted();
    const next = row(j);
    for (let i = 0; i < n; i++) {
      triangle(prev[i], prev[i + 1], next[i + 1]);
      triangle(prev[i], next[i + 1], next[i]);
    }
    prev = next;
  }
  for (const pair of segments) for (const p of pair) isolated.delete(p.join());
  function refine(p: SectionPoint, q: SectionPoint): SectionPoint | undefined {
    signal?.throwIfAborted();
    const x = (p[0] + q[0]) / 2,
      y = (p[1] + q[1]) / 2,
      dx = q[0] - p[0],
      dy = q[1] - p[1];
    const width = Math.hypot(dx, dy);
    const middle = sample(x, y);
    if (!middle || !width) {
      unresolved++;
      return;
    }
    if (Math.abs(middle.d) <= 1e-8) return;
    const l = sample(x - dy * 0.35, y + dx * 0.35),
      r = sample(x + dy * 0.35, y - dx * 0.35);
    if (!l || !r) {
      unresolved++;
      return;
    }
    const m = edge(l, r);
    if (m && m[0] >= min && m[0] <= max && Math.abs(m[1]) <= bound) return m;
    unresolved++;
  }
  const paths = orderedSections(
    segments,
    [min, max, bound],
    refine,
    ([x, y, z]) => {
      const p = sample(x, y);
      if (!p) throw Error("Lost section sample");
      return [Math.abs(z - p.z), Math.abs(z - p.z + p.d)];
    },
  );
  return {
    paths,
    unresolved: unresolved + isolated.size + missing + flat + rejected,
    isolatedCandidates: isolated.size,
    segments,
    missing,
    flat,
    rejected,
    maxResidual,
    bound,
    n,
    method: "triangles / bracketed crossings only",
  };
}

export function sectionConvergence(
  R: number,
  r: number,
  h: number,
  signal?: AbortSignal,
) {
  const exact = ringSection(R, r, h);
  const rows = [8, 16, 32, 64, 128].map((n) => {
    signal?.throwIfAborted();
    // Intersect the inscribed meridian polygon with |z|=|h| in the first quadrant.
    if (!exact.radii.length)
      return { n, radii: [], error: null, residual: null };
    const z = Math.abs(h),
      dt = (2 * Math.PI) / n;
    const t = Math.min(n / 4 - 1, Math.floor(Math.asin(z / r) / dt)) * dt;
    const m = (z - r * Math.sin(t)) / (r * (Math.sin(t + dt) - Math.sin(t)));
    const d = z === r ? 0 : r * ((1 - m) * Math.cos(t) + m * Math.cos(t + dt));
    const radii = z === r ? [R] : [R - d, R + d];
    return {
      n,
      radii,
      error: Math.max(...radii.map((v, i) => Math.abs(v - exact.radii[i]))),
      residual: Math.abs(d * d + z * z - r * r),
    };
  });
  return { exact, rows, method: "inscribed polygon vs analytic radii" };
}

// The determinant of [[r,h],[h,r]] determines the number and spacing of branches.
// Encode finite decimal inputs over Q, never send user code to a provider.
export function sectionCheck(r: number, h: number) {
  const rational = (q: number) => {
    const k = Math.round(q * 1e6);
    if (!Number.isSafeInteger(k) || k / 1e6 !== q || Math.abs(q) > 1000)
      throw Error(
        "Comparison supports up to six decimal places and magnitude 1000",
      );
    let a = Math.abs(k),
      b = 1e6;
    while (b) [a, b] = [b, a % b];
    return a === 1e6 ? String(k / a) : String(k / a) + "/" + String(1e6 / a);
  };
  const [a, b] = [r, h].map(rational);
  return {
    method: "determinant" as const,
    rows: [
      [a, b],
      [b, a],
    ],
    domain: "real" as const,
  };
}
