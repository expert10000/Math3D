import {isNativeBinarySpecialFunction} from "./nativeSpecialFunctionsBinary";
import {isNativeSpecialFunction} from "./nativeSpecialFunctions";
import { validateMathematicalAst, type MathematicalAst, type MathematicalNode } from "./mathematicalAst";
import { assertMathematicalAssumptionScope, checkMathematicalPredicate, createMathematicalAssumptions,
  type MathematicalAssumptionContext, type MathematicalRelation, type MathematicalTruth } from "./mathematicalAssumptions";
import { compareExact, makeExactInteger, negateExact, subtractExact, type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { simplifyMathematicalExpression, type MathematicalSimplificationOutcome } from "./mathematicalSimplification";

export const MATHEMATICAL_DIFFERENTIATION_LIMITS=Object.freeze({maxOrder:4,maxWork:200000,maxTraceChars:2097152,maxGradientVariables:16});
export const DEFAULT_MATHEMATICAL_DIFFERENTIATION_BUDGET=Object.freeze({maxWork:50000,maxTraceChars:1048576});
export type MathematicalDerivativeRequirement="real"|"nonzero"|"positive"|"nonnegative"|"unit-interval"|"unit-interior";
export type MathematicalDerivativeCondition=Readonly<{
  requirement:MathematicalDerivativeRequirement;expression:MathematicalNode;truth:MathematicalTruth;
  role:"required-assumption"|"source-domain"|"derivative-domain";order:number;path:readonly number[];
}>;
export type MathematicalDerivativeDiagnostic=Readonly<{
  code:"undefined-source"|"nondifferentiable"|"unproved-boundary"|"unsupported-node"|"resource-limit";
  message:string;order:number;path:readonly number[];
}>;
export type MathematicalDerivativeRule=Readonly<{ruleId:string;order:number;path:readonly number[]}>;
export type MathematicalDerivativeStage=Readonly<{order:number;raw:MathematicalAst;expression:MathematicalAst;
  simplification?:MathematicalSimplificationOutcome}>;
export type MathematicalDerivativeOutcome=Readonly<{
  schemaVersion:1;status:"value"|"conditional"|"undefined"|"nondifferentiable"|"unresolved"|"unsupported"|"limit";
  source:MathematicalAst;variableId:string;order:number;completedOrder:number;context:MathematicalAssumptionContext;
  /** Null unless the requested derivative was completed. Use stages only as explicitly partial evidence. */
  derivative:MathematicalAst|null;conditions:readonly MathematicalDerivativeCondition[];
  rules:readonly MathematicalDerivativeRule[];stages:readonly MathematicalDerivativeStage[];
  diagnostics:readonly MathematicalDerivativeDiagnostic[];work:number;storedChars:number;
}>;
export type MathematicalDifferentiationOptions=Readonly<{
  context?:MathematicalAssumptionContext;order?:number;simplify?:boolean;maxWork?:number;maxTraceChars?:number;
}>;
const I=makeExactInteger,zero=I("0"),one=I("1"),two=I("2"),minusOne=I("-1");
const isExact=(n:MathematicalNode):n is MathematicalExactValue=>n.kind==="integer"||n.kind==="rational";
const isInt=(n:MathematicalNode,v:string)=>n.kind==="integer"&&n.value===v;
const neg=(n:MathematicalNode):MathematicalNode=>isInt(n,"0")?zero:{kind:"negate",operand:n};
const add=(args:readonly MathematicalNode[]):MathematicalNode=>{
  const a=args.filter(n=>!isInt(n,"0"));return a.length===0?zero:a.length===1?a[0]:{kind:"add",args:a};
};
const mul=(args:readonly MathematicalNode[]):MathematicalNode=>{
  const a=args.filter(n=>!isInt(n,"1"));return a.length===0?one:a.length===1?a[0]:{kind:"multiply",args:a};
};
const div=(numerator:MathematicalNode,denominator:MathematicalNode):MathematicalNode=>({kind:"divide",numerator,denominator});
const pow=(base:MathematicalNode,exponent:MathematicalNode):MathematicalNode=>isInt(exponent,"1")?base:{kind:"power",base,exponent};
const call=(name:Extract<MathematicalNode,{kind:"call"}>["name"],a:MathematicalNode):MathematicalNode=>({kind:"call",name,args:[a]});
function children(n:MathematicalNode):readonly MathematicalNode[]{
  switch(n.kind){
    case "add":case "multiply":case "list":case "call":return n.args;
    case "negate":return [n.operand];case "divide":return [n.numerator,n.denominator];
    case "power":return [n.base,n.exponent];case "equation":return [n.left,n.right];default:return [];
  }
}
function integerExponent(n:MathematicalNode):ReturnType<typeof I>|null{
  if(n.kind==="integer")return n;
  if(n.kind==="rational"&&n.denominator==="1")return I(n.numerator);
  if(n.kind==="negate"&&n.operand.kind==="integer"){const v=negateExact(n.operand);return v.kind==="integer"?v:null;}
  return null;
}
class DerivativeLimit extends Error{}
class DerivativeStop extends Error{
  readonly status:MathematicalDerivativeOutcome["status"];
  constructor(status:MathematicalDerivativeOutcome["status"]){super(status);this.status=status;}
}
const bad=(message:string):never=>{throw new TypeError(message);};
function bounded(value:number,max:number,label:string):number{
  if(!Number.isSafeInteger(value)||value<1||value>max)return bad("Invalid differentiation "+label);
  return value;
}

/** Formal real-calculus derivatives of portable scalar expressions on their regular domain.
 * A real-symbol requirement may be conditional, never an implicit complex derivative.
 * Discrete assumptions restrict evaluation points, not the ambient real differentiation variable. */
export function differentiateMathematicalExpression(input:unknown,variableId:string,options:MathematicalDifferentiationOptions={}):MathematicalDerivativeOutcome{
  const source=validateMathematicalAst(input),context=options.context??createMathematicalAssumptions(source);
  assertMathematicalAssumptionScope(source,context);
  if(typeof variableId!=="string"||!source.symbols.some(s=>s.id===variableId))return bad("Unknown differentiation variable.");
  const order=bounded(options.order??1,MATHEMATICAL_DIFFERENTIATION_LIMITS.maxOrder,"order");
  const maxWork=bounded(options.maxWork??DEFAULT_MATHEMATICAL_DIFFERENTIATION_BUDGET.maxWork,MATHEMATICAL_DIFFERENTIATION_LIMITS.maxWork,"work limit");
  const maxTraceChars=bounded(options.maxTraceChars??DEFAULT_MATHEMATICAL_DIFFERENTIATION_BUDGET.maxTraceChars,MATHEMATICAL_DIFFERENTIATION_LIMITS.maxTraceChars,"trace limit");
  if(options.simplify!==undefined&&typeof options.simplify!=="boolean")return bad("Invalid differentiation simplification flag.");
  const conditions:MathematicalDerivativeCondition[]=[],rules:MathematicalDerivativeRule[]=[],stages:MathematicalDerivativeStage[]=[],diagnostics:MathematicalDerivativeDiagnostic[]=[];
  let work=0,storedChars=0,current=source,activeOrder=1;
  const seenConditions=new Set<string>();
  const tick=(n=1)=>{if(work+n>maxWork)throw new DerivativeLimit();work+=n;};
  const store=(item:unknown)=>{const chars=JSON.stringify(item).length;if(storedChars+chars>maxTraceChars)throw new DerivativeLimit();storedChars+=chars;};
  const finish=(status:MathematicalDerivativeOutcome["status"]):MathematicalDerivativeOutcome=>Object.freeze({
    schemaVersion:1,status,source,variableId,order,completedOrder:stages.length,context,
    derivative:status==="value"||status==="conditional"?current:null,
    conditions:Object.freeze(conditions),rules:Object.freeze(rules),stages:Object.freeze(stages),diagnostics:Object.freeze(diagnostics),work,storedChars});
  function stop(status:MathematicalDerivativeOutcome["status"],code:MathematicalDerivativeDiagnostic["code"],message:string,path:readonly number[]):never{
    const d=Object.freeze({code,message,order:activeOrder,path:Object.freeze([...path])});store(d);diagnostics.push(d);throw new DerivativeStop(status);
  }
  function comparison(n:MathematicalNode,relation:MathematicalRelation,value:MathematicalExactValue):MathematicalTruth{
    tick();
    if(n.kind==="symbol")return checkMathematicalPredicate(context,{kind:"comparison",symbolId:n.id,relation,value});
    if(isExact(n)){
      const c=compareExact(n,value);
      return (relation==="eq"?c===0:relation==="neq"?c!==0:relation==="lt"?c<0:relation==="le"?c<=0:relation==="gt"?c>0:c>=0)?"true":"false";
    }
    if(n.kind==="negate"){
      const opposite:Record<MathematicalRelation,MathematicalRelation>={eq:"eq",neq:"neq",lt:"gt",le:"ge",gt:"lt",ge:"le"};
      return comparison(n.operand,opposite[relation],negateExact(value));
    }
    if(compareExact(value,zero)===0&&relation==="neq"){
      if(n.kind==="constant"&&(n.name==="pi"||n.name==="e"))return "true";
      if(n.kind==="power"&&integerExponent(n.exponent)&&!isInt(integerExponent(n.exponent)!,"0"))return comparison(n.base,"neq",zero);
      if(n.kind==="multiply"){
        const parts=n.args.map(a=>comparison(a,"neq",zero));
        return parts.includes("false")?"false":parts.every(t=>t==="true")?"true":"unknown";
      }
      if(n.kind==="call"&&(n.name==="exp"||n.name==="cosh"))return "true";
    }
    return "unknown";
  }
  function check(n:MathematicalNode,req:MathematicalDerivativeRequirement):MathematicalTruth{
    tick();
    if(req==="real"){
      if(n.kind==="symbol")return checkMathematicalPredicate(context,{kind:"domain",symbolId:n.id,domain:"real"});
      return isExact(n)||n.kind==="decimal"||(n.kind==="constant"&&n.name!=="i")?"true":"unknown";
    }
    if(req==="nonzero")return comparison(n,"neq",zero);
    if(req==="positive")return comparison(n,"gt",zero);
    if(req==="nonnegative")return comparison(n,"ge",zero);
    const lo=comparison(n,req==="unit-interior"?"gt":"ge",minusOne),hi=comparison(n,req==="unit-interior"?"lt":"le",one);
    return lo==="false"||hi==="false"?"false":lo==="true"&&hi==="true"?"true":"unknown";
  }
  function require(n:MathematicalNode,requirement:MathematicalDerivativeRequirement,role:MathematicalDerivativeCondition["role"],path:readonly number[],directAbs=false):void{
    // Validate/freeze the guard AST fragment (some, e.g. cos(u), are generated rather than source nodes).
    const expression=validateMathematicalAst({...source,root:n}).root,truth=check(expression,requirement);
    const key=JSON.stringify([activeOrder,role,requirement,expression]);
    if(!seenConditions.has(key)){
      const condition=Object.freeze({requirement,expression,truth,role,order:activeOrder,path:Object.freeze([...path])});
      store(condition);conditions.push(condition);seenConditions.add(key);
    }
    if(truth==="false"){
      if(role==="source-domain")stop(activeOrder===1?"undefined":"unresolved","undefined-source","Expression is outside its original or intermediate domain.",path);
      if(directAbs)stop("nondifferentiable","nondifferentiable","Absolute value has no regular derivative at zero.",path);
      stop("unresolved","unproved-boundary","Regular derivative formula is not valid at this boundary; a special-point analysis is required.",path);
    }
  }
  // These real functions have value and AD implementations only. Check before
  // constant folding so an independent, out-of-domain acosh cannot vanish.
  const numericalOnly=(name:string):name is "floor"|"sinc"|"sign"|"asinh"|"acosh" =>
    name==="floor"||name==="sinc"||name==="sign"||name==="asinh"||name==="acosh";
  // Check original definedness even for subtrees independent of the differentiation variable.
  function scan(n:MathematicalNode,path:readonly number[]):void{
    tick();
    if(n.kind==="list"||n.kind==="equation"||(n.kind==="constant"&&n.name==="i"))
      stop("unsupported","unsupported-node","Only real scalar expressions are supported by this derivative engine.",path);
    children(n).forEach((a,i)=>scan(a,[...path,i]));
    if(n.kind==="symbol")require(n,"real","required-assumption",path);
    if(n.kind==="divide")require(n.denominator,"nonzero","source-domain",[...path,1]);
    if(n.kind==="power"){
      const e=integerExponent(n.exponent);
      if(!e)stop("unsupported","unsupported-node","Only exact integer exponents are supported.",path);
      if(BigInt(e.value)<=0n)require(n.base,"nonzero","source-domain",[...path,0]);
    }
    if(n.kind==="call"){
      const a=n.args[0];
      if(numericalOnly(n.name))stop("unsupported","unsupported-node",n.name+" supports real evaluation and automatic differentiation only.",path);
      if(isNativeSpecialFunction(n.name)||isNativeBinarySpecialFunction(n.name))stop("unsupported","unsupported-node","Bounded numerical special functions use native AD; exact symbolic calculus is not certified.",path);
      switch(n.name){
        case "tan":require(call("cos",a),"nonzero","source-domain",[...path,0]);break;
        case "ln":case "log2":case "log10":require(a,"positive","source-domain",[...path,0]);break;
        case "sqrt":require(a,"nonnegative","source-domain",[...path,0]);break;
        case "asin":case "acos":require(a,"unit-interval","source-domain",[...path,0]);break;
      }
    }
  }
  let dependency=new WeakMap<object,boolean>();
  function depends(n:MathematicalNode):boolean{
    tick();const old=dependency.get(n);if(old!==undefined)return old;
    const value=n.kind==="symbol"?n.id===variableId:children(n).some(depends);dependency.set(n,value);return value;
  }
  function mark(ruleId:string,path:readonly number[]){
    const r=Object.freeze({ruleId,order:activeOrder,path:Object.freeze([...path])});store(r);rules.push(r);
  }
  function derive(n:MathematicalNode,path:readonly number[]):MathematicalNode{
    tick();
    const d=(a:MathematicalNode,i:number)=>derive(a,[...path,i]);
    if(!depends(n)){mark("constant",path);return zero;}
    switch(n.kind){
      case "symbol":mark("variable",path);return one;
      case "negate":{const a=d(n.operand,0);mark("negation",path);return neg(a);}
      case "add":{const a=n.args.map(d);mark("sum",path);return add(a);}
      case "multiply":{
        const ds=n.args.map(d),terms:MathematicalNode[]=[];
        for(let i=0;i<ds.length;i++){
          if(isInt(ds[i],"0"))continue;
          tick(n.args.length);
          terms.push(mul(n.args.map((a,j)=>j===i?ds[i]:a)));
        }
        mark("product",path);return add(terms);
      }
      case "divide":{
        const u=n.numerator,v=n.denominator,du=d(u,0),dv=d(v,1);
        mark("quotient",path);
        const numerator=add([isInt(du,"0")?zero:mul([du,v]),isInt(dv,"0")?zero:neg(mul([u,dv]))]);
        return isInt(numerator,"0")?zero:div(numerator,pow(v,two));
      }
      case "power":{
        const e=integerExponent(n.exponent)!;
        mark("integer-power",path);
        if(isInt(e,"0"))return zero;
        const db=d(n.base,0);
        if(isInt(db,"0"))return zero;
        if(isInt(e,"1"))return db;
        let exponent:MathematicalExactValue;
        try{exponent=subtractExact(e,one);}catch{throw new DerivativeLimit();}
        return mul([e,pow(n.base,exponent),db]);
      }
      case "call":{
        if(numericalOnly(n.name))return stop("unsupported","unsupported-node","No certified symbolic rule for "+n.name+".",path);
        if(isNativeBinarySpecialFunction(n.name))return stop("unsupported","unsupported-node","Binary special-function symbolic rule is not certified.",path);
        const a=n.args[0],da=d(a,0);
        // Do not infer extra derivative-domain conditions merely from a zero derivative; an
        // apparently stationary compound argument may still cross a cusp or branch boundary.
        let outer:MathematicalNode;
        switch(n.name){
          case "elliptick":case "elliptice":case "besselj0":case "besselj1":case "besseli0":case "besseli1":case "airyai":case "airybi":case "gamma":case "loggamma":case "si":case "ci":case "fresnelc":case "fresnels":case "erf":case "erfc":return stop("unsupported","unsupported-node","Special-function symbolic rule is not certified.",path);
          case "sin":outer=call("cos",a);break;
          case "cos":outer=neg(call("sin",a));break;
          case "tan":outer=div(one,pow(call("cos",a),two));break;
          case "sinh":outer=call("cosh",a);break;
          case "cosh":outer=call("sinh",a);break;
          case "tanh":outer=div(one,pow(call("cosh",a),two));break;
          case "exp":outer=call("exp",a);break;
          case "ln":outer=div(one,a);break;
          case "log2":case "log10":outer=div(one,mul([a,call("ln",I(n.name==="log2"?"2":"10"))]));break;
          case "sqrt":require(a,"positive","derivative-domain",[...path,0]);outer=div(one,mul([two,call("sqrt",a)]));break;
          case "asin":case "acos":
            require(a,"unit-interior","derivative-domain",[...path,0]);
            outer=div(one,call("sqrt",add([one,neg(pow(a,two))])));if(n.name==="acos")outer=neg(outer);break;
          case "atan":outer=div(one,add([one,pow(a,two)]));break;
          case "abs":
            require(a,"nonzero","derivative-domain",[...path,0],path.length===0&&a.kind==="symbol"&&a.id===variableId);
            outer=comparison(a,"gt",zero)==="true"?one:comparison(a,"lt",zero)==="true"?minusOne:div(a,call("abs",a));break;
        }
        mark("chain-"+n.name,path);
        // Chain factors remain in the expression unless their neutrality is exact; conditions carry the original domains.
        return mul([outer,da]);
      }
      default:return stop("unsupported","unsupported-node","Unsupported derivative node.",path);
    }
  }
  try{
    // Even an unused independent variable belongs to the ambient real calculus scope.
    require({kind:"symbol",id:variableId},"real","required-assumption",[]);
    for(activeOrder=1;activeOrder<=order;activeOrder++){
      dependency=new WeakMap();
      scan(current.root,[]);
      const candidate=derive(current.root,[]);
      let raw:MathematicalAst;
      try{raw=validateMathematicalAst({...source,root:candidate});}catch{throw new DerivativeLimit();}
      tick(1+Math.ceil(JSON.stringify(raw).length/64));
      let expression=raw,simplification:MathematicalSimplificationOutcome|undefined;
      if(options.simplify!==false){
        const remaining=maxWork-work,space=maxTraceChars-storedChars;
        if(remaining<1||space<1)throw new DerivativeLimit();
        simplification=simplifyMathematicalExpression(raw,{context,budget:{maxWork:remaining,maxStoredChars:space}});
        tick(simplification.work);
        expression=simplification.expression;
        if(simplification.status!=="fixed-point")throw new DerivativeLimit();
      }
      const stage=Object.freeze({order:activeOrder,raw,expression,...(simplification?{simplification}:{})});
      store(stage);stages.push(stage);current=expression;
    }
    return finish(conditions.some(c=>c.truth==="unknown")?"conditional":"value");
  }catch(e){
    if(e instanceof DerivativeStop)return finish(e.status);
    if(e instanceof DerivativeLimit){
      // A limit may leave no storage for diagnostics; the status is always explicit.
      const d=Object.freeze({code:"resource-limit" as const,message:"Derivative work, AST or trace limit reached.",order:activeOrder,path:Object.freeze([] as number[])});
      if(storedChars+JSON.stringify(d).length<=maxTraceChars){store(d);diagnostics.push(d);}
      return finish("limit");
    }
    throw e;
  }
}
export const partialDerivativeMathematicalExpression=differentiateMathematicalExpression;
export function gradientMathematicalExpression(input:unknown,variables:readonly string[],options:Omit<MathematicalDifferentiationOptions,"order">={}):
  readonly MathematicalDerivativeOutcome[]{
  const source=validateMathematicalAst(input);
  if(!Array.isArray(variables)||Object.getPrototypeOf(variables)!==Array.prototype||variables.length<1||
      variables.length>MATHEMATICAL_DIFFERENTIATION_LIMITS.maxGradientVariables||Reflect.ownKeys(variables).length!==variables.length+1)
    return bad("Invalid gradient variable list.");
  const ids:string[]=[];
  for(let i=0;i<variables.length;i++){
    const d=Object.getOwnPropertyDescriptor(variables,String(i));
    if(!d||!d.enumerable||!("value" in d)||typeof d.value!=="string"||ids.includes(d.value)||!source.symbols.some(s=>s.id===d.value))
      return bad("Invalid gradient variable list.");
    ids.push(d.value);
  }
  return Object.freeze(ids.map(v=>differentiateMathematicalExpression(source,v,{...options,order:1})));
}
