import {checkWolframResult} from "./wolframSolutions";
import {
  invertMathematicalMatrix, gcdMathematicalPolynomials, addExact, multiplyExact, createExactMathematicalMatrix, createMathematicalPolynomial, determinantMathematicalMatrix,
  differentiateMathematicalPolynomial, factorMathematicalPolynomial, integrateMathematicalPolynomial,
  integrateMathematicalNumeric, mathematicalPolynomialToAst, makeExactRational, mathematicalPolynomialFromAst, multiplyMathematicalPolynomials,
  validateMathematicalAst, parseMathematicalExpression, rankMathematicalMatrix, type MathematicalAst,
  type MathematicalExactValue, type MathematicalPolynomial,
} from "@math3d/core";
import { matrixMethod, rational, validRequest, type Method, type Request } from "@math3d/core/mathExecution";

const variable = { id: "x", name: "x" };
function exact(s: string) {
  const [a, b = "1"] = s.split("/");
  return makeExactRational(a, b);
}
function display(v: MathematicalExactValue) {
  return v.kind === "integer" ? v.value : v.denominator === "1" ? v.numerator : v.numerator + "/" + v.denominator;
}
function polynomial(row: string[]) {
  return createMathematicalPolynomial(variable, "Q", row.map((s, exponent) => ({ exponent, coefficient: exact(s) })));
}
function coefficients(p: MathematicalPolynomial): string[] {
  const row = Array<string>((p.terms[0]?.exponent ?? 0) + 1).fill("0");
  for (const t of p.terms) row[t.exponent] = display(t.coefficient);
  return row;
}
export function fromPolynomialAst(ast: MathematicalAst, method: Method, domain: Request["domain"]): Request {
  if (matrixMethod(method)) throw Error("Matrix required");
  let outer: Request["outer"];
  let root = validateMathematicalAst(ast).root;
  if (root.kind === "call") {
    const arg = root.args[0];
    if (method === "differentiate" && (root.name === "sin" || root.name === "cos" || root.name === "exp")) {
      outer = root.name;
      root = arg;
    } else if (["simplify","fullSimplify"].includes(method) && root.name === "sqrt" &&
        arg.kind === "power" && arg.exponent.kind === "integer" && arg.exponent.value === "2") {
      outer = "sqrtSquare";
      root = arg.base;
    }
  }
  const converted = mathematicalPolynomialFromAst({ ...ast, root }, "x", "Q");
  if (!converted.polynomial) throw Error(converted.message);
  return { method, domain, ...(outer ? { outer } : {}), rows: [coefficients(converted.polynomial)] };
}
export function parseOperation(text: string, method: Method, domain: Request["domain"]): Request {
  if(method==="linearCases"){
    if(text.replace(/\s/g,"")!=="a*x=b"||domain!=="real")throw Error("Use a*x=b over the reals.");
    return {method,domain,rows:[]};
  }
  if (text.length > 2048) throw Error("Input too long");
  if (matrixMethod(method)) return { method, domain, rows: text.split(";").map(row => row.trim().split(/[ ,]+/)) };
  const parsed = parseMathematicalExpression(text, [variable]);
  if (!parsed.ok) throw Error(parsed.diagnostic.message);
  return fromPolynomialAst(parsed.ast, method, domain);
}

export function nativeOperation(r: Request) {
  if (!validRequest("native", r)) throw Error("Unsupported Native request");
  if (matrixMethod(r.method)) {
    const m = createExactMathematicalMatrix(r.rows.map(row => row.map(exact)));
    if (r.method === "inverse") {
      const result = invertMathematicalMatrix(m);
      if (!result.inverse || !result.verified) throw Error("Singular matrix or inverse budget exhausted");
      return result.inverse.values.map(row => row.map(display));
    }
    if (r.method === "rank") {
      const rank = rankMathematicalMatrix(m).rank;
      if (rank !== null) return String(rank);
    } else {
      const det = determinantMathematicalMatrix(m).value;
      if (det) return display(det);
    }
    throw Error("Native matrix budget exhausted");
  }
  const p = polynomial(r.rows[0]);
  if (r.outer === "sqrtSquare") {
    const fixedSign = p.terms.every(t => r.domain === "positive" || t.exponent % 2 === 0);
    if (fixedSign && p.terms.every(t => !display(t.coefficient).startsWith("-"))) return "identity";
    if (fixedSign && p.terms.every(t => display(t.coefficient).startsWith("-"))) return "negate";
    return "abs";
  }
  if (r.outer) {
    const d = coefficients(differentiateMathematicalPolynomial(p));
    return { factor: r.outer === "sin" ? "cos" : r.outer === "cos" ? "sin" : "exp",
      multiplier: r.outer === "cos" ? d.map(c => display(multiplyExact(exact("-1"), exact(c)))) : d };
  }
  switch (r.method) {
    case "quadrature": {
      const result = integrateMathematicalNumeric({ expression: mathematicalPolynomialToAst(p), variableId: "x",
        settings: { method: "adaptive-simpson", lower: 0, upper: 1, maxOperations: 100000,
          absoluteTolerance: 1e-11, relativeTolerance: 1e-11 } });
      if (result.status !== "converged" || result.value === null || result.errorEstimate === null)
        throw Error(result.reason);
      return [result.value, result.errorEstimate];
    }
    case "differentiate": return coefficients(differentiateMathematicalPolynomial(p));
    case "simplify": case "expand": return coefficients(p);
    case "limit": return display(exact(r.rows[0][0]));
    case "integrate": {
      const result = integrateMathematicalPolynomial(p);
      if (!result.primitive) throw Error("Native integral incomplete");
      return coefficients(result.primitive);
    }
    case "derivativeGcd": return coefficients(gcdMathematicalPolynomials(p, differentiateMathematicalPolynomial(p)));
    case "rationalRoots":
    case "factor": {
      const f = factorMathematicalPolynomial(p);
      if (f.status !== "complete") throw Error(f.message || "Native factorization incomplete");
      if (r.method === "rationalRoots") return f.factors.flatMap(q =>
        q.root && (r.domain === "real" || BigInt(exact(display(q.root)).numerator) > 0n) ? [display(q.root)] : []);
      return [[display(f.unit)], ...f.factors.flatMap(q => Array<string[]>(q.multiplicity).fill(coefficients(q.polynomial)))];
    }
    default: throw Error("Unsupported Native operation");
  }
}

export const floating = ["eigenvalues","singularValues","quadrature","root","minimum","interpolate","ode"];
function invalid(): never { throw Error("Invalid mathematical response"); }
function vector(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.length <= 14 && v.every(x => rational(x, 256));
}
export function normalizeOutput(r: Request, value: unknown) {
  const method = r.method;
  const meta = { method, domain: matrixMethod(method) ? "Q" : r.domain };
  if (floating.includes(method)) {
    const size = method === "eigenvalues" || method === "singularValues" ? Math.min(r.rows.length, r.rows[0].length)
      : ["quadrature", "minimum"].includes(method) ? 2 : 0;
    if (size ? !Array.isArray(value) || value.length !== size || !value.every(Number.isFinite) :
      typeof value !== "number" || !Number.isFinite(value)) invalid();
    if (method === "root" && (Number(value) < 0 || Number(value) > 1)) invalid();
    if (Array.isArray(value) && ((method === "quadrature" && value[1] < 0) ||
        (method === "singularValues" && value.some(x => x < 0)) ||
        (method === "minimum" && (value[0] < 0 || value[0] > 1)))) invalid();
    return { ...meta, kind: "numeric", precision: "binary64", value: value as number | number[] };
  }
  if (method === "evaluate50" || method === "evaluate") {
    if (typeof value !== "string" || !/^-?\d{1,180}(\.\d{1,180})?(e[+-]?\d{1,3})?$/.test(value)) invalid();
    return { ...meta, kind: "decimal", precision: (r.digits ?? 50) + " digits", value };
  }
  const base = { ...meta, precision: "exact" };
  if (r.outer === "sqrtSquare") {
    if (value !== "abs" && value !== "identity" && value !== "negate") invalid();
    return { ...base, kind: "expression", value: { operator: value, argument: r.rows[0] } };
  }
  if (r.outer) {
    const v = value as { factor: string; multiplier: unknown };
    if (!v || !["sin","cos","exp"].includes(v.factor) || !vector(v.multiplier)) invalid();
    return { ...base, kind: "product", value: { factor: v.factor, argument: r.rows[0],
      multiplier: coefficients(polynomial(v.multiplier)) } };
  }
  if (method === "factor") {
    if (!Array.isArray(value) || value.length < 2 || value.length > 13 ||
        !value.every(vector) || value[0].length !== 1 || value.slice(1).some(row => row.length < 2)) invalid();
    const product = value.map(polynomial).reduce((a,b) => multiplyMathematicalPolynomials(a,b));
    if (coefficients(product).join() !== coefficients(polynomial(r.rows[0])).join()) invalid();
    return { ...base, kind: "factors", value: value as string[][] };
  }
  if (method === "inverse") {
    const n = r.rows.length;
    if (!Array.isArray(value) || value.length !== n || !value.every(row => vector(row) && row.length === n)) invalid();
    const inverse = (value as string[][]).map(row => row.map(exact));
    for (let i=0; i<n; i++) for (let j=0; j<n; j++) {
      const entry = r.rows[i].reduce<MathematicalExactValue>((sum, c, k) =>
        addExact(sum, multiplyExact(exact(c), inverse[k][j])), exact("0"));
      if (display(entry) !== (i === j ? "1" : "0")) invalid();
    }
    return { ...base, kind: "matrix", value: inverse.map(row => row.map(display)) };
  }
  if(method==="rowReduce"||method==="integral01"||method==="linearCases"||(method==="solve"&&!Array.isArray(value))){
    const checked=checkWolframResult(r,value);
    return {...base,...checked};
  }
  if (method === "solve" || method === "rationalRoots") {
    if (!Array.isArray(value) || value.length > 12 || !value.every(x => rational(x, 256)))
      throw Error("Only rational solutions are supported");
    const roots = value.map(x => display(exact(x)));
    if (new Set(roots).size !== roots.length || roots.length >= r.rows[0].length) invalid();
    for (const x of roots) {
      if (r.domain === "positive" && BigInt(exact(x).numerator) <= 0n) invalid();
      const evaluated = r.rows[0].reduceRight<MathematicalExactValue>(
        (acc, c) => addExact(multiplyExact(acc, exact(x)), exact(c)), exact("0"));
      if (display(evaluated) !== "0") invalid();
    }
    return { ...base, kind: "roots", value: roots.sort() };
  }
  if (matrixMethod(method) || method === "limit") {
    if (!rational(value, 256)) invalid();
    if (method === "rank" && (!/^\d+$/.test(value) || Number(value) > Math.min(r.rows.length, r.rows[0].length))) invalid();
    return { ...base, kind: "rational", value: display(exact(value)) };
  }
  if (!vector(value)) invalid();
  return { ...base, kind: "polynomial", value: coefficients(polynomial(value)) };
}
