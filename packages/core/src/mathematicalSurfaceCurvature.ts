import {computeMathematicalSurfaceMetric,type MathematicalSurfaceMetricResult,type MathematicalSurfaceMatrix2,
  type MathematicalSurfaceVector3,type MathematicalSurfaceOrientationSign} from "./mathematicalSurfaceMetric";
import type {ParametricDifferentialResult} from "./mathematicalParametricDifferential";

export const MATHEMATICAL_SURFACE_CURVATURE_OPERATOR=Object.freeze({
  id:"native.surface.curvature",version:1,method:"fundamental-forms-symmetric-tangent-frame",
  signConvention:"shape=I^-1*II; outward convex surfaces have negative principal curvatures",
  principalOrder:"k1>=k2",precision:"binary64",absoluteUmbilicTolerance:1e-10,relativeUmbilicTolerance:1e-8,
  eigenResidualTolerance:1e-8,
} as const);
export type MathematicalSurfaceCurvatureResult=Readonly<{
  schemaVersion:1;operator:typeof MATHEMATICAL_SURFACE_CURVATURE_OPERATOR.id;precision:"binary64";exact:false;
  source:MathematicalSurfaceMetricResult["source"];parameters:readonly number[];position:MathematicalSurfaceVector3|null;
  method:MathematicalSurfaceMetricResult["method"];orientation:MathematicalSurfaceMetricResult["orientation"];
  regularity:MathematicalSurfaceMetricResult["regularity"];normal:MathematicalSurfaceVector3|null;
  metricStatus:MathematicalSurfaceMetricResult["status"];metricReason:string;
  differenceEvidence:MathematicalSurfaceMetricResult["differenceEvidence"];
  status:"value"|"partial"|"unavailable";reason:string;diagnostics:readonly string[];
  K:number|null;H:number|null;k1:number|null;k2:number|null;
  /** S = I^-1 II in the ordered parameter basis, not generally Euclidean-symmetric. */
  shapeOperator:MathematicalSurfaceMatrix2|null;
  /** The same operator in D02's oriented orthonormal tangent frame. */
  orthonormalShapeOperator:MathematicalSurfaceMatrix2|null;
  directionStatus:"value"|"umbilic"|"unavailable";umbilic:boolean|null;umbilicTolerance:number|null;
  principalDirections:readonly [MathematicalSurfaceVector3,MathematicalSurfaceVector3]|null;
  eigenResidual:number|null;
}>;
const finite=(x:number)=>Number.isFinite(x);
const dot=(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=(a:MathematicalSurfaceVector3)=>Math.hypot(...a);
const matrix=(a:number,b:number,c:number,d:number):MathematicalSurfaceMatrix2=>[[a,b],[c,d]];
function product3(a:number,b:number,c:number):number|null{
  if(a===0||b===0||c===0)return 0;
  // Try multiple multiplication orders rather than creating a spurious infinity or zero.
  for(const [x,y,z] of [[a,b,c],[a,c,b],[b,c,a]]){
    const value=(x!*y!)*z!;if(finite(value)&&value!==0)return value;
  }
  return null;
}
function bilinear(e:number,f:number,g:number,p:readonly [number,number],q:readonly [number,number]):number|null{
  const terms=[product3(e,p[0],q[0]),product3(f,p[0],q[1]),product3(f,p[1],q[0]),product3(g,p[1],q[1])];
  if(terms.some(t=>t===null))return null;
  const scale=Math.max(...terms.map(t=>Math.abs(t!)));if(scale===0)return 0;
  const value=scale*terms.reduce<number>((s,t)=>s+t!/scale,0);return finite(value)?value:null;
}
function determinant(a:number,b:number,c:number):number|null{
  const ac=a*c,bb=b*b,v=ac-bb;
  if(finite(ac)&&finite(bb)&&finite(v)){
    if(v!==0||(a===0||c===0)&&b===0||ac!==0&&bb!==0)return v;
    // Both products rounded to zero. Do not claim a zero from a lost nonzero product.
    return null;
  }
  const scale=Math.max(Math.abs(a),Math.abs(b),Math.abs(c));
  const d=(a/scale)*(c/scale)-(b/scale)**2;
  return d===0?null:product3(d,scale,scale);
}
function coordinateShape(inv:MathematicalSurfaceMatrix2,II:MathematicalSurfaceMatrix2):MathematicalSurfaceMatrix2|null{
  const values=inv.map(row=>[row[0]*II[0][0]+row[1]*II[1][0],row[0]*II[0][1]+row[1]*II[1][1]]);
  return values.flat().every(finite)?matrix(values[0]![0]!,values[0]![1]!,values[1]![0]!,values[1]![1]!):null;
}
const finite2=(v:readonly number[])=>v.length===2&&Number.isFinite(v[0])&&Number.isFinite(v[1]);
const finiteMatrix=(m:MathematicalSurfaceMatrix2)=>finite2(m[0])&&finite2(m[1]);

/** D03 consumes only qualified D02 metrics. Symmetric eigenanalysis is performed in the physical tangent frame,
 * not by treating the (generally non-symmetric) coordinate matrix as a Euclidean symmetric matrix. */
export function computeMathematicalSurfaceCurvature(m:MathematicalSurfaceMetricResult):MathematicalSurfaceCurvatureResult{
  const empty:MathematicalSurfaceCurvatureResult={
    schemaVersion:1,operator:MATHEMATICAL_SURFACE_CURVATURE_OPERATOR.id,precision:"binary64",exact:false,
    source:m.source?{...m.source}:null,parameters:[...m.parameters],position:m.position?[...m.position]:null,
    method:m.method,orientation:{...m.orientation},regularity:m.regularity,normal:m.normal?[...m.normal]:null,
    metricStatus:m.status,metricReason:m.reason,differenceEvidence:m.differenceEvidence?{...m.differenceEvidence,steps:[...m.differenceEvidence.steps]}:null,
    status:"unavailable",reason:"qualified-regular-metric-required",diagnostics:[...m.diagnostics],
    K:null,H:null,k1:null,k2:null,shapeOperator:null,orthonormalShapeOperator:null,directionStatus:"unavailable",umbilic:null,umbilicTolerance:null,
    principalDirections:null,eigenResidual:null,
  };
  if(m.regularity!=="regular"||!["value","partial"].includes(m.status)||m.inverseStatus!=="value"||!m.inverseMetric||!m.secondFormTensor||
    !m.secondFundamentalForm||!m.normal||!m.tangentFrame||!m.parameterTangents||!m.areaElement||!(m.areaElement>0))
    return empty;
  if(!finiteMatrix(m.inverseMetric)||!finiteMatrix(m.secondFormTensor))return {...empty,reason:"non-finite-metric-evidence"};
  const [u,v]=m.parameterTangents,{tangentU:t1,tangentV:t2}=m.tangentFrame,lu=norm(u),b=dot(v,t1),c=m.orientation.sign*m.areaElement/lu;
  if(!(lu>0)||!finite(lu)||!finite(b)||!finite(c)||c===0)return {...empty,reason:"chart-frame-transform-unavailable"};
  // J = Q B, B = [[||r_u||, r_v·t1], [0, signed area/||r_u||]]. Q has orthonormal columns.
  const p:readonly[number,number]=[1/lu,0],q:readonly[number,number]=[-b/lu/c,1/c];
  if(!finite2(p)||!finite2(q))return {...empty,reason:"chart-frame-transform-unrepresentable"};
  const {e,f,g}=m.secondFundamentalForm,a=bilinear(e,f,g,p,p),off=bilinear(e,f,g,p,q),d=bilinear(e,f,g,q,q);
  if(a===null||off===null||d===null)return {...empty,reason:"orthonormal-shape-unrepresentable"};
  const A=matrix(a,off,off,d),S=coordinateShape(m.inverseMetric,m.secondFormTensor);
  const K=determinant(a,off,d),sum=a+d,H=finite(sum)?sum/2:a/2+d/2;
  const scale=Math.max(Math.abs(a),Math.abs(off),Math.abs(d));
  const mid=scale===0?0:(a/scale+d/scale)/2,halfGap=scale===0?0:Math.hypot((a/scale-d/scale)/2,off/scale);
  const dominant=scale*(mid>=0?mid+halfGap:mid-halfGap);
  const directSmall=scale*(mid>=0?mid-halfGap:mid+halfGap);
  // Recover the smaller eigenvalue by determinant division when available, avoiding cancellation.
  const other=K!==null&&dominant!==0&&finite(dominant)?K/dominant:directSmall;
  const k1=finite(dominant)&&finite(other)?Math.max(dominant,other):null,k2=k1!==null?Math.min(dominant,other):null;
  const diagnostics=[...m.diagnostics];
  if(!S)diagnostics.push("coordinate-shape-unrepresentable");
  if(K===null)diagnostics.push("gaussian-curvature-unrepresentable");
  if(k1===null||k2===null)diagnostics.push("principal-curvature-unrepresentable");
  const tolerance=k1===null||k2===null?null:Math.max(MATHEMATICAL_SURFACE_CURVATURE_OPERATOR.absoluteUmbilicTolerance,
    MATHEMATICAL_SURFACE_CURVATURE_OPERATOR.relativeUmbilicTolerance*Math.max(Math.abs(k1),Math.abs(k2)));
  const umbilic=tolerance===null?null:scale===0||halfGap<=tolerance/2/scale;
  let principalDirections:MathematicalSurfaceCurvatureResult["principalDirections"]=null,eigenResidual:number|null=null;
  let directionStatus:MathematicalSurfaceCurvatureResult["directionStatus"]=umbilic?"umbilic":"unavailable";
  if(umbilic===false&&k1!==null&&k2!==null&&scale>0){
    // Larger eigenvalue direction of the symmetric matrix in the orthonormal tangent frame.
    const theta=Math.atan2(2*(off/scale),a/scale-d/scale)/2,x=Math.cos(theta),y=Math.sin(theta);
    const residual=(w:readonly[number,number],lambda:number)=>Math.hypot(
      (a/scale-lambda/scale)*w[0]+off/scale*w[1],off/scale*w[0]+(d/scale-lambda/scale)*w[1]);
    eigenResidual=Math.max(residual([x,y],k1),residual([-y,x],k2));
    if(finite(eigenResidual)&&eigenResidual<=MATHEMATICAL_SURFACE_CURVATURE_OPERATOR.eigenResidualTolerance){
      const inWorld=(i:number,j:number):MathematicalSurfaceVector3=>[i*t1[0]+j*t2[0],i*t1[1]+j*t2[1],i*t1[2]+j*t2[2]];
      principalDirections=[inWorld(x,y),inWorld(-y,x)];directionStatus="value";
    }else{
      if(!finite(eigenResidual))eigenResidual=null;diagnostics.push("principal-direction-residual");
    }
  }
  if(m.method==="finite-difference")diagnostics.push("finite-difference-curvature-is-approximate");
  // An umbilic is a complete scalar result, not a failed direction calculation.
  const complete=S!==null&&K!==null&&finite(H)&&k1!==null&&k2!==null&&directionStatus!=="unavailable"&&m.status==="value";
  return {...empty,status:complete?"value":"partial",reason:complete?"qualified-curvature":"curvature-evidence-partial",diagnostics,
    K,H:finite(H)?H:null,k1,k2,shapeOperator:S,orthonormalShapeOperator:A,
    directionStatus,umbilic,umbilicTolerance:tolerance,principalDirections,eigenResidual};
}
export function mathematicalSurfaceCurvatureFromDifferential(d:ParametricDifferentialResult,orientationSign:MathematicalSurfaceOrientationSign=1):MathematicalSurfaceCurvatureResult{
  return computeMathematicalSurfaceCurvature(computeMathematicalSurfaceMetric(d,orientationSign));
}
