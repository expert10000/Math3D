import {atlasImplicitSource,type ImplicitBox} from "./atlasImplicit";
import {compileGraph2DNumericPreview} from "../mathematicalNumericPreview";
import type {SurfaceDocument} from "../surfaceDocument";
export type AtlasPoint3=readonly [number,number,number];
const dot=(a:readonly number[],b:readonly number[])=>a.reduce((s,v,i)=>s+v*b[i]!,0);
const cross=(a:AtlasPoint3,b:AtlasPoint3):AtlasPoint3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:AtlasPoint3):AtlasPoint3=>{const n=Math.hypot(...a);return [a[0]/n,a[1]/n,a[2]/n];};
const inBox=(p:AtlasPoint3,b:ImplicitBox)=>p.length===3&&p.every((v,i)=>Number.isFinite(v)&&v>=b[2*i]!&&v<=b[2*i+1]!);
export type AtlasImplicitProbe={
  point:AtlasPoint3;sourceHash:string;
  status:"regular-level"|"near-stationary"|"undefined";
  value:number|null;gradient:AtlasPoint3|null;gradientNorm:number|null;
  normal:AtlasPoint3|null;principalDirections:readonly [AtlasPoint3,AtlasPoint3]|null;principalCurvatures:readonly [number,number]|null;
  mean:number|null;gaussian:number|null;distanceProxy:number|null;diagnostic:string;
};
/** Actual native AD gradient/Hessian; regular-point curvature is for the level through
 * the probe, not a purported zero-locus certification. Sign convention: Dn, outward sphere positive. */
export function probeAtlasImplicitSurface(document:SurfaceDocument,point:AtlasPoint3):AtlasImplicitProbe{
  const {ast,bounds}=atlasImplicitSource(document);
  const base={point,sourceHash:document.identity.structuralHash,normal:null,principalDirections:null,principalCurvatures:null,mean:null,gaussian:null,distanceProxy:null};
  const missing=(diagnostic:string):AtlasImplicitProbe=>({...base,status:"undefined",value:null,gradient:null,gradientNorm:null,diagnostic});
  if(!inBox(point,bounds))return missing("Probe outside reference box.");
  const plan=compileGraph2DNumericPreview(ast,["x","y","z"]);
  if(!plan)return missing("Native AD plan unavailable.");
  const [x,y,z]=point,result=plan.differentiate({x,y,z},["x","y","z"],{order:2});
  if(result.status!=="value"||!result.hessian)return missing(result.diagnostic?.message??"Hessian unavailable.");
  const g=result.gradient as AtlasPoint3,h=result.hessian,n=Math.hypot(...g);
  // Scale gradient threshold by local Hessian size and coordinate scale, not by an arbitrary field unit.
  const hscale=Math.max(...h.flat().map(Math.abs)),scale=Math.max(...bounds.map(Math.abs),1e-12);
  const common={...base,value:result.value,gradient:g,gradientNorm:n};
  if(n===0||!(n>64*Number.EPSILON*hscale*scale))return {...common,status:"near-stationary",diagnostic:"Near-stationary sample: normal and curvature are withheld. Not a confirmed singular point."};
  const normal=norm(g),axis:AtlasPoint3=Math.abs(normal[0])<.7?[1,0,0]:[0,1,0],u=norm(cross(normal,axis)),v=cross(normal,u);
  const form=(a:AtlasPoint3,b:AtlasPoint3)=>dot(a,h.map(row=>dot(row,b)))/n;
  const A=form(u,u),B=form(u,v),C=form(v,v),mean=(A+C)/2,delta=Math.hypot((A-C)/2,B),gaussian=A*C-B*B;
  const k1=mean-delta,k2=mean+delta,distanceProxy=Math.abs(result.value)/n;
  if(![mean,gaussian,k1,k2,distanceProxy].every(Number.isFinite))return {...common,status:"undefined",diagnostic:"Nonfinite local curvature or distance proxy."};
  const theta=.5*Math.atan2(2*B,A-C),direction=(a:number,b:number):AtlasPoint3=>[a*u[0]+b*v[0],a*u[1]+b*v[1],a*u[2]+b*v[2]];
  const principalDirections=delta>64*Number.EPSILON*Math.max(Math.abs(A),Math.abs(B),Math.abs(C),Number.MIN_VALUE)?
    [direction(-Math.sin(theta),Math.cos(theta)),direction(Math.cos(theta),Math.sin(theta))] as const:null;
  return {...common,status:"regular-level",normal,principalDirections,principalCurvatures:[k1,k2],mean,gaussian,distanceProxy,
    diagnostic:"Native AD at this sample. Curvatures use Dn on the level through the point; |F|/|gradient| is a distance proxy, not a certified bound."};
}
