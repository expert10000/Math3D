import { validateMathematicalAst, type MathematicalAst, type MathematicalNode, type MathematicalSymbol } from "./mathematicalAst";
import { addExact, subtractExact, multiplyExact, divideExact, negateExact, makeExactInteger, validateExactMathematicalValue,
  MathematicalArithmeticError, type MathematicalExactValue } from "./mathematicalExactArithmetic";

/** Sparse formal univariate polynomials, with no floating point or backend dependency. */
export type MathematicalPolynomialDomain = "Z" | "Q";
export type MathematicalPolynomialTerm = Readonly<{exponent:number; coefficient:MathematicalExactValue}>;
export type MathematicalPolynomial = Readonly<{schemaVersion:1; variable:MathematicalSymbol;
  domain:MathematicalPolynomialDomain; terms:readonly MathematicalPolynomialTerm[]}>;
export const MATHEMATICAL_POLYNOMIAL_LIMITS=Object.freeze({maxDegree:127,maxTerms:128,maxWork:100000,maxPower:4096});
export const DEFAULT_MATHEMATICAL_POLYNOMIAL_WORK=25000;
export type MathematicalPolynomialOptions=Readonly<{maxWork?:number}>;
export type MathematicalPolynomialErrorCode="invalid"|"unsupported"|"mismatch"|"undefined"|"limit";
export class MathematicalPolynomialError extends Error {
  readonly code:MathematicalPolynomialErrorCode;
  constructor(code:MathematicalPolynomialErrorCode,message:string){super(message);this.name="MathematicalPolynomialError";this.code=code;}
}
const fail=(code:MathematicalPolynomialErrorCode,message:string):never=>{throw new MathematicalPolynomialError(code,message);};
const I=makeExactInteger,zero=I("0"),one=I("1");
const isZero=(v:MathematicalExactValue)=>v.kind==="integer"?v.value==="0":v.numerator==="0";
type Terms=Map<number,MathematicalExactValue>;
function domainOf(d:unknown):MathematicalPolynomialDomain{
  return d==="Z"||d==="Q"?d:fail("invalid","Expected coefficient domain Z or Q.");
}
function record(input:unknown,keys:readonly string[]):Record<string,unknown>{
  if(input===null||typeof input!=="object"||Array.isArray(input)||
    (Object.getPrototypeOf(input)!==Object.prototype&&Object.getPrototypeOf(input)!==null)||
    Reflect.ownKeys(input).length!==keys.length)return fail("invalid","Invalid polynomial record.");
  const result:Record<string,unknown>=Object.create(null);
  for(const key of keys){
    const d=Object.getOwnPropertyDescriptor(input,key);
    if(!d||!d.enumerable||!("value" in d))return fail("invalid","Expected polynomial data field: "+key);
    result[key]=d.value;
  }
  return result;
}
function variableOf(input:unknown):MathematicalSymbol{
  try{return validateMathematicalAst({schemaVersion:1,symbols:[input],root:zero}).symbols[0];}
  catch{return fail("invalid","Invalid polynomial variable declaration.");}
}
function coefficient(v:MathematicalExactValue,d:MathematicalPolynomialDomain):MathematicalExactValue{
  const c=v.kind==="rational"&&v.denominator==="1"?I(v.numerator):v;
  if(d==="Z"&&c.kind!=="integer")return fail("unsupported","Nonintegral coefficient is outside Z.");
  return c;
}
function exact<T>(f:()=>T):T{
  try{return f();}catch(e){
    if(e instanceof MathematicalArithmeticError){
      if(e.code==="resource-limit")return fail("limit",e.message);
      if(e.code==="division-by-zero"||e.code==="indeterminate-power")return fail("undefined",e.message);
      return fail("invalid",e.message);
    }
    throw e;
  }
}
function budget(options:MathematicalPolynomialOptions={}){
  const max=options.maxWork??DEFAULT_MATHEMATICAL_POLYNOMIAL_WORK;
  if(!Number.isSafeInteger(max)||max<1||max>MATHEMATICAL_POLYNOMIAL_LIMITS.maxWork)return fail("invalid","Invalid polynomial work budget.");
  let work=0;
  return {tick(n=1){if(work+n>max)fail("limit","Polynomial work budget exhausted.");work+=n;},get work(){return work;}};
}
type Budget=ReturnType<typeof budget>;
function degree(e:unknown):number{
  if(typeof e!=="number"||!Number.isSafeInteger(e)||e<0)return fail("invalid","Expected nonnegative integer exponent.");
  if(e>MATHEMATICAL_POLYNOMIAL_LIMITS.maxDegree)return fail("limit","Polynomial degree limit exceeded.");
  return e===0?0:e;
}
function set(t:Terms,e:number,c:MathematicalExactValue,d:MathematicalPolynomialDomain){
  const v=coefficient(c,d);
  if(isZero(v)){t.delete(e);return;}
  degree(e);t.set(e,v);
  if(t.size>MATHEMATICAL_POLYNOMIAL_LIMITS.maxTerms)fail("limit","Polynomial term limit exceeded.");
}
function accumulate(t:Terms,e:number,c:MathematicalExactValue,d:MathematicalPolynomialDomain,b:Budget){
  b.tick();const old=t.get(e);
  set(t,e,old?exact(()=>addExact(old,c)):c,d);
}
function freeze(variable:MathematicalSymbol,domain:MathematicalPolynomialDomain,t:Terms):MathematicalPolynomial{
  return Object.freeze({schemaVersion:1,variable,domain,terms:Object.freeze([...t].sort(([a],[b])=>b-a)
    .map(([exponent,coefficient])=>Object.freeze({exponent,coefficient})))});
}
function readTerms(input:unknown,d:MathematicalPolynomialDomain,b:Budget):Terms{
  if(!Array.isArray(input)||Object.getPrototypeOf(input)!==Array.prototype)return fail("invalid","Expected polynomial term array.");
  if(input.length>MATHEMATICAL_POLYNOMIAL_LIMITS.maxTerms)return fail("limit","Input term limit exceeded.");
  if(Reflect.ownKeys(input).length!==input.length+1)return fail("invalid","Expected dense polynomial term array.");
  const t:Terms=new Map();
  for(let i=0;i<input.length;i++){
    const item=Object.getOwnPropertyDescriptor(input,String(i));
    if(!item||!item.enumerable||!("value" in item))return fail("invalid","Expected polynomial term data.");
    const r=record(item.value,["exponent","coefficient"]);
    const e=degree(r.exponent),c=coefficient(exact(()=>validateExactMathematicalValue(r.coefficient)),d);
    accumulate(t,e,c,d,b);
  }
  return t;
}
/** Normalize duplicate exponents, remove zeros, reduce coefficients and sort descending. */
export function createMathematicalPolynomial(variable:unknown,domain:MathematicalPolynomialDomain,terms:unknown,
  options:MathematicalPolynomialOptions={}):MathematicalPolynomial{
  const v=variableOf(variable),d=domainOf(domain);return freeze(v,d,readTerms(terms,d,budget(options)));
}
function read(input:unknown,b:Budget){
  const r=record(input,["schemaVersion","variable","domain","terms"]);
  if(r.schemaVersion!==1)return fail("invalid","Unsupported polynomial schema version.");
  const variable=variableOf(r.variable),domain=domainOf(r.domain),terms=readTerms(r.terms,domain,b);
  return {variable,domain,terms};
}
export function normalizeMathematicalPolynomial(input:unknown,options:MathematicalPolynomialOptions={}):MathematicalPolynomial{
  const p=read(input,budget(options));return freeze(p.variable,p.domain,p.terms);
}
const highest=(t:Terms):number=>{let m=-1;for(const e of t.keys())m=Math.max(m,e);return m;};
function add(a:Terms,c:Terms,d:MathematicalPolynomialDomain,b:Budget,subtract=false):Terms{
  b.tick(a.size);const result=new Map(a);
  for(const [e,v] of c)accumulate(result,e,subtract?exact(()=>negateExact(v)):v,d,b);
  return result;
}
function multiply(a:Terms,c:Terms,d:MathematicalPolynomialDomain,b:Budget):Terms{
  const result:Terms=new Map();
  if(!a.size||!c.size)return result;
  degree(highest(a)+highest(c));
  for(const [i,x] of a)for(const [j,y] of c){b.tick();accumulate(result,i+j,exact(()=>multiplyExact(x,y)),d,b);}
  return result;
}
function scale(a:Terms,c:MathematicalExactValue,d:MathematicalPolynomialDomain,b:Budget):Terms{
  const result:Terms=new Map();
  for(const [e,v] of a){b.tick();set(result,e,exact(()=>multiplyExact(v,c)),d);}
  return result;
}
function power(a:Terms,n:number,d:MathematicalPolynomialDomain,b:Budget):Terms{
  if(!Number.isSafeInteger(n)||n<0)return fail("unsupported","Polynomial exponent must be a nonnegative integer.");
  if(n>MATHEMATICAL_POLYNOMIAL_LIMITS.maxPower)return fail("limit","Polynomial exponent limit exceeded.");
  if(!n)return new Map([[0,one]]);
  if(!a.size)return new Map();
  degree(highest(a)*n);
  let result:Terms=new Map([[0,one]]),base=a;
  while(n>0){b.tick();if(n%2===1)result=multiply(result,base,d,b);n=Math.floor(n/2);if(n)base=multiply(base,base,d,b);}
  return result;
}
function pair(left:unknown,right:unknown,b:Budget,promote=false){
  const a=read(left,b),c=read(right,b);
  if(a.variable.id!==c.variable.id||a.variable.name!==c.variable.name)return fail("mismatch","Polynomial variables differ.");
  if(!promote&&a.domain!==c.domain)return fail("mismatch","Polynomial coefficient domains differ.");
  return {a,c,domain:promote?"Q" as const:a.domain};
}
function binary(left:unknown,right:unknown,operation:"add"|"subtract"|"multiply",options:MathematicalPolynomialOptions){
  const b=budget(options),{a,c,domain}=pair(left,right,b);
  const t=operation==="multiply"?multiply(a.terms,c.terms,domain,b):add(a.terms,c.terms,domain,b,operation==="subtract");
  return freeze(a.variable,domain,t);
}
export const addMathematicalPolynomials=(a:unknown,b:unknown,options:MathematicalPolynomialOptions={})=>binary(a,b,"add",options);
export const subtractMathematicalPolynomials=(a:unknown,b:unknown,options:MathematicalPolynomialOptions={})=>binary(a,b,"subtract",options);
export const multiplyMathematicalPolynomials=(a:unknown,b:unknown,options:MathematicalPolynomialOptions={})=>binary(a,b,"multiply",options);
/** Formal ring exponentiation: p^0 is the multiplicative identity, including the zero polynomial. */
export function powerMathematicalPolynomial(input:unknown,n:number,options:MathematicalPolynomialOptions={}):MathematicalPolynomial{
  const b=budget(options),p=read(input,b);return freeze(p.variable,p.domain,power(p.terms,n,p.domain,b));
}
export function differentiateMathematicalPolynomial(input:unknown,options:MathematicalPolynomialOptions={}):MathematicalPolynomial{
  const b=budget(options),p=read(input,b),t:Terms=new Map();
  for(const [e,v] of p.terms){b.tick();if(e>0)set(t,e-1,exact(()=>multiplyExact(v,I(String(e)))),p.domain);}
  return freeze(p.variable,p.domain,t);
}
function division(a:Terms,c:Terms,b:Budget):{quotient:Terms;remainder:Terms}{
  if(!c.size)return fail("undefined","Cannot divide by the zero polynomial.");
  b.tick(a.size);const r=new Map(a),q:Terms=new Map(),d=highest(c),lead=c.get(d)!;
  let n=highest(r);
  while(n>=d){
    b.tick();const shift=n-d,k=exact(()=>divideExact(r.get(n)!,lead));
    set(q,shift,k,"Q");
    for(const [e,v] of c){
      b.tick();const j=e+shift,old=r.get(j)??zero;
      set(r,j,exact(()=>subtractExact(old,multiplyExact(k,v))),"Q");
    }
    const next=highest(r);
    if(next>=n)return fail("invalid","Exact polynomial division failed to decrease degree.");
    n=next;
  }
  return {quotient:q,remainder:r};
}
/** Euclidean division in Q[x]; integer operands are explicitly promoted. */
export function divideMathematicalPolynomials(a:unknown,c:unknown,options:MathematicalPolynomialOptions={}){
  const b=budget(options),p=pair(a,c,b,true),r=division(p.a.terms,p.c.terms,b);
  return Object.freeze({quotient:freeze(p.a.variable,"Q",r.quotient),remainder:freeze(p.a.variable,"Q",r.remainder)});
}
/** Monic gcd in Q[x], with gcd(0,0)=0 by convention. */
export function gcdMathematicalPolynomials(a:unknown,c:unknown,options:MathematicalPolynomialOptions={}):MathematicalPolynomial{
  const b=budget(options),p=pair(a,c,b,true);let x=p.a.terms,y=p.c.terms;
  while(y.size){b.tick();const r=division(x,y,b).remainder;x=y;y=r;}
  if(x.size)x=scale(x,exact(()=>divideExact(one,x.get(highest(x))!)),"Q",b);
  return freeze(p.a.variable,"Q",x);
}

export type MathematicalPolynomialConversion=Readonly<{status:"value";polynomial:MathematicalPolynomial;source:MathematicalAst;work:number}>|
  Readonly<{status:"unsupported"|"undefined"|"limit";polynomial:null;source:MathematicalAst;message:string;work:number}>;
/** Expand a supported AST without removing excluded points or treating other symbols as coefficients. */
export function mathematicalPolynomialFromAst(input:unknown,variableId:string,domain:MathematicalPolynomialDomain,
  options:MathematicalPolynomialOptions={}):MathematicalPolynomialConversion{
  const source=validateMathematicalAst(input),v=source.symbols.find(s=>s.id===variableId),d=domainOf(domain),b=budget(options);
  if(!v)return fail("invalid","Unknown polynomial variable.");
  function convert(n:MathematicalNode):Terms{
    b.tick();
    switch(n.kind){
      case "integer":case "rational":{
        const t:Terms=new Map();set(t,0,n,d);return t;
      }
      case "symbol":
        if(n.id!==variableId)return fail("unsupported","Other free symbols are not coefficients over Z or Q.");
        return new Map([[1,one]]);
      case "negate":return scale(convert(n.operand),I("-1"),d,b);
      case "add":case "multiply":{
        let t:Terms=n.kind==="add"?new Map():new Map([[0,one]]);
        for(const child of n.args){const c=convert(child);t=n.kind==="add"?add(t,c,d,b):multiply(t,c,d,b);}
        return t;
      }
      case "divide":{
        const numerator=convert(n.numerator),denominator=convert(n.denominator);
        if(!denominator.size)return fail("undefined","Division by zero in source expression.");
        if(highest(denominator)!==0)return fail("unsupported","Variable denominator would require domain exclusions.");
        const t:Terms=new Map(),c=denominator.get(0)!;
        for(const [e,q] of numerator){b.tick();set(t,e,exact(()=>divideExact(q,c)),d);}
        return t;
      }
      case "power":{
        const a=convert(n.base);
        const e=n.exponent;
        const exponent=e.kind==="integer"?BigInt(e.value):e.kind==="rational"&&e.denominator==="1"?BigInt(e.numerator):
          e.kind==="negate"&&e.operand.kind==="integer"?-BigInt(e.operand.value):null;
        if(exponent===null||exponent<0n)return fail("unsupported","Source power requires a nonnegative exact integer exponent.");
        if(exponent===0n){
          if(!a.size)return fail("undefined","Zero to zero is undefined in the source AST.");
          if(highest(a)>0)return fail("unsupported","Zero power of variable expression would require a nonzero-base condition.");
        }
        if(exponent>BigInt(MATHEMATICAL_POLYNOMIAL_LIMITS.maxPower))return fail("limit","Polynomial exponent limit exceeded.");
        return power(a,Number(exponent),d,b);
      }
      default:return fail("unsupported","Unsupported polynomial coefficient or AST node: "+n.kind);
    }
  }
  try{
    const polynomial=freeze(v,d,convert(source.root));
    return Object.freeze({status:"value",polynomial,source,work:b.work});
  }catch(e){
    if(e instanceof MathematicalPolynomialError&&(e.code==="unsupported"||e.code==="undefined"||e.code==="limit"))
      return Object.freeze({status:e.code,polynomial:null,source,message:e.message,work:b.work});
    throw e;
  }
}
/** Canonical expanded AST in descending degree order; only its selected variable is declared. */
export function mathematicalPolynomialToAst(input:unknown,options:MathematicalPolynomialOptions={}):MathematicalAst{
  const b=budget(options),p=read(input,b),x:MathematicalNode={kind:"symbol",id:p.variable.id};
  const terms=freeze(p.variable,p.domain,p.terms).terms.map(({exponent:e,coefficient:c}):MathematicalNode=>{
    b.tick();
    if(e===0)return c;
    const power:MathematicalNode=e===1?x:{kind:"power",base:x,exponent:I(String(e))};
    return c.kind==="integer"&&c.value==="1"?power:c.kind==="integer"&&c.value==="-1"?{kind:"negate",operand:power}:
      {kind:"multiply",args:[c,power]};
  });
  const root:MathematicalNode=terms.length===0?zero:terms.length===1?terms[0]:{kind:"add",args:terms};
  try{return validateMathematicalAst({schemaVersion:1,symbols:[p.variable],root});}
  catch{return fail("limit","Expanded polynomial exceeds portable AST limits.");}
}
