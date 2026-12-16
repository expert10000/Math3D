import {atlasImplicitSource} from "./atlasImplicit";
import {compileGraph2DNumericPreview} from "../mathematicalNumericPreview";
import {solveMathematicalOdeSystem,type MathematicalOdeResult,type MathematicalOdeNativeEvaluation} from "../mathematicalOde";
import type {ScientificControl} from "../mathematicalScientificSolverControl";
import type {SurfaceDocument} from "../surfaceDocument";
import type {AtlasPoint3} from "./atlasImplicitDifferential";

export type AtlasGeodesicRequest={point:AtlasPoint3;direction:AtlasPoint3;length:number};
type Sample={position:AtlasPoint3;velocity:AtlasPoint3;time:number;distanceProxy:number;speed:number;tangentError:number};
export type AtlasImplicitGeodesic={sourceHash:string;method:"native-implicit-geodesic-ivp";status:"invalid"|"unsupported"|"unconverged"|"limit"|"cancelled"|"completed";
  reason:string;request:AtlasGeodesicRequest;initialCorrection:number|null;trajectory:readonly Sample[];
  maxDistanceProxy:number|null;maxSpeedDrift:number|null;maxTangentError:number|null;ode:MathematicalOdeResult|null};
/** Integrates the ambient geodesic equation x'' = -grad(F) (v^T Hess(F) v)/||grad(F)||².
 * Initial point is locally Newton-projected, velocity projected to tangent and normalized.
 * No global shortest-path claim; accepted samples with excessive level/tangent drift are rejected. */
export function solveAtlasImplicitGeodesic(document:SurfaceDocument,request:AtlasGeodesicRequest,control:ScientificControl={}):AtlasImplicitGeodesic{
  const base={sourceHash:document.identity.structuralHash,method:"native-implicit-geodesic-ivp" as const,request};
  const empty=(status:AtlasImplicitGeodesic["status"],reason:string):AtlasImplicitGeodesic=>({...base,status,reason,initialCorrection:null,trajectory:[],maxDistanceProxy:null,maxSpeedDrift:null,maxTangentError:null,ode:null});
  const {ast,bounds}=atlasImplicitSource(document),plan=compileGraph2DNumericPreview(ast,["x","y","z"]);
  const span=Math.max(...[0,2,4].map(i=>bounds[i+1]!-bounds[i]!)),inBox=(p:readonly number[])=>p.length===3&&p.every((x,i)=>Number.isFinite(x)&&x>=bounds[2*i]!&&x<=bounds[2*i+1]!);
  const dot=(a:readonly number[],b:readonly number[])=>a.reduce((s,x,i)=>s+x*b[i]!,0);
  if(!plan)return empty("unsupported","Native real AD plan unavailable.");
  if(!inBox(request.point)||request.direction.length!==3||!request.direction.every(Number.isFinite)||!Number.isFinite(request.length)||request.length<=0||request.length>4*span)return empty("invalid","Invalid point, direction or bounded arc length.");
  function jet(p:readonly number[],maxWork=100000,deadlineMs=control.deadlineMs,signal=control.signal){
    if(!inBox(p)||control.shouldCancel?.()||signal?.aborted)return null;
    const d=plan!.differentiate({x:p[0]!,y:p[1]!,z:p[2]!},["x","y","z"],{order:2,maxWork,deadlineMs,signal});
    if(d.status!=="value"||!d.hessian)return null;
    const norm=Math.hypot(...d.gradient),hmax=Math.max(...d.hessian.flat().map(Math.abs));
    if(!(norm>64*Number.EPSILON*hmax*span)||!Number.isFinite(norm))return null;
    return {f:d.value,norm,g:d.gradient,h:d.hessian,work:d.work};
  }
  let p=[...request.point],d=jet(p);
  for(let i=0;i<8;i++){
    if(!d)return empty("unconverged","Initial point has no qualified regular level.");
    if(Math.abs(d.f)/d.norm<=1e-10*span)break;
    const correction=d.f/d.norm;
    p=p.map((x,j)=>x-correction*d!.g[j]!/d!.norm);
    if(Math.hypot(...p.map((x,j)=>x-request.point[j]!))>.03*span)return empty("unconverged","Initial projection exceeds the bounded local correction.");
    d=jet(p);
  }
  if(!d||Math.abs(d.f)/d.norm>1e-9*span)return empty("unconverged","Initial zero-level projection did not converge.");
  const normal=d.g.map(x=>x/d!.norm),projection=dot(request.direction,normal);
  let velocity=request.direction.map((x,i)=>x-projection*normal[i]!);
  const vnorm=Math.hypot(...velocity);
  if(!(vnorm>1e-10*Math.hypot(...request.direction))||!Number.isFinite(vnorm))return empty("invalid","Direction has no regular tangent component.");
  velocity=velocity.map(x=>x/vnorm);
  const samples:Sample[]=[];
  const ode=solveMathematicalOdeSystem({timeId:"s",stateIds:["x","y","z","vx","vy","vz"],initialState:[...p,...velocity],start:0,end:request.length,
    settings:{method:"adaptive-rk4",stepSize:request.length/64,maxStep:request.length/32,minStep:request.length/1e6,
      absoluteTolerance:1e-9,relativeTolerance:1e-8,maxSteps:1024,maxAttempts:2048,maxWork:2000000,maxEvaluations:20000},
    evaluateRhs:(time,state,phase,budget,c):MathematicalOdeNativeEvaluation=>{
      const position=state.slice(0,3) as unknown as AtlasPoint3,v=state.slice(3,6) as unknown as AtlasPoint3;
      const r=jet(position,budget.maxWork,c.deadlineMs,c.signal);
      if(!r)return {status:c.signal?.aborted||c.shouldCancel?.()?"cancelled":"unconverged",reason:"Chart boundary, stationary point or AD unavailable.",values:null,work:0};
      const n=r.g.map(x=>x/r.norm),hvv=dot(v,r.h.map(row=>dot(v,row))),a=n.map(x=>-x*hvv/r.norm);
      const distanceProxy=Math.abs(r.f)/r.norm,speed=Math.hypot(...v),tangentError=Math.abs(dot(n,v)),work=r.work+64;
      if(work>(budget.maxWork??0))return {status:"limit",reason:"Geodesic work budget.",values:null,work:r.work};
      if(!a.every(Number.isFinite)||!Number.isFinite(speed)||phase==="accepted"&&(distanceProxy>1e-6*span||Math.abs(speed-1)>1e-5||tangentError>1e-5))
        return {status:"unconverged",reason:"Level, unit-speed or tangency drift exceeded tolerance.",values:null,work};
      if(phase==="accepted")samples.push({position,velocity:v,time,distanceProxy,speed,tangentError});
      return {status:"value",reason:"implicit geodesic RHS",values:[...v,...a],work};
    }},control);
  const trajectory=samples.slice(0,ode.trajectory.length);
  const max=(map:(s:Sample)=>number)=>trajectory.length?Math.max(...trajectory.map(map)):null;
  return {...base,status:ode.status,reason:ode.reason,initialCorrection:Math.hypot(...p.map((x,i)=>x-request.point[i]!)),trajectory,
    maxDistanceProxy:max(s=>s.distanceProxy),maxSpeedDrift:max(s=>Math.abs(s.speed-1)),maxTangentError:max(s=>s.tangentError),ode};
}
