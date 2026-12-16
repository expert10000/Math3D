import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import {
  evaluateGraph2DExpression, type Graph2DExpressionAst, type Graph2DExpressionNode, type Graph2DFunctionName,
} from "./graph2dExpression";

export const GRAPH2D_MAX_TAYLOR_DEGREE = 12;

const constant = (value: number, degree: number) => [value, ...new Array<number>(degree).fill(0)];
const combine = (a: number[], b: number[], sign = 1) => a.map((value, i) => value + sign * b[i]!);
const scale = (a: number[], factor: number) => a.map(value => factor * value);
const product = (a: number[], b: number[]) =>
  a.map((_, n) => a.slice(0, n + 1).reduce((sum, value, k) => sum + value * b[n - k]!, 0));
function quotient(a: number[], b: number[]) {
  if (b[0] === 0) throw new RangeError("A series denominator vanishes at the expansion point.");
  const result: number[] = [];
  for (let n = 0; n < a.length; n++) {
    const known = result.reduce((sum, value, k) => sum + value * b[n - k]!, 0);
    result.push((a[n]! - known) / b[0]!);
  }
  return result;
}
const derivative = (a: number[]) => a.map((_, i) => (a[i + 1] ?? 0) * (i + 1));
const antiderivative = (a: number[], origin: number) => a.map((_, i) => i === 0 ? origin : a[i - 1]! / i);

function exponential(a: number[]) {
  const d = derivative(a);
  const result = [Math.exp(a[0]!)];
  for (let n = 1; n < a.length; n++)
    result.push(result.reduce((sum, value, k) => sum + value * d[n - 1 - k]!, 0) / n);
  return result;
}

function logarithm(a: number[]) {
  if (a[0]! <= 0) throw new RangeError("The expansion requires a positive logarithm argument.");
  return antiderivative(quotient(derivative(a), a), Math.log(a[0]!));
}

function integerPower(a: number[], exponent: number): number[] {
  if (exponent < 0) return quotient(constant(1, a.length - 1), integerPower(a, -exponent));
  if (exponent === 0) return constant(1, a.length - 1);
  if (exponent === 1) return a;
  const half = integerPower(a, Math.floor(exponent / 2));
  const square = product(half, half);
  return exponent % 2 ? product(a, square) : square;
}

function sineCosine(a: number[], hyperbolic = false) {
  const d = derivative(a);
  const sine = [hyperbolic ? Math.sinh(a[0]!) : Math.sin(a[0]!)];
  const cosine = [hyperbolic ? Math.cosh(a[0]!) : Math.cos(a[0]!)];
  for (let n = 1; n < a.length; n++) {
    const s = cosine.reduce((sum, value, k) => sum + value * d[n - 1 - k]!, 0) / n;
    const c = sine.reduce((sum, value, k) => sum + value * d[n - 1 - k]!, 0) / n;
    sine.push(s);
    cosine.push(hyperbolic ? c : -c);
  }
  return [sine, cosine] as const;
}

function functionSeries(name: Graph2DFunctionName, a: number[]) {
  const value = a[0]!;
  const degree = a.length - 1;
  const one = constant(1, degree);
  const root = (u: number[]) => exponential(scale(logarithm(u), 0.5));
  const chain = (denominator: number[], origin: number, sign = 1) =>
    antiderivative(quotient(scale(derivative(a), sign), denominator), origin);
  switch (name) {
    case "sin": case "cos": case "tan": case "sec": case "csc": case "cot": {
      const [sin, cos] = sineCosine(a);
      if (name === "sin") return sin;
      if (name === "cos") return cos;
      if (name === "tan") return quotient(sin, cos);
      if (name === "sec") return quotient(one, cos);
      if (name === "csc") return quotient(one, sin);
      return quotient(cos, sin);
    }
    case "sinh": case "cosh": case "tanh": {
      const [sin, cos] = sineCosine(a, true);
      return name === "sinh" ? sin : name === "cosh" ? cos : quotient(sin, cos);
    }
    case "exp": return exponential(a);
    case "ln": return logarithm(a);
    case "log": return scale(logarithm(a), Math.LOG10E);
    case "log2": return scale(logarithm(a), Math.LOG2E);
    case "sqrt": return root(a);
    case "cbrt": return scale(exponential(scale(logarithm(scale(a, Math.sign(value))), 1 / 3)), Math.sign(value));
    case "asin": return chain(root(combine(one, product(a, a), -1)), Math.asin(value));
    case "acos": return chain(root(combine(one, product(a, a), -1)), Math.acos(value), -1);
    case "atan": return chain(combine(one, product(a, a)), Math.atan(value));
    case "asinh": return chain(root(combine(one, product(a, a))), Math.asinh(value));
    case "acosh": return chain(root(combine(product(a, a), one, -1)), Math.acosh(value));
    case "atanh": return chain(combine(one, product(a, a), -1), Math.atanh(value));
    case "abs": case "sign":
      if (value !== 0) return name === "abs" ? scale(a, Math.sign(value)) : constant(Math.sign(value), degree);
      break;
    case "sinc": {
      if (value !== 0) return quotient(sineCosine(a)[0], a);
      const square = product(a, a);
      let output = one, term = one;
      for (let k = 1; 2 * k <= degree; k++) {
        term = scale(product(term, square), -1 / ((2 * k) * (2 * k + 1)));
        output = combine(output, term);
      }
      return output;
    }
    case "floor": case "ceil": case "trunc": case "round":
      if (a.every((coefficient, index) => index === 0 || coefficient === 0) ||
          (name === "round" ? value - Math.floor(value) !== 0.5 : !Number.isInteger(value) || name === "trunc" && value === 0))
        return constant(Math[name](value), degree);
      break;
  }
  throw new RangeError(`A smooth local series for ${name} could not be established here.`);
}

/** Coefficients of f(a + h), using bounded arithmetic on truncated power series. */
export function graph2DTaylorSeries(ast: Graph2DExpressionAst, variables: Readonly<Record<string, number>>,
  center: number, degree: number, method: "series" | "symbolic" = "series"): number[] {
  if (!Number.isSafeInteger(degree) || degree < 0 || degree > GRAPH2D_MAX_TAYLOR_DEGREE || !Number.isFinite(center))
    throw new RangeError(`Choose a finite center and degree from 0 to ${GRAPH2D_MAX_TAYLOR_DEGREE}.`);
  const bindings = { ...variables, x: center };
  const evaluate = (expression: Graph2DExpressionAst) => {
    const result = evaluateGraph2DExpression(expression, bindings);
    if (!result.ok) throw new RangeError(result.diagnostic.message);
    return result.value;
  };
  const centerValue = evaluate(ast);
  if (degree === 0) return [centerValue];
  if (method === "symbolic") {
    const coefficients = [centerValue];
    let current = ast, factorial = 1;
    for (let n = 1; n <= degree; n++) {
      const next = differentiateGraph2DExpression(current, 1);
      if (!next.ok) throw new RangeError(`Symbolic rules could not produce derivative ${n}.`);
      factorial *= n;
      current = next.ast;
      coefficients.push(evaluate(current) / factorial);
    }
    return coefficients;
  }
  const walk = (node: Graph2DExpressionNode): number[] => {
    switch (node.kind) {
      case "number": return constant(node.value, degree);
      case "symbol": {
        const values = constant(evaluate({ ...ast, root: node }), degree);
        if (node.name === "x") values[1] = 1;
        return values;
      }
      case "unary": return scale(walk(node.operand), node.operator === "-" ? -1 : 1);
      case "call": if(node.secondArgument)throw new Error("Binary special-function Taylor series unavailable.");return graph2DPolynomialDegree(node.argument) === 0 ?
        constant(evaluate({ ...ast, root: node }), degree) : functionSeries(node.functionName, walk(node.argument));
      case "binary": {
        const a = walk(node.left), b = walk(node.right);
        switch (node.operator) {
          case "+": return combine(a, b);
          case "-": return combine(a, b, -1);
          case "*": return product(a, b);
          case "/": return quotient(a, b);
          case "^": {
            if (graph2DPolynomialDegree(node.right) === 0 && Number.isSafeInteger(b[0]))
              return integerPower(a, b[0]!);
            return exponential(product(b, logarithm(a)));
          }
        }
      }
    }
  };
  const coefficients = walk(ast.root);
  if (coefficients.some(value => !Number.isFinite(value))) throw new RangeError("Series coefficients exceed finite numerical range.");
  coefficients[0] = centerValue;
  return coefficients;
}

export function graph2DPolynomialDegree(node: Graph2DExpressionNode): number | null {
  if (node.kind === "number") return 0;
  if (node.kind === "symbol") return node.name === "x" ? 1 : 0;
  if (node.kind === "unary") return graph2DPolynomialDegree(node.operand);
  if (node.kind === "call") return !node.secondArgument&&graph2DPolynomialDegree(node.argument) === 0 ? 0 : null;
  const left = graph2DPolynomialDegree(node.left), right = graph2DPolynomialDegree(node.right);
  if (left === null || right === null) return null;
  switch (node.operator) {
    case "+": case "-": return Math.max(left, right);
    case "*": return left + right;
    case "/": return right === 0 ? left : null;
    case "^": return left === 0 && right === 0 ? 0 :
      node.right.kind === "number" && Number.isSafeInteger(node.right.value) && node.right.value >= 0
        ? left * node.right.value : null;
  }
}
