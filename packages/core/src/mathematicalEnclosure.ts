import {validateMathematicalAst,type MathematicalNode} from "./mathematicalAst";
import {makeExactInteger as I,addExact,multiplyExact,divideExact,subtractExact,compareExact,negateExact,
  validateExactMathematicalValue,type MathematicalExactValue as Q} from "./mathematicalExactArithmetic";
import {decimalGrid,evaluateArithmeticTree} from "./mathematicalPrecision";
export type ExactBounds={lower:Q;upper:Q};
const zero=I("0"),two=I("2");
function interval(lower:Q,upper:Q):ExactBounds{
  if(compareExact(lower,upper)>0)throw Error("Reversed bounds.");
  return {lower:validateExactMathematicalValue(lower),upper:validateExactMathematicalValue(upper)};
}
const containsZero=({lower,upper}:ExactBounds)=>compareExact(lower,zero)<=0&&compareExact(upper,zero)>=0;
function enclose(root:MathematicalNode,variable:string,x:ExactBounds,places:number){
  const round=(lo:Q,hi:Q)=>interval(decimalGrid(lo,places,"down"),decimalGrid(hi,places,"up"));
  function product(a:ExactBounds,b:ExactBounds){
    const corners=[a.lower,a.upper].flatMap(p=>[b.lower,b.upper].map(q=>multiplyExact(p,q))).sort(compareExact);
    return round(corners[0],corners[3]);
  }
  return evaluateArithmeticTree<ExactBounds>(root,{
    literal:v=>round(v,v),
    symbol:id=>{if(id!==variable)throw Error("Unbound variable.");return round(x.lower,x.upper);},
    neg:v=>interval(negateExact(v.upper),negateExact(v.lower)),
    add:(a,b)=>round(addExact(a.lower,b.lower),addExact(a.upper,b.upper)),
    mul:product,div:(a,b)=>{
      if(containsZero(b))throw Error("Continuity unresolved. Denominator enclosure contains zero.");
      return product(a,round(divideExact(I("1"),b.upper),divideExact(I("1"),b.lower)));
    }
  });
}
export function encloseArithmetic(input:unknown,variable:string,x:ExactBounds,places=24){
  const ast=validateMathematicalAst(input);
  return enclose(ast.root,variable,interval(x.lower,x.upper),places);
}
// An existence certificate, never a uniqueness claim. All divisions must be
// regular over the whole initial bracket, including at the endpoints.
export function certifyArithmeticRoot(input:unknown,variable:string,x:ExactBounds,places=12){
  const unknown=(reason:string)=>({status:"unknown" as const,reason});
  try{
    if(!Number.isInteger(places)||places<1||places>32)return unknown("Use 1–32 places.");
    const {root}=validateMathematicalAst(input);
    let {lower:a,upper:b}=interval(x.lower,x.upper);
    const bound=(l:Q,h:Q)=>enclose(root,variable,interval(l,h),places+6);
    if(!containsZero(bound(a,b)))return unknown("Range excludes zero.");
    const at=(p:Q)=>evaluateArithmeticTree<Q>(root,{literal:v=>v,symbol:id=>{
      if(id!==variable)throw Error("Unbound variable.");return p;
    },add:addExact,mul:multiplyExact,div:divideExact,neg:negateExact});
    let fa=at(a),fb=at(b);
    if(compareExact(fa,zero)*compareExact(fb,zero)>0)return unknown("No sign bracket.");
    const target=I("1"+"0".repeat(places));
    for(let i=0;i<=160;i++){
      if(!compareExact(fa,zero)){b=a;fb=fa;}
      if(!compareExact(fb,zero)){a=b;fa=fb;}
      if(compareExact(multiplyExact(subtractExact(b,a),target),I("1"))<=0){
        const residual=bound(a,b);
        if(!containsZero(residual))return unknown("Residual inclusion failed.");
        return {status:"enclosed" as const,mode:"enclosure" as const,places,iterations:i,
          bracket:interval(a,b),endpointValues:[fa,fb],residual};
      }
      const m=divideExact(addExact(a,b),two),fm=at(m);
      if(compareExact(fa,zero)*compareExact(fm,zero)<=0){b=m;fb=fm;}
      else{a=m;fa=fm;}
    }
    return unknown("Bisection limit.");
  }catch(e){return unknown(String(e));}
}
