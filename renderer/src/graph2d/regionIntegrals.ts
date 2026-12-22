import { curveTerms } from "./planeCurveEvidence";
import { traceLoops } from "./regionTopology";
import { integrateRegion, type Region } from "./regionStudy";
import { boundImplicitArea } from "./implicitArea";
type Terms = ReturnType<typeof curveTerms>;
function polynomial(s: string): Terms {
  if (typeof s !== "string" || s.length > 160)
    throw Error("Use at most 160 characters per polynomial");
  return s.trim() === "0" ? [] : curveTerms(s);
}
// Integrate monomials analytically along each cell axis. Precompute powers
// once so high degree polynomials do not multiply the grid allocation.
function moments(r: Region) {
  const [x, y] = r.world([0, 0]),
    [u, v] = r.world([1, 1]);
  const axis = (a: number, h: number) =>
    Array.from({ length: r.grid }, (_, i) =>
      Array.from(
        { length: 10 },
        (_, k) =>
          ((a + (i + 1) * h) ** (k + 1) - (a + i * h) ** (k + 1)) / (k + 1),
      ),
    );
  const xs = axis(x, u - x),
    ys = axis(y, v - y);
  const cache = new Map<number, number>();
  function monomial(i: number, j: number) {
    const key = i * 10 + j;
    if (cache.has(key)) return cache.get(key)!;
    let sum = 0;
    for (let k = 0; k < r.mask.length; k++)
      if (r.mask[k]) sum += xs[k % r.grid][i] * ys[Math.floor(k / r.grid)][j];
    cache.set(key, sum);
    return sum;
  }
  return (terms: Terms, i = 0, j = 0) =>
    terms.reduce((s, [a, b, c]) => s + c * monomial(a + i, b + j), 0);
}
export function densityIntegral(r: Region, source: string) {
  const f = polynomial(source),
    integrate = moments(r);
  return {
    integral: integrate(f),
    firstX: integrate(f, 1, 0),
    firstY: integrate(f, 0, 1),
  };
}
// Five-point Gauss-Legendre on each oriented horizontal or vertical wall.
// This integrates the admitted degree-eight polynomials up to roundoff.
const nodes = [
  [0, 128 / 225],
  [-0.5384693101056831, 0.47862867049936647],
  [0.5384693101056831, 0.47862867049936647],
  [-0.906179845938664, 0.23692688505618908],
  [0.906179845938664, 0.23692688505618908],
];
function walls(r: Region, P: Terms, Q: Terms) {
  if (r.measures.pinch)
    throw Error("Corner contact makes the directed loops ambiguous");
  const sample = (terms: Terms, x: number, y: number) =>
    terms.reduce((s, [a, b, c]) => s + c * x ** a * y ** b, 0);
  return traceLoops(r).map((loop) => {
    let circulation = 0,
      flux = 0;
    for (const id of loop.path) {
      const e = r.edges[id],
        [x, y] = r.world(e.a),
        [u, v] = r.world(e.b);
      const dx = (u - x) / 2,
        dy = (v - y) / 2;
      for (const [t, w] of nodes) {
        const a = x + (1 + t) * dx,
          b = y + (1 + t) * dy,
          p = sample(P, a, b),
          q = sample(Q, a, b);
        circulation += w * (p * dx + q * dy);
        flux += w * (p * dy - q * dx);
      }
    }
    return {
      component: loop.component,
      area: loop.signedArea,
      clipped: loop.clipped,
      circulation,
      flux,
    };
  });
}
export type Integrands = { density: string; p: string; q: string };
export function greenStudy(r: Region, input: Integrands) {
  const P = polynomial(input.p),
    Q = polynomial(input.q),
    loops = walls(r, P, Q);
  const integrate = moments(r);
  const dx = (f: Terms) =>
    integrate(f.filter(([i]) => i > 0).map(([i, j, c]) => [i - 1, j, c * i]));
  const dy = (f: Terms) =>
    integrate(f.filter(([, j]) => j > 0).map(([i, j, c]) => [i, j - 1, c * j]));
  const circulation = loops.reduce((s, l) => s + l.circulation, 0),
    flux = loops.reduce((s, l) => s + l.flux, 0);
  const curl = dx(Q) - dy(P),
    divergence = dx(P) + dy(Q);
  return {
    grid: r.grid,
    ...densityIntegral(r, input.density),
    loops,
    circulation,
    flux,
    curl,
    divergence,
    curlResidual: circulation - curl,
    fluxResidual: flux - divergence,
  };
}
export function greenComparison(r: Region, input: Integrands) {
  const fine = greenStudy(r, input);
  const { source, window } = r.summary;
  const coarser =
    window.depth > 1
      ? integrateRegion(
          boundImplicitArea(source, { ...window, depth: window.depth - 1 }),
          r.sign,
          r.combination,
        )
      : null;
  const coarse =
    coarser && !coarser.measures.pinch ? greenStudy(coarser, input) : null;
  return { fine, coarse };
}
export function greenRecipe(r: Region, input: Integrands) {
  return JSON.stringify({
    format: "Math3D/green/1",
    bounds: r.summary,
    combination: r.combination,
    sign: r.sign,
    input,
    evidence: greenComparison(r, input),
  });
}
export function verifyGreenRecipe(r: Region, raw: string) {
  if (raw.length > 1500000) throw Error("Recipe too large");
  const data = JSON.parse(raw);
  const input = {
    density: data.input.density,
    p: data.input.p,
    q: data.input.q,
  };
  if (greenRecipe(r, input) !== raw.trim())
    throw Error("Recipe differs from this region or its recomputed evidence");
  return input;
}
