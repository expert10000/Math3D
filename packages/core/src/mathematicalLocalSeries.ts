import {validateMathematicalAst} from "./mathematicalAst";
import {makeExactInteger as I,subtractExact,multiplyExact,divideExact,compareExact,
  validateExactMathematicalValue,type MathematicalExactValue as Q} from "./mathematicalExactArithmetic";
import {differentiateMathematicalPolynomial as derivative,type MathematicalPolynomial as P} from "./mathematicalPolynomial";
import {evaluateExactPolynomial as evaluate,normalizeRationalForm} from "./mathematicalRationalForm";

const zero=I("0"),one=I("1");
const nonzero=(q:Q)=>compareExact(q,zero)!==0;
function shifted(p:P,point:Q) {
  const values:Q[]=[];
  let factorial=one;
  for(let n=0;p.terms.length;n++) {
    values.push(divideExact(evaluate(p,point),factorial));
    p=derivative(p);
    factorial=I(String(BigInt(factorial.value)*BigInt(n+1)));
  }
  return values;
}

/** Real germ in h=x−a. Orders are absolute powers of h, including a possible
 * principal part. Big-O is local and makes no global convergence claim. */
export function localMathematicalSeries(input:unknown,variableId:string,at:unknown,through=4) {
  const source=validateMathematicalAst(input),point=validateExactMathematicalValue(at);
  if(!Number.isInteger(through)||through<0||through>12)throw RangeError("Expansion degree must be 0–12.");
  const root=source.root, top=root.kind==="divide"?root.numerator:root;
  const denominator=root.kind==="divide"?root.denominator:one;
  const coefficients:Q[]=[];
  let start=0,excluded=false,remainderOrder:number|null=through+1;
  try {
    if(top.kind==="call"&&(top.name==="cos"||top.name==="sin")&&top.args[0].kind==="symbol"&&
      top.args[0].id===variableId&&!nonzero(point)&&
      (root.kind!=="divide"||denominator.kind==="symbol"&&denominator.id===variableId)) {
      excluded=root.kind==="divide";
      const parity=top.name==="sin"?1:0,shift=Number(excluded);
      start=parity-shift;
      let c:Q=one;
      for(let n=parity;n<=through+shift;n+=2){
        if(n>parity)coefficients.push(zero);
        coefficients.push(c);
        c=divideExact(c,I(String(-(n+1)*(n+2))));
      }
      remainderOrder=through+1+Number((through+1+shift)%2!==parity);
    } else {
      const form=normalizeRationalForm(source,variableId);
      excluded=!nonzero(evaluate(form.exclusion,point));
      const a=shifted(form.numerator,point),b=shifted(form.denominator,point);
      const i=a.findIndex(nonzero),j=b.findIndex(nonzero);
      if(i<0)remainderOrder=null;
      else {
        start=i-j;
        for(let k=0;k<=through-start;k++) {
          let c=a[i+k]??zero;
          for(let t=1;t<=k&&t+j<b.length;t++)c=subtractExact(c,multiplyExact(b[t+j],coefficients[k-t]));
          coefficients.push(divideExact(c,b[j]));
        }
        if(b.length===j+1&&a.length-1-j<=through)remainderOrder=null;
      }
    }
    const terms=coefficients.flatMap((coefficient,i)=>nonzero(coefficient)?[{power:start+i,coefficient}]:[]);
    const finite=start===0&&terms[0]?.power===0?terms[0].coefficient:zero;
    const side=(direction:1|-1)=>start>=0?{kind:"finite" as const,value:finite}:
      {kind:"infinity" as const,sign:compareExact(coefficients[0],zero)*(start%2?direction:1)};
    return {status:"complete" as const,source,variableId,point,through,terms,remainderOrder,
      validity:{domain:"real" as const,local:true,excluded,nonzeroDenominator:denominator},
      left:side(-1),right:side(1),twoSided:start>=0||start%2===0};
  }catch(error){return {status:"unsupported" as const,reason:(error as Error).message};}
}
