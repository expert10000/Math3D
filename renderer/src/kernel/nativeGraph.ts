import {compileMathematicalNumericExpression,integrateEmbedded,parseGraph2DExpression,evaluateGraph2DExpression,
  type Graph2DDomain} from "@math3d/core";
import {expression,scalar} from "./nativeExplorer";

export function graphStudy(source:string,domain:Graph2DDomain,from:string,to:string){
  const lower=scalar(from),upper=scalar(to);
  if(lower<domain.min||upper>domain.max||!(lower<upper)||!Number.isFinite(upper-lower))
    throw Error("Choose an increasing interval inside the saved domain.");
  const graph=parseGraph2DExpression(source,["x"]);
  if(!graph.ok)throw Error("Native inspection supports explicit functions of x alone.");
  const ast=expression(source,["x"]),plan=compileMathematicalNumericExpression(ast);
  const samples=Array.from({length:257},(_,i)=>{
    const x=i===256?upper:lower+(upper-lower)*(i/256);
    if((x===domain.min&&!domain.includeMin)||(x===domain.max&&!domain.includeMax))return null;
    const g=evaluateGraph2DExpression(graph.ast,{x}),y=plan.evaluate({x}).value;
    if(!g.ok||typeof y!=="number"||!Number.isFinite(y))return null;
    if(Math.abs(y-g.value)>1e-10*Math.max(1,Math.abs(y),Math.abs(g.value)))throw Error("Graph and Native interpretations differ.");
    return {x,y};
  });
  const result=integrateEmbedded({expression:ast,variable:"x",lower,upper});
  const valid=samples.filter(p=>p!==null);
  const min=Math.min(0,...valid.map(p=>p.y)),max=Math.max(0,...valid.map(p=>p.y));
  const span=max-min||1;
  if(!Number.isFinite(span))throw Error("Display range exceeds binary64.");
  const sy=(v:number)=>148-134*((v-min)/span);
  const baseline=sy(0);
  const canShade=result.status==="converged"&&samples.slice(1,-1).every(Boolean)&&result.frequency*(upper-lower)<=64*Math.PI;
  const lines=canShade?valid.map(p=>[12+316*((p.x-lower)/(upper-lower)),sy(p.y)]):[];
  return {result,lines,baseline,lower,upper,canShade};
}

import {mathematicalPolynomialFromAst,isolateRealRoots,verifyRealRootSet,sturmIntervalCounter,
  exactMathematicalDecimal,compareAlgebraicToRational,compareExact,makeExactInteger,evaluateExactPolynomial,
  divideExact,addExact,type MathematicalExactValue as Q} from "@math3d/core";
import {exactText} from "./rationalStudy";

const approx=(x:Q)=>x.kind==="integer"?Number(x.value):Number(x.numerator)/Number(x.denominator);
export function graphRoots(source:string,domain:Graph2DDomain,from:string,to:string){
  const lo=scalar(from),hi=scalar(to);
  if(lo<domain.min||hi>domain.max||!(hi>lo)||!Number.isFinite(hi-lo))throw Error("Choose an increasing interval inside the saved domain.");
  const a=exactMathematicalDecimal(from),b=exactMathematicalDecimal(to);
  // Distinct decimal bounds can round to the same Graph double. Only an
  // exact match inherits the corresponding open endpoint.
  const atMin=lo===domain.min?compareExact(a,exactMathematicalDecimal(String(domain.min))):1;
  const atMax=hi===domain.max?compareExact(b,exactMathematicalDecimal(String(domain.max))):-1;
  if(atMin<0||atMax>0)throw Error("Exact endpoints extend beyond the saved domain.");
  if(!parseGraph2DExpression(source,["x"]).ok)throw Error("Use a Graph polynomial in x alone.");
  const p=mathematicalPolynomialFromAst(expression(source,["x"]),"x","Q");
  if(p.status!=="value"||!p.polynomial.terms.length)throw Error("Use a nonzero polynomial in x over ℚ.");
  const polynomial=p.polynomial;
  const set=isolateRealRoots(polynomial);
  if(set.status!=="complete"||!verifyRealRootSet(polynomial,set.roots))throw Error("Root set could not be certified.");
  const count=set.roots.length?sturmIntervalCounter(polynomial):null;
  const zero=makeExactInteger("0"),two=makeExactInteger("2");
  const roots=set.roots.flatMap(({root,multiplicity})=>{
    const left=compareAlgebraicToRational(root,a),right=compareAlgebraicToRational(root,b);
    if(left<0||right>0||(!left&&atMin===0&&!domain.includeMin)||(!right&&atMax===0&&!domain.includeMax))return [];
    let {lower,upper}=root;
    for(let i=0;i<32;i++){
      const m=divideExact(addExact(lower,upper),two);
      if(!compareExact(evaluateExactPolynomial(polynomial,m),zero)){lower=upper=m;break;}
      if(count!(lower,m))upper=m;else lower=m;
    }
    const exact=compareExact(lower,upper)===0;
    if(!exact&&count!(lower,upper)!==1)throw Error("Isolator lost uniqueness.");
    const fraction=(approx(lower)/2+approx(upper)/2-lo)/(hi-lo);
    return [{lower:exactText(lower),upper:exactText(upper),exact,multiplicity,
      marker:Number.isFinite(fraction)?Math.min(1,Math.max(0,fraction)):null}];
  });
  return {method:"Sturm · exact rational endpoints",total:set.total,roots};
}
