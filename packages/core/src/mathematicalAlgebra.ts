import { validateMathematicalAst, type MathematicalAst, type MathematicalNode, type MathematicalSymbol } from "./mathematicalAst";
import { addExact, subtractExact, multiplyExact, divideExact, negateExact, compareExact, gcdExact, lcmExact, makeExactInteger, makeExactRational,
  MathematicalArithmeticError, type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { normalizeMathematicalPolynomial, createMathematicalPolynomial, mathematicalPolynomialFromAst, mathematicalPolynomialToAst,
  MATHEMATICAL_POLYNOMIAL_LIMITS, MathematicalPolynomialError, type MathematicalPolynomial, type MathematicalPolynomialTerm } from "./mathematicalPolynomial";

export const MATHEMATICAL_ALGEBRA_LIMITS=Object.freeze({maxWork:100000,maxTrialDivisions:16384,maxRootCandidates:4096});
export const DEFAULT_MATHEMATICAL_ALGEBRA_BUDGET=Object.freeze({maxWork:50000,maxTrialDivisions:4096,maxRootCandidates:1024});
export type MathematicalAlgebraOptions=Readonly<{maxWork?:number;maxTrialDivisions?:number;maxRootCandidates?:number}>;
export type MathematicalEquationOptions=MathematicalAlgebraOptions&Readonly<{domain?:"real"|"complex"}>;
export type MathematicalIntegralOptions=MathematicalAlgebraOptions&Readonly<{constant?:MathematicalSymbol}>;
export type MathematicalAlgebraUsage=Readonly<{work:number;trialDivisions:number;rootCandidates:number}>;
export type MathematicalRationalFactor=Readonly<{polynomial:MathematicalPolynomial;multiplicity:number;root:MathematicalExactValue|null}>;
export type MathematicalFactorization=Readonly<{status:"complete"|"partial"|"undefined"|"limit";source:MathematicalPolynomial;
  unit:MathematicalExactValue;factors:readonly MathematicalRationalFactor[];residual:MathematicalPolynomial|null;
  message?:string;usage:MathematicalAlgebraUsage}>;
export type MathematicalEquationRoot=Readonly<{value:MathematicalAst;multiplicity:number;exactRational:MathematicalExactValue|null}>;
export type MathematicalEquationSolution=Readonly<{status:"complete"|"none"|"all"|"partial"|"limit";domain:"real"|"complex";
  source:MathematicalPolynomial;roots:readonly MathematicalEquationRoot[];residual:MathematicalPolynomial|null;
  message?:string;usage:MathematicalAlgebraUsage}>;
export type MathematicalPolynomialIntegral=Readonly<{status:"value"|"limit";source:MathematicalPolynomial;
  primitive:MathematicalPolynomial|null;expression:MathematicalAst|null;constant:MathematicalSymbol|null;message?:string;usage:MathematicalAlgebraUsage}>;
type AstFailure=Readonly<{status:"unsupported"|"undefined"|"limit";source:MathematicalAst;result:null;message:string}>;
export type MathematicalAlgebraAstOutcome<T extends {status:string}>=AstFailure|Readonly<{status:T["status"];source:MathematicalAst;result:T}>;

const I=makeExactInteger,zero=I("0"),one=I("1"),two=I("2"),four=I("4");
const isZero=(x:MathematicalExactValue)=>x.kind==="integer"?x.value==="0":x.numerator==="0";
const canonical=(x:MathematicalExactValue)=>x.kind==="rational"&&x.denominator==="1"?I(x.numerator):x;
const num=(x:MathematicalExactValue)=>BigInt(x.kind==="integer"?x.value:x.numerator);
const den=(x:MathematicalExactValue)=>x.kind==="integer"?1n:BigInt(x.denominator);
const abs=(n:bigint)=>n<0n?-n:n;
class AlgebraLimit extends Error{}
function bounded(n:number,maximum:number,label:string){
  if(!Number.isSafeInteger(n)||n<1||n>maximum)throw new TypeError("Invalid algebra "+label);
  return n;
}
function budget(options:MathematicalAlgebraOptions){
  const maxWork=bounded(options.maxWork??DEFAULT_MATHEMATICAL_ALGEBRA_BUDGET.maxWork,MATHEMATICAL_ALGEBRA_LIMITS.maxWork,"work limit");
  const maxTrial=bounded(options.maxTrialDivisions??DEFAULT_MATHEMATICAL_ALGEBRA_BUDGET.maxTrialDivisions,MATHEMATICAL_ALGEBRA_LIMITS.maxTrialDivisions,"trial division limit");
  const maxCandidates=bounded(options.maxRootCandidates??DEFAULT_MATHEMATICAL_ALGEBRA_BUDGET.maxRootCandidates,MATHEMATICAL_ALGEBRA_LIMITS.maxRootCandidates,"root candidate limit");
  let work=0,trialDivisions=0,rootCandidates=0;
  function tick(n=1){if(work+n>maxWork)throw new AlgebraLimit("Algebra work limit reached.");work+=n;}
  return {tick,trial(){if(trialDivisions>=maxTrial)throw new AlgebraLimit("Trial division limit reached.");tick();trialDivisions++;},
    candidate(){if(rootCandidates>=maxCandidates)throw new AlgebraLimit("Rational root candidate limit reached.");tick();rootCandidates++;},
    usage:()=>Object.freeze({work,trialDivisions,rootCandidates})};
}
type Budget=ReturnType<typeof budget>;
function ex<T>(b:Budget,f:()=>T):T{
  b.tick();
  try{return f();}catch(e){if(e instanceof MathematicalArithmeticError&&e.code==="resource-limit")throw new AlgebraLimit(e.message);throw e;}
}
function isLimit(e:unknown):e is Error{return e instanceof AlgebraLimit||
  e instanceof MathematicalPolynomialError&&e.code==="limit"||e instanceof MathematicalArithmeticError&&e.code==="resource-limit";}
const degree=(p:MathematicalPolynomial)=>p.terms[0]?.exponent??-1;
function make(v:MathematicalSymbol,terms:readonly MathematicalPolynomialTerm[],b:Budget):MathematicalPolynomial{
  b.tick(terms.length+1);return createMathematicalPolynomial(v,"Q",terms);
}
const term=(exponent:number,coefficient:MathematicalExactValue)=>({exponent,coefficient});
function promote(p:MathematicalPolynomial,b:Budget){return make(p.variable,p.terms,b);}
function constant(v:MathematicalSymbol,c:MathematicalExactValue,b:Budget){return make(v,isZero(c)?[]:[term(0,c)],b);}
function coeff(p:MathematicalPolynomial,n:number){return p.terms.find(t=>t.exponent===n)?.coefficient??zero;}
function ast(v:MathematicalSymbol,root:MathematicalNode){return validateMathematicalAst({schemaVersion:1,symbols:[v],root});}
function linear(v:MathematicalSymbol,r:MathematicalExactValue,b:Budget){return make(v,[term(1,one),term(0,ex(b,()=>negateExact(r)))],b);}
/** Horner synthetic division by x-r: quotient/remainder identity is exact in Q. */
function synthetic(p:MathematicalPolynomial,r:MathematicalExactValue,b:Budget){
  const n=degree(p),t:MathematicalPolynomialTerm[]=[];
  let c=coeff(p,n);
  for(let i=n-1;i>=0;i--){
    b.tick();if(!isZero(c))t.push(term(i,c));
    const previous=c;
    c=ex(b,()=>addExact(coeff(p,i),multiplyExact(previous,r)));
  }
  return {remainder:c,terms:t};
}
/** Extract the full multiplicity atomically. Never publish an incompletely counted root. */
function extract(p:MathematicalPolynomial,r:MathematicalExactValue,b:Budget){
  let current=p,multiplicity=0;
  while(degree(current)>0){
    const division=synthetic(current,r,b);
    if(!isZero(division.remainder))break;
    current=make(p.variable,division.terms,b);multiplicity++;
  }
  return {residual:current,multiplicity};
}
function rational(v:MathematicalExactValue){return canonical(v);}
function fraction(n:bigint,d:bigint,b:Budget){return ex(b,()=>rational(makeExactRational(n.toString(),d.toString())));}
function sqrtInteger(n:bigint,b:Budget):bigint{
  if(n<2n)return n;
  let x=1n<<BigInt(Math.ceil(n.toString(2).length/2));
  for(;;){b.tick();const y=(x+n/x)/2n;if(y>=x)return x;x=y;}
}
function squareRootExact(x:MathematicalExactValue,b:Budget):MathematicalExactValue|null{
  const a=num(x),c=den(x),r=sqrtInteger(a,b),s=sqrtInteger(c,b);
  return r*r===a&&s*s===c?fraction(r,s,b):null;
}
function discriminant(p:MathematicalPolynomial,b:Budget){
  const a=coeff(p,2),c=coeff(p,0),d=coeff(p,1);
  return rational(ex(b,()=>subtractExact(multiplyExact(d,d),multiplyExact(multiplyExact(four,a),c))));
}
function quadraticRational(p:MathematicalPolynomial,b:Budget):MathematicalExactValue|null{
  const d=discriminant(p,b);
  if(num(d)<0n)return null;
  const s=squareRootExact(d,b);if(!s)return null;
  return rational(ex(b,()=>divideExact(subtractExact(negateExact(coeff(p,1)),s),multiplyExact(two,coeff(p,2)))));
}
function divisors(n:bigint,b:Budget):bigint[]{
  const small:bigint[]=[],large:bigint[]=[];
  for(let i=1n;i*i<=n;i++){
    b.trial();
    if(n%i===0n){small.push(i);if(i*i!==n)large.push(n/i);}
  }
  return [...small,...large.reverse()];
}
/** Primitive integer coefficients for the rational root theorem, bounded by A04. */
function primitiveEnds(p:MathematicalPolynomial,b:Budget):[bigint,bigint]{
  let lcm=one;
  for(const t of p.terms)lcm=ex(b,()=>lcmExact(lcm,I(den(t.coefficient).toString())));
  let content=zero;
  const integerTerms=p.terms.map(t=>{
    const v=ex(b,()=>rational(multiplyExact(t.coefficient,lcm)));
    if(v.kind!=="integer")throw Error("Polynomial denominator clearing did not produce an integer.");
    content=ex(b,()=>gcdExact(content,v));return {exponent:t.exponent,value:v};
  });
  const a=abs(BigInt(integerTerms[0].value.value)/BigInt(content.value));
  const c=abs(BigInt(integerTerms[integerTerms.length-1].value.value)/BigInt(content.value));
  return [a,c];
}
/** Returns null only after a proof of absence of rational roots (or a nonsquare quadratic discriminant). */
function rationalRoot(p:MathematicalPolynomial,b:Budget):MathematicalExactValue|null{
  if(isZero(coeff(p,0)))return zero;
  if(degree(p)===1)return rational(ex(b,()=>divideExact(negateExact(coeff(p,0)),coeff(p,1))));
  if(degree(p)===2)return quadraticRational(p,b);
  const [a,c]=primitiveEnds(p,b),ns=divisors(c,b),ds=divisors(a,b);
  const seen=new Set<string>();
  for(const n of ns)for(const d of ds){
    b.tick();
    const r=fraction(n,d,b),key=num(r)+"/"+den(r);
    if(seen.has(key))continue;seen.add(key);
    for(const sign of [1,-1]){
      b.candidate();const q=sign===1?r:ex(b,()=>negateExact(r));
      if(isZero(synthetic(p,q,b).remainder))return q;
    }
  }
  return null;
}
function normalizeSource(input:unknown):MathematicalPolynomial{return normalizeMathematicalPolynomial(input);}
function factorOutcome(input:MathematicalPolynomial,b:Budget):MathematicalFactorization{
  let residual:MathematicalPolynomial|null=input,unit:MathematicalExactValue=one;
  const factors:MathematicalRationalFactor[]=[];
  const finish=(status:MathematicalFactorization["status"],message?:string):MathematicalFactorization=>Object.freeze({
    status,source:input,unit,factors:Object.freeze(factors),residual,...(message?{message}:{}),usage:b.usage()});
  try{
    residual=promote(input,b);
    if(degree(residual)<0){residual=null;return finish("undefined","Zero polynomial has no unique factorization.");}
    while(degree(residual)>0){
      const r=rationalRoot(residual,b);
      if(r===null){
        if(degree(residual)>3)return finish("partial","No rational roots; higher-degree factorization is unsupported.");
        // A degree 2 or 3 polynomial without a rational root is irreducible over Q.
        const leading=residual.terms[0].coefficient;
        const monic=make(input.variable,residual.terms.map(t=>term(t.exponent,ex(b,()=>divideExact(t.coefficient,leading)))),b);
        const identity=constant(input.variable,one,b);
        factors.push(Object.freeze({polynomial:monic,multiplicity:1,root:null}));unit=leading;residual=identity;
        return finish("complete");
      }
      const result=extract(residual,r,b);
      if(!result.multiplicity)throw Error("Rational root verification failed.");
      const factor=linear(input.variable,r,b);
      factors.push(Object.freeze({polynomial:factor,multiplicity:result.multiplicity,root:canonical(r)}));
      residual=result.residual;
    }
    const identity=constant(input.variable,one,b);
    unit=coeff(residual,0);residual=identity;return finish("complete");
  }catch(e){if(!isLimit(e))throw e;return finish(factors.length?"partial":"limit",e.message);}
}
/** Factor over Q, returning a unit, verified irreducible factors and an unfactored residual. */
export function factorMathematicalPolynomial(input:unknown,options:MathematicalAlgebraOptions={}):MathematicalFactorization{
  return factorOutcome(normalizeSource(input),budget(options));
}

function root(v:MathematicalSymbol,n:MathematicalNode,multiplicity:number,exactRational:MathematicalExactValue|null):MathematicalEquationRoot{
  return Object.freeze({value:ast(v,n),multiplicity,exactRational});
}
function realRational(v:MathematicalSymbol,n:MathematicalExactValue,m:number){const r=rational(n);return root(v,r,m,r);}
function quadraticRoots(p:MathematicalPolynomial,domain:"real"|"complex",b:Budget):MathematicalEquationRoot[]{
  const a=coeff(p,2),c=coeff(p,1),v=p.variable,d=discriminant(p,b),imaginary=num(d)<0n;
  if(imaginary&&domain==="real")return [];
  const denominator=ex(b,()=>multiplyExact(two,a)),center=rational(ex(b,()=>divideExact(negateExact(c),denominator)));
  if(isZero(d))return [realRational(v,center,2)];
  const magnitude=imaginary?ex(b,()=>negateExact(d)):d,s=squareRootExact(magnitude,b);
  if(s&&!imaginary){
    const offset=ex(b,()=>divideExact(s,denominator));
    return [realRational(v,ex(b,()=>subtractExact(center,offset)),1),realRational(v,ex(b,()=>addExact(center,offset)),1)];
  }
  // Exact AST for the two algebraic roots; no approximation or complex branch evaluation.
  const scale=rational(ex(b,()=>divideExact(s??one,denominator)));
  const factors:MathematicalNode[]=[];
  if(num(scale)!==den(scale))factors.push(scale);
  if(!s)factors.push({kind:"call",name:"sqrt",args:[magnitude]});
  if(imaginary)factors.push({kind:"constant",name:"i"});
  const offset:MathematicalNode=factors.length===1?factors[0]:{kind:"multiply",args:factors};
  const minus:MathematicalNode={kind:"negate",operand:offset};
  const combine=(o:MathematicalNode):MathematicalNode=>isZero(center)?o:{kind:"add",args:[center,o]};
  return [root(v,combine(minus),1,null),root(v,combine(offset),1,null)];
}
function solveOutcome(input:MathematicalPolynomial,domain:"real"|"complex",b:Budget):MathematicalEquationSolution{
  let residual:MathematicalPolynomial|null=input;
  const roots:MathematicalEquationRoot[]=[];
  const finish=(status:MathematicalEquationSolution["status"],message?:string):MathematicalEquationSolution=>Object.freeze({
    status,domain,source:input,roots:Object.freeze(roots),residual,...(message?{message}:{}),usage:b.usage()});
  try{
    residual=promote(input,b);
    if(degree(residual)<0){residual=null;return finish("all");}
    while(degree(residual)>2){
      const r=rationalRoot(residual,b);
      if(r===null)return finish("partial","Higher-degree residual has no rational roots; general algebraic root solving is unsupported.");
      const result=extract(residual,r,b);
      if(!result.multiplicity)throw Error("Rational root verification failed.");
      roots.push(realRational(input.variable,r,result.multiplicity));residual=result.residual;
    }
    if(degree(residual)===2)roots.push(...quadraticRoots(residual,domain,b));
    else if(degree(residual)===1){
      const r=rationalRoot(residual,b)!;roots.push(realRational(input.variable,r,1));
    }
    residual=null;return finish(roots.length?"complete":"none");
  }catch(e){if(!isLimit(e))throw e;return finish(roots.length?"partial":"limit",e.message);}
}
/** Solve p(x)=0 in the explicitly selected ambient real or complex domain. */
export function solveMathematicalPolynomial(input:unknown,options:MathematicalEquationOptions={}):MathematicalEquationSolution{
  const domain=options.domain??"real";
  if(domain!=="real"&&domain!=="complex")throw new TypeError("Invalid solution domain.");
  return solveOutcome(normalizeSource(input),domain,budget(options));
}

function integralOutcome(input:MathematicalPolynomial,symbols:readonly MathematicalSymbol[],options:MathematicalIntegralOptions,b:Budget):MathematicalPolynomialIntegral{
  const finish=(status:MathematicalPolynomialIntegral["status"],primitive:MathematicalPolynomial|null,expression:MathematicalAst|null,
    constant:MathematicalSymbol|null,message?:string):MathematicalPolynomialIntegral=>Object.freeze({
      status,source:input,primitive,expression,constant,...(message?{message}:{}),usage:b.usage()});
  let c:MathematicalSymbol;
  if(options.constant!==undefined){
    c=validateMathematicalAst({schemaVersion:1,symbols:[options.constant],root:zero}).symbols[0];
    if(symbols.some(s=>s.id===c.id||s.name===c.name))throw new TypeError("Integration constant conflicts with source symbol.");
  }else{
    let i=0;
    for(;;){const name=i?"C"+i:"C",id="integrationConstant"+(i||"");
      if(!symbols.some(s=>s.id===id||s.name===name)){c={id,name};break;}i++;}
  }
  try{
    if(degree(input)>=MATHEMATICAL_POLYNOMIAL_LIMITS.maxDegree)throw new AlgebraLimit("Antiderivative degree exceeds polynomial limit.");
    const primitive=make(input.variable,input.terms.map(t=>term(t.exponent+1,ex(b,()=>divideExact(t.coefficient,I(String(t.exponent+1)))))),b);
    b.tick(primitive.terms.length+1);
    const p=mathematicalPolynomialToAst(primitive),root:MathematicalNode=primitive.terms.length?
      {kind:"add",args:[p.root,{kind:"symbol",id:c.id}]}:{kind:"symbol",id:c.id};
    let expression:MathematicalAst;
    try{expression=validateMathematicalAst({schemaVersion:1,symbols:[...symbols,c],root});}
    catch{throw new AlgebraLimit("Antiderivative exceeds portable AST limits.");}
    return finish("value",primitive,expression,expression.symbols.find(s=>s.id===c.id)!);
  }catch(e){if(!isLimit(e))throw e;return finish("limit",null,null,null,e.message);}
}
export function integrateMathematicalPolynomial(input:unknown,options:MathematicalIntegralOptions={}):MathematicalPolynomialIntegral{
  const p=normalizeSource(input);return integralOutcome(p,[p.variable],options,budget(options));
}
function fromAst<T extends {status:string}>(source:MathematicalAst,expression:MathematicalAst,variableId:string,options:MathematicalAlgebraOptions,
  run:(p:MathematicalPolynomial,b:Budget)=>T):MathematicalAlgebraAstOutcome<T>{
  const b=budget(options),conversion=mathematicalPolynomialFromAst(expression,variableId,"Q",{maxWork:options.maxWork??DEFAULT_MATHEMATICAL_ALGEBRA_BUDGET.maxWork});
  if(conversion.status!=="value")return Object.freeze({status:conversion.status,source,result:null,message:conversion.message});
  b.tick(conversion.work);
  const result=run(conversion.polynomial,b);return Object.freeze({status:result.status,source,result});
}
export function factorMathematicalExpression(input:unknown,variableId:string,options:MathematicalAlgebraOptions={}):MathematicalAlgebraAstOutcome<MathematicalFactorization>{
  const source=validateMathematicalAst(input);return fromAst(source,source,variableId,options,factorOutcome);
}
/** Accepts either an explicit equation (lhs-rhs=0) or an expression interpreted as p=0. */
export function solveMathematicalEquation(input:unknown,variableId:string,options:MathematicalEquationOptions={}):MathematicalAlgebraAstOutcome<MathematicalEquationSolution>{
  const source=validateMathematicalAst(input),domain=options.domain??"real";
  if(domain!=="real"&&domain!=="complex")throw new TypeError("Invalid solution domain.");
  let expression=source;
  if(source.root.kind==="equation"){
    try{expression=validateMathematicalAst({...source,root:{kind:"add",args:[source.root.left,{kind:"negate",operand:source.root.right}]}});}
    catch{return Object.freeze({status:"limit",source,result:null,message:"Equation normalization exceeds portable AST limits."});}
  }
  return fromAst(source,expression,variableId,options,(p,b)=>solveOutcome(p,domain,b));
}
export function integrateMathematicalExpression(input:unknown,variableId:string,options:MathematicalIntegralOptions={}):MathematicalAlgebraAstOutcome<MathematicalPolynomialIntegral>{
  const source=validateMathematicalAst(input);
  return fromAst(source,source,variableId,options,(p,b)=>integralOutcome(p,source.symbols,options,b));
}
