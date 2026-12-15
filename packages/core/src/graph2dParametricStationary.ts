import { parametricDet, parametricDot, parametricNorm, parametricScale,
  parametricSubtract, type BoundedParametricEvaluator, type ParametricJet, type ParametricPoint } from "./graph2dParametricJets";

export type ParametricStationaryCandidate = Readonly<{ kind: "ordinary-cusp" | "higher-cusp" | "stationary" | "stationary-endpoint" | "unresolved";
  parameter: number; point: ParametricPoint; speedResidual: number; interval: readonly [number,number];
  limitingTangent: ParametricPoint | null; cuspOrders?: readonly [number,number]; jets: readonly ParametricJet[]; evidence: "numerically-supported" | "candidate";
  diagnostics: readonly string[] }>;
export type ParametricStationaryScan = Readonly<{ candidates: readonly ParametricStationaryCandidate[];
  status: "complete" | "incomplete"; diagnostics: readonly string[]; cells: number }>;

/** Find isolated low-speed minima, not sign changes of the nonnegative speed.
 * A completed finite scan is not an exclusion certificate. This PS-03 stage does
 * not decide the geometry of a general stationary reparameterization/retrace. */
export function findParametricStationaryCandidates(e: BoundedParametricEvaluator): ParametricStationaryScan {
  const { interval, span }=e, n=64, cells: { t:number; speed:number | null }[]=[];
  const diagnostics=new Set<string>(), candidates:ParametricStationaryCandidate[]=[];
  const speed=(t:number) => {const v=e.jet(t,1).value;const norm=v && parametricNorm(v);return norm !== null && Number.isFinite(norm) ? norm : null;};
  const min=interval.includeMin?interval.min:interval.min+span*1e-8;
  const max=interval.includeMax?interval.max:interval.max-span*1e-8;
  for(let i=0;i<=n;i++) {
    if(e.cancelled || e.stoppedBy) break;
    const t=i===n?max:min+(max-min)*i/n;
    const v=speed(t); if(v===null) diagnostics.add("derivative-unavailable");
    cells.push({t,speed:v});
  }
  const speedScale=Math.max(0,...cells.map(c=>c.speed??0));
  if(cells.length!==n+1 || e.stoppedBy || e.cancelled) diagnostics.add("work-limit");
  if(speedScale===0){diagnostics.add("degenerate-or-unresolved-region");return {candidates,status:"incomplete",diagnostics:[...diagnostics],cells:Math.max(0,cells.length-1)};}
  const floor=speedScale*1e-10, resolution=Math.max(span*1e-11,32*Number.EPSILON*Math.max(Math.abs(min),Math.abs(max)));
  const seen=(t:number)=>candidates.some(c=>Math.abs(c.parameter-t)<=Math.max(resolution,span*1e-7));
  const refine=(lo:number,hi:number,seed:number): number => {
    let t=seed, best=speed(seed)??Infinity;
    const tryAt=(u:number) => {const v=speed(u);if(v!==null&&v<best){best=v;t=u;}return v??Infinity;};
    // Golden-section local minimization; bounded, including minima of even-multiplicity velocity components.
    let a=lo,b=hi, c=b-(b-a)*.6180339887498949,d=a+(b-a)*.6180339887498949;
    let sc=tryAt(c),sd=tryAt(d);
    for(let i=0;i<48 && b-a>resolution && best!==0 && !e.stoppedBy && !e.cancelled;i++){
      if(sc<=sd){b=d;d=c;sd=sc;c=b-(b-a)*.6180339887498949;sc=tryAt(c);}
      else{a=c;c=d;sc=sd;d=a+(b-a)*.6180339887498949;sd=tryAt(d);}
    }
    // Simple stationary roots (including cusps) gain parameter accuracy by a bounded velocity Newton correction.
    for(let i=0;i<12 && best>0 && !e.stoppedBy;i++){
      const v=e.jet(t,1).value, acc=e.jet(t,2).value;
      if(!v||!acc)break;
      const nn=parametricNorm(acc);if(!(nn>0))break;
      const step=parametricDot(v,parametricScale(acc,1/nn))/nn;
      const next=Math.max(lo,Math.min(hi,t-step)); if(next===t)break;
      const prior=best;tryAt(next);if(best>=prior)break;
    }
    return t;
  };
  const classify=(lo:number,hi:number,seed:number,endpoint=false)=>{
    if(!e.domainIsSafe(lo,hi)){diagnostics.add("possible-domain-boundary");return;}
    const t=endpoint?seed:refine(lo,hi,seed); if(seen(t))return;
    const p=e.point(t), v=e.jet(t,1), value=v.value; if(!p||!value){diagnostics.add("stationary-refinement-unresolved");return;}
    const residual=parametricNorm(value); if(residual>floor)return;
    const a=e.jet(t,2),b=e.jet(t,3), av=a.value,bv=b.value;
    const h=Math.min((hi-lo)/8,(t-interval.min)/2,(interval.max-t)/2,span*.001);
    let kind:ParametricStationaryCandidate["kind"]="stationary", limitingTangent:ParametricPoint|null=null;
    const notes:string[]=[];
    const jets=[v,a,b];
    let cuspOrders:readonly [number,number]|undefined;
    // For nonzero measured residual, near-zero speed cannot be promoted on tolerance alone.
    let supported=residual===0 && v.method==="symbolic-rules";
    if(endpoint){kind="stationary-endpoint";notes.push("one-sided-endpoint");}
    else if(h>resolution&&av&&bv&&v.method==="symbolic-rules"&&a.method==="symbolic-rules"&&b.method==="symbolic-rules"){
      const an=parametricNorm(av),bn=parametricNorm(bv);
      if(an>speedScale/span*1e-7&&bn>speedScale/span**2*1e-7&&
        Math.abs(parametricDet(parametricScale(av,1/an),parametricScale(bv,1/bn)))>1e-5&&e.domainIsSafe(t-h,t+h)){
        const l=e.jet(t-h,1).value,r=e.jet(t+h,1).value;
        const direction=parametricScale(av,1/an);
        if(l&&r&&parametricDot(l,direction)<-floor&&parametricDot(r,direction)>floor&&
          residual===0){
          // Require an observed shared zero, not merely a small nonzero speed. This conservative
          // rule may leave a true root unresolved if no representable parameter evaluates to zero.
          kind="ordinary-cusp";limitingTangent=direction;supported=true;cuspOrders=[2,3];
        }
      }
    }
    // Qualified higher-order analytic germs: first nonzero vector jet is even,
    // all earlier normal jets vanish, first independent normal jet is odd (<=5).
    // Do not infer this from parities alone for an arbitrary stationary point.
    if(!endpoint&&supported&&kind==="stationary"&&h>resolution&&e.domainIsSafe(t-h,t+h)){
      jets.push(e.jet(t,4),e.jet(t,5));
      if(jets.every(j=>j.method==="symbolic-rules"&&j.value!==null)){
        const leading=jets.find(j=>j.value&&parametricNorm(j.value)>0);
        if(leading?.value&&(leading.order===2||leading.order===4)){
          const tangent=parametricScale(leading.value,1/parametricNorm(leading.value));
          const independent=jets.find(j=>j.order>leading.order&&j.value&&parametricDet(tangent,j.value)!==0);
          if(independent?.value&&independent.order===5&&Math.abs(parametricDet(tangent,parametricScale(independent.value,1/parametricNorm(independent.value))))>1e-5){
            // Inspect both sides (twice) in common tangent/normal coordinates.
            const signs=[h,h/2].every(step=>{
              const l=e.point(t-step),r=e.point(t+step);if(!l||!r)return false;
              const dl=parametricSubtract(l,p),dr=parametricSubtract(r,p);
              const left=parametricDet(tangent,dl),right=parametricDet(tangent,dr);
              return parametricDot(dl,tangent)>0&&parametricDot(dr,tangent)>0&&left*right<0;
            });
            if(signs){kind="higher-cusp";limitingTangent=tangent;cuspOrders=[leading.order,5];}
          }
        }
      }
    }
    if(!supported){kind="unresolved";limitingTangent=null;notes.push("zero-speed-uncertain");diagnostics.add("stationary-refinement-unresolved");}
    if(kind==="stationary")notes.push("geometric-image-unclassified");
    if(candidates.length>=64){diagnostics.add("result-limit");return;}
    candidates.push({kind,parameter:t,point:p,speedResidual:residual,interval:[lo,hi],limitingTangent,...(cuspOrders?{cuspOrders}:{}),jets,
      evidence:supported?"numerically-supported":"candidate",diagnostics:notes});
  };
  for(let i=1;i+1<cells.length&&!e.stoppedBy&&!e.cancelled;i++){
    const a=cells[i-1]!,b=cells[i]!,c=cells[i+1]!;
    if(a.speed===null||b.speed===null||c.speed===null)continue;
    if(b.speed<=a.speed&&b.speed<=c.speed&&(b.speed<a.speed||b.speed<c.speed))classify(a.t,c.t,b.t);
  }
  if(interval.includeMin&&cells[0]?.speed!==null&&cells[0]?.speed!==undefined&&cells[0].speed<=floor&&cells[1])classify(min,cells[1].t,min,true);
  const last=cells.at(-1), before=cells.at(-2);
  if(interval.includeMax&&last?.t===max&&last.speed!==null&&last.speed<=floor&&before)classify(before.t,max,max,true);
  if(e.stoppedBy||e.cancelled)diagnostics.add("work-limit");
  candidates.sort((a,b)=>a.parameter-b.parameter);
  return {candidates,status:diagnostics.size?"incomplete":"complete",diagnostics:[...diagnostics],cells:Math.max(0,cells.length-1)};
}
