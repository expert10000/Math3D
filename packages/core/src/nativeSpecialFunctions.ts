/** Native real special functions, bounded binary64 numerical approximations.
 * Composite Gauss–Legendre quadrature, Airy recurrence and Lanczos Gamma; no extrapolation.
 * Returned NaN means the documented real numerical domain was not admitted.
 */
export const NATIVE_SPECIAL_FUNCTIONS=["si","ci","fresnelc","fresnels","erf","erfc","elliptick","elliptice","besselj0","besselj1","besseli0","besseli1","airyai","airybi","gamma","loggamma"] as const;
export type NativeSpecialFunction=typeof NATIVE_SPECIAL_FUNCTIONS[number];
export const NATIVE_SPECIAL_FUNCTION_DOMAINS=Object.freeze({
  si:"-64 <= x <= 64",ci:"0 < x <= 64",fresnelc:"-8 <= x <= 8",
  fresnels:"-8 <= x <= 8",erf:"-8 <= x <= 8",erfc:"-8 <= x <= 8",
  elliptick:"-4 <= m <= 0.98",elliptice:"-4 <= m <= 0.98",
  besselj0:"-24 <= x <= 24",besselj1:"-24 <= x <= 24",besseli0:"-24 <= x <= 24",besseli1:"-24 <= x <= 24",
  airyai:"-5 <= x <= 4",airybi:"-5 <= x <= 4",gamma:"0.125 <= x <= 32",loggamma:"0.125 <= x <= 32",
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
  if(!Number.isFinite(x))return false;
  switch(name){
    case "si":return Math.abs(x)<=64;
    case "ci":return x>0&&x<=64;
    case "elliptick":case "elliptice":return x>=-4&&x<=.98;
    case "besselj0":case "besselj1":case "besseli0":case "besseli1":return Math.abs(x)<=24;
    case "airyai":case "airybi":return x>=-5&&x<=4;
    case "gamma":case "loggamma":return x>=.125&&x<=32;
    default:return Math.abs(x)<=8;
  }
}
type Jet=readonly [number,number,number];
/** Complete Legendre elliptic integrals, using parameter m, not modulus k. */
function elliptic(name:"elliptick"|"elliptice",m:number,order:0|1|2){
  return integrate(t=>{
    const s=Math.sin(t)**2,q=1-m*s;
    if(name==="elliptick")return order===0?1/Math.sqrt(q):order===1?.5*s/q**1.5:.75*s*s/q**2.5;
    return order===0?Math.sqrt(q):order===1?-.5*s/Math.sqrt(q):-.25*s*s/q**1.5;
  },0,Math.PI/2,.0625);
}
/** Integral identities for integer orders zero and one; no cancellation-prone large-x series. */
function bessel(name:"besselj0"|"besselj1"|"besseli0"|"besseli1",x:number,order:0|1|2){
  const n=name.endsWith("1")?1:0,modified=name.startsWith("besseli");
  if(x===0)return order===0?(n?0:1):order===1?(n?.5:0):n?0:modified?.5:-.5;
  return integrate(t=>{
    if(modified){const c=Math.cos(t);return Math.exp(x*c)*Math.cos(n*t)*c**order;}
    const s=Math.sin(t),phase=n*t-x*s;
    return order===0?Math.cos(phase):order===1?Math.sin(phase)*s:-Math.cos(phase)*s*s;
  },0,Math.PI,.125)/Math.PI;
}
/** Entire Airy solutions of y''=xy using the coefficient recurrence and Horner evaluation. */
function airyCoefficients(a:number,b:number){
  const c=[a,b,0];
  for(let n=1;n<80;n++)c.push(c[n-1]!/((n+2)*(n+1)));
  return c;
}
const airyAi=airyCoefficients(.35502805388781723926,-.25881940379280679841);
const airyBi=airyCoefficients(.61492662744600073515,.44828835735382635791);
function airy(name:"airyai"|"airybi",x:number):Jet{
  const c=name==="airyai"?airyAi:airyBi;let y=0,d=0;
  for(let n=c.length-1;n>=0;n--){d=d*x+y;y=y*x+c[n]!;}
  return [y,d,x*y];
}
// Lanczos g=7, 9 coefficient real approximation; differentiate its log analytically.
const lanczos=[.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
function logGamma(x:number):Jet{
  // Recurrence moves the small-x tail to the well-behaved positive region.
  if(x<1){const [v,d,dd]=logGamma(x+1);return [v-Math.log(x),d-1/x,dd+1/(x*x)];}
  const z=x-1,t=z+7.5;let a=lanczos[0]!,da=0,dda=0;
  for(let i=1;i<lanczos.length;i++){const u=z+i,c=lanczos[i]!;a+=c/u;da-=c/(u*u);dda+=2*c/(u*u*u);}
  const q=da/a;
  return [.5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(a),
    Math.log(t)+(z+.5)/t-1+q,2/t-(z+.5)/(t*t)+dda/a-q*q];
}
function gamma(name:"gamma"|"loggamma",x:number):Jet{
  const [l,d,dd]=logGamma(x);
  if(name==="loggamma")return [l,d,dd];
  const v=Math.exp(l);return [v,v*d,v*(dd+d*d)];
}
const eulerGamma=.5772156649015328606,erfFactor=2/Math.sqrt(Math.PI);
export function evaluateNativeSpecialFunction(name:NativeSpecialFunction,x:number):number{
  if(!nativeSpecialFunctionInDomain(name,x))return NaN;
  switch(name){
    case "elliptick":case "elliptice":return elliptic(name,x,0);
    case "besselj0":case "besselj1":case "besseli0":case "besseli1":return bessel(name,x,0);
    case "airyai":case "airybi":return airy(name,x)[0];
    case "gamma":case "loggamma":return gamma(name,x)[0];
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
    case "elliptick":case "elliptice":return [elliptic(name,x,1),elliptic(name,x,2)];
    case "besselj0":case "besselj1":case "besseli0":case "besseli1":return [bessel(name,x,1),bessel(name,x,2)];
    case "airyai":case "airybi":{const [,d,dd]=airy(name,x);return [d,dd];}
    case "gamma":case "loggamma":{const [,d,dd]=gamma(name,x);return [d,dd];}
    case "si":return Math.abs(x)<1e-3?[1-x*x/6+x**4/120,-x/3+x**3/30-x**5/840]:[Math.sin(x)/x,(x*Math.cos(x)-Math.sin(x))/(x*x)];
    case "ci":return [Math.cos(x)/x,-Math.sin(x)/x-Math.cos(x)/(x*x)];
    case "fresnelc":return [Math.cos(Math.PI*x*x/2),-Math.PI*x*Math.sin(Math.PI*x*x/2)];
    case "fresnels":return [Math.sin(Math.PI*x*x/2),Math.PI*x*Math.cos(Math.PI*x*x/2)];
    case "erf":case "erfc":{const d=(name==="erf"?1:-1)*erfFactor*Math.exp(-x*x);return [d,-2*x*d];}
  }
}

/** Incomplete Legendre F(phi|m) and E(phi|m). Amplitude is in radians;
 * m is the parameter (not modulus); the real kernel domain avoids turning points.
 * The binary native API is also exposed through registered portable calls. */
export function evaluateNativeLegendreIncomplete(kind:"F"|"E",phi:number,m:number):number{
  if(!Number.isFinite(phi)||Math.abs(phi)>64||!Number.isFinite(m)||m< -4||m>.98)return NaN;
  if(kind!=="F"&&kind!=="E")return NaN;
  const n=Math.round(phi/Math.PI),r=phi-n*Math.PI;
  return (n?2*n*elliptic(kind==="F"?"elliptick":"elliptice",m,0):0)+integrate(t=>{const q=Math.sqrt(1-m*Math.sin(t)**2);return kind==="F"?1/q:q;},0,r,.0625);
}
