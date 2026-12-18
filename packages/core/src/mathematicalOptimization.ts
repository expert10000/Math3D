import type { MathematicalAst } from "./mathematicalAst";
import { MATHEMATICAL_AD_LIMITS, type MathematicalADResult } from "./mathematicalNumericEvaluator";
import { solveNumericLinearSystem, symmetricNumericEigenpairs, MATHEMATICAL_NUMERIC_LINEAR_LIMITS } from "./mathematicalNumericLinearAlgebra";
import { MATHEMATICAL_SCIENTIFIC_LIMITS as L, type ScientificControl, type ScientificBudget, type ScientificMeter,
  cap, positive, finite, checked, stop, ids, numbers, parameters, bind, compileReal, scientificBudget, statusOf } from "./mathematicalScientificSolverControl";

export type MathematicalOptimizationMethod="gradient-descent"|"safeguarded-newton";
export type MathematicalOptimizationRequest=Readonly<{
  objective:MathematicalAst;variableIds:readonly string[];initialPoint:readonly number[];bindings?:Readonly<Record<string,number>>;assumptions?:unknown;
  bounds?:Readonly<{lower:readonly number[];upper:readonly number[]}>;
  problemClass?:"unconstrained"|"constrained";
  settings:ScientificBudget & Readonly<{method:MathematicalOptimizationMethod;gradientTolerance?:number;stepTolerance?:number;
    initialStep?:number;armijo?:number;backtrackFactor?:number;maxBacktracks?:number;maxIterations?:number}>;
}>;
export type MathematicalOptimizationPoint=Readonly<{iteration:number;point:readonly number[];value:number;gradient:readonly number[];gradientNorm:number;
  projectedGradientNorm?:number;feasible?:boolean;activeBounds?:readonly ("lower"|"upper"|"fixed"|null)[];
  stepSize:number|null;stepNorm:number|null;direction:"initial"|"gradient"|"newton"|"gradient-fallback";backtracks:number;fallbackReason:string|null}>;
export type MathematicalOptimizationResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;status:"converged"|"stationary"|"invalid"|"unsupported"|"unconverged"|"limit"|"cancelled";reason:string;
  method:MathematicalOptimizationMethod;variableIds:readonly string[];policy:Readonly<{gradientTolerance:number;stepTolerance:number;initialStep:number;armijo:number;
    backtrackFactor:number;maxBacktracks:number;maxIterations:number;maxEvaluations:number;maxWork:number}>|null;
  trajectory:readonly MathematicalOptimizationPoint[];finalPoint:MathematicalOptimizationPoint|null;iterations:number;evaluations:number;work:number;
  rejectedTrials:number;newtonFallbacks:number;stationaryType:"positive-curvature"|"negative-curvature"|"indeterminate"|"unavailable"|null;
  minimumHessianEigenvalue:number|null;diagnostic:Readonly<{code:string;message:string}>|null;lastRejectedTrialDiagnostic:Readonly<{code:string;message:string}>|null;
}>;

/** Real minimization with optional box constraints: Armijo backtracking, C05 jets, C04 Newton solve with a descent safeguard. */
export function optimizeMathematicalExpression(request:MathematicalOptimizationRequest,control:ScientificControl={}):MathematicalOptimizationResult{
  const s=request.settings;let meter:ScientificMeter|undefined,variableIds:string[]=[],policy:MathematicalOptimizationResult["policy"]=null;
  const trajectory:MathematicalOptimizationPoint[]=[];
  let rejectedTrials=0,newtonFallbacks=0,stationaryType:MathematicalOptimizationResult["stationaryType"]=null,
    minimumHessianEigenvalue:number|null=null,diagnostic:MathematicalOptimizationResult["diagnostic"]=null,lastRejectedTrialDiagnostic:MathematicalOptimizationResult["lastRejectedTrialDiagnostic"]=null;
  const finish=(status:MathematicalOptimizationResult["status"],reason:string):MathematicalOptimizationResult=>({
    schemaVersion:1,precision:"binary64",exact:false,status,reason,method:s.method,variableIds,policy,trajectory,finalPoint:trajectory.at(-1)??null,
    iterations:Math.max(0,trajectory.length-1),...(meter?.usage()??{evaluations:0,work:0}),rejectedTrials,newtonFallbacks,stationaryType,minimumHessianEigenvalue,diagnostic,lastRejectedTrialDiagnostic
  });
  try{
    meter=scientificBudget(s,control);meter.check();
    if(s.method!=="gradient-descent"&&s.method!=="safeguarded-newton")stop("invalid","invalid-method");
    if(request.problemClass==="constrained"&&!request.bounds)stop("unsupported","constrained-optimization-not-supported");
    if(request.problemClass!==undefined&&request.problemClass!=="unconstrained"&&request.problemClass!=="constrained")stop("invalid","invalid-problem-class");
    variableIds=ids(request.variableIds);let x=numbers(request.initialPoint);
    if(variableIds.length!==x.length)stop("invalid","variable-point-shape-mismatch");
    const box=request.bounds===undefined?null:{lo:numbers(request.bounds.lower),hi:numbers(request.bounds.upper)};
    if(box&&(box.lo.length!==x.length||box.hi.length!==x.length||x.some((v,i)=>v<box.lo[i]!||v>box.hi[i]!)))
      stop("invalid","infeasible-initial-point-or-bounds");
    const clip=(v:number,i:number)=>box?Math.max(box.lo[i]!,Math.min(box.hi[i]!,v)):v;
    const projected=(g:readonly number[])=>g.map((v,i)=>box&&
      ((v>0&&x[i]===box.lo[i])||(v<0&&x[i]===box.hi[i]))?0:v);
    const base=parameters(request.bindings,variableIds),plan=compileReal(request.objective,request.assumptions);
    const gradientTolerance=positive(s.gradientTolerance,1e-8,"gradient-tolerance"),stepTolerance=positive(s.stepTolerance,1e-14,"step-tolerance"),
      initialStep=positive(s.initialStep,1,"initial-step"),armijo=positive(s.armijo,1e-4,"armijo"),backtrackFactor=positive(s.backtrackFactor,.5,"backtrack-factor");
    if(armijo>=1||backtrackFactor>=1)stop("invalid","invalid-line-search-policy");
    const maxBacktracks=cap(s.maxBacktracks,32,L.maxBacktracks,"backtrack-limit"),maxIterations=cap(s.maxIterations,256,L.maxIterations,"iteration-limit");
    policy={gradientTolerance,stepTolerance,initialStep,armijo,backtrackFactor,maxBacktracks,maxIterations,...meter.limits};
    const at=(p:readonly number[])=>bind(base,variableIds,p);
    const jet=(p:readonly number[],order:1|2)=>{
      meter!.startEvaluation();
      const r=plan.differentiate(at(p),variableIds,{order,maxWork:Math.min(meter!.remaining(),MATHEMATICAL_AD_LIMITS.maxWork),deadlineMs:meter!.deadline,signal:meter!.signal});
      meter!.consume(r.work);return r;
    };
    const requireJet=(r:MathematicalADResult):Extract<MathematicalADResult,{status:"value"}>=>{
      if(r.status==="value")return r;
      diagnostic={code:r.diagnostic.code,message:r.diagnostic.message};
      return stop(r.status==="limit"?"limit":r.status==="cancelled"?"cancelled":r.status==="unsupported"?"unsupported":"invalid","objective-derivative-"+r.diagnostic.code);
    };
    const norm=(a:readonly number[])=>checked(Math.hypot(...a));
    const slope=(a:readonly number[],b:readonly number[])=>a.reduce((sum,v,i)=>sum+v*b[i]!,0);
    const options=()=>({maxWork:Math.min(meter!.remaining(),MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxWork),deadlineMs:finite(meter!.deadline)?meter!.deadline:undefined,signal:meter!.signal});
    const record=(r:Extract<MathematicalADResult,{status:"value"}>,iteration:number,direction:MathematicalOptimizationPoint["direction"],
      stepSize:number|null,stepNorm:number|null,backtracks:number,fallbackReason:string|null)=>{
      const p:MathematicalOptimizationPoint={iteration,point:[...x],value:r.value,gradient:[...r.gradient],gradientNorm:norm(r.gradient),
        ...(box?{projectedGradientNorm:norm(projected(r.gradient)),feasible:x.every((v,i)=>clip(v,i)===v),
          activeBounds:x.map((v,i)=>box.lo[i]===box.hi[i]?"fixed" as const:v===box.lo[i]?"lower" as const:v===box.hi[i]?"upper" as const:null)}:{}),stepSize,stepNorm,direction,backtracks,fallbackReason};
      trajectory.push(p);return p;
    };
    let current=requireJet(jet(x,1)),row=record(current,0,"initial",null,null,0,null);
    for(let iteration=0;;iteration++){
      meter.check();
      if((row.projectedGradientNorm??row.gradientNorm)<=gradientTolerance){
        // A small gradient alone can also indicate a saddle or maximum.
        const h=jet(x,2);
        if(h.status==="limit"||h.status==="cancelled")requireJet(h);
        if(h.status==="value"&&h.hessian&&meter.remaining()>0){
          const e=symmetricNumericEigenpairs(h.hessian,options());meter.consume(e.work);
          if(e.status==="limit"||e.status==="cancelled")stop(e.status,e.reason);
          if(e.status==="value"&&e.eigenpairs?.length){
            const values=e.eigenpairs.map(p=>p.eigenvalue),scale=Math.max(...values.map(Math.abs)),threshold=1e-10*scale;
            minimumHessianEigenvalue=values[0]!;
            stationaryType=minimumHessianEigenvalue < -threshold?"negative-curvature":minimumHessianEigenvalue>threshold?"positive-curvature":"indeterminate";
          }else stationaryType="unavailable";
        }else stationaryType="unavailable";
        return finish(stationaryType==="positive-curvature"?"converged":"stationary",(box?"projected-":"")+(stationaryType==="positive-curvature"?"gradient-tolerance-positive-curvature":"gradient-tolerance-without-positive-curvature"));
      }
      if(iteration>=maxIterations)stop("unconverged","iteration-limit");
      let direction:MathematicalOptimizationPoint["direction"]="gradient",fallbackReason:string|null=null;
      let d=projected(current.gradient).map(v=>-v);
      if(s.method==="safeguarded-newton"){
        const h=jet(x,2);
        if(h.status==="limit"||h.status==="cancelled")requireJet(h);
        if(h.status==="value"&&h.hessian&&meter.remaining()>0){
          // Freeze outward active coordinates in the Newton system.
          const frozen=d.map((v,i)=>!!box&&v===0&&(current.gradient[i]!==0||box.lo[i]===box.hi[i]));
          const system=box?h.hessian.map((r,i)=>r.map((v,j)=>frozen[i]||frozen[j]?Number(i===j):v)):h.hessian;
          const solve=solveNumericLinearSystem(system,d,options());meter.consume(solve.work);
          if(solve.status==="limit"||solve.status==="cancelled")stop(solve.status,solve.reason);
          if(solve.status==="value"&&solve.solution){
            const descent=slope(current.gradient,solve.solution);
            // Reject non-descent or numerically insignificant Newton directions.
            if((!box||solve.solution.every((v,i)=>!(x[i]===box.lo[i]&&v<0||x[i]===box.hi[i]&&v>0)))&&finite(descent)&&descent < 0 && -descent > 1e-12*row.gradientNorm*norm(solve.solution)){
              d=[...solve.solution];direction="newton";
            }else fallbackReason="non-descent-newton-direction";
          }else fallbackReason="hessian-solve-"+solve.status;
        }else fallbackReason="hessian-unavailable";
        if(direction!=="newton"){direction="gradient-fallback";newtonFallbacks++;}
      }
      let derivative=slope(current.gradient,d);
      if(!finite(derivative)&&direction!=="newton"){d=d.map(v=>v/Math.max(1,row.gradientNorm));derivative=slope(current.gradient,d);}
      if(!finite(derivative)||derivative>=0)stop("unconverged","no-finite-descent-direction");
      let alpha=initialStep,acceptedPoint:number[]|null=null,usedBacktracks=0;
      for(let trial=0;trial<=maxBacktracks;trial++){
        meter.check();
        const p=x.map((v,i)=>clip(v+alpha*d[i]!,i));
        const change=box?slope(current.gradient,p.map((v,i)=>v-x[i]!)):alpha*derivative;
        if(change<0&&p.every(finite)&&p.some((v,i)=>v!==x[i])){
          meter.startEvaluation();const result=plan.evaluate(at(p),meter.evaluationBudget());meter.consume(result.operations);
          if(result.status==="limit")stop("limit",result.message);
          if(result.status==="unsupported")stop("unsupported",result.message);
          const target=current.value+armijo*change;
          if(result.status==="value"&&typeof result.value==="number"&&finite(target)&&result.value<current.value&&result.value<=target){
            acceptedPoint=p;usedBacktracks=trial;break;
          }
          if(result.status!=="value")lastRejectedTrialDiagnostic={code:result.code,message:result.message};
        }
        rejectedTrials++;alpha*=backtrackFactor;
        if(!finite(alpha)||alpha<=0)break;
      }
      if(!acceptedPoint)stop("unconverged","armijo-line-search-failed");
      const next=acceptedPoint as number[],stepNorm=norm(next.map((v,i)=>checked(v-x[i]!)));
      const nextJet=requireJet(jet(next,1));
      x=next;current=nextJet;row=record(current,iteration+1,direction,alpha,stepNorm,usedBacktracks,fallbackReason);
      if(stepNorm<=stepTolerance*Math.max(1,norm(x))&&(row.projectedGradientNorm??row.gradientNorm)>gradientTolerance)stop("unconverged","step-stagnation");
    }
  }catch(e){const r=statusOf(e);return finish(r.status,r.message);}
}
