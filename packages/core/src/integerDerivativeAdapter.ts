import { validRequest, type Request } from "./mathExecution";
import { makeExactInteger, type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { createMathematicalPolynomial, mathematicalPolynomialToAst,
  differentiateMathematicalPolynomial } from "./mathematicalPolynomial";
import { evaluateExactPolynomial } from "./mathematicalRationalForm";

export function integerDerivativeSubset(values:unknown,degree:8|12):values is number[] {
  return Array.isArray(values) && values.length>0 && values.length<=degree+1 &&
    Object.keys(values).length===values.length && Array.from(values).every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=1000000);
}

function safeNumber(q:MathematicalExactValue) {
  const value=q.kind==="integer"?q.value:q.denominator==="1"?q.numerator:null;
  if(value===null || !Number.isSafeInteger(Number(value))) throw RangeError("Lossy integer conversion.");
  return Number(value);
}

/** Portable rows trim high zero terms. The workflow retains its original output width. */
export function integerDerivativeAdapter(input:unknown) {
  if(!integerDerivativeSubset(input,12)) throw TypeError("Expected 1–13 bounded integer coefficients.");
  const values=Array.from(input);
  const polynomial=createMathematicalPolynomial({id:"x",name:"x"},"Q",values.map((v,exponent)=>
    ({coefficient:makeExactInteger(String(v)),exponent})));
  const row=values.slice(0,(polynomial.terms[0]?.exponent??0)+1).map(String);
  const request:Request={method:"differentiate",domain:"real",rows:[row]};
  if(!validRequest("native",request)) throw TypeError("Invalid portable derivative.");
  const derivative=differentiateMathematicalPolynomial(polynomial);
  const coefficients=Array<number>(Math.max(1,values.length-1)).fill(0);
  for(const term of derivative.terms) coefficients[term.exponent]=safeNumber(term.coefficient);
  return {request,polynomial,derivative,sourceAst:mathematicalPolynomialToAst(polynomial),
    derivativeAst:mathematicalPolynomialToAst(derivative),result:{coefficients}};
}

export type IntegerSlopeResult={value:number;derivative:number};
export function integerSlopeAdapter(input:unknown,at:unknown):IntegerSlopeResult {
  if(!integerDerivativeSubset(input,8)||!Number.isSafeInteger(at))
    throw TypeError("Expected degree ≤8 at a safe integer.");
  const {polynomial,derivative}=integerDerivativeAdapter(input), x=makeExactInteger(String(at));
  return {value:safeNumber(evaluateExactPolynomial(polynomial,x)),derivative:safeNumber(evaluateExactPolynomial(derivative,x))};
}
