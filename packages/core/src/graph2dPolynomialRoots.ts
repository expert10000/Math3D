import { evaluateGraph2DExpression, type Graph2DExpressionNode } from "./graph2dExpression";

type Coefficients = number[];
export type Graph2DPolynomialRoot = { x: number; multiplicity: number };
const MAX_DEGREE = 12;

const trim = (coefficients: Coefficients) => {
  while (coefficients.length > 1 && coefficients.at(-1) === 0) coefficients.pop();
  return coefficients.length <= MAX_DEGREE + 1 && coefficients.every(Number.isFinite) ? coefficients : null;
};

function multiply(a: Coefficients, b: Coefficients): Coefficients | null {
  if (a.length + b.length - 2 > MAX_DEGREE) return null;
  const result = Array.from({ length: a.length + b.length - 1 }, () => 0);
  a.forEach((value, i) => b.forEach((coefficient, j) => { result[i + j] += value * coefficient; }));
  return trim(result);
}

/** Lower a bounded, real polynomial expression after substituting its parameter values. */
export function graph2DPolynomialCoefficients(root: Graph2DExpressionNode, scope: Readonly<Record<string, number>>): Coefficients | null {
  if (root.kind === "symbol" && root.name === "x") return [0, 1];
  if (root.kind !== "binary" && root.kind !== "unary" && root.kind !== "call") {
    const evaluated = evaluateGraph2DExpression({ version: 1, root }, scope);
    return evaluated.ok ? [evaluated.value] : null;
  }
  if (root.kind === "call") {
    if(root.secondArgument)return null;
    const child = graph2DPolynomialCoefficients(root.argument, scope);
    if (!child || child.length !== 1) return null;
    const folded = { ...root, argument: { kind: "number" as const, value: child[0], span: root.argument.span } };
    const evaluated = evaluateGraph2DExpression({ version: 1, root: folded }, scope);
    return evaluated.ok ? [evaluated.value] : null;
  }
  if (root.kind === "unary") {
    const operand = graph2DPolynomialCoefficients(root.operand, scope);
    return root.operator === "-" && operand ? operand.map(value => -value) : operand;
  }
  const a = graph2DPolynomialCoefficients(root.left, scope), b = graph2DPolynomialCoefficients(root.right, scope);
  if (!a || !b) return null;
  switch (root.operator) {
    case "+": return trim(Array.from({ length: Math.max(a.length, b.length) }, (_, index) => (a[index] ?? 0) + (b[index] ?? 0)));
    case "-": return trim(Array.from({ length: Math.max(a.length, b.length) }, (_, index) => (a[index] ?? 0) - (b[index] ?? 0)));
    case "*": return multiply(a, b);
    case "/": return b.length === 1 && b[0] !== 0 ? trim(a.map(value => value / b[0])) : null;
    case "^": {
      if (b.length !== 1) return null;
      if (a.length === 1) return trim([a[0] ** b[0]]);
      if (!Number.isInteger(b[0]) || b[0] < 0 || (a.length - 1) * b[0] > MAX_DEGREE) return null;
      let powered: Coefficients | null = [1];
      for (let exponent = 0; exponent < b[0] && powered; exponent++) powered = multiply(powered, a);
      return powered;
    }
  }
}

const evaluate = (coefficients: readonly number[], x: number) =>
  coefficients.reduceRight((value, coefficient) => value * x + coefficient, 0);
const derivativeOf = (coefficients: readonly number[]) =>
  coefficients.slice(1).map((coefficient, index) => coefficient * (index + 1));

/** Derivative roots split the bounded interval into monotone cells, including tangencies. */
export function isolateGraph2DPolynomialRoots(coefficients: readonly number[], min: number, max: number):
  Graph2DPolynomialRoot[] | null {
  if (coefficients.length <= 1) return [];
  const scale = Math.max(...coefficients.map(Math.abs));
  const normalized = coefficients.map(value => value / scale);
  if (!normalized.at(-1) || !normalized.every(Number.isFinite)) return null;
  if (normalized.length === 2) {
    const x = -normalized[0] / normalized[1] + 0;
    return x >= min && x <= max ? [{ x, multiplicity: 1 }] : [];
  }
  const stationary = isolateGraph2DPolynomialRoots(derivativeOf(normalized), min, max);
  if (!stationary) return null;
  const sorted = [min, ...stationary.map(root => root.x).filter(x => x > min && x < max), max];
  const evaluations = sorted.map(x => evaluate(normalized, x));
  const magnitudes = normalized.map(Math.abs);
  const errors = sorted.map(x => evaluate(magnitudes, Math.abs(x)) * 32 * Number.EPSILON);
  if (!evaluations.every(Number.isFinite) || !errors.every(Number.isFinite)) return null;
  const roots: Graph2DPolynomialRoot[] = [];
  const hit = evaluations.map((value, index) => Math.abs(value) <= errors[index]);
  for (const [index, x] of sorted.entries()) {
    if (hit[index]) roots.push({ x, multiplicity: 1 + (stationary.find(root => root.x === x)?.multiplicity ?? 0) });
    if (index === sorted.length - 1 || hit[index] || hit[index + 1] ||
      Math.sign(evaluations[index]) === Math.sign(evaluations[index + 1])) continue;
    let left = x, right = sorted[index + 1];
    const sign = Math.sign(evaluations[index]);
    for (let iteration = 0; iteration < 64; iteration++) {
      const midpoint = left / 2 + right / 2;
      if (midpoint === left || midpoint === right) break;
      const value = evaluate(normalized, midpoint);
      if (!Number.isFinite(value)) return null;
      if (value === 0) { left = midpoint; right = midpoint; break; }
      if (Math.sign(value) === sign) left = midpoint;
      else right = midpoint;
    }
    roots.push({ x: Math.abs(evaluate(normalized, left)) < Math.abs(evaluate(normalized, right)) ? left : right, multiplicity: 1 });
  }
  return roots;
}
