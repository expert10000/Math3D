import {makeExactInteger as I,compareExact,divideExact,multiplyExact,negateExact,
  validateExactMathematicalValue,type MathematicalExactValue as Q} from "./mathematicalExactArithmetic";
import {validateMathematicalAst} from "./mathematicalAst";
import {expandSparsePolynomial} from "./mathematicalSparsePolynomial";
import {createMathematicalPolynomial as create,mathematicalPolynomialFromAst as convert,
  addMathematicalPolynomials as add,multiplyMathematicalPolynomials as mul,gcdMathematicalPolynomials as gcd,
  type MathematicalPolynomial as P} from "./mathematicalPolynomial";
import {sturmIntervalCounter,type AlgebraicReal} from "./mathematicalAlgebraicReal";
import {isolateRealRoots,verifyRealRootSet} from "./mathematicalRootSet";

const zero=I("0");
export const scalarRankCases=[
  {condition:"a ≠ 0",rank:1,augmentedRank:1,status:"unique",solution:"x = b/a"},
  {condition:"a = 0 and b = 0",rank:0,augmentedRank:0,status:"free",solution:"x ∈ R"},
  {condition:"a = 0 and b ≠ 0",rank:0,augmentedRank:1,status:"inconsistent",solution:"∅"}
] as const;
export function solveScalarRankCase(left:Q,right:Q){
  const a=validateExactMathematicalValue(left),b=validateExactMathematicalValue(right);
  if(!compareExact(a,zero))return compareExact(b,zero)?scalarRankCases[2]:scalarRankCases[1];
  const x=divideExact(b,a);
  if(compareExact(multiplyExact(a,x),b)!==0)throw Error("Nonzero residual");
  return {...scalarRankCases[0],x};
}

function vanishes(p:P,r:AlgebraicReal) {
  if(!p.terms.length)return true;
  const common=gcd(p,r.polynomial);
  return common.terms[0].exponent>0&&sturmIntervalCounter(common)(r.lower,r.upper)===1;
}
type Fibre={x:AlgebraicReal;multiplicity:number;status:"free"|"inconsistent"|"excluded"|"unique";
  y?:{numerator:P;denominator:P};reason?:string};

/** Original residuals are p(x) and A(x)y+B(x). A free fibre is never lost
 * by dividing by a zero leading coefficient. A guard means g(x) != 0. */
export function solveTriangularSystem(first:unknown,second:unknown,guards:readonly unknown[]=[]){
  if(!Array.isArray(guards)||guards.length>8)throw Error("At most eight nonzero constraints.");
  const univariate=(raw:unknown)=>{
    const p=convert(raw,"x","Q");
    if(!p.polynomial||p.polynomial.terms[0]?.exponent>12)throw Error("Expected polynomial in x of degree ≤12.");
    return p.polynomial;
  };
  const p=univariate(first),constraints=guards.map(univariate);
  const expanded=expandSparsePolynomial(validateMathematicalAst(second),["x","y"],"lex",{degree:12,terms:32});
  if(expanded.status!=="complete"||expanded.terms.some(t=>t.powers[1]>1))
    throw Error("Second residual must be affine in y.");
  const coeff=(i:number)=>create(p.variable,"Q",expanded.terms.filter(t=>t.powers[1]===i)
    .map(t=>({exponent:t.powers[0],coefficient:t.coefficient})));
  const a=coeff(1),b=coeff(0);
  const result=isolateRealRoots(p);
  if(result.status!=="complete"||!verifyRealRootSet(p,result.roots))throw Error("Root set unresolved.");
  const fibres=result.roots.map(({root:x,multiplicity}):Fibre=>{
    const base={x,multiplicity};
    const excluded=constraints.findIndex(g=>vanishes(g,x));
    if(excluded>=0)return {...base,status:"excluded",reason:"Nonzero condition "+(excluded+1)+" failed"};
    if(vanishes(a,x))return {...base,status:vanishes(b,x)?"free":"inconsistent"};
    const numerator=create(p.variable,"Q",b.terms.map(t=>({...t,coefficient:negateExact(t.coefficient)})));
    // Substitute the proposed y into the original sparse residual after clearing A(x).
    let residual=create(p.variable,"Q",[]);
    for(const {powers,coefficient} of expanded.terms){
      const term=create(p.variable,"Q",[{exponent:powers[0],coefficient}]);
      residual=add(residual,mul(term,powers[1]?numerator:a));
    }
    if(!vanishes(residual,x))throw Error("Original second residual failed.");
    return {...base,status:"unique",y:{numerator,denominator:a}};
  });
  return {version:1 as const,fibres,constraints,verified:true};
}
