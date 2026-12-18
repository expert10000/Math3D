import { canonicalJsonStringify as json } from "./documentIdentity";
import { validateMathematicalAst, type MathematicalAst } from "./mathematicalAst";
import { makeExactInteger as I, type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { createMathematicalPolynomial as create, mathematicalPolynomialFromAst as convert,
  normalizeMathematicalPolynomial as normalize, multiplyMathematicalPolynomials as mul,
  gcdMathematicalPolynomials as gcd, type MathematicalPolynomial } from "./mathematicalPolynomial";
import { validateAlgebraicReal, type AlgebraicReal } from "./mathematicalAlgebraicReal";
import type { RationalForm } from "./mathematicalRationalForm";

/** Check before reading fields or serializing untrusted trees, including non-JSON callers. */
export function requireBoundedMathData(value:unknown) {
  let remaining=8192, characters=131072;
  function visit(v:unknown,depth:number) {
    if (--remaining<0 || depth>72) throw RangeError("Math tree budget exceeded.");
    if (v===null || typeof v==="boolean" || Number.isFinite(v)) return;
    if (typeof v==="string") {
      if ((characters-=v.length)<0) throw RangeError("Math string budget exceeded.");
      return;
    }
    if (typeof v!=="object") throw TypeError("Plain JSON expected.");
    const array=Array.isArray(v);
    if (Object.getPrototypeOf(v)!==(array?Array.prototype:Object.prototype)) throw TypeError("Plain data expected.");
    const keys=Reflect.ownKeys(v);
    if (keys.length>2049) throw RangeError("Math container limit.");
    if (array && keys.length!==v.length+1) throw TypeError("Sparse array.");
    for(const k of keys) {
      if (array && k==="length") continue;
      if (typeof k!=="string" || k.length>128 || (array && !/^(0|[1-9]\d*)$/.test(k))) throw TypeError("Bad key.");
      const d=Object.getOwnPropertyDescriptor(v,k);
      if (!d?.enumerable || !("value" in d)) throw TypeError("Plain fields expected.");
      visit(d.value,depth+1);
    }
  }
  visit(value,0);
  if(new TextEncoder().encode(JSON.stringify(value)).length>131072) throw RangeError("Math byte limit.");
}

type Claim = {kind:"quotient"; source:MathematicalAst; variableId:string} |
  {kind:"isolation"; polynomial:MathematicalPolynomial; lower:MathematicalExactValue; upper:MathematicalExactValue};
type Proof = ({kind:"quotient"} & Pick<RationalForm,"version"|"numerator"|"denominator"|"exclusion"|"trace">) |
  {kind:"isolation";version:1;root:AlgebraicReal};

export function quotientCertificate({version,numerator,denominator,exclusion,trace}:RationalForm):Proof {
  return {version,kind:"quotient",numerator,denominator,exclusion,trace};
}

const same=(a:unknown,b:unknown)=>json(a)===json(b);
/** The caller supplies the original claim separately. No rewrite, simplifier or
 * rational normalizer runs here. Graphics and approximate samples are outside the claim. */
export function checkMathematicalCertificate(claim:Claim, raw:unknown):"verified"|"rejected"|"inconclusive" {
  try {
    requireBoundedMathData(raw);
    const p=raw as Proof;
    if (!p || typeof p!=="object") return "rejected";
    if(p.version!==1 || !["isolation","quotient"].includes(p.kind)) return "inconclusive";
    if(claim.kind!==p.kind) return "rejected";
    if (claim.kind==="isolation" && p.kind==="isolation") {
      const root=validateAlgebraicReal(p.root);
      return Object.keys(p).length===3 && same(root.polynomial,claim.polynomial)
        && same(root.lower,claim.lower) && same(root.upper,claim.upper) ? "verified":"rejected";
    }
    if (claim.kind!=="quotient" || p.kind!=="quotient") return "rejected";
    if (!Array.isArray(p.trace) || p.trace.length!==2 || Object.keys(p).length!==6) return "rejected";
    const source=validateMathematicalAst(claim.source), r=source.root;
    const poly=(root:typeof r)=>convert({...source,root},claim.variableId,"Q").polynomial;
    const a=poly(r.kind==="divide"?r.numerator:r), b=poly(r.kind==="divide"?r.denominator:I("1"));
    if (!a || !b || (a.terms[0]?.exponent??0)>32 || (b.terms[0]?.exponent??0)>32) return "inconclusive";
    if (!b.terms.length || !same(p.exclusion,b)) return "rejected";
    const n=normalize(p.numerator), d=normalize(p.denominator), g=normalize(p.trace[0].gcd);
    const scale=b.terms[0].coefficient;
    if(!same(n,p.numerator)||!same(d,p.denominator)||!same(p.trace,[
      {rule:"cancel-monic-gcd",gcd:g},{rule:"normalize-leading-coefficient",scale}])) return "rejected";
    if(!same(d.terms[0]?.coefficient,I("1")) || !same(g.terms[0]?.coefficient,I("1")) ||
       gcd(n,d).terms[0]?.exponent!==0) return "rejected";
    const factor=mul(g,create(b.variable,"Q",[{exponent:0,coefficient:scale}]));
    return same(mul(n,factor),a)&&same(mul(d,factor),b)?"verified":"rejected";
  } catch(error) {
    return error instanceof RangeError || (error as {code?:string})?.code==="limit" ? "inconclusive":"rejected";
  }
}
