import { parseComplexExpressionAst, type ComplexExpressionAst } from "@math3d/core";
import { C, type Complex } from "./complex";
import { normalizeComplexFunctionExpr } from "./complexMapEvaluation";

export type RationalRoot = {
  point: Complex;
  order: number;
};

export type RationalInspection = {
  normalizedExpr: string;
  numeratorExpr: string;
  denominatorExpr: string;
  zeros: RationalRoot[];
  poles: RationalRoot[];
  removable: RationalRoot[];
  removableTargetMultiplicity?: number;
  reducedExpression: string;
  error?: string;
  unresolvedCancellation?: true;
  unresolvedPoleMultiplicity?: true;
};

type Poly = number[]; // ascending coefficients: c0 + c1 z + c2 z^2 + ...
type PolynomialFraction = { numerator: Poly; denominator: Poly };

type Cx = { re: number; im: number };

const EPS = 1e-9;
const MAX_POLYNOMIAL_DEGREE = 24;
// A zero discriminant can be a result of rounding during polynomial expansion.
const exactPolynomials = new WeakSet<Poly>();
const linearSquares = new WeakMap<Poly, Poly>();
const markExact = (poly: Poly, exact: boolean): Poly => {
  if (exact) exactPolynomials.add(poly);
  return poly;
};
const unitDenominator = markExact([1], true);
const NEAR_ROOT_DISTANCE = 2e-3;
const UNRESOLVED_CANCELLATION = "Nearby zero and pole estimates could not be classified as distinct or removable.";
const UNRESOLVED_QUADRATIC = "Quadratic poles could not be resolved as simple or repeated at this numerical precision.";

const cAdd = (a: Cx, b: Cx): Cx => ({ re: a.re + b.re, im: a.im + b.im });
const cSub = (a: Cx, b: Cx): Cx => ({ re: a.re - b.re, im: a.im - b.im });
const cMul = (a: Cx, b: Cx): Cx => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const cDiv = (a: Cx, b: Cx): Cx => {
  // Root clusters have small but valid denominators. A coefficient tolerance
  // must not turn them into NaNs and silently drop repeated zeros such as z².
  const scale = Math.max(Math.abs(b.re), Math.abs(b.im));
  if (!Number.isFinite(scale) || scale === 0) return { re: NaN, im: NaN };
  const re = b.re / scale, im = b.im / scale, d = re * re + im * im;
  return { re: ((a.re / scale) * re + (a.im / scale) * im) / d, im: ((a.im / scale) * re - (a.re / scale) * im) / d };
};
const cAbs = (z: Cx) => Math.hypot(z.re, z.im);

function exactSum(a: number, b: number, sum: number): boolean {
  const recoveredB = sum - a;
  return (a - (sum - recoveredB)) + (b - recoveredB) === 0;
}

function exactProduct(a: number, b: number, product: number): boolean {
  return a === 0 || b === 0 || Math.abs(a) === 1 || Math.abs(b) === 1
    || (Number.isSafeInteger(a) && Number.isSafeInteger(b) && Number.isSafeInteger(product));
}

const normalizePoly = (p: Poly): Poly => {
  if (!p.every(Number.isFinite)) throw new Error("Polynomial coefficients exceed the finite numerical range.");
  const out = p.slice();
  while (out.length > 1 && out[out.length - 1] === 0) out.pop();
  if (!out.length) return [0];
  return out;
};

const polyAdd = (a: Poly, b: Poly, sign = 1): Poly => {
  const n = Math.max(a.length, b.length);
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    out[i] = (a[i] ?? 0) + sign * (b[i] ?? 0);
  }
  return markExact(normalizePoly(out), exactPolynomials.has(a) && exactPolynomials.has(b)
    && out.every((sum, i) => exactSum(a[i] ?? 0, sign * (b[i] ?? 0), sum)));
};

const polyMul = (a: Poly, b: Poly): Poly => {
  if (a === unitDenominator) return b;
  if (b === unitDenominator) return a;
  if (a.length + b.length - 2 > MAX_POLYNOMIAL_DEGREE) {
    throw new Error(`Rational inspection supports polynomial degrees up to ${MAX_POLYNOMIAL_DEGREE}.`);
  }
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  let exact = exactPolynomials.has(a) && exactPolynomials.has(b);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      const product = a[i] * b[j];
      const previous = out[i + j];
      out[i + j] = previous + product;
      exact &&= exactProduct(a[i], b[j], product) && exactSum(previous, product, out[i + j]);
    }
  }
  const result = markExact(normalizePoly(out), exact);
  const sameLinear = a.length === 2 && b.length === 2 && (a === b
    || (exactPolynomials.has(a) && exactPolynomials.has(b) && a[0] === b[0] && a[1] === b[1]));
  if (sameLinear) linearSquares.set(result, a);
  else {
    const linear = a.length === 1 && a[0] !== 0 ? linearSquares.get(b)
      : b.length === 1 && b[0] !== 0 ? linearSquares.get(a) : undefined;
    if (linear) linearSquares.set(result, linear);
  }
  return result;
};

const polyPow = (base: Poly, exponent: number): Poly => {
  if (exponent < 0 || !Number.isInteger(exponent)) throw new Error("Exponent must be a non-negative integer.");
  let out = unitDenominator;
  let b = base;
  let e = exponent;
  while (e > 0) {
    if (e & 1) out = polyMul(out, b);
    e >>= 1;
    if (e > 0) b = polyMul(b, b);
  }
  return out;
};

const polynomial = (numerator: Poly): PolynomialFraction => ({ numerator, denominator: unitDenominator });

const makeFraction = (numerator: Poly, denominator: Poly): PolynomialFraction => {
  if (denominator.length > 1) return { numerator, denominator };
  if (denominator[0] === 0) throw new Error("Denominator is zero.");
  if (denominator[0] === 1) return polynomial(numerator);
  const divisor = denominator[0];
  const quotient = numerator.map(coefficient => coefficient / divisor);
  const result = markExact(normalizePoly(quotient), exactPolynomials.has(numerator) && exactPolynomials.has(denominator)
    && quotient.every((coefficient, i) => coefficient * divisor === numerator[i] && exactProduct(coefficient, divisor, numerator[i])));
  const linear = linearSquares.get(numerator);
  if (linear) linearSquares.set(result, linear);
  return polynomial(result);
};

const samePolynomial = (a: Poly, b: Poly) => a.length === b.length && a.every((value, i) => value === b[i]);

function normalizeRationalAst(ast: ComplexExpressionAst): PolynomialFraction {
  switch (ast.type) {
    case "number": return polynomial(markExact([ast.value], true));
    case "variable": return polynomial(markExact([0, 1], true));
    case "constant": throw new Error("Unsupported token '" + ast.name + "'.");
    case "call": throw new Error("Function calls are unsupported in rational inspection.");
    case "unary": {
      const { numerator, denominator } = normalizeRationalAst(ast.argument);
      return { numerator: polyMul(markExact([-1], true), numerator), denominator };
    }
    case "binary": {
      const a = normalizeRationalAst(ast.left);
      const b = normalizeRationalAst(ast.right);
      switch (ast.operator) {
        case "+":
        case "-": {
          const sign = ast.operator === "+" ? 1 : -1;
          if (samePolynomial(a.denominator, b.denominator)) {
            return { numerator: polyAdd(a.numerator, b.numerator, sign), denominator: a.denominator };
          }
          return makeFraction(
            polyAdd(polyMul(a.numerator, b.denominator), polyMul(b.numerator, a.denominator), sign),
            polyMul(a.denominator, b.denominator)
          );
        }
        case "*": return makeFraction(polyMul(a.numerator, b.numerator), polyMul(a.denominator, b.denominator));
        case "/": {
          if (b.denominator.length > 1 || (a.denominator.length > 1 && b.numerator.length > 1)) {
            throw new Error("Nested polynomial reciprocals are unsupported in rational inspection.");
          }
          return makeFraction(a.numerator, polyMul(a.denominator, b.numerator));
        }
        case "^": {
          const exponent = b.numerator[0];
          if (a.denominator.length > 1 || b.denominator.length > 1 || b.numerator.length !== 1 ||
              !Number.isInteger(exponent) || exponent < 0 || exponent > MAX_POLYNOMIAL_DEGREE) {
            throw new Error("Rational inspection supports polynomial powers with integer exponents from 0 to " + MAX_POLYNOMIAL_DEGREE + ".");
          }
          return polynomial(polyPow(a.numerator, exponent));
        }
      }
    }
  }
}

const evalPoly = (poly: Poly, z: Cx): Cx => {
  let out: Cx = { re: 0, im: 0 };
  for (let i = poly.length - 1; i >= 0; i--) {
    out = cAdd(cMul(out, z), { re: poly[i], im: 0 });
  }
  return out;
};

const clusterRoots = (roots: Cx[], eps: number): RationalRoot[] => {
  if (roots.length === 1) return [{ point: roots[0], order: 1 }];
  const clusters: Array<{ center: Cx; members: Cx[] }> = [];
  for (const root of roots) {
    if (!Number.isFinite(root.re) || !Number.isFinite(root.im)) continue;
    let placed = false;
    for (const cluster of clusters) {
      if (cAbs(cSub(root, cluster.center)) <= eps) {
        cluster.members.push(root);
        const n = cluster.members.length;
        cluster.center = {
          re: (cluster.center.re * (n - 1) + root.re) / n,
          im: (cluster.center.im * (n - 1) + root.im) / n,
        };
        placed = true;
        break;
      }
    }
    if (!placed) {
      clusters.push({ center: root, members: [root] });
    }
  }

  return clusters.map((cluster) => ({
    point: {
      re: Math.abs(cluster.center.re) < 1e-10 ? 0 : cluster.center.re,
      im: Math.abs(cluster.center.im) < 1e-10 ? 0 : cluster.center.im,
    },
    order: cluster.members.length,
  }));
};

const durandKernerRoots = (poly: Poly): Cx[] => {
  const p = normalizePoly(poly);
  const degree = p.length - 1;
  if (degree <= 0) return [];
  if (degree === 1) {
    const root = -p[0] / p[1];
    if (!Number.isFinite(root)) throw new Error("Numerical polynomial root exceeds the finite range.");
    return [{ re: root === 0 ? 0 : root, im: 0 }];
  }

  const lead = p[degree];
  const polyMonic = normalizePoly(p.map((c) => c / lead));
  const maxCoeff = polyMonic.slice(0, degree).reduce((m, c) => Math.max(m, Math.abs(c)), 0);
  const radius = 1 + maxCoeff;
  let roots: Cx[] = Array.from({ length: degree }, (_, k) => {
    const t = (2 * Math.PI * k) / degree;
    return { re: radius * Math.cos(t), im: radius * Math.sin(t) };
  });

  for (let iter = 0; iter < 120; iter++) {
    let maxDelta = 0;
    const nextRoots = roots.map((root, i) => {
      let denom: Cx = { re: 1, im: 0 };
      for (let j = 0; j < roots.length; j++) {
        if (i === j) continue;
        denom = cMul(denom, cSub(root, roots[j]));
      }
      if (cAbs(denom) <= EPS) {
        const jitter = { re: 1e-6 * Math.cos(iter + i), im: 1e-6 * Math.sin(iter + i) };
        denom = cAdd(denom, jitter);
      }
      const f = evalPoly(polyMonic, root);
      const delta = cDiv(f, denom);
      const updated = cSub(root, delta);
      maxDelta = Math.max(maxDelta, cAbs(delta));
      return updated;
    });
    roots = nextRoots;
    if (maxDelta < 1e-10) break;
  }

  if (roots.some(root => !Number.isFinite(root.re) || !Number.isFinite(root.im))) throw new Error("Numerical polynomial root search did not converge.");
  return roots;
};

/** Scale finite binary64 coefficients by a common power of two without rounding. */
function integerCoefficients(poly: Poly): bigint[] {
  const view = new DataView(new ArrayBuffer(8));
  let minimumExponent = Infinity;
  const parts = poly.map(value => {
    view.setFloat64(0, value);
    const bits = view.getBigUint64(0);
    const exponentBits = Number((bits >> 52n) & 0x7ffn);
    const exponent = (exponentBits || 1) - 1075;
    const mantissa = (bits & ((1n << 52n) - 1n)) | (exponentBits ? 1n << 52n : 0n);
    if (mantissa) minimumExponent = Math.min(minimumExponent, exponent);
    return { exponent, coefficient: bits >> 63n ? -mantissa : mantissa };
  });
  return parts.map(({ exponent, coefficient }) => coefficient ? coefficient << BigInt(exponent - minimumExponent) : 0n);
}

const absInteger = (value: bigint) => value < 0n ? -value : value;

function quadraticPoles(poly: Poly): RationalRoot[] | null {
  const squareBase = linearSquares.get(poly);
  if (squareBase) {
    const root = -squareBase[0] / squareBase[1];
    return Number.isFinite(root) ? [{ point: C(root || 0), order: 2 }] : null;
  }

  const [integerC, integerB, integerA] = integerCoefficients(poly);
  const bSquared = integerB * integerB;
  const fourAC = 4n * integerA * integerC;
  const discriminant = bSquared - fourAC;
  const scale = Math.max(...poly.map(Math.abs));
  const [c, b, a] = poly.map(coefficient => coefficient / scale);
  if (a === 0 || (b === 0 && poly[1] !== 0) || (c === 0 && poly[0] !== 0)) return null;
  if (discriminant === 0n) {
    const root = (-.5 * b) / a;
    return exactPolynomials.has(poly) && Number.isFinite(root) ? [{ point: C(root || 0), order: 2 }] : null;
  }
  // Use a coefficient-relative margin for error in the expanded polynomial.
  if ((absInteger(discriminant) << 42n) <= bSquared + absInteger(fourAC)) return null;
  const approximate = b * b - 4 * a * c;
  if (discriminant > 0n && approximate > 0) {
    const q = -.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(approximate));
    const first = q / a, second = c / q;
    return Number.isFinite(first) && Number.isFinite(second) && first !== second
      ? [{ point: C(first || 0), order: 1 }, { point: C(second || 0), order: 1 }]
      : null;
  }
  if (discriminant < 0n && approximate < 0) {
    const re = (-.5 * b) / a, im = (.5 * Math.sqrt(-approximate)) / Math.abs(a);
    return Number.isFinite(re) && Number.isFinite(im) && im > 0
      ? [{ point: C(re || 0, im), order: 1 }, { point: C(re || 0, -im), order: 1 }]
      : null;
  }
  return null;
}

/** Evaluate d^n P(-c/d) exactly for the linear factor c + d z. The degree
 * limit and the finite binary64 exponent range bound the integer work. */
function evaluateAtLinearRoot(p: readonly bigint[], c: bigint, d: bigint) {
  const rootNumerator = -c;
  let remainder = p[p.length - 1];
  let magnitude = absInteger(remainder);
  let scale = 1n;
  for (let i = p.length - 2; i >= 0; i--) {
    scale *= d;
    const term = p[i] * scale;
    remainder = remainder * rootNumerator + term;
    magnitude = magnitude * absInteger(rootNumerator) + absInteger(term);
  }
  return { remainder, magnitude };
}

function classifyLinearFactor(poly: Poly, linear: Poly): "common" | "distinct" | "unresolved" {
  const [c, d] = integerCoefficients(linear);
  const { remainder, magnitude } = evaluateAtLinearRoot(integerCoefficients(poly), c, d);
  if (remainder === 0n) return "common";
  // A tiny nonzero remainder may come from the rounded polynomial expansion.
  return (absInteger(remainder) << 42n) <= magnitude ? "unresolved" : "distinct";
}

/** Count the zero of the extended map at a certified real hole. */
function linearHoleTargetMultiplicity(numerator: Poly, denominator: Poly, target: Complex): number | undefined {
  if (denominator.length !== 2 || target.im !== 0 || !Number.isFinite(target.re)
    || !exactPolynomials.has(numerator) || !exactPolynomials.has(denominator)) return undefined;

  // Align P and D first, then form P - wD without rounding the products
  // or using the displayed, rounded factorization of the rational map.
  const coefficients = integerCoefficients([...numerator, ...denominator]);
  const [c, d] = coefficients.slice(numerator.length);
  const [w, unit] = integerCoefficients([target.re, 1]);
  let derivative = coefficients.slice(0, numerator.length).map((coefficient, i) =>
    coefficient * unit - (i === 0 ? c : i === 1 ? d : 0n) * w);
  while (derivative.at(-1) === 0n) derivative.pop();
  // An identically zero shifted numerator gives no isolated preimages.
  for (let order = 0; derivative.length; order++) {
    if (evaluateAtLinearRoot(derivative, c, d).remainder !== 0n) {
      // The original denominator contributes one order at its simple zero.
      return order > 0 ? order - 1 : undefined;
    }
    derivative = derivative.slice(1).map((coefficient, i) => coefficient * BigInt(i + 1));
  }
  return undefined;
}

function divideByCertifiedRoot(poly: Poly, root: number): Poly {
  const quotient = poly.slice(1);
  for (let i = quotient.length - 2; i >= 0; i--) quotient[i] += root * quotient[i + 1];
  return normalizePoly(quotient);
}

function proportionalPolynomials(a: Poly, b: Poly): boolean {
  if (a.length !== b.length) return false;
  const left = integerCoefficients(a), right = integerCoefficients(b);
  return left.every((value, i) => value * right[right.length - 1] === right[i] * left[left.length - 1]);
}

function inspectPolynomialFactors(numerator: Poly, denominator: Poly): Pick<RationalInspection, "zeros" | "poles" | "removable"> | "cancellation" | "quadratic" {
  const quadratic = denominator.length === 3 ? quadraticPoles(denominator) : undefined;
  if (quadratic === null) return "quadratic";
  const removable: RationalRoot[] = [];
  let zeroPolynomial = numerator;
  let polePolynomial = denominator;
  const oneFactorIsLinear = numerator.length > 1 && denominator.length > 1 &&
    (denominator.length === 2 || numerator.length === 2);
  if (oneFactorIsLinear) {
    const linearDenominator = denominator.length === 2;
    const linear = linearDenominator ? denominator : numerator;
    const other = linearDenominator ? numerator : denominator;
    const classification = classifyLinearFactor(other, linear);
    if (classification === "unresolved") return "cancellation";
    if (classification === "common") {
      const [point] = durandKernerRoots(linear);
      removable.push({ point, order: 1 });
      if (linearDenominator) {
        zeroPolynomial = divideByCertifiedRoot(numerator, point.re);
        polePolynomial = unitDenominator;
      } else {
        zeroPolynomial = unitDenominator;
        polePolynomial = divideByCertifiedRoot(denominator, point.re);
      }
    }
  }
  const zeroRoots = durandKernerRoots(zeroPolynomial);
  const classifiedPoles = polePolynomial === denominator ? quadratic : undefined;
  const poleRoots = classifiedPoles?.map(pole => pole.point) ?? durandKernerRoots(polePolynomial);
  const rootScale = Math.max(1, ...zeroRoots.map(cAbs), ...poleRoots.map(cAbs));
  const clusterTol = Math.max(1e-4, rootScale * 4e-4);
  const poles = classifiedPoles ?? clusterRoots(poleRoots, clusterTol);
  if (!oneFactorIsLinear && zeroRoots.some(z => poleRoots.some(p => cAbs(cSub(z, p)) <= NEAR_ROOT_DISTANCE))) {
    return proportionalPolynomials(numerator, denominator) ? { zeros: [], poles: [], removable: poles } : "cancellation";
  }
  return { zeros: clusterRoots(zeroRoots, clusterTol), poles, removable };
}

const fmtNumber = (value: number) => {
  if (!Number.isFinite(value)) return "NaN";
  if (Math.abs(value) < 1e-10) return "0";
  const rounded = Math.round(value * 1e6) / 1e6;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-10) return String(Math.round(rounded));
  return String(rounded);
};

const fmtRootFactor = (root: Complex, order: number) => {
  const base =
    Math.abs(root.im) < 1e-6
      ? Math.abs(root.re) < 1e-6
        ? "z"
        : `z ${root.re >= 0 ? "-" : "+"} ${fmtNumber(Math.abs(root.re))}`
      : `z - (${fmtNumber(root.re)} ${root.im >= 0 ? "+" : "-"} ${fmtNumber(Math.abs(root.im))}i)`;
  if (order <= 1) return `(${base})`;
  return `(${base})^${order}`;
};

const buildReducedExpression = (zeros: RationalRoot[], poles: RationalRoot[], leadNumerator: number, leadDenominator: number) => {
  const constant = leadNumerator / leadDenominator;
  if (!Number.isFinite(constant)) throw new Error("Leading coefficient ratio exceeds the finite numerical range.");
  const numFactors = zeros.map((root) => fmtRootFactor(root.point, root.order));
  const denFactors = poles.map((root) => fmtRootFactor(root.point, root.order));

  const numCore = numFactors.length ? numFactors.join(" * ") : "1";
  const denCore = denFactors.length ? denFactors.join(" * ") : "1";

  let numExpr = numCore;
  if (constant !== 1) {
    if (constant === -1) numExpr = `-(${numCore})`;
    else numExpr = `${constant} * ${numCore}`;
  }

  if (!denFactors.length) return numExpr;
  return `(${numExpr}) / (${denCore})`;
};

function formatPolynomial(poly: Poly): string {
  let expression = "";
  for (let degree = poly.length - 1; degree >= 0; degree--) {
    const coefficient = poly[degree];
    if (coefficient === 0) continue;
    const magnitude = Math.abs(coefficient);
    const variable = degree === 0 ? "" : degree === 1 ? "z" : `z^${degree}`;
    const term = variable && magnitude === 1 ? variable : variable ? `${magnitude} * ${variable}` : String(magnitude);
    expression += expression ? (coefficient < 0 ? " - " : " + ") + term : (coefficient < 0 ? "-" : "") + term;
  }
  return expression || "0";
}

export const inspectRationalFunction = (expr: string, target?: Complex): RationalInspection | null => {
  const normalizedExpr = normalizeComplexFunctionExpr(expr);
  try {
    const parsed = parseComplexExpressionAst(normalizedExpr, ["z"]);
    if (!parsed.ast) throw new Error(parsed.error?.message ?? "Invalid rational expression.");
    const { numerator, denominator } = normalizeRationalAst(parsed.ast);
    if (numerator.length === 1 && numerator[0] === 0) {
      throw new Error("An identically zero expression has no isolated zeros to classify.");
    }

    const numeratorExpr = formatPolynomial(numerator);
    const denominatorExpr = formatPolynomial(denominator);
    const factors = inspectPolynomialFactors(numerator, denominator);
    if (typeof factors === "string") return {
      normalizedExpr, numeratorExpr, denominatorExpr,
      zeros: [], poles: [], removable: [], reducedExpression: "",
      ...(factors === "cancellation"
        ? { unresolvedCancellation: true as const, error: UNRESOLVED_CANCELLATION }
        : { unresolvedPoleMultiplicity: true as const, error: UNRESOLVED_QUADRATIC }),
    };

    const reducedExpression = buildReducedExpression(
      factors.zeros,
      factors.poles,
      numerator[numerator.length - 1] ?? 1,
      denominator[denominator.length - 1] ?? 1
    );

    const removableTargetMultiplicity = target && factors.removable.length === 1
      ? linearHoleTargetMultiplicity(numerator, denominator, target) : undefined;
    return {
      normalizedExpr,
      numeratorExpr,
      denominatorExpr,
      ...factors,
      ...(removableTargetMultiplicity === undefined ? {} : { removableTargetMultiplicity }),
      reducedExpression,
    };
  } catch (error) {
    return {
      normalizedExpr,
      numeratorExpr: "",
      denominatorExpr: "",
      zeros: [],
      poles: [],
      removable: [],
      reducedExpression: "",
      error: error instanceof Error ? error.message : "Failed to inspect rational function.",
    };
  }
};

export const formatRoot = (root: Complex) => {
  const re = Math.abs(root.re) < 1e-8 ? 0 : root.re;
  const im = Math.abs(root.im) < 1e-8 ? 0 : root.im;
  if (im === 0) return fmtNumber(re);
  return `${fmtNumber(re)} ${im >= 0 ? "+" : "-"} ${fmtNumber(Math.abs(im))}i`;
};

export const toComplex = (re: number, im: number) => C(re, im);
