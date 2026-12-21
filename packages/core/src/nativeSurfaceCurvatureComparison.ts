import {mathematicalSurfaceCurvatureFromDifferential} from "./mathematicalSurfaceCurvature";
import type {ParametricDifferentialPlan,ParametricDifferentialSettings} from "./mathematicalParametricDifferential";
import type {MathematicalSurfaceOrientationSign,MathematicalSurfaceVector3} from "./mathematicalSurfaceMetric";
import type {ScientificControl} from "./mathematicalScientificSolverControl";
import {computeMeshDifferentialGeometry,MESH_CURVATURE_WARNING,TRIANGLE_MESH_CURVATURE_PARAMETERS} from "./meshDifferentialGeometry";

export const NATIVE_CURVATURE_COMPARISON_LIMITS=Object.freeze({maxGridSide:33,minGridSide:5,maxWork:2000000,maxEvaluations:65536,minNormalAlignment:.8});
export type NativeCurvatureComparisonCell=Readonly<{
  parameter:readonly[number,number];vertexIndex:number|null;
  status:"compared"|"boundary"|"native-unavailable"|"mesh-unavailable"|"orientation-unresolved"|"not-evaluated"|"numeric-range";
  nativeK:number|null;nativeH:number|null;meshK:number|null;meshHAligned:number|null;
  errorK:number|null;errorH:number|null;normalAlignment:number|null;positionQuantization:number|null;meshWarnings:number|null;
}>;
export type NativeCurvatureErrorStatistics=Readonly<{count:number;rmse:number;maxAbsolute:number;meanSigned:number}>;
export type NativeCurvatureComparisonResult=Readonly<{
  schemaVersion:1;source:ParametricDifferentialPlan["source"];method:ParametricDifferentialSettings["method"];
  orientationSign:MathematicalSurfaceOrientationSign;estimator:typeof TRIANGLE_MESH_CURVATURE_PARAMETERS;
  shape:readonly[number,number];bounds:readonly[readonly[number,number],readonly[number,number]]|null;
  status:"completed"|"partial"|"invalid"|"unavailable"|"limit"|"cancelled";reason:string;
  cells:readonly NativeCurvatureComparisonCell[];compared:number;expectedInterior:number;vertexCount:number;faceCount:number;
  /** Generated mesh artifact and exact index mapping; not a saved Mesh document. */
  mesh:Readonly<{positions:Float32Array;indices:Uint32Array;vertexToCell:readonly number[]}>|null;
  K:NativeCurvatureErrorStatistics|null;H:NativeCurvatureErrorStatistics|null;
  evaluations:number;work:number;
  alignment:"same-parameter-vertex";meshPrecision:"float32";errorConvention:"aligned-discrete-minus-native";
}>;
export type NativeCurvatureRefinementStudy=Readonly<{
  coarse:NativeCurvatureComparisonResult;fine:NativeCurvatureComparisonResult|null;
  commonSamples:number;coarseCommonK:NativeCurvatureErrorStatistics|null;fineCommonK:NativeCurvatureErrorStatistics|null;
  coarseCommonH:NativeCurvatureErrorStatistics|null;fineCommonH:NativeCurvatureErrorStatistics|null;
}>;
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const stat=(errors:readonly number[]):NativeCurvatureErrorStatistics|null=>{
  if(!errors.length)return null;
  const maxAbsolute=Math.max(...errors.map(Math.abs));
  if(maxAbsolute===0)return {count:errors.length,rmse:0,maxAbsolute:0,meanSigned:0};
  const scaled=errors.map(v=>v/maxAbsolute);
  return {count:errors.length,rmse:maxAbsolute*Math.sqrt(Math.min(1,scaled.reduce((s,v)=>s+v*v,0)/errors.length)),
    maxAbsolute,meanSigned:maxAbsolute*Math.max(-1,Math.min(1,scaled.reduce((s,v)=>s+v,0)/errors.length))};
};
const cap=(value:number|undefined,fallback:number,maximum:number)=>value===undefined?fallback:
  Number.isSafeInteger(value)&&value>0&&value<=maximum?value:null;
const check=(control:ScientificControl)=>control.signal?.aborted||control.shouldCancel?.()?"cancelled":
  control.deadlineMs!==undefined&&Date.now()>control.deadlineMs?"limit":null;
const cell=(parameter:readonly[number,number]):NativeCurvatureComparisonCell=>({parameter,vertexIndex:null,status:"not-evaluated",
  nativeK:null,nativeH:null,meshK:null,meshHAligned:null,errorK:null,errorH:null,normalAlignment:null,positionQuantization:null,meshWarnings:null});
type NativeSample={cell:NativeCurvatureComparisonCell;normal:MathematicalSurfaceVector3|null};

/**
 * Generate an open chart patch directly from D01 sample positions. Vertex indexes and UV coordinates are
 * created together; no nearest-neighbor matching, seam welding, inferred mapping or arbitrary imported mesh.
 * Triangle curvature is the existing Mesh estimator (not a duplicate implementation).
 */
export function compareNativeSurfaceMeshCurvature(plan:ParametricDifferentialPlan,side:number,settings:ParametricDifferentialSettings,
  orientationSign:MathematicalSurfaceOrientationSign=1,control:ScientificControl={}):NativeCurvatureComparisonResult{
  const sideValid=Number.isSafeInteger(side)&&side>=NATIVE_CURVATURE_COMPARISON_LIMITS.minGridSide&&side<=NATIVE_CURVATURE_COMPARISON_LIMITS.maxGridSide;
  const shape:readonly[number,number]=sideValid?[side,side]:[0,0];
  const samples:NativeSample[]=[],positions:number[]=[],indices:number[]=[],vertexToCell:number[]=[];
  let meshArtifact:NativeCurvatureComparisonResult["mesh"]=null;
  let bounds:NativeCurvatureComparisonResult["bounds"]=null,evaluations=0,work=0,compared=0;
  const errorsK:number[]=[],errorsH:number[]=[];
  const finish=(status:NativeCurvatureComparisonResult["status"],reason:string):NativeCurvatureComparisonResult=>({
    schemaVersion:1,source:plan.source?{...plan.source}:null,method:settings.method,orientationSign,estimator:TRIANGLE_MESH_CURVATURE_PARAMETERS,
    shape,bounds,status,reason,cells:samples.map(s=>s.cell),compared,expectedInterior:sideValid?(side-2)**2:0,
    vertexCount:positions.length/3,faceCount:indices.length/3,mesh:meshArtifact,K:stat(errorsK),H:stat(errorsH),evaluations,work,
    alignment:"same-parameter-vertex",meshPrecision:"float32",errorConvention:"aligned-discrete-minus-native",
  });
  const maxWork=cap(settings.maxWork,1000000,NATIVE_CURVATURE_COMPARISON_LIMITS.maxWork),maxEvaluations=cap(settings.maxEvaluations,65536,NATIVE_CURVATURE_COMPARISON_LIMITS.maxEvaluations);
  if(!sideValid||plan.axes.length!==2||plan.ambientDimension!==3||maxWork===null||maxEvaluations===null||
    !["automatic","symbolic","finite-difference"].includes(settings.method)||!(orientationSign===1||orientationSign===-1)||
    (control.deadlineMs!==undefined&&!finite(control.deadlineMs)))return finish("invalid","invalid-grid-or-policy");
  // Fixed inset for open ends and finite-difference policy; identical domain at every refinement.
  const ranges=plan.axes.map(a=>{
    const inset=(a.max-a.min)/64;
    const min=!a.includeMin||settings.method==="finite-difference"?a.min+inset:a.min;
    const max=!a.includeMax||settings.method==="finite-difference"?a.max-inset:a.max;
    return [min,max] as const;
  });
  if(ranges.some(([a,b],i)=>!(a<b)||!finite(a)||!finite(b)||
    ((!plan.axes[i]!.includeMin||settings.method==="finite-difference")&&a<=plan.axes[i]!.min)||
    ((!plan.axes[i]!.includeMax||settings.method==="finite-difference")&&b>=plan.axes[i]!.max)))return finish("invalid","chart-interior-unrepresentable");
  bounds=[ranges[0]!,ranges[1]!];
  const coordinate=(r:readonly[number,number],i:number)=>i===0?r[0]:i===side-1?r[1]:r[0]+(r[1]-r[0])*(i/(side-1));
  for(let i=0;i<side;i++)for(let j=0;j<side;j++)samples.push({cell:cell([coordinate(bounds[0],i),coordinate(bounds[1],j)]),normal:null});
  const stopped=check(control);if(stopped)return finish(stopped,stopped);
  for(let sampleIndex=0;sampleIndex<samples.length;sampleIndex++){
    const sample=samples[sampleIndex]!;
    const interrupted=check(control);if(interrupted)return finish(interrupted,interrupted);
    if(work>=maxWork||evaluations>=maxEvaluations)return finish("limit","aggregate-derivative-budget");
    const d=plan.evaluate(sample.cell.parameter,{...settings,maxWork:maxWork-work,maxEvaluations:maxEvaluations-evaluations},control);
    work+=d.work;evaluations+=d.evaluations;
    if(d.status==="limit"||d.status==="cancelled")return finish(d.status,d.reason);
    const r=mathematicalSurfaceCurvatureFromDifferential(d,orientationSign);
    sample.normal=r.normal;
    let vIndex:number|null=null,quantization:number|null=null;
    if(d.position?.length===3&&d.position.every(finite)){
      const rounded=d.position.map(Math.fround);
      if(rounded.every(finite)){
        vIndex=positions.length/3;positions.push(...rounded);vertexToCell.push(sampleIndex);
        quantization=Math.hypot(...rounded.map((v,i)=>v-d.position![i]!));
      }
    }
    sample.cell={...sample.cell,vertexIndex:vIndex,positionQuantization:quantization,nativeK:r.K,nativeH:r.H,
      status:r.K===null||r.H===null||!r.normal?"native-unavailable":vIndex===null?"numeric-range":"mesh-unavailable"};
  }
  // No faces bridge missing samples. Parameter order gives r_u × r_v winding; seam endpoints remain distinct.
  for(let i=0;i+1<side;i++)for(let j=0;j+1<side;j++){
    const a=samples[i*side+j]!.cell.vertexIndex,b=samples[(i+1)*side+j]!.cell.vertexIndex;
    const c=samples[i*side+j+1]!.cell.vertexIndex,d=samples[(i+1)*side+j+1]!.cell.vertexIndex;
    if(a!==null&&b!==null&&c!==null&&d!==null)indices.push(a,b,d,a,d,c);
  }
  if(!indices.length)return finish("unavailable","no-complete-chart-faces");
  const mesh={label:"Native formula comparison chart",positions:new Float32Array(positions),indices:new Uint32Array(indices),normals:null,source:{kind:"proceduralObjects"}};
  meshArtifact={positions:mesh.positions,indices:new Uint32Array(indices),vertexToCell:[...vertexToCell]};
  const preMesh=check(control);if(preMesh)return finish(preMesh,preMesh);
  const discrete=computeMeshDifferentialGeometry(mesh);
  const postMesh=check(control);if(postMesh)return finish(postMesh,postMesh);
  if(!discrete)return finish("unavailable","mesh-estimator-unavailable");
  for(let index=0;index<samples.length;index++){
    const s=samples[index]!,c=s.cell,vi=c.vertexIndex;
    const logicalBoundary=index<side||index>=side*(side-1)||index%side===0||index%side===side-1;
    if(vi===null)continue;
    const warnings=discrete.warningMask[vi]!;
    s.cell={...c,meshWarnings:warnings};
    if(c.status==="native-unavailable")continue;
    if(logicalBoundary||(warnings&MESH_CURVATURE_WARNING.BOUNDARY)!==0){s.cell={...s.cell,status:"boundary"};continue;}
    if(!discrete.validMask[vi]||!s.normal||c.nativeK===null||c.nativeH===null)continue;
    const k=discrete.K[vi]!,rawH=discrete.H[vi]!,base=3*vi;
    const alignment=discrete.normals[base]!*s.normal[0]+discrete.normals[base+1]!*s.normal[1]+discrete.normals[base+2]!*s.normal[2];
    if(!finite(alignment)||Math.abs(alignment)<NATIVE_CURVATURE_COMPARISON_LIMITS.minNormalAlignment){
      s.cell={...s.cell,status:"orientation-unresolved",normalAlignment:finite(alignment)?alignment:null};continue;
    }
    // Mesh convention is positive outward convex; D02/D03 uses -d n, so reconcile sign with aligned normals.
    const h=-Math.sign(alignment)*rawH,ek=k-c.nativeK,eh=h-c.nativeH;
    if(![k,h,ek,eh].every(finite)){s.cell={...s.cell,status:"numeric-range",normalAlignment:alignment};continue;}
    s.cell={...s.cell,status:"compared",meshK:k,meshHAligned:h,errorK:ek,errorH:eh,normalAlignment:alignment};
    errorsK.push(ek);errorsH.push(eh);compared++;
  }
  return finish(compared===0?"unavailable":compared===(side-2)**2?"completed":"partial",
    compared===0?"no-qualified-interior-correspondence":compared===(side-2)**2?"all-interior-samples-compared":"some-interior-samples-withheld");
}

/** Nested 9/17 chart refinement with statistics restricted to common qualified interior UV samples. */
export function compareNativeSurfaceMeshRefinement(plan:ParametricDifferentialPlan,settings:ParametricDifferentialSettings,
  orientationSign:MathematicalSurfaceOrientationSign=1,control:ScientificControl={}):NativeCurvatureRefinementStudy{
  const coarse=compareNativeSurfaceMeshCurvature(plan,9,settings,orientationSign,control);
  const empty={coarse,fine:null,commonSamples:0,coarseCommonK:null,fineCommonK:null,coarseCommonH:null,fineCommonH:null};
  const work=(settings.maxWork??1000000)-coarse.work,evaluations=(settings.maxEvaluations??65536)-coarse.evaluations;
  if(!["completed","partial"].includes(coarse.status)||work<=0||evaluations<=0||check(control))return empty;
  const fine=compareNativeSurfaceMeshCurvature(plan,17,{...settings,maxWork:work,maxEvaluations:evaluations},orientationSign,control);
  const ck:number[]=[],ch:number[]=[],fk:number[]=[],fh:number[]=[];
  for(let i=1;i<8;i++)for(let j=1;j<8;j++){
    const a=coarse.cells[9*i+j],b=fine.cells[17*(2*i)+2*j];
    if(a?.status==="compared"&&b?.status==="compared"&&a.parameter.every((v,k)=>v===b.parameter[k])&&
      a.errorK!==null&&a.errorH!==null&&b.errorK!==null&&b.errorH!==null){
      ck.push(a.errorK);ch.push(a.errorH);fk.push(b.errorK);fh.push(b.errorH);
    }
  }
  return {coarse,fine,commonSamples:ck.length,coarseCommonK:stat(ck),fineCommonK:stat(fk),coarseCommonH:stat(ch),fineCommonH:stat(fh)};
}
