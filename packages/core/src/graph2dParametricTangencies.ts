import { parametricDet, parametricDot, parametricNorm, parametricScale, parametricSubtract,
  type BoundedParametricEvaluator, type ParametricPoint } from "./graph2dParametricJets";
import { parametricNormalGraphJets } from "./graph2dParametricContactJets";
import type { ParametricBranchInterval, ParametricPairSeed, ParametricPairScan } from "./graph2dParametricBranchCandidates";

export type ParametricRegularPairEvidence = Readonly<{ kind:"transverse"|"tangential-touch"|"tangential-cross"|"unresolved";
  firstParameter:number;secondParameter:number;point:ParametricPoint;residual:number;tangentSine:number|null;
  normalGap:number|null;contactOrder:2|3|4|null;gapSamples:readonly number[];
  evidence:"numerically-supported"|"candidate";diagnostics:readonly string[] }>;
export type ParametricRegularPairResult = Readonly<{ events:readonly ParametricRegularPairEvidence[];
  status:"complete"|"incomplete";diagnostics:readonly string[];refined:number }>;
const clamp=(t:number,b:ParametricBranchInterval)=>Math.max(b.min,Math.min(b.max,t));
type Pair = {s:number;t:number;p:ParametricPoint;q:ParametricPoint;v:ParametricPoint;w:ParametricPoint;
  speed1:number;speed2:number;d:ParametricPoint;residual:number;sine:number};

/** PS-05 regular-branch refinement. A numeric contact is not a proof of exact equality.
 * For quadratic tangency solve matching tangent coordinate + parallel tangent conditions,
 * then independently check the normal gap at two scales. Higher-order roots use
 * graph-jet derivative equations; retracing is not inferred by this routine. */
export function refineParametricRegularPairs(e:BoundedParametricEvaluator, scan:ParametricPairScan,
  tolerance:number):ParametricRegularPairResult {
  if(!Number.isFinite(tolerance)||tolerance<=0)throw new RangeError("Invalid coordinate tolerance.");
  const scale=scan.coordinateScale, span=e.span, diagnostics=new Set(scan.diagnostics),events:ParametricRegularPairEvidence[]=[];
  if(!Number.isFinite(scale)||!(scale>0))return {events,status:"incomplete",diagnostics:[...diagnostics,"precision-floor"],refined:0};
  const parameterEpsilon=Math.max(span*1e-9,16*Number.EPSILON*Math.max(Math.abs(e.interval.min),Math.abs(e.interval.max)));
  const read=(s:number,t:number):Pair|null=>{
    if(t-s<=parameterEpsilon)return null;
    const p=e.point(s),q=e.point(t),vj=e.jet(s,1),wj=e.jet(t,1),v=vj.value,w=wj.value;
    if(!p||!q||!v||!w||vj.method!=="symbolic-rules"||wj.method!=="symbolic-rules")return null;
    const speed1=parametricNorm(v),speed2=parametricNorm(w);
    if(!Number.isFinite(speed1)||!Number.isFinite(speed2)||Math.min(speed1,speed2)<=scale/span*1e-8)return null;
    const d=parametricSubtract(p,q),residual=parametricNorm(d);
    const sine=parametricDet(parametricScale(v,1/speed1),parametricScale(w,1/speed2));
    return Number.isFinite(residual)&&Number.isFinite(sine)?{s,t,p,q,v,w,speed1,speed2,d,residual,sine}:null;
  };
  const precision=(z:Pair)=>64*Number.EPSILON*Math.max(scale,Math.abs(z.p.x),Math.abs(z.p.y),Math.abs(z.q.x),Math.abs(z.q.y));
  const event=(z:Pair,kind:ParametricRegularPairEvidence["kind"],normalGap:number|null,gapSamples:readonly number[]=[],notes:readonly string[]=[],order:2|3|4|null=null):ParametricRegularPairEvidence=>({
    kind,firstParameter:z.s,secondParameter:z.t,point:{x:z.p.x+(z.q.x-z.p.x)/2,y:z.p.y+(z.q.y-z.p.y)/2},residual:z.residual,
    tangentSine:Math.abs(z.sine),normalGap,contactOrder:order,gapSamples,
    evidence:kind==="unresolved"?"candidate":"numerically-supported",diagnostics:notes });
  // Residual alone is insufficient near a stationary branch: its coordinate error
  // can correspond to a much larger parameter error. Use a local conditioning
  // indicator and acceleration to avoid promoting such mixed meetings to regular nodes.
  const regularAtResolution=(z:Pair):boolean=>{
    const a=e.jet(z.s,2).value,b=e.jet(z.t,2).value;
    if(!a||!b)return false;
    const uncertainty=(precision(z)+z.residual)/Math.abs(z.sine);
    return z.speed1>8*parametricNorm(a)*uncertainty/z.speed1&&
      z.speed2>8*parametricNorm(b)*uncertainty/z.speed2;
  };
  const solveTransverse=(seed:ParametricPairSeed,initial:Pair):Pair|null=>{
    let z=initial;
    for(let i=0;i<32&&!e.stoppedBy&&!e.cancelled;i++){
      if(z.residual<=Math.min(tolerance,precision(z)*.125)&&Math.abs(z.sine)>1e-4&&precision(z)<=tolerance&&regularAtResolution(z))return z;
      if(Math.abs(z.sine)<1e-12)break;
      const a=parametricScale(z.v,1/z.speed1),b=parametricScale(z.w,1/z.speed2);
      const ds=-parametricDet(z.d,b)/(z.sine*z.speed1),dt=-parametricDet(z.d,a)/(z.sine*z.speed2);
      let next:Pair|null=null;
      for(const lambda of [1,.5,.25,.125]){
        const s=clamp(z.s+lambda*ds,seed.first),t=clamp(z.t+lambda*dt,seed.second);
        if(s===z.s&&t===z.t)continue;
        const candidate=read(s,t);if(candidate&&candidate.residual<z.residual){next=candidate;break;}
      }
      if(!next)break;z=next;
    }
    return null;
  };
  const solveParallel=(seed:ParametricPairSeed,initial:Pair):Pair|null=>{
    let z=initial;
    // Fixed projection avoids moving equations during refinement.
    const direction=parametricScale(initial.v,1/initial.speed1);
    const objective=(p:Pair)=>Math.hypot(parametricDot(direction,p.d)/scale,p.sine);
    for(let i=0;i<24&&!e.stoppedBy&&!e.cancelled;i++){
      const a=e.jet(z.s,2),b=e.jet(z.t,2);
      if(!a.value||!b.value||a.method!=="symbolic-rules"||b.method!=="symbolic-rules")return null;
      const f=parametricDot(direction,z.d)/scale,g=z.sine;
      const v=parametricScale(z.v,1/z.speed1),w=parametricScale(z.w,1/z.speed2);
      const an=parametricScale(a.value,1/z.speed1),bn=parametricScale(b.value,1/z.speed2);
      const j11=parametricDot(direction,z.v)/scale,j12=-parametricDot(direction,z.w)/scale;
      const j21=parametricDet(an,w)-g*parametricDot(v,an),j22=parametricDet(v,bn)-g*parametricDot(w,bn);
      const determinant=j11*j22-j12*j21;
      if(!Number.isFinite(determinant)||Math.abs(determinant)<=1e-12*Math.hypot(j11,j12)*Math.hypot(j21,j22))break;
      const ds=(-f*j22+g*j12)/determinant,dt=(-g*j11+f*j21)/determinant;
      let next:Pair|null=null;
      for(const lambda of [1,.5,.25,.125]){
        const s=clamp(z.s+lambda*ds,seed.first),t=clamp(z.t+lambda*dt,seed.second);
        if(s===z.s&&t===z.t)continue;
        const candidate=read(s,t);if(candidate&&objective(candidate)<objective(z)){next=candidate;break;}
      }
      if(!next)break;z=next;
    }
    return Math.abs(z.sine)<=1e-8&&Math.abs(parametricDot(direction,z.d))<=precision(z)?z:null;
  };
  // For a higher-order zero, g′=0 is rank-deficient. Instead solve g″=0 or
  // g‴=0 together with equal tangent coordinate, using the next graph jet.
  const solveHigher=(seed:ParametricPairSeed,initial:Pair,order:3|4):Pair|null=>{
    const direction=parametricScale(initial.v,1/initial.speed1),k=order-1;
    const factor=scale**(k-1);
    const values=(z:Pair)=>{
      const a=parametricNormalGraphJets(e,z.s,direction,order),b=parametricNormalGraphJets(e,z.t,direction,order);
      if(!a||!b)return null;
      const f=parametricDot(direction,z.d)/scale,g=(a[k]!-b[k]!)*factor;
      const j11=parametricDot(direction,z.v)/scale,j12=-parametricDot(direction,z.w)/scale;
      const j21=a[order]!*parametricDot(direction,z.v)*factor,j22=-b[order]!*parametricDot(direction,z.w)*factor;
      return [f,g,j11,j12,j21,j22].every(Number.isFinite)?{f,g,j11,j12,j21,j22}:null;
    };
    let z=initial;
    for(let i=0;i<20&&!e.stoppedBy&&!e.cancelled;i++){
      const m=values(z);if(!m)return null;
      const {f,g,j11,j12,j21,j22}=m,det=j11*j22-j12*j21;
      if(!Number.isFinite(det)||Math.abs(det)<=1e-12*Math.hypot(j11,j12)*Math.hypot(j21,j22))break;
      const ds=(-f*j22+g*j12)/det,dt=(-g*j11+f*j21)/det;
      if(!Number.isFinite(ds)||!Number.isFinite(dt))break;
      let next:Pair|null=null;
      for(const lambda of [1,.5,.25,.125]){
        const s=clamp(z.s+lambda*ds,seed.first),t=clamp(z.t+lambda*dt,seed.second);
        if(s===z.s&&t===z.t)continue;
        const candidate=read(s,t),q=candidate&&values(candidate);
        if(candidate&&q&&Math.hypot(q.f,q.g)<Math.hypot(f,g)){next=candidate;break;}
      }
      if(!next)break;z=next;
    }
    return Math.abs(z.sine)<=1e-8&&Math.abs(parametricDot(direction,z.d))<=precision(z)?z:null;
  };
  // Invert the projection independently on each regular branch using a checked bracket.
  const verifyTouch=(seed:ParametricPairSeed,z:Pair,order:2|3|4=2):ParametricRegularPairEvidence|null=>{
    if(z.residual>tolerance||precision(z)>tolerance)return null;
    const tangent=parametricScale(z.v,1/z.speed1),normal={x:-tangent.y,y:tangent.x};
    const gap=parametricDot(normal,z.d);
    // Conservative promotion: a tiny but measured nonzero normal separation is unresolved,
    // unless it lies at the second-order roundoff of tangent-coordinate matching.
    // This intentionally declines some true contacts whose floating values cannot establish coincidence.
    const proj=parametricDot(tangent,z.d),gapLimit=128*Number.EPSILON**2*scale;
    if(Math.abs(gap)>gapLimit)return event(z,"unresolved",gap,[],["tangency-gap-unresolved"]);
    const v1=parametricDot(tangent,z.v),v2=parametricDot(tangent,z.w);
    if(Math.min(Math.abs(v1),Math.abs(v2))<=scale/span*1e-8)return null;
    const a=parametricNormalGraphJets(e,z.s,tangent,order),b=parametricNormalGraphJets(e,z.t,tangent,order);
    if(!a||!b)return null;
    const coefficient=a[order]!-b[order]!, normalized=coefficient*scale**(order-1);
    if(!Number.isFinite(normalized)||Math.abs(normalized)<1e-6||Math.abs(proj)>precision(z))
      return event(z,"unresolved",gap,[],["higher-order-or-overlap-unresolved"]);
    // If any lower-order normal graph coefficient is materially nonzero, this
    // is not evidence for the requested order; do not infer order from ratios alone.
    for(let k=2;k<order;k++){
      const lower=(a[k]!-b[k]!)*scale**(k-1);
      if(!Number.isFinite(lower)||Math.abs(lower)>1e-8*Math.max(1,Math.abs(normalized)))
        return event(z,"unresolved",gap,[],["lower-order-jet-disagreement"]);
    }
    const projection=(p:ParametricPoint)=>parametricDot(tangent,parametricSubtract(p,z.p));
    const projected=(t:number)=>{const p=e.point(t);return p?projection(p):null;};
    const range=(b:ParametricBranchInterval)=>{
      if(!e.domainIsSafe(b.min,b.max))return null;
      const v=[b.min,(b.min+b.max)/2,b.max].map(t=>e.jet(t,1).value);
      if(v.some(p=>!p))return null;
      const slopes=v.map(p=>parametricDot(tangent,p!));
      if(slopes.some(s=>Math.abs(s)<=scale/span*1e-8||Math.sign(s)!==Math.sign(slopes[0]!)))return null;
      const l=projected(b.min),r=projected(b.max);return l===null||r===null?null:[Math.min(l,r),Math.max(l,r)] as const;
    };
    const r1=range(seed.first),r2=range(seed.second);
    if(!r1||!r2)return event(z,"unresolved",gap,[],["projection-unresolved"]);
    const h=.125*Math.min(-Math.max(r1[0],r2[0]),Math.min(r1[1],r2[1]));
    if(!(h>precision(z)*128))return event(z,"unresolved",gap,[],["one-sided-or-small-contact-neighborhood"]);
    const inverse=(bound:ParametricBranchInterval,target:number,guess:number):ParametricPoint|null=>{
      let lo=bound.min,hi=bound.max,t=clamp(guess,bound);const f0=projected(lo),f1=projected(hi);
      if(f0===null||f1===null||target<Math.min(f0,f1)||target>Math.max(f0,f1))return null;
      const sign=Math.sign(f1-f0);
      for(let i=0;i<20&&!e.stoppedBy&&!e.cancelled;i++){
        const p=e.point(t),v=e.jet(t,1).value;if(!p||!v)return null;
        const f=projection(p)-target;if(Math.abs(f)<=precision(z)*.25)return p;
        if(f*sign>0)hi=t;else lo=t;
        const slope=parametricDot(tangent,v);if(slope*sign<=0)return null;
        const next=t-f/slope;t=next>lo&&next<hi?next:(lo+hi)/2;
      }
      return null;
    };
    const samples:number[]=[];
    for(const offset of [-h,-h/2,h/2,h]){
      const p=inverse(seed.first,offset,z.s+offset/v1),q=inverse(seed.second,offset,z.t+offset/v2);
      if(!p||!q)return event(z,"unresolved",gap,samples,["projection-refinement-unresolved"]);
      samples.push(parametricDot(normal,parametricSubtract(p,q))-gap);
    }
    const sign=Math.sign(coefficient),ratios=[samples[0]!/samples[1]!,samples[3]!/samples[2]!],expected=2**order;
    if(samples.some((g,i)=>Math.sign(g)!==sign*(i<2&&order%2?-1:1)||Math.abs(g)<=precision(z)*16)||ratios.some(r=>r<expected*.625||r>expected*1.5))
      return event(z,"unresolved",gap,samples,["contact-order-unresolved"]);
    return event(z,order%2?"tangential-cross":"tangential-touch",gap,samples,[],order);
  };
  let refined=0;
  const near=(a:ParametricRegularPairEvidence,b:ParametricRegularPairEvidence)=>
    Math.abs(a.firstParameter-b.firstParameter)<=span*1e-7&&Math.abs(a.secondParameter-b.secondParameter)<=span*1e-7;
  const seam=(z:ParametricRegularPairEvidence)=>e.interval.includeMin&&e.interval.includeMax&&
    z.firstParameter-e.interval.min<=parameterEpsilon&&e.interval.max-z.secondParameter<=parameterEpsilon;
  for(const seed of scan.candidates){
    if(e.stoppedBy||e.cancelled){diagnostics.add("work-limit");break;}
    if(!e.domainIsSafe(seed.first.min,seed.first.max)||!e.domainIsSafe(seed.second.min,seed.second.max)){diagnostics.add("possible-domain-boundary");continue;}
    // Avoid re-running equivalent seeds only after a supported pair. This does not merge a multi-visit cluster.
    if(events.some(z=>z.kind!=="unresolved"&&Math.abs(seed.firstParameter-z.firstParameter)<=span*1e-7&&Math.abs(seed.secondParameter-z.secondParameter)<=span*1e-7))continue;
    refined++;
    const initial=read(seed.firstParameter,seed.secondParameter);
    if(!initial){diagnostics.add("regular-branch-unresolved");continue;}
    let found:ParametricRegularPairEvidence|null=null;
    // A close nearly parallel candidate may have an even-order zero that direct Newton cannot resolve.
    if(Math.abs(initial.sine)<.25){const parallel=solveParallel(seed,initial);if(parallel)found=verifyTouch(seed,parallel);}
    if(found?.kind!=="tangential-touch"&&Math.abs(initial.sine)<.25){
      for(const order of [3,4] as const){
        if(e.stoppedBy||e.cancelled)break;
        const root=solveHigher(seed,initial,order),possible=root&&verifyTouch(seed,root,order);
        if(possible&&possible.kind!=="unresolved"){found=possible;break;}
      }
    }
    if(found?.kind!=="tangential-touch"&&found?.kind!=="tangential-cross"){
      const crossing=solveTransverse(seed,initial);if(crossing)found=event(crossing,"transverse",null);
    }
    if(!found){if(initial.residual<=tolerance)found=event(initial,"unresolved",null,[],["pair-refinement-unresolved"]);else{diagnostics.add("pair-refinement-unresolved");continue;}}
    if(seam(found))continue;
    const match=events.findIndex(z=>near(z,found!));
    if(match>=0){if(events[match]!.kind==="unresolved"&&found.kind!=="unresolved")events[match]=found;continue;}
    if(events.length>=64){diagnostics.add("result-limit");break;}
    events.push(found);
  }
  if(e.stoppedBy||e.cancelled)diagnostics.add("work-limit");
  if(events.some(z=>z.kind==="unresolved"))diagnostics.add("unresolved-candidate");
  events.sort((a,b)=>a.firstParameter-b.firstParameter||a.secondParameter-b.secondParameter);
  return {events,status:diagnostics.size?"incomplete":"complete",diagnostics:[...diagnostics],refined};
}
