import type { ParametricDifferentialResult, ParametricDifferentialPlan, ParametricDifferentialSettings } from "./mathematicalParametricDifferential";
import type { ScientificControl } from "./mathematicalScientificSolverControl";

export type MathematicalSurfaceVector3=readonly [number,number,number];
export type MathematicalSurfaceMatrix2=readonly [readonly [number,number],readonly [number,number]];
export type MathematicalSurfaceOrientationSign=1|-1;
export const MATHEMATICAL_SURFACE_METRIC_POLICY=Object.freeze({
  // Inverse of the represented Gram matrix must be useful, not merely finite.
  maxInverseCondition:1/(64*Number.EPSILON),inverseResidualTolerance:1e-8,minNormalSine:64*Number.EPSILON,
});
export type MathematicalSurfaceMetricResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;
  source:ParametricDifferentialResult["source"];method:ParametricDifferentialResult["method"];
  parameters:readonly number[];position:MathematicalSurfaceVector3|null;
  derivativeStatus:ParametricDifferentialResult["status"];derivativeReason:string;
  regularity:ParametricDifferentialResult["regularity"];rankEstimate:number|null;rankThreshold:number|null;
  differenceEvidence:ParametricDifferentialResult["differenceEvidence"];
  evaluations:number;work:number;
  status:"value"|"partial"|"degenerate"|"unresolved"|"invalid"|"unavailable";
  reason:string;diagnostics:readonly string[];
  orientation:Readonly<{convention:"ordered-parameter-cross";sign:MathematicalSurfaceOrientationSign}>;
  parameterTangents:readonly [MathematicalSurfaceVector3,MathematicalSurfaceVector3]|null;
  firstFundamentalForm:Readonly<{E:number;F:number;G:number}>|null;
  metricTensor:MathematicalSurfaceMatrix2|null;
  metricDeterminant:number|null;areaElement:number|null;
  inverseMetric:MathematicalSurfaceMatrix2|null;
  metricConditionEstimate:number|null;inverseResidualInfinity:number|null;
  inverseStatus:"value"|"not-regular"|"ill-conditioned"|"residual"|"unrepresentable"|"unavailable";
  normal:MathematicalSurfaceVector3|null;
  /** Orthonormal frame: tangentU × tangentV = oriented normal. */
  tangentFrame:Readonly<{tangentU:MathematicalSurfaceVector3;tangentV:MathematicalSurfaceVector3;normal:MathematicalSurfaceVector3}>|null;
  secondFundamentalForm:Readonly<{e:number;f:number;g:number}>|null;
  secondFormTensor:MathematicalSurfaceMatrix2|null;
}>;

const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const vec3=(x:unknown):x is MathematicalSurfaceVector3=>Array.isArray(x)&&x.length===3&&[x[0],x[1],x[2]].every(finite);
const vec2=(x:unknown):x is readonly [number,number]=>Array.isArray(x)&&x.length===2&&[x[0],x[1]].every(finite);
const dot=(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3):MathematicalSurfaceVector3=>
  [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:MathematicalSurfaceVector3)=>Math.hypot(...a);
const unit=(a:MathematicalSurfaceVector3,length:number):MathematicalSurfaceVector3=>[a[0]/length,a[1]/length,a[2]/length];
const form=(a:number,b:number,c:number):MathematicalSurfaceMatrix2=>[[a,b],[b,c]];
const clampCos=(x:number)=>Math.max(-1,Math.min(1,x));
/** Avoid gratuitous intermediate overflow/underflow for products of three nonzero finite factors. */
function product3(a:number,b:number,c:number):number|null{
  if(a===0||b===0||c===0)return 0;
  // Prefer a representable intermediate nearest unit magnitude.
  const factors=[[a,b,c],[a,c,b],[b,c,a]].map(([x,y,z])=>({pair:x!*y!,rest:z!}))
    .filter(p=>finite(p.pair)&&p.pair!==0).sort((p,q)=>Math.abs(Math.log2(Math.abs(p.pair)))-Math.abs(Math.log2(Math.abs(q.pair))));
  for(const p of factors){const value=p.pair*p.rest;if(finite(value)&&value!==0)return value;}
  return null;
}
function square(x:number):number|null{
  const v=x*x;return finite(v)&&(x===0||v!==0)?v:null;
}
function dotScaled(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3):number|null{
  const scale=Math.max(...a.map(Math.abs));if(scale===0)return 0;
  const projection=dot(unit(a,scale),b),v=scale*projection;return finite(v)&&(projection===0||v!==0)?v:null;
}
const isHessian=(h:unknown):h is MathematicalSurfaceMatrix2=>
  Array.isArray(h)&&h.length===2&&vec2(h[0])&&vec2(h[1])&&
  Math.abs(h[0][1]-h[1][0])<=64*Number.EPSILON*Math.max(Math.abs(h[0][1]),Math.abs(h[1][0]));

function inverseResidual(g:MathematicalSurfaceMatrix2,inv:MathematicalSurfaceMatrix2):number{
  return Math.max(...g.map((row,i)=>Math.abs(row[0]*inv[0][0]+row[1]*inv[1][0]-(i===0?1:0))+
    Math.abs(row[0]*inv[0][1]+row[1]*inv[1][1]-(i===1?1:0))));
}

/**
 * D02: derive pointwise geometric forms from a D01 jet with the requested ordered-parameter orientation.
 * First form/area are reported even at rank-deficient points when representable; no singular normalization,
 * inverse, second form or local angle is advertised there. No scene or persistence mutation.
 */
export function computeMathematicalSurfaceMetric(d:ParametricDifferentialResult,orientationSign:MathematicalSurfaceOrientationSign=1):MathematicalSurfaceMetricResult{
  const signValid=orientationSign===1||orientationSign===-1;
  const empty:MathematicalSurfaceMetricResult={
    schemaVersion:1,precision:"binary64",exact:false,source:d.source?{...d.source}:null,method:d.method,
    parameters:[...d.parameters],position:vec3(d.position)?[...d.position]:null,derivativeStatus:d.status,derivativeReason:d.reason,
    regularity:d.regularity,rankEstimate:d.rankEstimate,rankThreshold:d.rankThreshold,
    differenceEvidence:d.differenceEvidence?{...d.differenceEvidence,steps:[...d.differenceEvidence.steps]}:null,
    evaluations:d.evaluations,work:d.work,status:"unavailable",reason:"derivatives-unavailable",diagnostics:[],
    orientation:{convention:"ordered-parameter-cross",sign:signValid?orientationSign:1},
    parameterTangents:null,firstFundamentalForm:null,metricTensor:null,metricDeterminant:null,areaElement:null,
    inverseMetric:null,metricConditionEstimate:null,inverseResidualInfinity:null,inverseStatus:"unavailable",
    normal:null,tangentFrame:null,secondFundamentalForm:null,secondFormTensor:null,
  };
  if(!signValid)return {...empty,status:"invalid",reason:"invalid-orientation-sign"};
  if(d.status!=="value")return empty;
  if(!vec2(d.parameters)||!vec3(d.position)||!Array.isArray(d.jacobian)||d.jacobian.length!==3||![d.jacobian[0],d.jacobian[1],d.jacobian[2]].every(vec2)||
    !Array.isArray(d.hessians)||d.hessians.length!==3||![d.hessians[0],d.hessians[1],d.hessians[2]].every(isHessian))
    return {...empty,status:"invalid",reason:"expected-two-parameter-three-dimensional-jet"};
  if(!["regular","degenerate","unresolved"].includes(d.regularity)||!Number.isInteger(d.rankEstimate)||d.rankEstimate!<0||d.rankEstimate!>2||
    !finite(d.minimumStretch)||!finite(d.maximumStretch)||!finite(d.rankThreshold)||d.rankThreshold<0||d.minimumStretch<0||
    d.maximumStretch<d.minimumStretch||(d.regularity==="regular"&& (d.rankEstimate!==2||d.minimumStretch<=d.rankThreshold))||
    (d.regularity==="degenerate"&&d.rankEstimate===2))
    return {...empty,status:"invalid",reason:"invalid-regularity-evidence"};
  const j=d.jacobian as readonly (readonly [number,number])[],h=d.hessians as readonly MathematicalSurfaceMatrix2[];
  const u:MathematicalSurfaceVector3=[j[0]![0],j[1]![0],j[2]![0]],v:MathematicalSurfaceVector3=[j[0]![1],j[1]![1],j[2]![1]];
  const lu=norm(u),lv=norm(v);
  if(!finite(lu)||!finite(lv))return {...empty,status:"unresolved",reason:"tangent-norm-unrepresentable",diagnostics:["numerical-range"]};
  const uhat=lu>0?unit(u,lu):null,vhat=lv>0?unit(v,lv):null;
  const normalBase=uhat&&vhat?cross(uhat,vhat):null,sine=normalBase?norm(normalBase):0,cosine=uhat&&vhat?clampCos(dot(uhat,vhat)):0;
  const E=square(lu),F=product3(lu,lv,cosine),G=square(lv);
  const metric=E!==null&&F!==null&&G!==null?form(E,F,G):null;
  const area=product3(lu,lv,sine),det=area===null?null:square(area);
  const diagnostics:string[]=[];
  if(!metric)diagnostics.push("metric-tensor-unrepresentable");
  if(area===null)diagnostics.push("area-element-unrepresentable");
  if(det===null)diagnostics.push("metric-determinant-unrepresentable");
  const regular=d.regularity==="regular"&&uhat!==null&&normalBase!==null&&sine>MATHEMATICAL_SURFACE_METRIC_POLICY.minNormalSine;
  const base:MathematicalSurfaceMetricResult={...empty,parameterTangents:[u,v],
    firstFundamentalForm:metric?{E:metric[0][0],F:metric[0][1],G:metric[1][1]}:null,metricTensor:metric,areaElement:area,metricDeterminant:det};
  if(!regular)return {...base,status:d.regularity==="degenerate"?"degenerate":"unresolved",
    reason:d.regularity==="degenerate"?"rank-deficient-parameterization":d.regularity==="regular"?"normal-direction-numerically-unresolved":"regularity-not-established",
    diagnostics:[...diagnostics,"normal-and-inverse-withheld"],inverseStatus:"not-regular"};
  const normal=unit(normalBase,sine/orientationSign),tangentU=uhat,tangentVBase=cross(normal,tangentU),lengthV=norm(tangentVBase);
  if(!finite(lengthV)||lengthV===0)return {...base,status:"unresolved",reason:"orthonormal-frame-unavailable",diagnostics:[...diagnostics,"normal-and-inverse-withheld"],inverseStatus:"not-regular"};
  const tangentFrame={tangentU,tangentV:unit(tangentVBase,lengthV),normal};
  const hessianVector=(i:0|1,k:0|1):MathematicalSurfaceVector3=>
    [h[0]![i][k],h[1]![i][k],h[2]![i][k]];
  const e=dotScaled(hessianVector(0,0),normal),f=dotScaled(hessianVector(0,1),normal),g=dotScaled(hessianVector(1,1),normal);
  const second=e!==null&&f!==null&&g!==null?{e,f,g}:null;
  if(!second)diagnostics.push("second-fundamental-form-unrepresentable");
  const condition=square(d.maximumStretch/d.minimumStretch);
  let inverseMetric:MathematicalSurfaceMatrix2|null=null,residual:number|null=null;
  let inverseStatus:MathematicalSurfaceMetricResult["inverseStatus"]="unrepresentable";
  if(condition===null||condition>MATHEMATICAL_SURFACE_METRIC_POLICY.maxInverseCondition){
    inverseStatus="ill-conditioned";
  }else if(metric){
    // Solve the 2x2 Gram inverse analytically in the normalized chart, without E*G-F*F cancellation.
    const a=1/lu/sine,b=1/lv/sine,uu=square(a),uv=product3(a,b,-cosine),vv=square(b);
    if(uu!==null&&uv!==null&&vv!==null&&uu>0&&vv>0){
      const candidate=form(uu,uv,vv),r=inverseResidual(metric,candidate);
      residual=finite(r)?r:null;
      if(residual!==null&&residual<=MATHEMATICAL_SURFACE_METRIC_POLICY.inverseResidualTolerance){
        inverseMetric=candidate;inverseStatus="value";
      }else inverseStatus="residual";
    }
  }
  if(inverseStatus!=="value")diagnostics.push("inverse-"+inverseStatus);
  return {...base,status:diagnostics.length?"partial":"value",reason:diagnostics.length?"metric-evidence-partial":"regular-surface-metric",
    diagnostics,normal,tangentFrame,secondFundamentalForm:second,secondFormTensor:second?form(second.e,second.f,second.g):null,
    inverseMetric,metricConditionEstimate:condition,inverseResidualInfinity:residual,inverseStatus};
}

/** Convenience path for consumers that do not already have a D01 evaluation. */
export function evaluateMathematicalSurfaceMetric(plan:ParametricDifferentialPlan,point:readonly number[],settings:ParametricDifferentialSettings,
  orientationSign:MathematicalSurfaceOrientationSign=1,control?:ScientificControl):MathematicalSurfaceMetricResult{
  return computeMathematicalSurfaceMetric(plan.evaluate(point,settings,control),orientationSign);
}

export type MathematicalSurfaceDirectionMeasurement=Readonly<{
  status:"value"|"partial"|"invalid"|"unavailable";reason:string;
  firstLength:number|null;secondLength:number|null;innerProduct:number|null;angleRadians:number|null;
}>;
/** Local metric lengths and angle at one point; not a path integral or geodesic distance. */
export function measureMathematicalSurfaceDirections(metric:MathematicalSurfaceMetricResult,first:readonly number[],second:readonly number[]):MathematicalSurfaceDirectionMeasurement{
  const empty={firstLength:null,secondLength:null,innerProduct:null,angleRadians:null};
  if(!vec2(first)||!vec2(second))return {...empty,status:"invalid",reason:"expected-finite-parameter-directions"};
  if(!["value","partial"].includes(metric.status)||metric.regularity!=="regular"||!metric.parameterTangents||!metric.metricTensor)
    return {...empty,status:"unavailable",reason:"regular-metric-required"};
  const [u,v]=metric.parameterTangents,scale=Math.max(...u.map(Math.abs),...v.map(Math.abs));
  const map=(d:readonly [number,number])=>{
    const ds=Math.max(Math.abs(d[0]),Math.abs(d[1]));if(ds===0)return {length:0,direction:null};
    const a=d[0]/ds,b=d[1]/ds;
    const t:MathematicalSurfaceVector3=[a*(u[0]/scale)+b*(v[0]/scale),a*(u[1]/scale)+b*(v[1]/scale),a*(u[2]/scale)+b*(v[2]/scale)];
    const n=norm(t);if(!(n>0))return {length:null,direction:null};
    return {length:product3(n,scale,ds),direction:unit(t,n)};
  };
  const a=map(first),b=map(second),lengths={firstLength:a.length,secondLength:b.length};
  if(a.length===null||b.length===null)return {...empty,...lengths,status:"partial",reason:"direction-length-unrepresentable"};
  if(!a.direction||!b.direction)return {...empty,...lengths,innerProduct:0,status:"partial",reason:"zero-direction-angle-undefined"};
  const cosine=clampCos(dot(a.direction,b.direction)),angle=Math.atan2(norm(cross(a.direction,b.direction)),cosine);
  const inner=product3(a.length,b.length,cosine);
  return {...lengths,innerProduct:inner,angleRadians:angle,status:inner===null?"partial":"value",reason:inner===null?"inner-product-unrepresentable":"local-metric-measurement"};
}
