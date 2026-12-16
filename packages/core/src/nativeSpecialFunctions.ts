/** Native real special functions, bounded binary64 numerical approximations.
 * Composite 16-point Gauss–Legendre quadrature; no asymptotic extrapolation.
 * Returned NaN means the documented real numerical domain was not admitted.
 */
export const NATIVE_SPECIAL_FUNCTIONS=["si","ci","fresnelc","fresnels","erf","erfc"] as const;
export type NativeSpecialFunction=typeof NATIVE_SPECIAL_FUNCTIONS[number];
export const NATIVE_SPECIAL_FUNCTION_DOMAINS=Object.freeze({
  si:"-64 <= x <= 64",ci:"0 < x <= 64",fresnelc:"-8 <= x <= 8",
  fresnels:"-8 <= x <= 8",erf:"-8 <= x <= 8",erfc:"-8 <= x <= 8",
});
const nodes=[.09501250983763744,.2816035507792589,.4580167776572274,.6178762444026438,
  .755404408355003,.8656312023878318,.9445750230732326,.9894009349916499];
const weights=[.1894506104550685,.1826034150449236,.16915651939500254,.14959598881657673,
  .12462897125553387,.09515851168249278,.06225352393864789,.027152459411754095];
function integrate(fn:(x:number)=>number,a:number,b:number,width:number){
  if(a===b)return 0;
  const n=Math.max(1,Math.ceil(Math.abs(b-a)/width)),h=(b-a)/n;
  let sum=0,correction=0;
  for(let k=0;k<n;k++){
    const m=a+(k+.5)*h;let local=0;
    for(let i=0;i<8;i++){const d=h*.5*nodes[i]!;local+=weights[i]!*(fn(m-d)+fn(m+d));}
    const term=local*h*.5-correction,next=sum+term;correction=(next-sum)-term;sum=next;
  }
  return sum;
}
const isSpecial=new Set<string>(NATIVE_SPECIAL_FUNCTIONS);
export const isNativeSpecialFunction=(name:string):name is NativeSpecialFunction=>isSpecial.has(name);
export function nativeSpecialFunctionInDomain(name:NativeSpecialFunction,x:number){
  return Number.isFinite(x)&&(name==="si"?Math.abs(x)<=64:name==="ci"?x>0&&x<=64:Math.abs(x)<=8);
}
const eulerGamma=.5772156649015328606,erfFactor=2/Math.sqrt(Math.PI);
export function evaluateNativeSpecialFunction(name:NativeSpecialFunction,x:number):number{
  if(!nativeSpecialFunctionInDomain(name,x))return NaN;
  switch(name){
    case "si":return integrate(t=>t===0?1:Math.sin(t)/t,0,x,2);
    case "ci":return eulerGamma+Math.log(x)+integrate(t=>t===0?0:-2*Math.sin(t/2)**2/t,0,x,2);
    case "fresnelc":return integrate(t=>Math.cos(Math.PI*t*t/2),0,x,.125);
    case "fresnels":return integrate(t=>Math.sin(Math.PI*t*t/2),0,x,.125);
    case "erf":return erfFactor*integrate(t=>Math.exp(-t*t),0,x,.5);
    // Direct upper-tail quadrature avoids subtractive cancellation near +8.
    case "erfc":return x<0?2-evaluateNativeSpecialFunction("erfc",-x):x===0?1:erfFactor*integrate(t=>Math.exp(-t*t),x,12,.25);
  }
}
export const nativeSpecialFunctions=Object.freeze(Object.fromEntries(NATIVE_SPECIAL_FUNCTIONS.map(name=>[name,(x:number)=>evaluateNativeSpecialFunction(name,x)])) as Record<NativeSpecialFunction,(x:number)=>number>);
/** First and second real derivatives, including the removable Si limit. */
export function nativeSpecialFunctionDerivatives(name:NativeSpecialFunction,x:number):readonly [number,number]{
  if(!nativeSpecialFunctionInDomain(name,x))return [NaN,NaN];
  switch(name){
    case "si":return Math.abs(x)<1e-3?[1-x*x/6+x**4/120,-x/3+x**3/30-x**5/840]:[Math.sin(x)/x,(x*Math.cos(x)-Math.sin(x))/(x*x)];
    case "ci":return [Math.cos(x)/x,-Math.sin(x)/x-Math.cos(x)/(x*x)];
    case "fresnelc":return [Math.cos(Math.PI*x*x/2),-Math.PI*x*Math.sin(Math.PI*x*x/2)];
    case "fresnels":return [Math.sin(Math.PI*x*x/2),Math.PI*x*Math.cos(Math.PI*x*x/2)];
    case "erf":case "erfc":{const d=(name==="erf"?1:-1)*erfFactor*Math.exp(-x*x);return [d,-2*x*d];}
  }
}
