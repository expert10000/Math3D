import { parseComplexExpressionAst, compileComplexExpressionAstPreview, type ComplexExpressionAst } from "@math3d/core";
import { C, add, sub, mul, div, scale, abs, isFiniteC, type Complex } from "./complex";

type Ast = ComplexExpressionAst;
const num = (value: number): Ast => ({ type: "number", value });
const binary = (operator: "+" | "-" | "*" | "/", left: Ast, right: Ast): Ast => ({ type: "binary", operator, left, right });
const zero = (node: Ast) => node.type === "number" && node.value === 0;
const sum = (a: Ast, b: Ast): Ast => zero(a) ? b : zero(b) ? a : binary("+", a, b);
const product = (a: Ast, b: Ast): Ast => zero(a) || zero(b) ? num(0) : binary("*", a, b);
const hasW = (node: Ast): boolean => node.type === "variable" ? node.name === "u" : node.type === "binary" ? hasW(node.left) || hasW(node.right) : node.type === "call" || node.type === "unary" ? hasW(node.argument) : false;
const singleValued=(node:Ast):boolean=>node.type==='call'? !['abs','log','sqrt'].includes(node.name)&&singleValued(node.argument):node.type==='binary'? (node.operator!=='^'||(node.right.type==='number'&&Number.isInteger(node.right.value)))&&singleValued(node.left)&&singleValued(node.right):node.type==='unary'?singleValued(node.argument):true;
const polynomialAst = (node: Ast): Ast[] => {
  if (!hasW(node)) return [node];
  if (node.type === "variable") return [num(0), num(1)];
  if (node.type === "unary") return polynomialAst(node.argument).map(n => ({ type: "unary", operator: "-", argument: n }));
  if (node.type !== "binary") throw new TypeError("Use a polynomial in w; functions such as sin(w) are not supported.");
  const a = polynomialAst(node.left), b = polynomialAst(node.right);
  if (node.operator === "+" || node.operator === "-") return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => node.operator === "+" ? sum(a[i] ?? num(0), b[i] ?? num(0)) : binary("-", a[i] ?? num(0), b[i] ?? num(0)));
  if (node.operator === "/") {
    if (b.length !== 1) throw new TypeError("Division by an expression containing w is not polynomial.");
    return a.map(n => binary("/", n, b[0]));
  }
  const multiply = (left: Ast[], right: Ast[]) => {
    if (left.length + right.length - 2 > 6) throw new TypeError("Algebraic surfaces support degree 1–6 in w.");
    const out = Array.from({ length: left.length + right.length - 1 }, () => num(0));
    left.forEach((l, i) => right.forEach((r, j) => { out[i + j] = sum(out[i + j], product(l, r)); }));
    return out;
  };
  if (node.operator === "*") return multiply(a, b);
  if (node.operator === "^" && node.right.type === "number" && Number.isInteger(node.right.value) && node.right.value >= 0 && node.right.value <= 6) {
    let out = [num(1)]; for (let i = 0; i < node.right.value; i++) out = multiply(out, a); return out;
  }
  throw new TypeError("The exponent of w must be an integer from 0 to 6.");
};
export const evaluateComplexPolynomial = (coefficients: readonly Complex[], w: Complex) => {
  let value = C(); for (let i = coefficients.length - 1; i >= 0; i--) value = add(mul(value, w), coefficients[i]); return value;
};
const derivative = (coefficients: readonly Complex[]) => coefficients.slice(1).map((value, i) => scale(value, i + 1));

export function solveComplexPolynomial(coefficients: readonly Complex[]) {
  if (coefficients.length < 2 || !coefficients.every(isFiniteC) || abs(coefficients.at(-1)!) === 0) return { roots: [] as Complex[], residual: Infinity, separation: 0, qualified: false };
  const monic = coefficients.map(value => div(value, coefficients.at(-1)!));
  const n = monic.length - 1;
  if (n === 1) return { roots: [scale(monic[0], -1)], residual: 0, separation: Infinity, qualified: isFiniteC(monic[0]) };
  const radius = 1 + Math.max(...monic.slice(0, -1).map(abs));
  let roots = Array.from({ length: n }, (_, i) => { const angle = 2 * Math.PI * (i + .271) / n; return C(radius * Math.cos(angle), radius * Math.sin(angle)); });
  const dp = derivative(monic);
  for (let iteration = 0; iteration < 100; iteration++) {
    let change = 0;
    const next = roots.map((w, index) => {
      const p = evaluateComplexPolynomial(monic, w), d = evaluateComplexPolynomial(dp, w);
      let step: Complex;
      if (abs(d) > 1e-28) {
        const newton = div(p, d);
        let reciprocal = C();
        roots.forEach((other, j) => { if (index !== j && abs(sub(w, other)) > 1e-20) reciprocal = add(reciprocal, div(C(1), sub(w, other))); });
        const denominator = sub(C(1), mul(newton, reciprocal));
        step = abs(denominator) > 1e-24 ? div(newton, denominator) : newton;
      } else {
        let denominator = C(1); roots.forEach((other, j) => { if (j !== index) denominator = mul(denominator, sub(w, other)); });
        step = abs(denominator) > 1e-28 ? div(p, denominator) : C(1e-8, -1e-8);
      }
      if (!isFiniteC(step)) return w;
      change = Math.max(change, abs(step)); return sub(w, step);
    });
    roots = next; if (change < 1e-12) break;
  }
  roots.sort((a, b) => Math.abs(a.re - b.re) > 1e-9 * (1 + Math.max(abs(a), abs(b))) ? a.re - b.re : a.im - b.im);
  let residual = 0, separation = Infinity;
  for (let i = 0; i < roots.length; i++) {
    const w = roots[i];
    const denominator = monic.reduce((total, coefficient, power) => total + abs(coefficient) * abs(w) ** power, 0);
    residual = Math.max(residual, abs(evaluateComplexPolynomial(monic, w)) / Math.max(1, denominator));
    for (let j = 0; j < i; j++) separation = Math.min(separation, abs(sub(w, roots[j])));
  }
  return { roots, residual, separation, qualified: roots.every(isFiniteC) && residual <= 1e-8 };
}

export function compileAlgebraicEquation(source: string) {
  try {
    if (source.length > 2000 || /\b(u|v)\b/.test(source)) throw new TypeError("Use z and w in an equation of at most 2,000 characters.");
    const sides = source.split("=");
    if (sides.length > 2 || sides.some(side => !side.trim())) throw new TypeError("Enter P(z,w)=0 with one optional equals sign.");
    const text = (sides.length === 2 ? `(${sides[0]})-(${sides[1]})` : source).replace(/\bw\b/g, "u");
    const parsed = parseComplexExpressionAst(text, ["z", "u"]);
    if (!parsed.ast) throw new TypeError(parsed.error?.message ?? "Invalid algebraic equation.");
    if(!singleValued(parsed.ast))throw new TypeError('Use single-valued holomorphic coefficients; abs, log, sqrt and fractional powers require a separate branch model.');
    const coefficients = polynomialAst(parsed.ast);
    while (coefficients.length > 1 && zero(coefficients.at(-1)!)) coefficients.pop();
    const degree = coefficients.length - 1;
    if (degree < 1 || degree > 6) throw new TypeError("Enter a polynomial of degree 1–6 in w.");
    const compiled = coefficients.map(ast => compileComplexExpressionAstPreview(ast, ["z"]));
    if (compiled.some(fn => !fn.fn)) throw new TypeError("Coefficients must be supported complex expressions in z.");
    const at = (z: Complex) => compiled.map(fn => fn.fn!({ z }));
    const cache = new Map<string, ReturnType<typeof solveComplexPolynomial>>();
    const rootsAt = (z: Complex) => {
      const key = `${z.re},${z.im}`; const found = cache.get(key); if (found) return found;
      const roots = solveComplexPolynomial(at(z));
      if (cache.size > 20000) cache.clear(); cache.set(key, roots); return roots;
    };
    const evaluate = (z: Complex, w: Complex) => evaluateComplexPolynomial(at(z), w);
    const dw = (z: Complex, w: Complex) => evaluateComplexPolynomial(derivative(at(z)), w);
    const dww = (z: Complex, w: Complex) => evaluateComplexPolynomial(derivative(derivative(at(z))), w);
    return { model: { source, degree, coefficients, at, rootsAt, evaluate, dw, dww }, error: null };
  } catch (error) { return { model: null, error: (error as Error).message }; }
}
export type AlgebraicModel = NonNullable<ReturnType<typeof compileAlgebraicEquation>["model"]>;

/** Minimum-cost bijection, not greedy nearest-root matching. */
export function matchAlgebraicRoots(before: readonly Complex[], after: readonly Complex[]) {
  if (before.length !== after.length || before.length > 6) return null;
  const n = before.length, memo = new Map<number, { cost: number; indices: number[] }>();
  const visit = (mask: number): { cost: number; indices: number[] } => {
    if (mask === (1 << n) - 1) return { cost: 0, indices: [] };
    const found = memo.get(mask); if (found) return found;
    const index = mask.toString(2).replace(/0/g, "").length;
    let best = { cost: Infinity, indices: [] as number[] };
    for (let j = 0; j < n; j++) if (!(mask & (1 << j))) {
      const next = visit(mask | (1 << j)), distance = abs(sub(before[index], after[j]));
      const cost = distance * distance + next.cost;
      if (cost < best.cost) best = { cost, indices: [j, ...next.indices] };
    }
    memo.set(mask, best); return best;
  };
  return visit(0).indices;
}

export function findAlgebraicDiscriminant(model: AlgebraicModel, domain: { uMin: number; uMax: number; vMin: number; vMax: number }) {
  const out: { z: Complex; w: Complex; residual: number }[] = [];
  const span = Math.max(Math.abs(domain.uMax - domain.uMin), Math.abs(domain.vMax - domain.vMin));
  const h = Math.max(1e-6, span * 1e-5);
  const inside = (z: Complex) => z.re >= Math.min(domain.uMin, domain.uMax) && z.re <= Math.max(domain.uMin, domain.uMax) && z.im >= Math.min(domain.vMin, domain.vMax) && z.im <= Math.max(domain.vMin, domain.vMax);
  for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) {
    const seed = C(domain.uMin + (domain.uMax - domain.uMin) * i / 6, domain.vMin + (domain.vMax - domain.vMin) * j / 6);
    const roots = model.rootsAt(seed);
    for (const root of roots.roots) {
      let z = seed, w = root;
      for (let iteration = 0; iteration < 25; iteration++) {
        const p = model.evaluate(z, w), q = model.dw(z, w), residual = Math.max(abs(p), abs(q));
        if (residual < 1e-8 && inside(z)) {
          if (!out.some(entry => abs(sub(entry.z, z)) < span * 1e-5 && abs(sub(entry.w, w)) < 1e-4)) out.push({ z, w, residual });
          break;
        }
        const dz = scale(sub(model.evaluate(add(z, C(h)), w), model.evaluate(sub(z, C(h)), w)), 1 / (2 * h));
        const dq = scale(sub(model.dw(add(z, C(h)), w), model.dw(sub(z, C(h)), w)), 1 / (2 * h));
        const dww = model.dww(z, w), determinant = sub(mul(dz, dww), mul(q, dq));
        if (abs(determinant) < 1e-18) break;
        const stepZ = div(sub(mul(p, dww), mul(q, q)), determinant);
        const stepW = div(sub(mul(dz, q), mul(dq, p)), determinant);
        if (![stepZ, stepW].every(isFiniteC)) break;
        let accepted = false;
        for (let damping = 1; damping >= 1 / 64; damping /= 2) {
          const nextZ = sub(z, scale(stepZ, damping)), nextW = sub(w, scale(stepW, damping));
          if (inside(nextZ) && Math.max(abs(model.evaluate(nextZ, nextW)), abs(model.dw(nextZ, nextW))) < residual) { z = nextZ; w = nextW; accepted = true; break; }
        }
        if (!accepted) break;
      }
    }
  }
  return out.sort((a, b) => a.z.re - b.z.re || a.z.im - b.z.im);
}

export function continueAlgebraicPath(model: AlgebraicModel, path: readonly Complex[]) {
  const tracks: Complex[][] = Array.from({ length: model.degree }, () => []);
  const liftedZ: Complex[] = []; let qualified = true, minimumSeparation = Infinity, maximumResidual = 0;
  const first = path[0] ? model.rootsAt(path[0]) : null;
  if (!first?.qualified) return { tracks, path: liftedZ, permutation: null, qualified: false, minimumSeparation: 0, maximumResidual: Infinity };
  minimumSeparation=first.separation;maximumResidual=first.residual;
  if(first.separation<1e-6)qualified=false;
  let current = first.roots;
  tracks.forEach((track, i) => track.push(current[i])); liftedZ.push(path[0]);
  const segment = (a: Complex, b: Complex, before: Complex[], depth: number): Complex[] => {
    const roots = model.rootsAt(b), matching = matchAlgebraicRoots(before, roots.roots);
    if (!roots.qualified || !matching) { qualified = false; return before; }
    const after = matching.map(index => roots.roots[index]);
    const movement = Math.max(...after.map((w, i) => abs(sub(w, before[i]))));
    if ((roots.separation < 1e-6 || movement > roots.separation * .3) && depth < 10 && liftedZ.length < 8000) {
      const mid = scale(add(a, b), .5); return segment(mid, b, segment(a, mid, before, depth + 1), depth + 1);
    }
    if (roots.separation < 1e-6 || movement > roots.separation * .5) qualified = false;
    minimumSeparation = Math.min(minimumSeparation, roots.separation); maximumResidual = Math.max(maximumResidual, roots.residual);
    tracks.forEach((track, i) => track.push(after[i])); liftedZ.push(b); return after;
  };
  for (let i = 1; i < path.length; i++) current = segment(path[i - 1], path[i], current, 0);
  const closed = path.length > 2 && abs(sub(path[0], path.at(-1)!)) < 1e-8;
  const permutation = qualified && closed ? matchAlgebraicRoots(current, first.roots) : null;
  return { tracks, path: liftedZ, permutation, qualified: qualified && closed, minimumSeparation, maximumResidual };
}
