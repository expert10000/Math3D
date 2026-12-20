import { validateMathematicalAst, type MathematicalAst } from "./mathematicalAst";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { differentiateMathematicalExpression } from "./mathematicalDifferentiation";
import { differentiateMathematicalNumericVector, MATHEMATICAL_AD_LIMITS, type MathematicalNumericPlan } from "./mathematicalNumericEvaluator";
import { bind, checked, compileReal, dense, finite, numbers, parameters, positive, scientificBudget, statusOf, stop,
  type ScientificBudget, type ScientificControl, type ScientificMeter } from "./mathematicalScientificSolverControl";

export type ParametricAxis=Readonly<{id:string;min:number;max:number;includeMin:boolean;includeMax:boolean;periodic:boolean}>;
export type ParametricSource=Readonly<{kind:"native"|"curve-document"|"surface-document"|"surface-definition";id:string;revision:number;structuralHash:string}>;
export type MathematicalParametricMap=Readonly<{
  axes:readonly ParametricAxis[];components:readonly MathematicalAst[];bindings?:Readonly<Record<string,number>>;assumptions?:unknown;source?:ParametricSource;
}>;
export type ParametricDerivativeMethod="automatic"|"symbolic"|"finite-difference";
export type ParametricRegularity="regular"|"degenerate"|"unresolved";
export type ParametricDifferentialSettings=ScientificBudget&Readonly<{
  method:ParametricDerivativeMethod;absoluteRankTolerance?:number;relativeRankTolerance?:number;relativeStep?:number;differenceTolerance?:number;
}>;
export type ParametricDifferentialResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;method:ParametricDerivativeMethod;source:ParametricSource|null;
  status:"value"|"invalid"|"unsupported"|"undefined"|"unconverged"|"limit"|"cancelled";reason:string;
  parameters:readonly number[];position:readonly number[]|null;
  /** Rows are ambient components; columns are ordered parameters. */
  jacobian:readonly (readonly number[])[]|null;
  /** Per ambient component, symmetric matrix of second partials. */
  hessians:readonly (readonly (readonly number[])[])[]|null;
  tangents:readonly (readonly number[])[]|null;unitTangents:readonly (readonly number[])[]|null;
  regularity:ParametricRegularity;rankEstimate:number|null;minimumStretch:number|null;maximumStretch:number|null;rankThreshold:number|null;
  differenceEvidence:Readonly<{steps:readonly number[];maximumScaledChange:number;maximumJacobianChange:number}>|null;
  evaluations:number;work:number;diagnostic:Readonly<{code:string;message:string;component:number|null}>|null;
}>;
export type ParametricDifferentialPlan=Readonly<{
  axes:readonly ParametricAxis[];ambientDimension:2|3;source:ParametricSource|null;
  evaluate(point:readonly number[],settings:ParametricDifferentialSettings,control?:ScientificControl):ParametricDifferentialResult;
}>;
export const MATHEMATICAL_PARAMETRIC_LIMITS=Object.freeze({maxSamples:1024,maxSymbolicWork:200000});
const contains=(axis:ParametricAxis,x:number)=>finite(x)&&(x>axis.min||x===axis.min&&axis.includeMin)&&(x<axis.max||x===axis.max&&axis.includeMax);
const norm=(a:readonly number[])=>checked(Math.hypot(...a));
const copySource=(s:ParametricSource|undefined):ParametricSource|null=>{
  if(s===undefined)return null;
  if(!s||!["native","curve-document","surface-document","surface-definition"].includes(s.kind)||typeof s.id!=="string"||!s.id||
    !Number.isSafeInteger(s.revision)||s.revision<1||typeof s.structuralHash!=="string"||!s.structuralHash)stop("invalid","invalid-source-provenance");
  return Object.freeze({...s});
};
const axisValue=(a:unknown):ParametricAxis=>{
  if(!a||typeof a!=="object")return stop("invalid","invalid-axis");
  const x=a as ParametricAxis;
  if(typeof x.id!=="string"||!x.id||!finite(x.min)||!finite(x.max)||x.min>=x.max||!finite(x.max-x.min)||
    typeof x.includeMin!=="boolean"||typeof x.includeMax!=="boolean"||typeof x.periodic!=="boolean")return stop("invalid","invalid-axis");
  return Object.freeze({...x});
};
function rank(j:readonly (readonly number[])[],absolute:number,relative:number){
  const n=j[0]!.length,tangents=Array.from({length:n},(_,i)=>j.map(row=>row[i]!));
  let minimum:number,maximum:number;
  if(n===1)minimum=maximum=norm(tangents[0]!);
  else{
    // Scale before the 2-column Gram calculation; recover small singular value through cross-product area.
    const scale=Math.max(...j.flatMap(r=>r.map(Math.abs)));
    if(scale===0)minimum=maximum=0;
    else{
      const u=tangents[0]!.map(v=>v/scale),v=tangents[1]!.map(w=>w/scale);
      const a=u.reduce((s,x)=>s+x*x,0),b=u.reduce((s,x,i)=>s+x*v[i]!,0),c=v.reduce((s,x)=>s+x*x,0);
      const largest=Math.sqrt((a+c+Math.hypot(a-c,2*b))/2);
      const area=Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!);
      maximum=checked(scale*largest);
      // For equal singular values roundoff in the independently recovered area may
      // make the smaller value exceed the larger by an ulp. Enforce their known ordering.
      minimum=Math.min(maximum,checked(scale*(area/largest)));
    }
  }
  const threshold=checked(Math.max(absolute,relative*maximum));
  const rankEstimate=n===1?(maximum>threshold?1:0):(maximum>threshold?minimum>threshold?2:1:0);
  return {tangents,rankEstimate,minimumStretch:minimum,maximumStretch:maximum,rankThreshold:threshold};
}
type Jets={position:number[];jacobian:number[][];hessians:number[][][]};

/** Compiles scalar coordinate recipes once; no scene mutation, no cross-policy fallback. */
export function prepareMathematicalParametricMap(input:MathematicalParametricMap):ParametricDifferentialPlan{
  const axes=Object.freeze(dense(input.axes,2).map(axisValue)),names=axes.map(a=>a.id);
  if(new Set(names).size!==names.length)stop("invalid","duplicate-axis-id");
  const source=copySource(input.source),asts=dense(input.components,3).map(validateMathematicalAst);
  if(asts.length<2||axes.length===2&&asts.length!==3)stop("unsupported","curve-in-2d-or-3d-and-surface-in-3d-only");
  const ambientDimension=asts.length as 2|3,base=parameters(input.bindings,names);
  for(const a of asts)if(names.some(id=>!a.symbols.some(s=>s.id===id)))stop("invalid","common-parameter-scope-required");
  const plans=asts.map(a=>compileReal(a,input.assumptions));
  const symbolicContext=asts.map(a=>{
    const given=createMathematicalAssumptions(a,input.assumptions);
    return createMathematicalAssumptions(a,[...given.assumptions,...a.symbols.map(s=>({kind:"domain",symbolId:s.id,domain:"real"}))]);
  });
  // Only fully completed B03 recipes are cached; work is charged at preparation of the first symbolic sample.
  let symbolic: {first:MathematicalNumericPlan[][];second:MathematicalNumericPlan[][][]} | null=null;
  const evaluate:ParametricDifferentialPlan["evaluate"]=(point,settings,control={})=>{
    let meter:ScientificMeter|undefined,p:number[]=[],position:number[]|null=null,differenceEvidence:ParametricDifferentialResult["differenceEvidence"]=null;
    let diagnostic:ParametricDifferentialResult["diagnostic"]=null;
    const finish=(status:ParametricDifferentialResult["status"],reason:string):ParametricDifferentialResult=>({
      schemaVersion:1,precision:"binary64",exact:false,method:settings.method,source,status,reason,parameters:p,position,jacobian:null,hessians:null,
      tangents:null,unitTangents:null,regularity:"unresolved",rankEstimate:null,minimumStretch:null,maximumStretch:null,rankThreshold:null,differenceEvidence,
      ...(meter?.usage()??{evaluations:0,work:0}),diagnostic
    });
    try{
      meter=scientificBudget(settings,control);meter.check();
      if(!["automatic","symbolic","finite-difference"].includes(settings.method))stop("invalid","invalid-derivative-policy");
      p=numbers(point);
      if(p.length!==names.length||p.some((v,i)=>!contains(axes[i]!,v)))stop("invalid","point-outside-parameter-domain");
      const absolute=positive(settings.absoluteRankTolerance,1e-12,"absolute-rank-tolerance"),relative=positive(settings.relativeRankTolerance,1e-10,"relative-rank-tolerance");
      if(relative>=1)stop("invalid","invalid-relative-rank-tolerance");
      const at=(x:readonly number[])=>bind(base,names,x);
      const scalar=(recipe:MathematicalNumericPlan,x:readonly number[],component:number)=>{
        meter!.startEvaluation();const r=recipe.evaluate(at(x),meter!.evaluationBudget());meter!.consume(r.operations);
        if(r.status!=="value"||typeof r.value!=="number"){
          diagnostic={component,code:r.status==="value"?"unsupported":r.code,message:r.status==="value"?"Non-real coordinate.":r.message};
          return stop(r.status==="limit"?"limit":r.status==="unsupported"?"unsupported":"invalid","coordinate-"+diagnostic.code);
        }return checked(r.value);
      };
      const vector=(x:readonly number[])=>plans.map((r,i)=>scalar(r,x,i));
      let jets:Jets;
      if(settings.method==="automatic"){
        meter.startEvaluation();const r=differentiateMathematicalNumericVector(plans,at(p),names,{order:2,maxWork:Math.min(meter.remaining(),MATHEMATICAL_AD_LIMITS.maxWork),deadlineMs:meter.deadline,signal:meter.signal});
        meter.consume(r.work);
        if(r.status!=="value"){
          if(r.status==="undefined"||r.status==="unsupported")position=vector(p);
          diagnostic={component:r.component,code:r.diagnostic.code,message:r.diagnostic.message};
          return finish(r.status==="undefined"?"undefined":r.status,"automatic-"+r.diagnostic.code);
        }
        jets={position:[...r.values],jacobian:r.jacobian.map(row=>[...row]),hessians:r.hessians!.map(h=>h.map(row=>[...row]))};
      }else if(settings.method==="symbolic"){
        position=vector(p); // retain original domain checks, even after symbolic simplification
        if(!symbolic){
          let work=0;
          const derivative=(a:MathematicalAst,id:string,component:number)=>{
            meter!.check();const allowance=Math.min(20000,MATHEMATICAL_PARAMETRIC_LIMITS.maxSymbolicWork-work,meter!.remaining());
            if(allowance<1)stop("limit","symbolic-work-budget");
            const d=differentiateMathematicalExpression(a,id,{context:symbolicContext[component],maxWork:allowance,maxTraceChars:262144});
            work+=d.work;meter!.consume(d.work);
            if(d.status!=="value"||!d.derivative){
              diagnostic={component,code:"symbolic-"+d.status,message:"B03 did not establish an unconditional derivative."};
              return stop(d.status==="limit"?"limit":"unsupported",diagnostic.code);
            }return d.derivative;
          };
          const firstAst=asts.map((a,i)=>names.map(id=>derivative(a,id,i)));
          const secondAst=firstAst.map((row,i)=>row.map((a,j)=>names.map((id,k)=>k<j?null:derivative(a,id,i))));
          const first=firstAst.map((row,i)=>row.map(a=>compileReal(a,symbolicContext[i]!.assumptions)));
          const second=secondAst.map((row,i)=>row.map((entries,j)=>entries.map((a,k)=>compileReal((a??secondAst[i]![k]![j]!)!,symbolicContext[i]!.assumptions))));
          symbolic={first,second};
        }
        jets={position,jacobian:symbolic.first.map((row,i)=>row.map(r=>scalar(r,p,i))),
          hessians:symbolic.second.map((h,i)=>h.map(row=>row.map(r=>scalar(r,p,i))))};
      }else{
        const relativeStep=positive(settings.relativeStep,Math.pow(Number.EPSILON,.25),"difference-step"),
          tolerance=positive(settings.differenceTolerance,1e-4,"difference-tolerance");
        if(relativeStep>=1||tolerance>=1)stop("invalid","invalid-difference-policy");
        const cache=new Map<string,number[]>(),sample=(x:number[])=>{
          if(x.some((v,i)=>!contains(axes[i]!,v)))stop("unconverged","centered-stencil-outside-domain");
          const key=JSON.stringify(x),cached=cache.get(key);if(cached)return cached;
          const value=vector(x);cache.set(key,value);return value;
        };
        position=sample(p);
        const steps=p.map((v,i)=>Math.min(relativeStep*Math.max(1,Math.abs(v)),(v-axes[i]!.min)/2,(axes[i]!.max-v)/2));
        if(steps.some(h=>!(h>0)))return finish("undefined","centered-stencil-requires-interior-point");
        const estimate=(factor:number)=>{
          const n=p.length,g=Array.from({length:ambientDimension},()=>Array<number>(n).fill(0)),h=Array.from({length:ambientDimension},()=>Array.from({length:n},()=>Array<number>(n).fill(0)));
          const coordinates=p.map((x,i)=>{
            const l=x-steps[i]!*factor,r=x+steps[i]!*factor;
            if(!finite(l)||!finite(r)||!(l<x&&r>x)||!finite(r-l))stop("unconverged","difference-step-resolution");return {l,r,hm:x-l,hp:r-x};
          });
          const shifted=(changes:readonly (readonly[number,number])[])=>{const x=[...p];changes.forEach(([i,v])=>{x[i]=v;});return sample(x);};
          for(let j=0;j<n;j++){
            const {l,r,hm,hp}=coordinates[j]!,left=shifted([[j,l]]),right=shifted([[j,r]]);
            for(let i=0;i<ambientDimension;i++){
              const dl=checked((position![i]!-left[i]!)/hm),dr=checked((right[i]!-position![i]!)/hp);
              g[i]![j]=checked((hp/(hm+hp))*dl+(hm/(hm+hp))*dr);
              h[i]![j]![j]=checked(2*((dr-dl)/(hm+hp)));
            }
          }
          if(n===2){
            const a=coordinates[0]!,b=coordinates[1]!,pp=shifted([[0,a.r],[1,b.r]]),pm=shifted([[0,a.r],[1,b.l]]),mp=shifted([[0,a.l],[1,b.r]]),mm=shifted([[0,a.l],[1,b.l]]);
            for(let i=0;i<ambientDimension;i++)h[i]![0]![1]=h[i]![1]![0]=checked(((pp[i]!-pm[i]!)-(mp[i]!-mm[i]!))/(a.r-a.l)/(b.r-b.l));
          }
          return {jacobian:g,hessians:h};
        };
        const coarse=estimate(1),fine=estimate(.5);
        let change=0,jacobianChange=0;
        const compare=(a:number,b:number)=>{const d=checked(Math.abs(a-b));change=Math.max(change,d/Math.max(1,Math.abs(b)));return d;};
        fine.jacobian.forEach((row,i)=>row.forEach((v,j)=>{jacobianChange=Math.max(jacobianChange,compare(coarse.jacobian[i]![j]!,v));}));
        fine.hessians.forEach((h,i)=>h.forEach((row,j)=>row.forEach((v,k)=>compare(coarse.hessians[i]![j]![k]!,v))));
        differenceEvidence={steps:steps.map(h=>h*.5),maximumScaledChange:change,maximumJacobianChange:jacobianChange};
        if(change>tolerance)return finish("unconverged","finite-difference-refinement-disagreement");
        jets={position,...fine};
      }
      position=jets.position;
      const r=rank(jets.jacobian,absolute,relative);
      const uncertain=differenceEvidence!==null&&Math.abs(r.minimumStretch-r.rankThreshold)<=Math.sqrt(ambientDimension*names.length)*differenceEvidence.maximumJacobianChange;
      const regularity:ParametricRegularity=uncertain?"unresolved":r.rankEstimate===names.length?"regular":"degenerate";
      const unitTangents=regularity==="regular"?r.tangents.map(t=>{const length=norm(t);return t.map(v=>checked(v/length));}):null;
      meter.check();
      return {...finish("value",regularity==="regular"?"full-numerical-rank":regularity==="degenerate"?"rank-below-tolerance":"rank-uncertain-from-refinement"),
        ...r,position,jacobian:jets.jacobian,hessians:jets.hessians,regularity,unitTangents};
    }catch(e){const error=statusOf(e);return finish(error.status==="invalid"&&diagnostic!==null&&["domain","singularity"].includes((diagnostic as {code:string}).code)?"undefined":error.status,error.message);}
  };
  return Object.freeze({axes,ambientDimension,source,evaluate});
}

export type ParametricRegularityMask=Readonly<{schemaVersion:1;source:ParametricSource|null;method:ParametricDerivativeMethod;shape:readonly number[];
  status:"completed"|"limit"|"cancelled"|"invalid";reason:string;points:readonly (readonly number[])[];mask:readonly ParametricRegularity[];
  statuses:readonly ParametricDifferentialResult["status"][];evaluations:number;work:number}>;
/** Deterministic lexicographic grid, including poles for closed axes; omitted samples are not marked regular. */
export function sampleMathematicalParametricRegularity(plan:ParametricDifferentialPlan,counts:readonly number[],settings:ParametricDifferentialSettings,control:ScientificControl={}):ParametricRegularityMask{
  let shape:number[]=[],meter:ScientificMeter|undefined,evaluations=0,work=0;
  const points:number[][]=[],mask:ParametricRegularity[]=[],statuses:ParametricDifferentialResult["status"][]=[];
  const finish=(status:ParametricRegularityMask["status"],reason:string):ParametricRegularityMask=>({schemaVersion:1,source:plan.source,method:settings.method,shape,status,reason,points,mask,statuses,evaluations,work});
  try{
    meter=scientificBudget(settings,control);meter.check();
    shape=numbers(counts);
    if(shape.length!==plan.axes.length||shape.some(n=>!Number.isSafeInteger(n)||n<2)||shape.reduce((a,b)=>a*b,1)>MATHEMATICAL_PARAMETRIC_LIMITS.maxSamples)return finish("invalid","invalid-grid-shape");
    const axes=plan.axes.map((a,i)=>Array.from({length:shape[i]!},(_,j)=>{
      const lo=a.includeMin?0:1,hi=a.includeMax?0:1,f=(j+lo)/(shape[i]!-1+lo+hi);return f===0?a.min:f===1?a.max:a.min+(a.max-a.min)*f;
    }));
    const grid=axes.length===1?axes[0]!.map(x=>[x]):axes[0]!.flatMap(x=>axes[1]!.map(y=>[x,y]));
    for(const point of grid){
      meter.check();const remaining=meter.limits.maxEvaluations-evaluations,remainingWork=meter.limits.maxWork-work;
      if(remaining<=0||remainingWork<=0)return finish("limit","aggregate-sample-budget");
      const r=plan.evaluate(point,{...settings,maxEvaluations:remaining,maxWork:remainingWork},control);
      evaluations+=r.evaluations;work+=r.work;
      if(r.status==="cancelled"||r.status==="limit")return finish(r.status,r.reason);
      points.push(point);mask.push(r.regularity);statuses.push(r.status);
    }
    return finish("completed","sample-grid-complete");
  }catch(e){const r=statusOf(e);return finish(r.status==="cancelled"?"cancelled":r.status==="limit"?"limit":"invalid",r.message);}
}
