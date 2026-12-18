import type { MathematicalAst } from "./mathematicalAst";
import { differentiateMathematicalNumericVector, MATHEMATICAL_AD_LIMITS } from "./mathematicalNumericEvaluator";
import { MATHEMATICAL_SCIENTIFIC_LIMITS as L, type ScientificControl, type ScientificBudget, type ScientificMeter,
  cap, positive, finite, checked, stop, dense, ids, numbers, parameters, bind, compileReal, scientificBudget, statusOf } from "./mathematicalScientificSolverControl";

export type OdeDenseSegment = Readonly<{
  from:number; to:number; step:number; coefficients:readonly (readonly number[])[];
}>;
/** Cubic Hermite interpolation restricted to the accepted portion of a step. */
export function sampleOdeSegment(segment:OdeDenseSegment,time:number):number[] {
  const {from,to,step,coefficients}=segment;
  if(!finite(time)||time<Math.min(from,to)||time>Math.max(from,to))throw RangeError("outside accepted step");
  const u=(time-from)/step;
  return coefficients.map(c=>checked(c[0]!+u*(c[1]!+u*(c[2]!+u*c[3]!))));
}
export type MathematicalOdeMethod="euler"|"rk4"|"adaptive-rk4";
export type MathematicalOdeRequest=Readonly<{
  rhs: readonly MathematicalAst[]; timeId: string; stateIds: readonly string[]; initialState: readonly number[];
  start: number; end: number; bindings?:Readonly<Record<string,number>>; assumptions?:unknown;
  problemClass?:"nonstiff"|"stiff";
  settings: ScientificBudget & Readonly<{method:MathematicalOdeMethod; stepSize?:number; minStep?:number; maxStep?:number;
    absoluteTolerance?:number; relativeTolerance?:number; maxSteps?:number; maxAttempts?:number; stabilityCheck?:boolean; denseOutput?:boolean; unitOscillatorEnergy?:boolean;
    terminalEvent?:Readonly<{component:number;level:number;direction?:-1|0|1;timeTolerance?:number}>}>;
}>;
/** Trusted native services can supply an RHS evaluated with the remaining numerical budget.
 * A callback also runs at each accepted state (including the initial state) before publishing it.
 * The callback must account for its work and honor the provided deadline/cancellation.
 */
export type MathematicalOdeNativeEvaluation=Readonly<{status:"value"|"invalid"|"unsupported"|"unconverged"|"limit"|"cancelled";reason:string;values:readonly number[]|null;work:number}>;
export type MathematicalOdeSystemRequest=Omit<MathematicalOdeRequest,"rhs"|"bindings"|"assumptions">&Readonly<{
  evaluateRhs:(time:number,state:readonly number[],phase:"stage"|"accepted",budget:ScientificBudget,control:ScientificControl)=>MathematicalOdeNativeEvaluation;
}>;
export type MathematicalOdePoint=Readonly<{time:number;state:readonly number[]}>;
export type MathematicalOdeStep=Readonly<{from:number;to:number;step:number;accepted:boolean;errorEstimate:number|null;scaledError:number|null}>;
export type MathematicalOdeStability=Readonly<{initialJacobianInfinityNorm:number|null;initialScaledNorm:number|null;
  warning:"large-initial-scaled-jacobian"|"diagnostic-unavailable"|null; rejectedSteps:number; smallestAcceptedStep:number|null}>;
export type MathematicalOdeResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;status:"completed"|"invalid"|"unsupported"|"unconverged"|"limit"|"cancelled";reason:string;
  method:MathematicalOdeMethod;timeId:string;stateIds:readonly string[];requestedInterval:readonly[number,number]|null;
  policy:Readonly<{stepSize:number;minStep:number;maxStep:number;absoluteTolerance:number;relativeTolerance:number;maxSteps:number;maxAttempts:number;maxEvaluations:number;maxWork:number;stabilityCheck:boolean}>|null;
  segments?:readonly OdeDenseSegment[]; maxEnergyDrift?:number;
  event?:Readonly<{component:number;level:number;time:number;bracket:readonly [number,number]}>;
  trajectory:readonly MathematicalOdePoint[];attempts:readonly MathematicalOdeStep[];
  finalPoint:MathematicalOdePoint|null;acceptedSteps:number;rejectedSteps:number;evaluations:number;work:number;
  invalidSample:Readonly<{time:number;component:number;code:string;message:string}>|null;stability:MathematicalOdeStability;
}>;

/** Explicit finite-interval IVP solvers; adaptive RK4 estimates local error by two half steps. */
export function solveMathematicalOde(request:MathematicalOdeRequest,control:ScientificControl={}):MathematicalOdeResult{
  return solveOde(request,control);
}
/** Same C06 Euler/RK4/adaptive RK4 stepping, with bounded native RHS instead of AST expressions. */
export function solveMathematicalOdeSystem(request:MathematicalOdeSystemRequest,control:ScientificControl={}):MathematicalOdeResult{
  return solveOde(request,control);
}
function solveOde(request:MathematicalOdeRequest|MathematicalOdeSystemRequest,control:ScientificControl):MathematicalOdeResult{
  const s=request.settings,native="evaluateRhs" in request?request.evaluateRhs:null;
  let m:ScientificMeter|undefined,stateIds:string[]=[],timeId="",interval:MathematicalOdeResult["requestedInterval"]=null,policy:MathematicalOdeResult["policy"]=null;
  const trajectory:MathematicalOdePoint[]=[],attempts:MathematicalOdeStep[]=[];
  const segments:OdeDenseSegment[]=[],trigger=s.terminalEvent;
  let event:MathematicalOdeResult["event"],maxEnergyDrift=0;
  let accepted=0,rejected=0,smallest:number|null=null,invalidSample:MathematicalOdeResult["invalidSample"]=null;
  let initialJacobianInfinityNorm:number|null=null,initialScaledNorm:number|null=null,warning:MathematicalOdeStability["warning"]=null;
  const finish=(status:MathematicalOdeResult["status"],reason:string):MathematicalOdeResult=>({
    schemaVersion:1,precision:"binary64",exact:false,status,reason,method:s.method,timeId,stateIds,requestedInterval:interval,policy,
    ...(s.denseOutput?{segments}:{}),...(event?{event}:{}),...(s.unitOscillatorEnergy?{maxEnergyDrift}:{}),
    trajectory,attempts,finalPoint:trajectory.at(-1)??null,acceptedSteps:accepted,rejectedSteps:rejected,...(m?.usage()??{evaluations:0,work:0}),invalidSample,
    stability:{initialJacobianInfinityNorm,initialScaledNorm,warning,rejectedSteps:rejected,smallestAcceptedStep:smallest}
  });
  try{
    m=scientificBudget(s,control);m.check();
    if(!["euler","rk4","adaptive-rk4"].includes(s.method))stop("invalid","invalid-method");
    if(request.problemClass==="stiff")stop("unsupported","stiff-problems-require-implicit-solver");
    if(request.problemClass!==undefined&&request.problemClass!=="nonstiff")stop("invalid","invalid-problem-class");
    if(!finite(request.start)||!finite(request.end))stop("unsupported","finite-time-interval-required");
    const t0=request.start,end=request.end,span=Math.abs(end-t0);
    if(!finite(span))stop("unsupported","time-interval-overflow");
    interval=[t0,end];stateIds=ids(request.stateIds);
    timeId=request.timeId;
    if(typeof timeId!=="string"||!timeId.length||timeId.length>128||stateIds.includes(timeId))stop("invalid","invalid-time-id");
    const initial=numbers(request.initialState),sources="rhs" in request?dense(request.rhs,L.maxDimension):null;
    if(initial.length!==stateIds.length||sources&&sources.length!==stateIds.length)stop("invalid","state-rhs-shape-mismatch");
    if([s.denseOutput,s.unitOscillatorEnergy].some(v=>v!==undefined&&typeof v!=="boolean")||
       (s.unitOscillatorEnergy&&initial.length!==2))stop("invalid","invalid-output-options");
    if((s.denseOutput||trigger)&&s.method!=="adaptive-rk4")stop("unsupported","dense-output-requires-adaptive-rk4");
    if(trigger!==undefined&&(!trigger||!Number.isInteger(trigger.component)||trigger.component<0||trigger.component>=initial.length||
       !finite(trigger.level)||![0,1,-1].includes(trigger.direction??0)))stop("invalid","invalid-terminal-event");
    const timeTolerance=positive(trigger?.timeTolerance,1e-10,"event-time-tolerance");
    const energy=(v:number[])=>checked(0.5*(v[0]!**2+v[1]!**2));
    const initialEnergy=s.unitOscillatorEnergy?energy(initial):0;
    const base=parameters("bindings" in request?request.bindings:undefined,[timeId,...stateIds]);
    const plans=(sources??[]).map(a=>compileReal(a as MathematicalAst,"assumptions" in request?request.assumptions:undefined));
    const maxSteps=cap(s.maxSteps,4096,L.maxSteps,"step-limit"),maxAttempts=cap(s.maxAttempts,8192,L.maxAttempts,"attempt-limit");
    const stepSize=positive(s.stepSize,span?span/100||span:1,"step-size"),maxStep=positive(s.maxStep,span||stepSize,"maximum-step");
    const minStep=positive(s.minStep,Math.min(stepSize,maxStep)*1e-8||Number.MIN_VALUE,"minimum-step");
    const abs=positive(s.absoluteTolerance,1e-9,"absolute-tolerance"),rel=s.relativeTolerance===undefined?1e-7:s.relativeTolerance;
    if(!finite(rel)||rel<0||rel>1||minStep>maxStep)stop("invalid","invalid-tolerance-or-step-range");
    if(s.stabilityCheck!==undefined&&typeof s.stabilityCheck!=="boolean")stop("invalid","invalid-stability-check");
    policy={stepSize,minStep,maxStep,absoluteTolerance:abs,relativeTolerance:rel,maxSteps,maxAttempts,...m.limits,stabilityCheck:s.stabilityCheck!==false};
    const at=(t:number,y:readonly number[])=>bind(base,[timeId,...stateIds],[t,...y]);
    const rhs=(t:number,y:readonly number[],phase:"stage"|"accepted"="stage")=>{
      m!.check();m!.startEvaluation();
      if(native){
        if(m!.remaining()<1)stop("limit","native-rhs-work-budget");
        const r=native(t,[...y],phase,{maxEvaluations:1,maxWork:m!.remaining()},control);
        m!.consume(r.work);
        if(r.status!=="value"||!r.values){
          invalidSample={time:t,component:-1,code:r.status,message:r.reason};
          return stop(r.status==="value"?"invalid":r.status,"native-rhs-"+r.reason);
        }
        const values=numbers(r.values);
        if(values.length!==y.length)stop("invalid","native-rhs-shape-mismatch");
        return values;
      }
      const b=at(t,y);
      return plans.map((p,i)=>{
        const r=p.evaluate(b,m!.evaluationBudget());m!.consume(r.operations);
        if(r.status!=="value"||typeof r.value!=="number"){
          invalidSample={time:t,component:i,code:r.status==="value"?"unsupported":r.code,message:r.status==="value"?"Expected real RHS.":r.message};
          return stop(r.status==="limit"?"limit":r.status==="unsupported"?"unsupported":"invalid","rhs-"+invalidSample.code);
        }
        return checked(r.value);
      });
    };
    let t=t0,y=initial,h=Math.min(maxStep,s.method==="adaptive-rk4"?Math.max(minStep,stepSize):stepSize),direction=end<t0?-1:1;
    if(native)rhs(t,y,"accepted");
    trajectory.push({time:t,state:[...y]});
    if(trigger&&y[trigger.component]===trigger.level){
      event={component:trigger.component,level:trigger.level,time:t,bracket:[t,t]};
      return finish("completed","terminal-event");
    }
    if(t===end)return finish("completed","endpoint-reached");
    if(native&&s.stabilityCheck!==false)warning="diagnostic-unavailable";
    if(!native&&s.stabilityCheck!==false){
      const available=Math.min(m.remaining(),MATHEMATICAL_AD_LIMITS.maxWork,50000);
      if(available>0){
        const d=differentiateMathematicalNumericVector(plans,at(t,y),stateIds,{order:1,maxWork:available,deadlineMs:m.deadline,signal:m.signal});
        m.consume(d.work);
        if(d.status==="value"){
          const norm=Math.max(...d.jacobian.map(row=>row.reduce((sum,v)=>sum+Math.abs(v),0))),scaled=norm*Math.min(h,span);
          if(finite(norm)&&finite(scaled)){
            initialJacobianInfinityNorm=norm;initialScaledNorm=scaled;
            if(scaled>(s.method==="euler"?2:2.785))warning="large-initial-scaled-jacobian";
          }else warning="diagnostic-unavailable";
        }else warning="diagnostic-unavailable";
      }else warning="diagnostic-unavailable";
    }
    const add=(a:readonly number[],k:readonly number[],dt:number)=>a.map((v,i)=>checked(v+dt*k[i]!));
    const rk=(a:number,b:readonly number[],dt:number)=>{
      const mid=checked(a+dt/2),target=checked(a+dt);
      if(mid===a||mid===target||target===a)stop("unconverged","time-subdivision-resolution");
      const k1=rhs(a,b),k2=rhs(mid,add(b,k1,dt/2)),k3=rhs(mid,add(b,k2,dt/2)),k4=rhs(target,add(b,k3,dt));
      return b.map((v,i)=>checked(v+dt*(k1[i]!/6+k2[i]!/3+k3[i]!/3+k4[i]!/6)));
    };
    while(t!==end){
      m.check();if(accepted>=maxSteps||attempts.length>=maxAttempts)stop("unconverged","step-or-attempt-limit");
      const remaining=Math.abs(end-t);
      // Avoid a spurious one-ulp terminal sliver from repeated binary64 additions.
      // Permit only a negligible relative extension of the last requested step.
      const roundoff=Math.min(h*1e-10,4*Number.EPSILON*Math.max(Math.abs(t),Math.abs(end),h));
      const target=remaining<=h||remaining-h<=roundoff?end:checked(t+direction*h),actual=target-t;
      if(target===t||direction*(end-target)<0)stop("unconverged","time-step-resolution");
      let next:number[],error:number|null=null,scaled:number|null=null,ok=true;
      if(s.method==="euler")next=add(y,rhs(t,y),actual);
      else if(s.method==="rk4")next=rk(t,y,actual);
      else{
        const midpoint=checked(t+actual/2);
        if(midpoint===t||midpoint===target)stop("unconverged","time-subdivision-resolution");
        const coarse=rk(t,y,actual),half=rk(t,y,midpoint-t);next=rk(midpoint,half,target-midpoint);
        const errors=next.map((v,i)=>checked(Math.abs(v-coarse[i]!)/15));
        error=Math.max(...errors);
        scaled=Math.max(...errors.map((e,i)=>checked(e/checked(abs+rel*Math.max(Math.abs(y[i]!),Math.abs(next[i]!))))));
        ok=scaled<=1;
      }
      attempts.push({from:t,to:target,step:actual,accepted:ok,errorEstimate:error,scaledError:scaled});
      if(ok){
        let until=target,segment:OdeDenseSegment|undefined,hit:MathematicalOdeResult["event"];
        if(s.denseOutput||trigger){
          const startSlope=rhs(t,y),endSlope=rhs(target,next);
          segment={from:t,to:target,step:actual,coefficients:y.map((v,i)=>{
            const a=actual*startSlope[i]!,b=actual*endSlope[i]!,delta=next[i]!-v;
            return [v,a,3*delta-2*a-b,a+b-2*delta].map(checked);
          })};
          if(trigger){
            const {component:i,level}=trigger,rising=y[i]!<level;
            if((rising?next[i]!>=level:next[i]!<=level)&&(!trigger.direction||trigger.direction===(rising?1:-1))){
              let lo=t,hi=target;
              if(next[i]===level)lo=hi;
              for(let k=0;k<80&&Math.abs(hi-lo)>timeTolerance;k++){
                m.check();m.consume(y.length);
                const mid=lo+(hi-lo)/2;
                if(mid===lo||mid===hi)break;
                if((sampleOdeSegment(segment,mid)[i]!<level)===rising)lo=mid;else hi=mid;
              }
              if(Math.abs(hi-lo)>timeTolerance)stop("unconverged","event-time-resolution");
              until=hi;
              if(until!==target)next=sampleOdeSegment(segment,until);
              hit={component:i,level,time:until,bracket:[lo,hi]};
            }
          }
        }
        if(native)rhs(until,next,"accepted");
        if(s.unitOscillatorEnergy)maxEnergyDrift=Math.max(maxEnergyDrift,Math.abs(energy(next)-initialEnergy));
        if(segment&&s.denseOutput)segments.push({...segment,to:until});
        const length=Math.abs(until-t);
        t=until;y=next;accepted++;smallest=smallest===null?length:Math.min(smallest,length);
        trajectory.push({time:t,state:[...y]});
        if(hit){event=hit;return finish("completed","terminal-event");}
      }
      else rejected++;
      if(s.method==="adaptive-rk4"&&t!==end){
        const factor=scaled===0?5:Math.min(5,Math.max(.2,.9*Math.pow(scaled!,-.2)));
        const proposed=checked(Math.abs(actual)*factor);
        if(!ok&&(proposed<minStep||proposed>=Math.abs(actual)))stop("unconverged","minimum-step-or-possible-stiffness");
        h=Math.min(maxStep,Math.max(minStep,proposed));
      }
    }
    m.check();return finish("completed","endpoint-reached");
  }catch(e){const r=statusOf(e);return finish(r.status,r.message);}
}
