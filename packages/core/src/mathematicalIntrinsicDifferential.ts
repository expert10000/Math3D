import {computeMathematicalSurfaceMetric,type MathematicalSurfaceMatrix2,type MathematicalSurfaceVector3} from "./mathematicalSurfaceMetric";
import type {ParametricDifferentialPlan,ParametricDifferentialResult} from "./mathematicalParametricDifferential";
import {validateMathematicalAst,type MathematicalAst} from "./mathematicalAst";
import {differentiateMathematicalNumericVector,MATHEMATICAL_AD_LIMITS} from "./mathematicalNumericEvaluator";
import {bind,checked,compileReal,dense,finite,numbers,parameters,scientificBudget,statusOf,stop,type ScientificBudget,type ScientificControl} from "./mathematicalScientificSolverControl";

export type IntrinsicVector2=readonly [number,number];
export type IntrinsicTensor3=readonly [MathematicalSurfaceMatrix2,MathematicalSurfaceMatrix2];
export const MATHEMATICAL_INTRINSIC_OPERATORS=Object.freeze({version:1,connection:"native.surface.christoffel",gradient:"native.surface.gradient",covariantDerivative:"native.surface.covariant-derivative",divergence:"native.surface.divergence",laplaceBeltrami:"native.surface.laplace-beltrami",geodesic:"native.surface.geodesic"});
export type IntrinsicConnection=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;source:ParametricDifferentialResult["source"];parameters:readonly number[];
  method:ParametricDifferentialResult["method"];status:"value"|"unavailable"|"unconverged"|"invalid";reason:string;
  position:MathematicalSurfaceVector3|null;metric:MathematicalSurfaceMatrix2|null;inverseMetric:MathematicalSurfaceMatrix2|null;
  tangents:readonly [MathematicalSurfaceVector3,MathematicalSurfaceVector3]|null;
  /** Gamma[k][i][j] = Gamma^k_ij; metricDerivatives[k][i][j] = partial_k g_ij. */
  christoffel:IntrinsicTensor3|null;metricDerivatives:IntrinsicTensor3|null;
  metricCompatibilityResidual:number|null;torsionResidual:number|null;
}>;
const indices=[0,1] as const;
const tuple=(f:(i:0|1)=>number):IntrinsicVector2=>[checked(f(0)),checked(f(1))];
const matrix=(f:(i:0|1,j:0|1)=>number):MathematicalSurfaceMatrix2=>[tuple(j=>f(0,j)),tuple(j=>f(1,j))];
const tensor=(f:(k:0|1,i:0|1,j:0|1)=>number):IntrinsicTensor3=>[matrix((i,j)=>f(0,i,j)),matrix((i,j)=>f(1,i,j))];
const sum2=(f:(i:0|1)=>number)=>checked(f(0)+f(1));
const dot=(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3)=>checked(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]);
const mapVector=(t:readonly [MathematicalSurfaceVector3,MathematicalSurfaceVector3],v:IntrinsicVector2):MathematicalSurfaceVector3=>
  [checked(t[0][0]*v[0]+t[1][0]*v[1]),checked(t[0][1]*v[0]+t[1][1]*v[1]),checked(t[0][2]*v[0]+t[1][2]*v[1])];
const scaledResidual=(a:number,b:number,scale:number)=>checked(Math.abs(a/scale-b/scale));
/** Connection from a D01 two-jet and the qualified D02 inverse. Intrinsic; independent of normal orientation. */
export function computeMathematicalIntrinsicConnection(d:ParametricDifferentialResult):IntrinsicConnection{
  const m=computeMathematicalSurfaceMetric(d);
  const base:IntrinsicConnection={schemaVersion:1,precision:"binary64",exact:false,source:d.source,parameters:d.parameters,method:d.method,
    status:"unavailable",reason:"qualified-regular-metric-required:"+m.reason,position:m.position,metric:m.metricTensor,inverseMetric:m.inverseMetric,tangents:m.parameterTangents,
    christoffel:null,metricDerivatives:null,metricCompatibilityResidual:null,torsionResidual:null};
  if(m.regularity!=="regular"||!m.inverseMetric||!m.metricTensor||!m.parameterTangents||!d.hessians)return base;
  try{
    const t=m.parameterTangents,g=m.metricTensor,inv=m.inverseMetric,h=d.hessians;
    const second=(i:0|1,j:0|1):MathematicalSurfaceVector3=>[h[0]![i]![j]!,h[1]![i]![j]!,h[2]![i]![j]!];
    const dg=tensor((k,i,j)=>dot(second(k,i),t[j])+dot(t[i],second(k,j)));
    // Project the ambient second partials onto the coordinate tangent basis.
    const gamma=tensor((k,i,j)=>sum2(l=>inv[k][l]*dot(t[l],second(i,j))));
    let compatibility=0,torsion=0;
    for(const k of indices)for(const i of indices)for(const j of indices){
      const terms=indices.flatMap(l=>[checked(gamma[l][k][i]*g[l][j]),checked(gamma[l][k][j]*g[i][l])]);
      const scale=Math.max(1,...terms.map(Math.abs),Math.abs(dg[k][i][j]));
      compatibility=Math.max(compatibility,Math.abs(dg[k][i][j]/scale-terms.reduce((s,v)=>s+v/scale,0)));
      torsion=Math.max(torsion,scaledResidual(gamma[k][i][j],gamma[k][j][i],Math.max(1,Math.abs(gamma[k][i][j]),Math.abs(gamma[k][j][i]))));
    }
    const ok=compatibility<=1e-8&&torsion<=1e-8;
    return {...base,status:ok?"value":"unconverged",reason:ok?"metric-compatible-torsion-free-connection":"connection-residual-unqualified",
      christoffel:ok?gamma:null,metricDerivatives:dg,metricCompatibilityResidual:compatibility,torsionResidual:torsion};
  }catch(e){return {...base,status:"unconverged",reason:statusOf(e).message};}
}
export type IntrinsicFieldDefinition=Readonly<{kind:"scalar"|"vector";components:readonly MathematicalAst[];bindings?:Readonly<Record<string,number>>;assumptions?:unknown}>;
export type IntrinsicFieldResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;kind:"scalar"|"vector";status:"value"|"invalid"|"unsupported"|"undefined"|"unconverged"|"limit"|"cancelled"|"unavailable";
  reason:string;connection:IntrinsicConnection|null;value:readonly number[]|null;
  /** Scalar gradient in contravariant coordinates and ambient tangent vector. */
  gradient:IntrinsicVector2|null;ambientGradient:MathematicalSurfaceVector3|null;covariantHessian:MathematicalSurfaceMatrix2|null;laplaceBeltrami:number|null;
  /** Vector field given by contravariant components V^i; derivative rows i, columns j = nabla_j V^i. */
  ambientVector:MathematicalSurfaceVector3|null;covariantDerivative:MathematicalSurfaceMatrix2|null;divergence:number|null;
  evaluations:number;work:number;
}>;
export type IntrinsicFieldPlan=Readonly<{kind:"scalar"|"vector";surface:ParametricDifferentialPlan;evaluate(point:readonly number[],settings?:ScientificBudget,control?:ScientificControl):IntrinsicFieldResult}>;
/** A chart scalar or contravariant tangent-vector recipe. D04 Cartesian operators are deliberately not reused as intrinsic formulas. */
export function prepareMathematicalIntrinsicField(surface:ParametricDifferentialPlan,input:IntrinsicFieldDefinition):IntrinsicFieldPlan{
  if(surface.axes.length!==2||surface.ambientDimension!==3)stop("unsupported","two-parameter-surface-required");
  if(input.kind!=="scalar"&&input.kind!=="vector")stop("invalid","invalid-intrinsic-field-kind");
  const kind=input.kind,names=surface.axes.map(a=>a.id),asts=dense(input.components,2).map(validateMathematicalAst);
  if(asts.length!==(kind==="scalar"?1:2))stop("invalid","intrinsic-field-component-count");
  if(asts.some(a=>names.some(id=>!a.symbols.some(s=>s.id===id))))stop("invalid","common-chart-scope-required");
  const plans=asts.map(a=>compileReal(a,input.assumptions)),base=parameters(input.bindings,names);
  const evaluate:IntrinsicFieldPlan["evaluate"]=(point,settings={},control={})=>{
    let meter:ReturnType<typeof scientificBudget>|undefined,connection:IntrinsicConnection|null=null;
    const finish=(status:IntrinsicFieldResult["status"],reason:string):IntrinsicFieldResult=>({schemaVersion:1,precision:"binary64",exact:false,kind,status,reason,connection,value:null,
      gradient:null,ambientGradient:null,covariantHessian:null,laplaceBeltrami:null,ambientVector:null,covariantDerivative:null,divergence:null,...(meter?.usage()??{evaluations:0,work:0})});
    try{
      meter=scientificBudget(settings,control);meter.check();
      const p=numbers(point);
      const d=surface.evaluate(p,{method:"automatic",...meter.limits},control);
      for(let i=0;i<d.evaluations;i++)meter.startEvaluation();meter.consume(d.work);
      if(d.status!=="value")return finish(d.status,d.reason);
      meter.consume(128);
      connection=computeMathematicalIntrinsicConnection(d);
      if(connection.status!=="value"||!connection.christoffel||!connection.inverseMetric||!connection.tangents)return finish("unavailable",connection.reason);
      if(meter.remaining()<1)stop("limit","intrinsic-field-budget");
      meter.startEvaluation();
      const r=differentiateMathematicalNumericVector(plans,bind(base,names,p),names,{order:kind==="scalar"?2:1,maxWork:Math.min(meter.remaining(),MATHEMATICAL_AD_LIMITS.maxWork),deadlineMs:meter.deadline,signal:meter.signal});
      meter.consume(r.work);
      if(r.status!=="value")return finish(["domain","singularity","nondifferentiable"].includes(r.diagnostic.code)?"undefined":r.status,r.diagnostic.message);
      meter.consume(64);
      const gamma=connection.christoffel,inv=connection.inverseMetric,t=connection.tangents;
      if(kind==="scalar"){
        const df=r.jacobian[0]!,h=r.hessians![0]!;
        const gradient=tuple(i=>sum2(j=>inv[i][j]*df[j]!));
        const covariantHessian=matrix((i,j)=>h[i]![j]!-sum2(k=>gamma[k][i][j]*df[k]!));
        const laplaceBeltrami=sum2(i=>sum2(j=>inv[i][j]*covariantHessian[i][j]));
        return {...finish("value","qualified-intrinsic-scalar-operators"),value:r.values,gradient,ambientGradient:mapVector(t,gradient),covariantHessian,laplaceBeltrami};
      }
      const v=tuple(i=>r.values[i]!),covariantDerivative=matrix((i,j)=>r.jacobian[i]![j]!+sum2(k=>gamma[i][j][k]*v[k]));
      return {...finish("value","qualified-intrinsic-vector-operators"),value:v,ambientVector:mapVector(t,v),covariantDerivative,divergence:checked(covariantDerivative[0][0]+covariantDerivative[1][1])};
    }catch(e){const r=statusOf(e);return finish(r.status,r.message);}
  };
  return Object.freeze({kind,surface,evaluate});
}
export type IntrinsicCoordinateEvidence=Readonly<{status:"consistent"|"inconsistent"|"unavailable";reason:string;residuals:Readonly<Record<string,number>>;tolerance:number}>;
/** Compare a point in two charts. J = d(old)/d(new); H[k] = Hessian of old coordinate k in new chart. */
export function compareMathematicalIntrinsicCoordinates(old:IntrinsicFieldResult,current:IntrinsicFieldResult,J:MathematicalSurfaceMatrix2,H:IntrinsicTensor3,tolerance=1e-8):IntrinsicCoordinateEvidence{
  const residuals:Record<string,number>={};
  const finish=(status:IntrinsicCoordinateEvidence["status"],reason:string)=>({status,reason,residuals,tolerance});
  try{
    if(!finite(tolerance)||tolerance<=0||tolerance>=1)return finish("unavailable","invalid-tolerance");
    const a=old.connection,b=current.connection;
    if(old.status!=="value"||current.status!=="value"||old.kind!==current.kind||!a||!b||!a.position||!b.position||!a.tangents||!b.tangents||!a.metric||!b.metric||!a.christoffel||!b.christoffel)
      return finish("unavailable","qualified-two-chart-evidence-required");
    if(![...J.flat(),...H.flat(2)].every(finite)||J.length!==2||J.some(r=>r.length!==2)||H.length!==2||H.some(m=>m.length!==2||m.some(r=>r.length!==2)))
      return finish("unavailable","invalid-chart-transition");
    const scale=Math.max(...J.flat().map(Math.abs));
    if(scale===0||Math.abs(J[0][0]/scale*(J[1][1]/scale)-J[0][1]/scale*(J[1][0]/scale))<=64*Number.EPSILON)return finish("unavailable","singular-or-ill-conditioned-transition");
    const compare=(name:string,x:readonly number[],y:readonly number[])=>{
      if(x.length!==y.length)stop("invalid","coordinate-evidence-shape");
      residuals[name]=Math.max(...x.map((v,i)=>scaledResidual(v,y[i]!,Math.max(1,Math.abs(v),Math.abs(y[i]!)))));
    };
    const pull=(m:MathematicalSurfaceMatrix2)=>matrix((i,j)=>sum2(k=>sum2(l=>J[k][i]*m[k][l]*J[l][j])));
    compare("position",a.position,b.position);
    compare("tangent-transition",b.tangents.flat(),indices.flatMap(i=>mapVector(a.tangents!,tuple(k=>J[k][i]))));
    compare("metric-pullback",b.metric.flat(),pull(a.metric).flat());
    const left=tensor((k,i,j)=>sum2(l=>J[k][l]*b.christoffel![l][i][j]));
    const right=tensor((k,i,j)=>H[k][i][j]+sum2(l=>sum2(m=>a.christoffel![k][l][m]*J[l][i]*J[m][j])));
    compare("connection-transformation",left.flat(2),right.flat(2));
    if(old.kind==="scalar"&&old.value&&current.value&&old.ambientGradient&&current.ambientGradient&&old.covariantHessian&&current.covariantHessian&&old.laplaceBeltrami!==null&&current.laplaceBeltrami!==null){
      compare("scalar",old.value,current.value);compare("ambient-gradient",old.ambientGradient,current.ambientGradient);
      compare("covariant-hessian",current.covariantHessian.flat(),pull(old.covariantHessian).flat());compare("laplace-beltrami",[old.laplaceBeltrami],[current.laplaceBeltrami]);
    }else if(old.kind==="vector"&&old.ambientVector&&current.ambientVector&&old.covariantDerivative&&current.covariantDerivative&&old.divergence!==null&&current.divergence!==null){
      compare("ambient-vector",old.ambientVector,current.ambientVector);
      const l=matrix((i,j)=>sum2(k=>J[i][k]*current.covariantDerivative![k][j])),r=matrix((i,j)=>sum2(k=>old.covariantDerivative![i][k]*J[k][j]));
      compare("covariant-derivative",l.flat(),r.flat());compare("divergence",[old.divergence],[current.divergence]);
    }else return finish("unavailable","field-evidence-incomplete");
    return Object.values(residuals).every(v=>v<=tolerance)?finish("consistent","pointwise-coordinate-transformation-verified"):finish("inconsistent","coordinate-transformation-residual");
  }catch(e){return finish("unavailable",statusOf(e).message);}
}

/** Evaluate old coordinates as functions of the new ones. Store the map and its
 * two-jet together so a Jacobian from another point cannot be substituted. */
export function inspectChartTransition(old:IntrinsicFieldPlan,current:IntrinsicFieldPlan,
  components:readonly [MathematicalAst,MathematicalAst],point:IntrinsicVector2,tolerance=1e-8){
  const axes=current.surface.axes;
  const names=axes.map(a=>a.id);
  const transition=differentiateMathematicalNumericVector(components.map(c=>compileReal(c,undefined)),
    bind({},names,point),names,{order:2});
  const map={from:current.surface.source,to:old.surface.source,axes,components,input:[...point],
    output:transition.status==="value"?transition.values:null,J:transition.status==="value"?transition.jacobian:null,
    H:transition.status==="value"?transition.hessians:null};
  const masked=(reason:string)=>({map,status:"masked" as const,reason});
  if(!map.output||!map.J||!map.H)return masked("transition-derivative-unavailable");
  const a=old.evaluate(map.output),b=current.evaluate(point);
  if(a.status!=="value"||b.status!=="value")return masked(a.status!=="value"?a.reason:b.reason);
  const evidence=compareMathematicalIntrinsicCoordinates(a,b,map.J as MathematicalSurfaceMatrix2,
    map.H as IntrinsicTensor3,tolerance);
  if(evidence.status==="unavailable")return masked(evidence.reason);
  const capture=(r:IntrinsicFieldResult)=>({metric:r.connection!.metric,tangents:r.connection!.tangents,
    vector:r.ambientVector??r.ambientGradient,hessian:r.covariantHessian});
  return {map,...evidence,old:capture(a),current:capture(b),
    orientation:map.J[0][0]*map.J[1][1]-map.J[0][1]*map.J[1][0]>0?"preserved":"reversed"};
}
