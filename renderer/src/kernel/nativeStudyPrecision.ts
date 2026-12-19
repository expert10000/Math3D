import {evaluateWithPrecision,exactMathematicalDecimal,type MathematicalExactValue as Q} from "@math3d/core";
import {expression} from "./nativeExplorer";
import {exactText} from "./rationalStudy";

// Recover the binary value exactly before subtracting. A double conversion of
// the exact reference would lose the very error this inspector should expose.
function ratio(x:Q|number):[bigint,bigint]{
  if(typeof x!=="number")return x.kind==="integer"?[BigInt(x.value),1n]:[BigInt(x.numerator),BigInt(x.denominator)];
  const data=new DataView(new ArrayBuffer(8));data.setFloat64(0,x);
  const bits=data.getBigUint64(0),exp=Number((bits>>52n)&2047n);
  const significand=(bits&((1n<<52n)-1n))+(exp?1n<<52n:0n);
  const shift=BigInt((exp||1)-1075),signed=x<0?-significand:significand;
  return shift>=0n?[signed<<shift,1n]:[signed,1n<<(-shift)];
}
const magnitude=(n:bigint)=>n<0n?-n:n;
function fraction(n:bigint,d:bigint){
  let a=magnitude(n),b=magnitude(d);
  while(b)[a,b]=[b,a%b];
  return b===0n&&magnitude(d)===a?String(magnitude(n)/a):String(magnitude(n)/a)+"/"+String(magnitude(d)/a);
}
export function precisionStudy(text:string,point:string,places:number){
  const ast=expression(text,["x"]),x=exactMathematicalDecimal(point);
  const reference=evaluateWithPrecision(ast,{mode:"exact"},{x}).value;
  const rounded=evaluateWithPrecision(ast,{mode:"decimal",places},{x}).value;
  const binary=evaluateWithPrecision(ast,{mode:"binary64"},{x:Number(point)}).value;
  if(typeof reference==="number")throw Error("Exact reference unavailable.");
  const [a,b]=ratio(reference);
  const inspect=(label:string,value:Q|number)=>{
    const [n,d]=ratio(value),delta=n*b-a*d;
    return {label,value:typeof value==="number"?String(value):exactText(value),
      absolute:fraction(delta,d*b),relative:a===0n?"undefined at zero":fraction(delta,d*a)};
  };
  return {reference:exactText(reference),rows:[inspect("Decimal · "+places+" places",rounded),inspect("Binary64",binary)]};
}
