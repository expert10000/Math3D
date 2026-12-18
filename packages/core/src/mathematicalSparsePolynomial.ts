import {validateMathematicalAst,type MathematicalNode} from "./mathematicalAst";
import {makeExactInteger as I,addExact,multiplyExact,divideExact,compareExact,
  type MathematicalExactValue as Q} from "./mathematicalExactArithmetic";

export type MonomialOrder="lex"|"graded-lex";
export const SPARSE_POLYNOMIAL_LIMITS=Object.freeze({degree:64,terms:512,products:20000,digits:256});
type Term={powers:number[];coefficient:Q};
type Sparse=Map<string,Term>;
const zero=I("0"),one=I("1");
const degree=(powers:number[])=>powers.reduce((a,b)=>a+b,0);

/** Variable position is significant. Both orders put the leading monomial first.
 * No truncated polynomial is returned as an exact result on resource exhaustion. */
export function expandSparsePolynomial(input:unknown,variables:readonly string[],order:MonomialOrder="lex",
  budget:Partial<Record<keyof typeof SPARSE_POLYNOMIAL_LIMITS,number>>={}) {
  const ast=validateMathematicalAst(input);
  if(!Array.isArray(variables)||variables.length<1||variables.length>8||new Set(variables).size!==variables.length||
      variables.some(id=>!ast.symbols.some(s=>s.id===id))||!["lex","graded-lex"].includes(order))
    throw TypeError("Invalid variable or monomial order.");
  const limits={...SPARSE_POLYNOMIAL_LIMITS,...budget};
  for(const key of Object.keys(SPARSE_POLYNOMIAL_LIMITS) as (keyof typeof SPARSE_POLYNOMIAL_LIMITS)[])
    if(!Number.isSafeInteger(limits[key])||limits[key]<1||limits[key]>SPARSE_POLYNOMIAL_LIMITS[key])
      throw RangeError("Invalid sparse polynomial budget.");
  let products=0;
  const fail=(reason:string):never=>{throw RangeError(reason);};
  function insert(out:Sparse,powers:number[],value:Q) {
    if(degree(powers)>limits.degree)fail("Total degree limit");
    const key=powers.join(","),old=out.get(key);
    const sum=old?addExact(old.coefficient,value):value;
    if(compareExact(sum,zero)===0){out.delete(key);return;}
    const coefficient=sum.kind==="rational"&&sum.denominator==="1"?I(sum.numerator):sum;
    const digits=coefficient.kind==="integer"?[coefficient.value]:[coefficient.numerator,coefficient.denominator];
    if(digits.some(v=>v.replace("-","").length>limits.digits))fail("Coefficient growth limit");
    out.set(key,{powers,coefficient});
    if(out.size>limits.terms)fail("Term limit");
  }
  function monomial(q:Q,index=-1) {
    const out:Sparse=new Map();
    insert(out,variables.map((_,i)=>Number(i===index)),q);
    return out;
  }
  function multiply(a:Sparse,b:Sparse) {
    const out:Sparse=new Map();
    for(const x of a.values())for(const y of b.values()) {
      if(++products>limits.products)fail("Product limit");
      insert(out,x.powers.map((n,i)=>n+y.powers[i]),multiplyExact(x.coefficient,y.coefficient));
    }
    return out;
  }
  function expand(n:MathematicalNode):Sparse {
    switch(n.kind) {
      case "integer":case "rational":return monomial(n);
      case "symbol":{
        const i=variables.indexOf(n.id);
        return i<0?fail("Symbol outside variable order"):monomial(one,i);
      }
      case "add":{
        const out:Sparse=new Map();
        for(const child of n.args)for(const t of expand(child).values())insert(out,t.powers,t.coefficient);
        return out;
      }
      case "negate":return multiply(monomial(I("-1")),expand(n.operand));
      case "multiply":return n.args.reduce((p,x)=>multiply(p,expand(x)),monomial(one));
      case "divide":{
        const [d,...rest]=expand(n.denominator).values();
        if(!d||rest.length||degree(d.powers))return fail("Expected nonzero rational divisor");
        return multiply(expand(n.numerator),monomial(divideExact(one,d.coefficient)));
      }
      case "power":{
        let base=expand(n.base);
        let k=n.exponent.kind==="integer"?Number(n.exponent.value):NaN;
        if(!Number.isSafeInteger(k)||k<0||k>4096)return fail("Power outside profile");
        if(k===0&&(base.size!==1||degree([...base.values()][0].powers)))return fail("Zero power requires a nonzero constant");
        let product=monomial(one);
        while(k){if(k%2)product=multiply(product,base);k=Math.floor(k/2);if(k)base=multiply(base,base);}
        return product;
      }
      default:return fail("Outside Q polynomial profile");
    }
  }
  try {
    const terms=[...expand(ast.root).values()].sort((a,b)=>{
      const diff=degree(b.powers)-degree(a.powers);
      if(order==="graded-lex"&&diff)return diff;
      for(let i=0;i<variables.length;i++)if(a.powers[i]!==b.powers[i])return b.powers[i]-a.powers[i];
      return 0;
    });
    return {status:"complete" as const,version:1,domain:"Q",variables:[...variables],order,terms,products};
  } catch(error) {
    if(!(error instanceof RangeError)&&(error as {code?:string}).code!=="resource-limit")throw error;
    return {status:"unsupported" as const,reason:(error as Error).message,products};
  }
}
