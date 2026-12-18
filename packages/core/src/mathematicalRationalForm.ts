import { canonicalJsonStringify } from "./documentIdentity";
import { validateMathematicalAst, type MathematicalNode } from "./mathematicalAst";
import { addExact, compareExact, divideExact, makeExactInteger as I, multiplyExact, powerExact,
  validateExactMathematicalValue, type MathematicalExactValue as Q } from "./mathematicalExactArithmetic";
import { createMathematicalPolynomial, divideMathematicalPolynomials, gcdMathematicalPolynomials,
  mathematicalPolynomialFromAst, mathematicalPolynomialToAst, type MathematicalPolynomial as P } from "./mathematicalPolynomial";
import { solveMathematicalPolynomial } from "./mathematicalAlgebra";

const zero = I("0");
export function evaluateExactPolynomial(poly:P, point:Q):Q {
  const x = validateExactMathematicalValue(point);
  return poly.terms.reduce<Q>((sum,t) => addExact(sum, t.exponent === 0 ? t.coefficient :
    multiplyExact(t.coefficient,powerExact(x,I(String(t.exponent))))), zero);
}

/** One quotient of univariate polynomials over Q. A nested variable denominator is
 * refused by the polynomial converter, so it cannot disappear from the domain. */
export function normalizeRationalForm(input:unknown, variableId:string) {
  const source = validateMathematicalAst(input);
  const polynomial = (root:MathematicalNode) => {
    const result = mathematicalPolynomialFromAst({...source, root},variableId,"Q");
    if (!result.polynomial) throw TypeError(result.message);
    if ((result.polynomial.terms[0]?.exponent ?? 0) > 32) throw RangeError("Rational form degree exceeds 32.");
    return result.polynomial;
  };
  const n = polynomial(source.root.kind==="divide" ? source.root.numerator : source.root);
  const exclusion = polynomial(source.root.kind==="divide" ? source.root.denominator : I("1"));
  if (!exclusion.terms.length) throw RangeError("Identically zero denominator.");
  const gcd = gcdMathematicalPolynomials(n,exclusion);
  const scale = exclusion.terms[0].coefficient;
  const reduce = (p:P) => {
    const {quotient,remainder} = divideMathematicalPolynomials(p,gcd);
    if (remainder.terms.length) throw Error("Inexact cancellation.");
    return createMathematicalPolynomial(p.variable,"Q",quotient.terms.map(t=>({
      exponent:t.exponent,coefficient:divideExact(t.coefficient,scale)
    })));
  };
  const numerator = reduce(n), denominator = reduce(exclusion);
  const top = mathematicalPolynomialToAst(numerator).root;
  const expression = validateMathematicalAst({...source,root:denominator.terms[0].exponent===0 ? top :
    {kind:"divide",numerator:top,denominator:mathematicalPolynomialToAst(denominator).root}});
  const solution = solveMathematicalPolynomial(exclusion,{domain:"real"});
  const points = solution.roots.flatMap(({exactRational:x}) => {
    if (!x) return [];
    const d = evaluateExactPolynomial(denominator,x);
    return [{x, limit:compareExact(d,zero)===0 ? null : divideExact(evaluateExactPolynomial(numerator,x),d)}];
  }).sort((a,b)=>compareExact(a.x,b.x));
  return {version:1 as const, source, variableId, numerator, denominator, expression, exclusion,
    trace:[{rule:"cancel-monic-gcd" as const,gcd},{rule:"normalize-leading-coefficient" as const,scale}] as const,
    points, pointsComplete:(solution.status==="complete" || solution.status==="none") && points.length===solution.roots.length};
}
export type RationalForm = ReturnType<typeof normalizeRationalForm>;

export function evaluateRationalForm(form:RationalForm,x:Q) {
  if (compareExact(evaluateExactPolynomial(form.exclusion,x),zero)===0) return null;
  return divideExact(evaluateExactPolynomial(form.numerator,x),evaluateExactPolynomial(form.denominator,x));
}

export function reopenRationalForm(raw:string) {
  if (typeof raw!=="string" || raw.length>262144) throw RangeError("Rational study size limit.");
  const data = JSON.parse(raw);
  if (data?.version!==1) throw TypeError("Unknown rational study version.");
  const form = normalizeRationalForm(data.source,data.variableId);
  if (canonicalJsonStringify(data)!==canonicalJsonStringify(form)) throw TypeError("Rational study mismatch.");
  return form;
}
