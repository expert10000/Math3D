import { parametricDot, parametricNorm, parametricScale, parametricSubtract,
  type BoundedParametricEvaluator, type ParametricPoint } from "./graph2dParametricJets";
import type { ParametricBranchInterval, ParametricPairScan, ParametricPairSeed } from "./graph2dParametricBranchCandidates";
import type { ParametricStationaryScan } from "./graph2dParametricStationary";

export type ParametricRetraceEvidence = Readonly<{ kind:"retraced-segment"; first:ParametricBranchInterval;second:ParametricBranchInterval;
  orientation:"same"|"opposite"; mappingOffset:number; samples:number; maxResidual:number; observedExtent:number;
  evidence:"candidate";diagnostics:readonly string[] }>;
export type ParametricRetraceScan = Readonly<{ intervals:readonly ParametricRetraceEvidence[]; diagnostics:readonly string[] }>;
type MapSeed={sign:1|-1;offset:number;anchor:number};

/** Trace finite affine correspondences t = sign*s + offset. Exact interval identity
 * cannot be proved by these observations. Non-affine overlaps remain unresolved.
 * Do not enumerate a continuous overlap as isolated self-intersections. */
export function traceParametricRetraces(e:BoundedParametricEvaluator,scan:ParametricPairScan,
  stationary:ParametricStationaryScan,tolerance:number):ParametricRetraceScan {
  const diagnostics=new Set<string>(),intervals:ParametricRetraceEvidence[]=[],maps:MapSeed[]=[];
  const {span,interval}=e,scale=scan.coordinateScale;
  if(!Number.isFinite(scale)||!(scale>0)||!(tolerance>0)||!Number.isFinite(tolerance))return {intervals,diagnostics:["retrace-scale-unavailable"]};
  const min=interval.includeMin?interval.min:interval.min+span*1e-8,max=interval.includeMax?interval.max:interval.max-span*1e-8;
  const resolution=Math.max(span*1e-8,32*Number.EPSILON*Math.max(Math.abs(min),Math.abs(max)));
  const add=(m:MapSeed)=>{
    if(!Number.isFinite(m.offset)||maps.some(q=>q.sign===m.sign&&Math.abs(q.offset-m.offset)<=resolution))return;
    if(maps.length>=24){diagnostics.add("retrace-map-limit");return;}maps.push(m);
  };
  // A stationary reversal is a particularly useful reflection seed. It still
  // needs finite interval matching; a cusp is not thereby inferred to retrace.
  for(const z of stationary.candidates)if(z.kind==="stationary")add({sign:-1,offset:2*z.parameter,anchor:z.parameter-span/8});
  for(const seed of scan.candidates){
    if(e.stoppedBy||e.cancelled)break;
    if(maps.length>=24){diagnostics.add("retrace-map-limit");break;}
    const s=seed.firstParameter,t=seed.secondParameter,v=e.jet(s,1).value,w=e.jet(t,1).value;
    if(!v||!w)continue;
    const n=parametricNorm(v),m=parametricNorm(w);
    if(Math.min(n,m)<=scale/span*1e-7||Math.abs(n-m)>Math.max(n,m)*.05)continue;
    const direction=parametricDot(parametricScale(v,1/n),parametricScale(w,1/m));
    if(Math.abs(direction)<.999)continue;
    const sign=direction<0?-1:1;
    // Refine only the second parameter by tangent projection, keeping it inside
    // its original branch rectangle; this never establishes a retrace by itself.
    let u=t;const p=e.point(s);if(!p)continue;
    for(let i=0;i<8;i++){
      const q=e.point(u),der=e.jet(u,1).value;if(!q||!der)break;
      const nd=parametricNorm(der);if(!(nd>0))break;
      const delta=parametricDot(parametricSubtract(q,p),parametricScale(der,1/nd))/nd;
      const next=Math.max(seed.second.min,Math.min(seed.second.max,u-delta));if(next===u)break;u=next;
    }
    const q=e.point(u);if(!q||parametricNorm(parametricSubtract(q,p))>tolerance)continue;
    add({sign,offset:u-sign*s,anchor:s});
  }
  const match=(s:number,m:MapSeed,checkDerivative:boolean)=>{
    const t=m.sign*s+m.offset;if(t<s-resolution)return null;
    const p=e.point(s),q=e.point(t);if(!p||!q)return null;
    const residual=parametricNorm(parametricSubtract(p,q));
    const floor=32*Number.EPSILON*Math.max(scale,Math.abs(p.x),Math.abs(p.y),Math.abs(q.x),Math.abs(q.y));
    if(!Number.isFinite(residual)||residual>Math.min(tolerance,floor))return null;
    if(checkDerivative){
      const v=e.jet(s,1),w=e.jet(t,1);if(!v.value||!w.value||v.method!=="symbolic-rules"||w.method!=="symbolic-rules")return null;
      const a=parametricNorm(v.value),b=parametricNorm(w.value);
      if(Math.min(a,b)<=scale/span*1e-8||parametricNorm(parametricSubtract(v.value,parametricScale(w.value,m.sign)))>Math.max(a,b)*1e-7)return null;
    }
    return {p,residual};
  };
  for(const m of maps){
    if(e.stoppedBy||e.cancelled)break;
    let lo:number,hi:number;
    if(m.sign===1){if(m.offset<=resolution)continue;lo=min;hi=max-m.offset;}
    else{lo=Math.max(min,m.offset-max);hi=Math.min(max,m.offset-min,m.offset/2);}
    if(hi-lo<=span*1e-4)continue;
    // Roundoff at a domain endpoint can move the mapped parameter just outside.
    // Nudge only if the computed correspondence actually exceeds admitted bounds.
    if(m.sign*lo+m.offset<min||m.sign*lo+m.offset>max)lo+=resolution;
    if(m.sign*hi+m.offset<min||m.sign*hi+m.offset>max)hi-=resolution;
    if(hi-lo<=span*1e-4)continue;
    const count=12, step=(hi-lo)/count;
    let group:{lo:number;hi:number;samples:number;maximum:number;start:ParametricPoint;extent:number;cells:number}|null=null;
    const flush=()=>{
      if(group&&group.cells>=2&&group.extent>Math.max(tolerance,scale*1e-8)){
        const first={min:group.lo,max:group.hi},t0=m.sign*group.lo+m.offset,t1=m.sign*group.hi+m.offset;
        if(intervals.length>=32)diagnostics.add("retrace-result-limit");
        else intervals.push({kind:"retraced-segment",first,second:{min:Math.min(t0,t1),max:Math.max(t0,t1)},orientation:m.sign===1?"same":"opposite",mappingOffset:m.offset,
          samples:group.samples,maxResidual:group.maximum,observedExtent:group.extent,evidence:"candidate",diagnostics:["finite-affine-correspondence-not-certified"]});
      }
      group=null;
    };
    // Quick independent sample near the seed; avoid spending full scans on false maps.
    const at=Math.min(hi-step*.31,Math.max(lo+step*.31,m.anchor));if(!match(at,m,true))continue;
    for(let i=0;i<count&&!e.stoppedBy&&!e.cancelled;i++){
      const a=lo+step*i,b=i===count-1?hi:lo+step*(i+1),t0=m.sign*a+m.offset,t1=m.sign*b+m.offset;
      if(!e.domainIsSafe(a,b)||!e.domainIsSafe(Math.min(t0,t1),Math.max(t0,t1))){flush();diagnostics.add("retrace-domain-gap");continue;}
      const samples=[0,.2718281828,.5,.7310585786,1].map(f=>match(a+(b-a)*f,m,f>0&&f<1));
      if(samples.some(p=>!p)){flush();continue;}
      const pp=samples[0]!.p;
      group??={lo:a,hi:b,samples:0,maximum:0,start:pp,extent:0,cells:0};
      group.hi=b;group.cells++;
      for(const row of samples){group.samples++;group.maximum=Math.max(group.maximum,row!.residual);group.extent=Math.max(group.extent,parametricNorm(parametricSubtract(row!.p,group.start)));}
    }
    flush();
  }
  if(e.stoppedBy||e.cancelled)diagnostics.add("work-limit");
  if(intervals.length)diagnostics.add("possible-retracing");
  intervals.sort((a,b)=>a.first.min-b.first.min||a.second.min-b.second.min);
  return {intervals,diagnostics:[...diagnostics]};
}

/** A matched parameter relation suppresses isolated enumeration only for
 * those parameter pairs, never for a different visit at the same coordinate. */
export function pairCoveredByRetrace(seed:Pick<ParametricPairSeed,"firstParameter"|"secondParameter">,
  retraces:readonly ParametricRetraceEvidence[],resolution:number):boolean {
  return retraces.some(r=>seed.firstParameter>=r.first.min-resolution&&seed.firstParameter<=r.first.max+resolution&&
    Math.abs(seed.secondParameter-(r.orientation==="same"?seed.firstParameter:-seed.firstParameter)-r.mappingOffset)<=resolution);
}
