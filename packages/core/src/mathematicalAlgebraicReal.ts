import { compareExact, makeExactInteger, negateExact, validateExactMathematicalValue,
  type MathematicalExactValue as Q } from "./mathematicalExactArithmetic";
import { createMathematicalPolynomial as create, differentiateMathematicalPolynomial as derivative,
  divideMathematicalPolynomials as divide, gcdMathematicalPolynomials as gcd,
  normalizeMathematicalPolynomial, type MathematicalPolynomial as P } from "./mathematicalPolynomial";
import { evaluateExactPolynomial as evaluate } from "./mathematicalRationalForm";
import { canonicalJsonStringify } from "./documentIdentity";

const zero=makeExactInteger("0");
const sign=(p:P,x:Q)=>compareExact(evaluate(p,x),zero);
const degree=(p:P)=>p.terms[0]?.exponent ?? -1;

/** Exact open-interval root count. Remove multiplicities before constructing
 * the signed Euclidean remainder sequence. Endpoints must be regular. */
export function sturmIntervalCounter(input:unknown) {
  const p=normalizeMathematicalPolynomial(input);
  if(degree(p)<1 || degree(p)>12)throw RangeError("Sturm profile requires degree 1–12.");
  const squareFree=divide(p,gcd(p,derivative(p))).quotient;
  const chain=[squareFree,derivative(squareFree)];
  while(degree(chain[chain.length-1])>0) {
    const {remainder}=divide(chain[chain.length-2],chain[chain.length-1]);
    if (!remainder.terms.length) throw Error("Unexpected repeated factor.");
    chain.push(create(remainder.variable,"Q",remainder.terms.map(t=>({
      exponent:t.exponent,coefficient:negateExact(t.coefficient)
    }))));
  }
  function variations(x:Q) {
    let last=0, changes=0;
    for(const term of chain) {
      const current=sign(term,x);
      if(!current) continue;
      if(last && last!==current) changes++;
      last=current;
    }
    return changes;
  }
  return (lo:Q,hi:Q)=>{
    if(compareExact(lo,hi)>=0||!sign(p,lo)||!sign(p,hi))throw RangeError("Invalid endpoints for an open root interval.");
    return variations(lo)-variations(hi);
  };
}
function count(p:P,lo:Q,hi:Q) {
  return degree(p)<1?0:sturmIntervalCounter(p)(lo,hi);
}

export type AlgebraicReal = Readonly<{ kind:"algebraic-real"; version:1; polynomial:P; lower:Q; upper:Q }>;
export function createAlgebraicReal(input:unknown, lower:unknown, upper:unknown):AlgebraicReal {
  const polynomial=normalizeMathematicalPolynomial(input);
  const a=validateExactMathematicalValue(lower), b=validateExactMathematicalValue(upper);
  if(degree(polynomial)<1 || degree(polynomial)>12 || compareExact(a,b)>=0 || count(polynomial,a,b)!==1)
    throw RangeError("Expected one distinct real root in an open interval, degree 1–12.");
  return Object.freeze({kind:"algebraic-real",version:1,polynomial,lower:a,upper:b});
}

export function validateAlgebraicReal(raw:unknown) {
  if(!raw||typeof raw!=="object"||Reflect.ownKeys(raw).length!==5) throw TypeError("Invalid algebraic real.");
  const {polynomial,lower,upper}=Object.getOwnPropertyDescriptors(raw as Record<string,unknown>);
  const result=createAlgebraicReal(polynomial?.value,lower?.value,upper?.value);
  if(canonicalJsonStringify(result)!==canonicalJsonStringify(raw)) throw TypeError("Noncanonical algebraic real.");
  return result;
}

/** Polynomial variable names and different isolating intervals are presentation choices. */
export function equalAlgebraicReals(left:unknown,right:unknown) {
  const a=validateAlgebraicReal(left), b=validateAlgebraicReal(right);
  const lo=compareExact(a.lower,b.lower)>0?a.lower:b.lower;
  const hi=compareExact(a.upper,b.upper)<0?a.upper:b.upper;
  if(compareExact(lo,hi)>=0)return false;
  const common=gcd(a.polynomial,create(a.polynomial.variable,"Q",b.polynomial.terms));
  return count(common,lo,hi)===1;
}

export function compareAlgebraicToRational(input:unknown,point:unknown): -1|0|1 {
  const a=validateAlgebraicReal(input), x=validateExactMathematicalValue(point);
  if(compareExact(x,a.lower)<=0)return 1;
  if(compareExact(x,a.upper)>=0)return -1;
  if(!sign(a.polynomial,x))return 0;
  return count(a.polynomial,a.lower,x)===1?-1:1;
}
