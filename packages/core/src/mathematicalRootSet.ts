import {makeExactInteger as I,addExact,divideExact,compareExact,negateExact,type MathematicalExactValue as Q} from "./mathematicalExactArithmetic";
import {normalizeMathematicalPolynomial as normalize,gcdMathematicalPolynomials as gcd,
  divideMathematicalPolynomials as divide,differentiateMathematicalPolynomial as derivative,
  type MathematicalPolynomial as P} from "./mathematicalPolynomial";
import {evaluateExactPolynomial as evaluate} from "./mathematicalRationalForm";
import {createAlgebraicReal,sturmIntervalCounter,validateAlgebraicReal,type AlgebraicReal} from "./mathematicalAlgebraicReal";
import {canonicalJsonStringify as json} from "./documentIdentity";
import {requireBoundedMathData} from "./mathematicalCertificate";

const degree=(p:P)=>p.terms[0]?.exponent??-1;
function quotient(p:P,q:P){
  const result=divide(p,q);
  if(result.remainder.terms.length)throw Error("Non-exact square-free division.");
  return result.quotient;
}
/** Yun decomposition over Q, up to a nonzero constant. */
export function squareFreeFactors(input:unknown) {
  const p=normalize(input);
  if(degree(p)<0||degree(p)>12)throw RangeError("Expected nonzero polynomial of degree ≤12.");
  const factors:{factor:P;multiplicity:number}[]=[];
  if(!degree(p))return factors;
  const monic=gcd(p,p);
  let repeated=gcd(monic,derivative(monic)),remaining=quotient(monic,repeated);
  for(let multiplicity=1;degree(remaining)>0;multiplicity++) {
    const common=gcd(remaining,repeated),factor=quotient(remaining,common);
    if(degree(factor)>0)factors.push({factor,multiplicity});
    remaining=common;
    repeated=quotient(repeated,common);
  }
  return factors;
}

function profile(p:P) {
  const factors=squareFreeFactors(p).map(({factor,multiplicity})=>({factor,multiplicity,count:sturmIntervalCounter(factor)}));
  // Strictly outside Cauchy's bound, using integer quotients even above 2^53.
  let largest=0n;
  for(const term of p.terms.slice(1)) {
    const q=divideExact(term.coefficient,p.terms[0].coefficient);
    const v=q.kind==="integer"?BigInt(q.value):BigInt(q.numerator)/BigInt(q.denominator);
    if(v>largest)largest=v;
    if(-v>largest)largest=-v;
  }
  const upper=I(String(largest+2n)), lower=negateExact(upper);
  const count=degree(p)===0?()=>0:sturmIntervalCounter(p);
  function multiplicity(a:Q,b:Q){
    const hits=factors.filter(f=>f.count(a,b)===1);
    if(hits.length!==1)throw Error("Ambiguous multiplicity.");
    return hits[0].multiplicity;
  }
  return {lower,upper,count,multiplicity,total:count(lower,upper)};
}

export type IsolatedRoot={root:AlgebraicReal;multiplicity:number};
export function isolateRealRoots(input:unknown,maxSplits=96) {
  const p=normalize(input);
  if(!Number.isInteger(maxSplits)||maxSplits<0||maxSplits>128)throw RangeError("Invalid isolation budget.");
  let splits=0;
  try {
    const {lower,upper,total,count,multiplicity}=profile(p);
    const roots:IsolatedRoot[]=[];
    function isolate(a:Q,b:Q,n:number) {
      if(!n)return;
      if(n===1){
        roots.push({root:createAlgebraicReal(p,a,b),multiplicity:multiplicity(a,b)});
        return;
      }
      // A rational root at the midpoint must never be dropped as an endpoint.
      let cut=b;
      do {
        if(++splits>maxSplits)throw RangeError("Isolation budget exhausted.");
        cut=divideExact(addExact(a,cut),I("2"));
      } while(compareExact(evaluate(p,cut),I("0"))===0);
      const left=count(a,cut);
      isolate(a,cut,left);
      isolate(cut,b,n-left);
    }
    isolate(lower,upper,total);
    return {status:"complete" as const,domain:"real" as const,lower,upper,total,roots,splits};
  } catch(error) {
    if(!(error instanceof RangeError)&&!["limit","resource-limit"].includes((error as {code:string}).code))throw error;
    return {status:"unsupported" as const,reason:(error as Error).message};
  }
}

/** Check completeness without trusting the producer's count or its split history. */
export function verifyRealRootSet(input:unknown,roots:unknown):boolean {
  try {
    requireBoundedMathData(roots);
    if(!Array.isArray(roots)||roots.length>12)return false;
    const p=normalize(input),{total,multiplicity}=profile(p);
    let previous:Q|undefined;
    return roots.length===total&&roots.every(entry=>{
      const r=validateAlgebraicReal(entry.root);
      if(json(r.polynomial)!==json(p)||previous&&compareExact(previous,r.lower)>0)return false;
      previous=r.upper;
      return entry.multiplicity===multiplicity(r.lower,r.upper);
    });
  }catch{return false;}
}
