import {evaluateNativeLegendreIncomplete,evaluateNativeSpecialFunction} from "./nativeSpecialFunctions";
import * as C from "./complexArithmetic";

/** Bounded real Bessel functions: nonnegative real order and x <= 8,
 * plus signed integer orders and signed arguments through |x| <= 24.
 * The positive I series avoids cancellation; large integer J uses quadrature. */
export function evaluateNativeBessel(kind:"J"|"I",nu:number,x:number):number{
  if(!Number.isFinite(nu)||!Number.isFinite(x)||Math.abs(nu)>16||!["J","I"].includes(kind))return NaN;
  if(Number.isInteger(nu)&&Math.abs(x)<=24){
    const n=Math.abs(nu),arg=Math.abs(x),sign=(kind==="J"&&nu<0&&n%2?-1:1)*(x<0&&n%2?-1:1);
    // For small arguments use the series to avoid cancellation at high integer orders.
    if(arg>8&&kind==="J"){
      let sum=0;
      const N=512;
      for(let j=0;j<N;j++){const t=2*Math.PI*(j+.5)/N;
        sum+=Math.cos(n*t-arg*Math.sin(t));}
      return sign*sum/N;
    }
    if(x<0||nu<0)return sign*evaluateNativeBessel(kind,n,arg);
  }
  if(nu<0||x<0||x>8&&!(kind==="I"&&Number.isInteger(nu)&&x<=24))return NaN;
  if(x===0)return nu===0?1:0;
  let term=Math.exp(nu*Math.log(x/2)-evaluateNativeSpecialFunction("loggamma",nu+1)),sum=term,correction=0;
  const ratio=(kind==="J"?-1:1)*x*x/4;
  for(let k=1;k<=128;k++){
    term*=ratio/(k*(nu+k));
    const a=term-correction,b=sum+a;correction=(b-sum)-a;sum=b;
    if(Math.abs(term)<2e-16*Math.max(Math.abs(sum),Math.abs(term),1e-300)&&k>Math.abs(x)+4)return sum;
  }
  return NaN;
}
/** Jacobi amplitude inversion on the real axis. The quarter-period reduction
 * preserves signs and avoids computing a long integral in each Newton step. */
const jacobiCache=new Map<string,Readonly<{sn:number;cn:number;dn:number;amplitude:number;epsilon:number}>>();
export function evaluateNativeJacobi(u:number,m:number){
  if(!Number.isFinite(u)||Math.abs(u)>128||!Number.isFinite(m)||m<0||m>.98)return null;
  const key=u+":"+m,old=jacobiCache.get(key);if(old)return old;
  const K=evaluateNativeSpecialFunction("elliptick",m),E=evaluateNativeSpecialFunction("elliptice",m);
  const periods=Math.floor((u+K)/(2*K)),r=u-2*K*periods;
  let lo=-Math.PI/2,hi=Math.PI/2,phi=r*Math.PI/(2*K);
  for(let j=0;j<20;j++){
    const f=evaluateNativeLegendreIncomplete("F",phi,m)-r;
    if(Math.abs(f)<4e-15)break;
    if(f<0)lo=phi;else hi=phi;
    const candidate=phi-f*Math.sqrt(1-m*Math.sin(phi)**2);
    phi=candidate>lo&&candidate<hi?candidate:(lo+hi)/2;
  }
  const sign=periods%2===0?1:-1,sn=sign*Math.sin(phi),cn=sign*Math.cos(phi),dn=Math.sqrt(1-m*sn*sn);
  const epsilon=2*periods*E+evaluateNativeLegendreIncomplete("E",phi,m);
  const result=Object.freeze({sn,cn,dn,amplitude:periods*Math.PI+phi,epsilon});
  if(jacobiCache.size>=256)jacobiCache.delete(jacobiCache.keys().next().value!);jacobiCache.set(key,result);return result;
}

/** Square-lattice zeta and P on the reduced period square. Fourier series with
 * q^2=exp(-2pi); 24 terms, uniformly rapidly convergent for |Im z|<=1/2.
 * Reduction restores the zeta quasi-periods (pi, -i*pi). */
export function evaluateNativeSquareWeierstrass(u:number,v:number){
  if(!Number.isFinite(u)||!Number.isFinite(v)||Math.abs(u)>4||Math.abs(v)>4)return null;
  const a=Math.round(u),b=Math.round(v),x=u-a,y=v-b;
  if(Math.hypot(x,y)<.025)return null;
  const z=C.C(Math.PI*x,Math.PI*y),s=C.sin(z),c=C.cos(z);
  let zeta=C.add(C.C(Math.PI*u,-Math.PI*v+2*Math.PI*y),C.scale(C.div(c,s),Math.PI));
  let p=C.add(C.C(-Math.PI),C.scale(C.div(C.C(1),C.mul(s,s)),Math.PI**2));
  for(let n=1;n<=24;n++){
    const q=Math.exp(-2*Math.PI*n),w=q/(1-q),angle=C.scale(z,2*n);
    zeta=C.add(zeta,C.scale(C.sin(angle),4*Math.PI*w));
    p=C.add(p,C.scale(C.cos(angle),-8*Math.PI**2*n*w));
  }
  return {zeta,p};
}
/** Gray square-period Costa formula. Translation constants are omitted (only
 * origin changes); use exact square-lattice half-period invariant e1. */
let lastCosta:{u:number;v:number;point:readonly [number,number,number]}|undefined;
export function evaluateNativeCosta(u:number,v:number):readonly [number,number,number]|null{
  if(!Number.isFinite(u)||!Number.isFinite(v)||Math.abs(u)>4||Math.abs(v)>4)return null;
  u-=Math.floor(u);v-=Math.floor(v);
  if(lastCosta?.u===u&&lastCosta.v===v)return lastCosta.point;
  const z=evaluateNativeSquareWeierstrass(u,v),r=evaluateNativeSquareWeierstrass(u-.5,v),s=evaluateNativeSquareWeierstrass(u,v-.5);
  if(!z||!r||!s)return null;
  const e1=6.875185818020372;
  const d=C.scale(C.sub(r.zeta,s.zeta),Math.PI/(2*e1));
  const x=(-z.zeta.re+Math.PI*u+d.re)/2,y=(z.zeta.im+Math.PI*v+d.im)/2;
  const ratio=C.div(C.sub(z.p,C.C(e1)),C.add(z.p,C.C(e1)));
  const height=Math.sqrt(2*Math.PI)/4*Math.log(Math.hypot(ratio.re,ratio.im));
  if(![x,y,height].every(Number.isFinite))return null;const point=Object.freeze([x,y,height] as const);lastCosta={u,v,point};return point;
}
export const NATIVE_BINARY_SPECIAL_FUNCTIONS=["besselj","besseli","ellipticf","ellipticeinc","jacobisn","jacobicn","jacobidn","jacobiam","jacobiepsilon","costax","costay","costaz"] as const;
export type NativeBinarySpecialFunction=typeof NATIVE_BINARY_SPECIAL_FUNCTIONS[number];
const names=new Set<string>(NATIVE_BINARY_SPECIAL_FUNCTIONS);
export const isNativeBinarySpecialFunction=(name:string):name is NativeBinarySpecialFunction=>names.has(name);
export function evaluateNativeBinarySpecialFunction(name:NativeBinarySpecialFunction,a:number,b:number):number{
  switch(name){
    case "besselj":return evaluateNativeBessel("J",a,b);
    case "besseli":return evaluateNativeBessel("I",a,b);
    case "ellipticf":return evaluateNativeLegendreIncomplete("F",a,b);
    case "ellipticeinc":return evaluateNativeLegendreIncomplete("E",a,b);
    case "jacobisn":return evaluateNativeJacobi(a,b)?.sn??NaN;
    case "jacobicn":return evaluateNativeJacobi(a,b)?.cn??NaN;
    case "jacobidn":return evaluateNativeJacobi(a,b)?.dn??NaN;
    case "jacobiam":return evaluateNativeJacobi(a,b)?.amplitude??NaN;
    case "jacobiepsilon":return evaluateNativeJacobi(a,b)?.epsilon??NaN;
    case "costax":case "costay":case "costaz":return evaluateNativeCosta(a,b)?.[name==="costax"?0:name==="costay"?1:2]??NaN;
  }
}
export const nativeBinarySpecialFunctions=Object.freeze(Object.fromEntries(NATIVE_BINARY_SPECIAL_FUNCTIONS.map(name=>[name,(a:number,b:number)=>evaluateNativeBinarySpecialFunction(name,a,b)])) as Record<NativeBinarySpecialFunction,(a:number,b:number)=>number>);

/** Analytic first and second derivatives in the dominant variable only.
 * Bessel: argument x at fixed order; Jacobi and Legendre: first argument at
 * fixed parameter m. Other partials and Costa coordinate AD are withheld. */
export function nativeBinarySpecialFunctionArgumentDerivatives(name:NativeBinarySpecialFunction,a:number,b:number):
  {argument:0|1;first:number;second:number}|null{
  const f=evaluateNativeBinarySpecialFunction(name,a,b);
  if(!Number.isFinite(f))return null;
  if(name==="ellipticf"||name==="ellipticeinc"){
    const q=1-b*Math.sin(a)**2,d=Math.sqrt(q),t=b*Math.sin(a)*Math.cos(a);
    return {argument:0,first:name==="ellipticf"?1/d:d,second:name==="ellipticf"?t/(q*d):-t/d};
  }
  if(name==="besselj"||name==="besseli"){
    const nu=a,x=b,modified=name==="besseli";
    if(x===0||Math.abs(nu)>15||Math.abs(x)>8&&!Number.isInteger(nu))return null;
    const adjacent=evaluateNativeBessel(modified?"I":"J",nu+1,x);
    const first=nu/x*f+(modified?adjacent:-adjacent);
    return {argument:1,first,second:-first/x+(nu*nu/(x*x)+(modified?1:-1))*f};
  }
  if(name.startsWith("jacobi")){
    const j=evaluateNativeJacobi(a,b);if(!j)return null;
    const {sn:s,cn:c,dn:d}=j;
    switch(name){
      case "jacobisn":return {argument:0,first:c*d,second:-s*(d*d+b*c*c)};
      case "jacobicn":return {argument:0,first:-s*d,second:c*(b*s*s-d*d)};
      case "jacobidn":return {argument:0,first:-b*s*c,second:-b*d*(c*c-s*s)};
      case "jacobiam":return {argument:0,first:d,second:-b*s*c};
      case "jacobiepsilon":return {argument:0,first:d*d,second:-2*b*d*s*c};
    }
  }
  return null;
}
