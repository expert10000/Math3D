import {evaluateNativeCosta,evaluateNativeJacobi} from "../nativeSpecialFunctionsBinary";
import {evaluateNativeSpecialFunction} from "../nativeSpecialFunctions";
import type {AtlasPoint3} from "./atlasImplicitDifferential";

/** A square torus with three disjoint square neighborhoods of the punctures
 * removed. Shared seam vertices are indexed modulo n, not tolerance-welded.
 * This is a finite truncation of Costa, not a closed surface or proof of embedding. */
export function createAtlasCostaPeriodMesh(n=48,scale=1){
  if(!Number.isInteger(n)||n<16||n>96||n%4!==0||!Number.isFinite(scale)||scale<=0||scale>1e4)throw Error("Invalid Costa period mesh resolution or scale.");
  const hole=Math.max(1,Math.ceil(n*.055)),punctures=[[0,0],[n/2,0],[0,n/2]];
  const distance=(x:number,y:number)=>Math.min(Math.abs(x-y),n-Math.abs(x-y));
  const indices:number[]=[],positions:number[]=[],ids=new Map<number,number>();
  function vertex(i:number,j:number):number{
    i%=n;j%=n;const key=i*n+j,old=ids.get(key);if(old!==undefined)return old;
    const p=evaluateNativeCosta(i/n,j/n);if(!p)throw Error("Unqualified Costa sample near puncture.");
    const id=positions.length/3;positions.push(...p.map(x=>scale*x));ids.set(key,id);return id;
  }
  let removed=0;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    if(punctures.some(([a,b])=>distance(i+.5,a!)<hole&&distance(j+.5,b!)<hole)){removed++;continue;}
    const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+1,j+1),d=vertex(i,j+1);
    indices.push(a,b,c,a,c,d);
  }
  return {method:"costa-square-period-truncation" as const,positions:Float32Array.from(positions),indices:Uint32Array.from(indices),n,scale,
    punctures:3,removedCells:removed,periods:[[1,0],[0,1]],parameterHoleHalfWidth:hole/n,
    scope:"Finite periodic parameter mesh with three excised end neighborhoods; not an embedding certificate."};
}
/** Circle-foliated Riemann example, with signed radius on regular bands.
 * Poles of cn are omitted. After the half-period of cn, the same circle is
 * obtained by shifting v by pi and translating in R³. */
export function atlasRiemannPeriod(scale=1){
  if(!Number.isFinite(scale)||scale<=0||scale>1e4)throw Error("Invalid Riemann scale.");
  const K=evaluateNativeSpecialFunction("elliptick",.5),E=evaluateNativeSpecialFunction("elliptice",.5);
  return {parameterPeriod:Math.sqrt(2)*K,angleShift:Math.PI,translation:[scale*Math.sqrt(2)*(K-2*E),0,scale*Math.sqrt(2)*K] as AtlasPoint3,
    scope:"Analytic period relation for regular circle charts; asymptotic plane transitions remain unmeshed."};
}
export function sampleAtlasRiemannPeriod(u:number,v:number,scale=1):AtlasPoint3|null{
  if(!Number.isFinite(u)||!Number.isFinite(v)||!Number.isFinite(scale)||scale<=0||scale>1e4||Math.abs(v)>128)return null;
  const t=Math.sqrt(2)*u,j=evaluateNativeJacobi(t,.5);
  if(!j||Math.abs(j.cn)<.025)return null;
  const center=Math.sqrt(2)*(j.sn*j.dn/j.cn-j.epsilon+t/2);
  return [scale*(center+Math.cos(v)/j.cn),scale*Math.sin(v)/j.cn,scale*u];
}
