import {validateMathematicalAst,type MathematicalNode} from "./mathematicalAst";
import {makeExactRational as Q,addExact,multiplyExact,divideExact,negateExact,
  validateExactMathematicalValue,type MathematicalExactValue as Exact} from "./mathematicalExactArithmetic";
import {compileMathematicalNumericExpression} from "./mathematicalNumericEvaluator";

export type ArithmeticPolicy={mode:"exact"}|{mode:"binary64"}|{mode:"decimal";places:number};
export type RoundingDirection="down"|"up"|"nearest-even";
export function decimalGrid(value:Exact,places:number,direction:RoundingDirection){
  if(!Number.isInteger(places)||places<1||places>64)throw RangeError("Use 1–64 decimal places.");
  const scale=10n**BigInt(places);
  const a=BigInt(value.kind==="integer"?value.value:value.numerator)*scale;
  const b=value.kind==="integer"?1n:BigInt(value.denominator);
  const floor=a/b-(a%b<0n?1n:0n),remainder=a-floor*b;
  const up=direction==="up"?remainder!==0n:direction==="nearest-even"&&
    (2n*remainder>b||(2n*remainder===b&&floor%2n!==0n));
  return Q(String(floor+(up?1n:0n)),String(scale));
}
type Algebra<T>={literal:(x:Exact)=>T;symbol:(id:string)=>T;add:(a:T,b:T)=>T;mul:(a:T,b:T)=>T;
  neg:(a:T)=>T;div:(a:T,b:T)=>T};
// Shared closed algebra for exact, fixed-scale decimal and enclosure requests.
export function evaluateArithmeticTree<T>(root:MathematicalNode,ops:Algebra<T>):T{
  let remaining=512;
  function visit(n:MathematicalNode):T{
    if(--remaining<0)throw RangeError("Arithmetic work limit.");
    switch(n.kind){
      case "integer":case "rational":return ops.literal(validateExactMathematicalValue(n));
      case "symbol":return ops.symbol(n.id);
      case "add":case "multiply":return n.args.map(visit).reduce(n.kind==="add"?ops.add:ops.mul);
      case "negate":return ops.neg(visit(n.operand));
      case "divide":return ops.div(visit(n.numerator),visit(n.denominator));
      case "power":{
        const power=n.exponent.kind==="integer"?Number(n.exponent.value):NaN;
        if(!Number.isInteger(power)||power<1||power>16)throw Error("Expected an integer power from 1 to 16.");
        const base=visit(n.base);
        let x=base;
        for(let i=1;i<power;i++){remaining--;x=ops.mul(x,base);}
        if(remaining<0)throw RangeError("Arithmetic work limit.");
        return x;
      }
      default:throw Error("Use exact rational inputs and arithmetic operations. Approximate literals cannot be promoted.");
    }
  }
  return visit(root);
}
export function evaluateWithPrecision(input:unknown,policy:ArithmeticPolicy,bindings:Record<string,Exact|number>={}){
  const ast=validateMathematicalAst(input);
  if(policy.mode==="binary64"){
    const values:Record<string,number>=Object.create(null);
    for(const [id,x] of Object.entries(bindings)){
      if(typeof x!=="number"||!Number.isFinite(x))throw Error("Supply binary64 bindings explicitly.");
      values[id]=x;
    }
    const result=compileMathematicalNumericExpression(ast).evaluate(values);
    if(typeof result.value!=="number"||!Number.isFinite(result.value))throw Error("Undefined binary64 result.");
    return {mode:policy.mode,exact:false,workingBits:53,value:result.value};
  }
  if(policy.mode!=="exact"&&policy.mode!=="decimal")throw Error("Unsupported arithmetic policy.");
  const round=(x:Exact)=>policy.mode==="exact"?x:decimalGrid(x,policy.places,"nearest-even");
  const value=evaluateArithmeticTree<Exact>(ast.root,{
    literal:round,symbol:id=>round(validateExactMathematicalValue(bindings[id])),
    add:(a,b)=>round(addExact(a,b)),mul:(a,b)=>round(multiplyExact(a,b)),neg:negateExact,
    div:(a,b)=>round(divideExact(a,b))
  });
  return policy.mode==="exact"?{mode:policy.mode,exact:true,value}:
    {mode:policy.mode,exact:false,places:policy.places,rounding:"nearest-even",value};
}
