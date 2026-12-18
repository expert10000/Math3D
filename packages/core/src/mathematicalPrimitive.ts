import {validateMathematicalAst,type MathematicalNode as N} from "./mathematicalAst";
import {makeExactInteger as I,compareExact,divideExact,negateExact,validateExactMathematicalValue,type MathematicalExactValue as Q} from "./mathematicalExactArithmetic";
import {createMathematicalPolynomial as create,mathematicalPolynomialFromAst as convert,mathematicalPolynomialToAst as ast,
  differentiateMathematicalPolynomial as diff,divideMathematicalPolynomials as div,multiplyMathematicalPolynomials as mul,
  addMathematicalPolynomials as add,subtractMathematicalPolynomials as sub,type MathematicalPolynomial as P} from "./mathematicalPolynomial";
import {integrateMathematicalPolynomial as integrate} from "./mathematicalAlgebra";
import {evaluateExactPolynomial as evaluate,normalizeRationalForm} from "./mathematicalRationalForm";
import {differentiateMathematicalExpression} from "./mathematicalDifferentiation";

const zero=I("0"),one=I("1");
const call=(name:"sin"|"cos"|"exp"|"abs"|"ln",arg:N):N=>({kind:"call",name,args:[arg]});
const product=(args:N[]):N=>args.length===0?one:args.length===1?args[0]:{kind:"multiply",args};
const flatten=(n:N):N[]=>n.kind==="multiply"?n.args.flatMap(flatten):[n];
const same=(a:P,b:P)=>!sub(a,b).terms.length;
const unsupported=(reason:string)=>({status:"unsupported" as const,reason});

/** Real primitives on connected components only. A definite interval is a domain
 * guard, never a request for a Cauchy principal value. */
export function checkedRealPrimitive(input:unknown,variableId:string,interval?:readonly [Q,Q]){
  const source=validateMathematicalAst(input);
  const wrap=(root:N)=>validateMathematicalAst({...source,root});
  const polynomial=(n:N)=>{
    const c=convert(wrap(n),variableId,"Q");
    if(!c.polynomial||(c.polynomial.terms[0]?.exponent??0)>16)throw Error("Expected a degree ≤16 polynomial.");
    return c.polynomial;
  };
  try{
    const excluded:Q[]=[];
    const terms:N[]=[];
    const factors=flatten(source.root),outer=factors.find(n=>n.kind==="call");
    let rule:string;
    if(outer?.kind==="call"){
      const g=outer.args[0],d=diff(polynomial(g)),factor=polynomial(product(factors.filter(n=>n!==outer)));
      if(!d.terms.length||!same(d,factor))return unsupported("Expected the exact inner derivative.");
      const candidate:N=outer.name==="cos"?call("sin",g):outer.name==="exp"?call("exp",g):
        outer.name==="sin"?{kind:"negate",operand:call("cos",g)}:zero;
      if(candidate===zero)return unsupported("Unsupported substitution.");
      terms.push(candidate);
      rule="polynomial substitution";
    }else{
      const form=normalizeRationalForm(source,variableId);
      if(!form.pointsComplete||form.points.length>12)return unsupported("The real exclusions must be isolated rational points.");
      excluded.push(...form.points.map(p=>p.x));
      const {numerator:a,denominator:b}=form;
      const {quotient,remainder}=div(a,b);
      const primitive=integrate(quotient).primitive;
      if(!primitive)return unsupported("Primitive budget exceeded.");
      if(primitive.terms.length)terms.push(ast(primitive).root);
      // Differentiate each log|x-r| on its domain and clear the common denominator.
      let reconstructed=mul(diff(primitive),b);
      const db=diff(b);
      for(const r of excluded){
        if(compareExact(evaluate(b,r),zero)!==0)continue;
        const slope=evaluate(db,r);
        if(!compareExact(slope,zero))return unsupported("Repeated poles require a different partial fraction profile.");
        const residue=divideExact(evaluate(remainder,r),slope);
        const linear=create(b.variable,"Q",[{exponent:1,coefficient:one},{exponent:0,coefficient:negateExact(r)}]);
        const part=div(b,linear);
        if(part.remainder.terms.length)return unsupported("Non-exact partial fraction.");
        const log=call("ln",call("abs",ast(linear).root));
        terms.push(!compareExact(residue,one)?log:product([residue,log]));
        reconstructed=add(reconstructed,mul(part.quotient,create(b.variable,"Q",[{exponent:0,coefficient:residue}])));
      }
      if(!same(reconstructed,a))return unsupported("Residual denominator outside simple rational partial fractions.");
      rule=b.terms[0].exponent?"simple rational partial fractions":"polynomial";
    }
    if(interval){
      if(interval.length!==2)throw Error("Two endpoints required.");
      const [a,b]=interval.map(validateExactMathematicalValue).sort(compareExact);
      if(excluded.some(x=>compareExact(a,x)<=0&&compareExact(x,b)<=0))
        return {status:"excluded" as const,excluded,reason:"The closed interval meets an excluded point."};
    }
    const expression=wrap(terms.length>1?{kind:"add",args:terms}:terms[0]??zero);
    const derivative=differentiateMathematicalExpression(expression,variableId);
    if(!derivative.derivative)return unsupported("Could not differentiate the candidate.");
    const intervals=[...excluded,null].map((upper,i)=>({lower:excluded[i-1]??null,upper,constant:"C"+(i+1)}));
    return {status:"verified" as const,source,expression,variableId,rule,excluded,intervals,
      derivative:derivative.derivative,conditions:derivative.conditions};
  }catch(error){return unsupported((error as Error).message);}
}
