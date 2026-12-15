import {validateMathematicalAst,type MathematicalAst} from "./mathematicalAst";
import {differentiateMathematicalNumericVector,MATHEMATICAL_AD_LIMITS} from "./mathematicalNumericEvaluator";
import {symmetricNumericEigenpairs,MATHEMATICAL_NUMERIC_LINEAR_LIMITS} from "./mathematicalNumericLinearAlgebra";
import {analyzeVectorField3DEigenvalues,type VectorField3DMatrix3} from "./vectorField3DEigenanalysis";
import {bind,checked,compileReal,dense,finite,numbers,parameters,positive,scientificBudget,statusOf,stop,
  type ScientificBudget,type ScientificControl,type ScientificMeter} from "./mathematicalScientificSolverControl";

export const MATHEMATICAL_FIELD_OPERATORS=Object.freeze({
  gradient:"native.field.gradient",directionalDerivative:"native.field.directional-derivative",hessian:"native.field.hessian",
  jacobian:"native.field.jacobian",divergence:"native.field.divergence",curl:"native.field.curl",
  laplacian:"native.field.laplacian",criticalPoint:"native.field.critical-point",version:1,
} as const);
export const MATHEMATICAL_FIELD_LIMITS=Object.freeze({maxSamples:1024,maxAxisSamples:33});
export type MathematicalFieldAxis=Readonly<{id:"x"|"y"|"z";min:number;max:number;includeMin:boolean;includeMax:boolean;unit:string}>;
export type MathematicalFieldSource=Readonly<{kind:"native"|"graph-document"|"vector-field3d-document";id:string;revision:number;structuralHash:string;objectId?:string}>;
export type MathematicalFieldDefinition=Readonly<{
  kind:"scalar"|"vector";axes:readonly MathematicalFieldAxis[];components:readonly MathematicalAst[];
  componentUnits?:readonly string[];bindings?:Readonly<Record<string,number>>;assumptions?:unknown;source?:MathematicalFieldSource;
}>;
export type MathematicalFieldSettings=ScientificBudget&Readonly<{
  direction?:readonly number[];criticalTolerance?:number;absoluteDerivativeTolerance?:number;relativeDerivativeTolerance?:number;
}>;
export type MathematicalFieldCriticalPoint=Readonly<{
  classification:"not-critical"|"minimum"|"maximum"|"saddle"|"degenerate"|"source"|"sink"|"spiral-source"|"spiral-sink"|"spiral-saddle"|"nonhyperbolic"|"unresolved"|"boundary";
  residual:number|null;threshold:number;reason:string;eigenvalues:readonly Readonly<{real:number;imaginary:number}>[]|null;
}>;
export type MathematicalFieldResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;method:"forward-dual";frame:"cartesian";kind:"scalar"|"vector";
  source:MathematicalFieldSource|null;axes:readonly MathematicalFieldAxis[];componentUnits:readonly string[];point:readonly number[];
  status:"value"|"partial"|"invalid"|"unsupported"|"undefined"|"unconverged"|"limit"|"cancelled";reason:string;diagnostics:readonly string[];
  value:readonly number[]|null;gradient:readonly number[]|null;hessian:readonly (readonly number[])[]|null;
  jacobian:readonly (readonly number[])[]|null;directionUnit:readonly number[]|null;directionalDerivative:readonly number[]|null;
  magnitude:number|null;laplacian:number|null;divergence:number|null;curl: number|readonly [number,number,number]|null;
  curlOfGradient:number|readonly [number,number,number]|null;
  conservativeDiagnostic:"local-curl-consistent-with-zero"|"local-nonzero-curl"|"unavailable";
  criticalPoint:MathematicalFieldCriticalPoint|null;coordinateUnitsCompatible:boolean;componentUnitsCompatible:boolean;
  evaluations:number;work:number;derivativeDiagnostic:Readonly<{code:string;message:string;component:number|null}>|null;
}>;
export type MathematicalFieldPlan=Readonly<{
  kind:"scalar"|"vector";axes:readonly MathematicalFieldAxis[];componentUnits:readonly string[];source:MathematicalFieldSource|null;
  evaluate(point:readonly number[],settings?:MathematicalFieldSettings,control?:ScientificControl):MathematicalFieldResult;
}>;
const uniform=(s:readonly string[])=>s.every(x=>x===s[0]);
const contains=(a:MathematicalFieldAxis,x:number)=>finite(x)&&(x>a.min||x===a.min&&a.includeMin)&&(x<a.max||x===a.max&&a.includeMax);
const norm=(a:readonly number[])=>checked(Math.hypot(...a));
const curlOf=(j:readonly(readonly number[])[]):number|readonly[number,number,number]=>j.length===2?
  checked(j[1]![0]!-j[0]![1]!):[checked(j[2]![1]!-j[1]![2]!),checked(j[0]![2]!-j[2]![0]!),checked(j[1]![0]!-j[0]![1]!)];
const trace=(j:readonly(readonly number[])[])=>checked(j.reduce((s,row,i)=>s+row[i]!,0));
const unitLabel=(x:unknown):string=>typeof x==="string"&&x.length>0&&x.length<=160?x:stop("invalid","invalid-unit-label");
const copySource=(s:MathematicalFieldSource|undefined):MathematicalFieldSource|null=>{
  if(s===undefined)return null;
  if(!s||!["native","graph-document","vector-field3d-document"].includes(s.kind)||typeof s.id!=="string"||!s.id||
    !Number.isSafeInteger(s.revision)||s.revision<1||typeof s.structuralHash!=="string"||!s.structuralHash||
    (s.objectId!==undefined&&(typeof s.objectId!=="string"||!s.objectId)))stop("invalid","invalid-field-provenance");
  return Object.freeze({...s});
};
function eigenEvidence(j:readonly(readonly number[])[],meter:ScientificMeter,control:ScientificControl){
  const n=j.length,symmetric=j.every((r,i)=>r.every((v,k)=>v===j[k]![i]));
  if(symmetric){
    if(meter.remaining()<1)stop("limit","critical-point-work-budget");
    const e=symmetricNumericEigenpairs(j,{maxWork:Math.min(meter.remaining(),MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxWork),deadlineMs:Number.isFinite(meter.deadline)?meter.deadline:undefined,signal:meter.signal,shouldCancel:control.shouldCancel});
    meter.consume(e.work);
    if(e.status==="limit"||e.status==="cancelled")stop(e.status,e.reason);
    return {resolved:e.status==="value",values:e.eigenpairs?.map(x=>({real:x.eigenvalue,imaginary:0}))??null};
  }
  meter.consume(128); // fixed-size closed-form 2/3D characteristic calculation
  if(n===3){const e=analyzeVectorField3DEigenvalues(j as VectorField3DMatrix3,"coordinate-rate");
    return {resolved:e.status==="resolved",values:e.eigenvalues};}
  const scale=Math.max(...j.flatMap(r=>r.map(Math.abs)));
  if(scale===0)return {resolved:true,values:[{real:0,imaginary:0},{real:0,imaginary:0}]};
  const a=j[0]![0]!/scale,b=j[0]![1]!/scale,c=j[1]![0]!/scale,d=j[1]![1]!/scale;
  const mid=(a+d)/2,disc=((a-d)/2)**2+b*c,det=a*d-b*c;
  // Near repeated roots in a non-symmetric matrix are not a trustworthy local classification.
  const resolved=Math.abs(disc)>64*Number.EPSILON*Math.max(1,Math.abs(b*c),((a-d)/2)**2);
  if(disc<0){const real=checked(mid*scale),imaginary=checked(Math.sqrt(-disc)*scale);return {resolved,values:[{real,imaginary},{real,imaginary:-imaginary}]};}
  const dominant=mid+(mid>=0?1:-1)*Math.sqrt(disc),other=dominant===0?mid-Math.sqrt(disc):det/dominant;
  return {resolved,values:[{real:checked(dominant*scale),imaginary:0},{real:checked(other*scale),imaginary:0}]};
}
function classify(kind:"scalar"|"vector",residual:number,threshold:number,j:readonly(readonly number[])[],point:readonly number[],
  axes:readonly MathematicalFieldAxis[],absolute:number,relative:number,meter:ScientificMeter,control:ScientificControl):MathematicalFieldCriticalPoint{
  const result=(classification:MathematicalFieldCriticalPoint["classification"],reason:string,eigenvalues:MathematicalFieldCriticalPoint["eigenvalues"]=null)=>
    ({classification,reason,residual,threshold,eigenvalues});
  if(residual>threshold)return result("not-critical","residual-above-threshold");
  if(point.some((x,i)=>x===axes[i]!.min||x===axes[i]!.max))return result("boundary","interior-classification-required");
  const e=eigenEvidence(j,meter,control);
  if(!e.resolved||!e.values)return result("unresolved","eigenanalysis-unqualified",e.values);
  const tolerance=Math.max(absolute,relative*Math.max(...e.values.map(x=>Math.hypot(x.real,x.imaginary))));
  const roots=e.values,positive=roots.filter(x=>x.real>tolerance).length,negative=roots.filter(x=>x.real< -tolerance).length;
  if(kind==="scalar"){
    if(positive&&negative)return result("saddle","indefinite-hessian",roots);
    if(positive===roots.length)return result("minimum","positive-definite-hessian",roots);
    if(negative===roots.length)return result("maximum","negative-definite-hessian",roots);
    return result("degenerate","semidefinite-or-zero-hessian",roots);
  }
  const spiral=roots.some(x=>Math.abs(x.imaginary)>tolerance);
  if(positive+negative!==roots.length)return result("nonhyperbolic","zero-real-part-linearization",roots);
  return result(positive&&negative?(spiral?"spiral-saddle":"saddle"):positive?(spiral?"spiral-source":"source"):(spiral?"spiral-sink":"sink"),
    "local-linearization-at-residual-qualified-point",roots);
}

/** Cartesian only; intrinsic surface derivatives are a different operator family. */
export function prepareMathematicalField(input:MathematicalFieldDefinition):MathematicalFieldPlan{
  if(input.kind!=="scalar"&&input.kind!=="vector")stop("invalid","invalid-field-kind");
  const axes=Object.freeze(dense(input.axes,3).map((a,i)=>{
    const x=a as MathematicalFieldAxis;
    if(!x||x.id!==["x","y","z"][i]||!finite(x.min)||!finite(x.max)||x.min>=x.max||!finite(x.max-x.min)||
      typeof x.includeMin!=="boolean"||typeof x.includeMax!=="boolean")stop("invalid","invalid-cartesian-domain");
    return Object.freeze({...x,unit:unitLabel(x.unit)});
  }));
  if(axes.length<2)stop("unsupported","two-or-three-cartesian-coordinates-required");
  const names=axes.map(a=>a.id),asts=dense(input.components,3).map(validateMathematicalAst);
  if(asts.length!==(input.kind==="scalar"?1:axes.length))stop("invalid","field-component-count");
  const componentUnits=Object.freeze(input.componentUnits===undefined?asts.map(()=> "unitless"):dense(input.componentUnits,3).map(unitLabel));
  if(componentUnits.length!==asts.length)stop("invalid","component-unit-count");
  const base=parameters(input.bindings,names),source=copySource(input.source);
  for(const a of asts)if(names.some(id=>!a.symbols.some(s=>s.id===id)))stop("invalid","common-coordinate-scope-required");
  const plans=asts.map(a=>compileReal(a,input.assumptions)),kind=input.kind,coordinateUnitsCompatible=uniform(axes.map(a=>a.unit)),
    componentUnitsCompatible=uniform(componentUnits);
  const evaluate:MathematicalFieldPlan["evaluate"]=(point,settings={},control={})=>{
    let meter:ScientificMeter|undefined,p:number[]=[],derivativeDiagnostic:MathematicalFieldResult["derivativeDiagnostic"]=null;
    const finish=(status:MathematicalFieldResult["status"],reason:string):MathematicalFieldResult=>({
      schemaVersion:1,precision:"binary64",exact:false,method:"forward-dual",frame:"cartesian",kind,source,axes,componentUnits,
      status,reason,point:p,diagnostics:[],value:null,gradient:null,hessian:null,jacobian:null,directionUnit:null,directionalDerivative:null,
      magnitude:null,laplacian:null,divergence:null,curl:null,curlOfGradient:null,conservativeDiagnostic:"unavailable",criticalPoint:null,
      coordinateUnitsCompatible,componentUnitsCompatible,...(meter?.usage()??{evaluations:0,work:0}),derivativeDiagnostic
    });
    try{
      meter=scientificBudget(settings,control);meter.check();
      p=numbers(point);
      if(p.length!==names.length||p.some((v,i)=>!contains(axes[i]!,v)))return finish("invalid","point-outside-cartesian-domain");
      const threshold=positive(settings.criticalTolerance,1e-10,"critical-tolerance"),absolute=positive(settings.absoluteDerivativeTolerance,1e-10,"absolute-derivative-tolerance"),
        relative=positive(settings.relativeDerivativeTolerance,1e-8,"relative-derivative-tolerance");
      if(relative>=1)stop("invalid","relative-derivative-tolerance");
      let directionUnit:number[]|null=null;const diagnostics:string[]=[];
      if(settings.direction!==undefined){
        const direction=numbers(settings.direction);if(direction.length!==names.length)stop("invalid","direction-dimension");
        const scale=Math.max(...direction.map(Math.abs));
        if(scale===0)diagnostics.push("zero-direction-withheld");
        else if(!coordinateUnitsCompatible)diagnostics.push("mixed-coordinate-units-direction-withheld");
        else {const scaled=direction.map(v=>v/scale),length=norm(scaled);directionUnit=scaled.map(v=>v/length);}
      }
      meter.startEvaluation();const d=differentiateMathematicalNumericVector(plans,bind(base,names,p),names,
        {order:kind==="scalar"?2:1,maxWork:Math.min(meter.remaining(),MATHEMATICAL_AD_LIMITS.maxWork),deadlineMs:meter.deadline,signal:meter.signal});
      meter.consume(d.work);
      if(d.status!=="value"){derivativeDiagnostic={code:d.diagnostic.code,message:d.diagnostic.message,component:d.component};return finish(["domain","singularity","nondifferentiable"].includes(d.diagnostic.code)?"undefined":d.status,"automatic-"+d.diagnostic.code);}
      const j=d.jacobian,gradient=kind==="scalar"?j[0]!:null,hessian=kind==="scalar"?d.hessians![0]!:null;
      const compatible=coordinateUnitsCompatible&&componentUnitsCompatible;
      if(!coordinateUnitsCompatible)diagnostics.push("mixed-coordinate-unit-labels");
      if(!componentUnitsCompatible)diagnostics.push("mixed-component-unit-labels");
      const magnitude=(kind==="scalar"?coordinateUnitsCompatible:componentUnitsCompatible)?norm(kind==="scalar"?gradient!:d.values):null;
      const laplacian=hessian&&coordinateUnitsCompatible?trace(hessian):null;
      const divergence=kind==="vector"&&compatible?trace(j):null,curl=kind==="vector"&&compatible?curlOf(j):null;
      const curlOfGradient=hessian&&coordinateUnitsCompatible?curlOf(hessian):null;
      const directionalDerivative=directionUnit?j.map(row=>checked(row.reduce((s,v,i)=>s+v*directionUnit![i]!,0))):null;
      const curlMagnitude=curl===null?null:typeof curl==="number"?Math.abs(curl):norm(curl);
      const curlThreshold=Math.max(absolute,relative*Math.max(...j.flatMap(r=>r.map(Math.abs))));
      const conservativeDiagnostic=curlMagnitude===null?"unavailable":curlMagnitude<=curlThreshold?"local-curl-consistent-with-zero":"local-nonzero-curl";
      const criticalPoint=compatible&&magnitude!==null?classify(kind,magnitude,threshold,kind==="scalar"?hessian!:j,p,axes,absolute,relative,meter,control):null;
      meter.check();
      return {...finish(diagnostics.length?"partial":"value",diagnostics.length?"some-operators-withheld":"qualified-cartesian-derivatives"),
        diagnostics,value:d.values,gradient,hessian,jacobian:kind==="vector"?j:null,directionUnit,directionalDerivative,magnitude,laplacian,divergence,curl,curlOfGradient,
        conservativeDiagnostic,criticalPoint};
    }catch(e){const error=statusOf(e);return finish(error.status,error.message);}
  };
  return Object.freeze({kind,axes,componentUnits,source,evaluate});
}
export type MathematicalFieldGrid=Readonly<{
  schemaVersion:1;frame:"cartesian";source:MathematicalFieldSource|null;kind:"scalar"|"vector";
  status:"completed"|"partial"|"invalid"|"limit"|"cancelled";reason:string;shape:readonly number[];points:readonly (readonly number[])[];
  samples:readonly (MathematicalFieldResult|null)[];mask:readonly ("valid"|"partial"|"undefined"|"not-evaluated")[];
  conservativeDiagnostic:"nonzero-curl-observed"|"all-samples-consistent-with-zero-curl"|"inconclusive"|"unavailable";
  evaluations:number;work:number;
}>;
/** Deterministic lexicographic grid/plane slice; count=1 requires an explicit in-domain fixed coordinate. */
export function sampleMathematicalField(plan:MathematicalFieldPlan,counts:readonly number[],settings:MathematicalFieldSettings={},
  fixed:readonly(number|null)[]=plan.axes.map(()=>null),control:ScientificControl={}):MathematicalFieldGrid{
  let shape:number[]=[],meter:ScientificMeter|undefined,evaluations=0,work=0,points:number[][]=[];
  const samples:(MathematicalFieldResult|null)[]=[],mask:MathematicalFieldGrid["mask"][number][]=[];
  const finish=(status:MathematicalFieldGrid["status"],reason:string):MathematicalFieldGrid=>{
    const nonzero=samples.some(r=>r?.conservativeDiagnostic==="local-nonzero-curl"),all=points.length>0&&samples.every(r=>r?.conservativeDiagnostic==="local-curl-consistent-with-zero");
    return {schemaVersion:1,frame:"cartesian",source:plan.source,kind:plan.kind,status,reason,shape,points,samples,mask,evaluations,work,
      conservativeDiagnostic:plan.kind==="scalar"?"unavailable":nonzero?"nonzero-curl-observed":all?"all-samples-consistent-with-zero-curl":"inconclusive"};
  };
  try{
    meter=scientificBudget(settings,control);shape=numbers(counts);
    const f=dense(fixed,3);
    if(shape.length!==plan.axes.length||f.length!==shape.length||shape.some(n=>!Number.isSafeInteger(n)||n<1||n>MATHEMATICAL_FIELD_LIMITS.maxAxisSamples)||
      shape.reduce((a,b)=>a*b,1)>MATHEMATICAL_FIELD_LIMITS.maxSamples)return finish("invalid","invalid-field-grid-shape");
    const values=plan.axes.map((a,i)=>{
      const count=shape[i]!,v=f[i];if(count===1){if(!finite(v)||!contains(a,v))return stop("invalid","invalid-fixed-coordinate");return [v];}
      if(v!==null)return stop("invalid","fixed-coordinate-requires-single-sample");
      const lo=a.includeMin?0:1,hi=a.includeMax?0:1;
      const out=Array.from({length:count},(_,j)=>{const t=(j+lo)/(count-1+lo+hi);return t===0?a.min:t===1?a.max:a.min+(a.max-a.min)*t;});
      if(out.some((x,j)=>!contains(a,x)||j>0&&x<=out[j-1]!))stop("invalid","grid-resolution-unrepresentable");
      return out;
    });
    points=values.reduce<number[][]>((prev,axis)=>prev.flatMap(p=>axis.map(v=>[...p,v])),[[]]);
    points.forEach(()=>{samples.push(null);mask.push("not-evaluated");});
    meter.check();
    for(let i=0;i<points.length;i++){
      meter.check();const remaining=meter.limits.maxEvaluations-evaluations,remainingWork=meter.limits.maxWork-work;
      if(remaining<=0||remainingWork<=0)return finish("limit","aggregate-sample-budget");
      const r=plan.evaluate(points[i]!,{...settings,maxEvaluations:remaining,maxWork:remainingWork},control);
      evaluations+=r.evaluations;work+=r.work;
      if(r.status==="cancelled"||r.status==="limit")return finish(r.status,r.reason);
      samples[i]=r;mask[i]=r.status==="value"?"valid":r.status==="partial"?"partial":"undefined";
    }
    return finish(mask.every(m=>m==="valid")?"completed":"partial","field-grid-sampled");
  }catch(e){const r=statusOf(e);return finish(r.status==="cancelled"?"cancelled":r.status==="limit"?"limit":"invalid",r.message);}
}
