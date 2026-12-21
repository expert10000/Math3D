import {canonicalJsonStringify,sha256Checksum,structuralHash} from "./documentIdentity";
import {encodeMeshBuffers} from "./meshBufferCodec";
import {normalizeSurfaceDocument,type SurfaceDocument} from "./surfaceDocument";
import {prepareSurfaceDocumentDifferential} from "./mathematicalParametricDocuments";
import {mathematicalSurfaceCurvatureFromDifferential} from "./mathematicalSurfaceCurvature";
import {solveMathematicalSurfaceGeodesic,type MathematicalSurfaceGeodesicResult} from "./mathematicalSurfaceGeodesic";
import type {ScientificControl} from "./mathematicalScientificSolverControl";
import type {MathematicalSurfaceVector3} from "./mathematicalSurfaceMetric";
import {compareNativeSurfaceMeshCurvature,type NativeCurvatureComparisonResult} from "./nativeSurfaceCurvatureComparison";

export const NATIVE_GEOMETRY_STUDY_OPERATION="surface.native-geometry-study.v1";
export const NATIVE_GEOMETRY_LEVELS=[9,17,33] as const;
export type NativeGeometryLevel=typeof NATIVE_GEOMETRY_LEVELS[number];
export type NativeGeometryStudyOptions=Readonly<{levels?:readonly NativeGeometryLevel[];maxWork?:number;maxEvaluations?:number;
  geodesic?:Readonly<{initial:readonly[number,number];velocity:readonly[number,number];duration:number}>}>;
type DirectionGlyph=Readonly<{parameter:readonly[number,number];position:MathematicalSurfaceVector3;
  directions:readonly[MathematicalSurfaceVector3,MathematicalSurfaceVector3];k1:number;k2:number}>;
type LevelEvidence=Readonly<{side:NativeGeometryLevel;status:NativeCurvatureComparisonResult["status"];reason:string;
  vertexCount:number;faceCount:number;compared:number;expectedInterior:number;meshChecksum:string|null;
  bounds:NativeCurvatureComparisonResult["bounds"];vertexToCell:readonly number[];K:NativeCurvatureComparisonResult["K"];H:NativeCurvatureComparisonResult["H"];
  commonK:NativeCurvatureComparisonResult["K"];commonH:NativeCurvatureComparisonResult["H"];cells:NativeCurvatureComparisonResult["cells"]}>;
export type NativeGeometryStudyReport=Readonly<{schemaVersion:1;operation:typeof NATIVE_GEOMETRY_STUDY_OPERATION;source:SurfaceDocument;
  settings:Required<Pick<NativeGeometryStudyOptions,"levels"|"maxWork"|"maxEvaluations">>&{geodesic:NonNullable<NativeGeometryStudyOptions["geodesic"]>|null};
  orientationSign:1|-1;status:"completed"|"partial"|"invalid"|"limit"|"cancelled"|"unsupported";reason:string;
  estimator:NativeCurvatureComparisonResult["estimator"]|null;levels:readonly LevelEvidence[];commonSamples:number;
  directions:readonly DirectionGlyph[];directionStatus:"qualified"|"partial"|"unavailable";geodesic:MathematicalSurfaceGeodesicResult|null;
  evaluations:number;work:number;chartPolicy:"open-chart-no-welding";comparison:"same-UV-interior-only";errorConvention:"aligned-discrete-minus-native"}>;
export type NativeGeometryStudy=Readonly<{report:NativeGeometryStudyReport;reportHash:string;artifacts:readonly {side:NativeGeometryLevel;mesh:NonNullable<NativeCurvatureComparisonResult["mesh"]>}[]}>;

const stop=(control:ScientificControl)=>control.signal?.aborted||control.shouldCancel?.()?"cancelled":
  control.deadlineMs!==undefined&&Date.now()>control.deadlineMs?"limit":null;
const stats=(errors:readonly number[])=>{
  if(!errors.length)return null;
  const maxAbsolute=Math.max(...errors.map(Math.abs));
  const scaled=errors.map(v=>maxAbsolute?v/maxAbsolute:0);
  return {count:errors.length,maxAbsolute,rmse:maxAbsolute*Math.sqrt(Math.min(1,scaled.reduce((s,v)=>s+v*v,0)/errors.length)),
    meanSigned:maxAbsolute*Math.max(-1,Math.min(1,scaled.reduce((s,v)=>s+v,0)/errors.length))};
};
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const validLevel=(n:unknown):n is NativeGeometryLevel=>NATIVE_GEOMETRY_LEVELS.includes(n as NativeGeometryLevel);
const identityEqual=(a:SurfaceDocument["identity"],b:SurfaceDocument["identity"])=>a.id===b.id&&a.revision===b.revision&&a.structuralHash===b.structuralHash;
export const nativeStudyMeshChecksum=(mesh:NonNullable<NativeCurvatureComparisonResult["mesh"]>)=>sha256Checksum(encodeMeshBuffers(mesh));

/** D03 supplies the actual Mesh estimator and exact correspondence. All refinements share a single budget.
 * Common statistics use the same qualified interior UV samples across every requested level, not different populations. */
export function runNativeGeometryStudy(document:SurfaceDocument,options:NativeGeometryStudyOptions={},control:ScientificControl={}):NativeGeometryStudy{
  const levels=options.levels??NATIVE_GEOMETRY_LEVELS,maxWork=options.maxWork??2000000,maxEvaluations=options.maxEvaluations??65536;
  const rawOrientation=document.source.orientation as {sign?:unknown};
  const orientationSign=rawOrientation.sign===-1?-1:1;
  let work=0,evaluations=0,commonSamples=0,directionStatus:NativeGeometryStudyReport["directionStatus"]="unavailable";
  const evidence:LevelEvidence[]=[],artifacts:NativeGeometryStudy["artifacts"][number][]=[],directions:DirectionGlyph[]=[];
  let geodesic:MathematicalSurfaceGeodesicResult|null=null,estimator:NativeGeometryStudyReport["estimator"]=null;
  const finish=(status:NativeGeometryStudyReport["status"],reason:string):NativeGeometryStudy=>{
    const report:NativeGeometryStudyReport={schemaVersion:1,operation:NATIVE_GEOMETRY_STUDY_OPERATION,source:document,
      settings:{levels:[...levels],maxWork,maxEvaluations,geodesic:options.geodesic??null},orientationSign,status,reason,estimator,levels:evidence,
      commonSamples,directions,directionStatus,geodesic,evaluations,work,chartPolicy:"open-chart-no-welding",comparison:"same-UV-interior-only",errorConvention:"aligned-discrete-minus-native"};
    return {report,reportHash:structuralHash(report),artifacts};
  };
  if(!normalizeSurfaceDocument(document).ok)throw new TypeError("Invalid Surface source generation.");
  if(!Array.isArray(levels)||!levels.length||levels.length>3||!levels.every(validLevel)||levels.some((v,i)=>i>0&&v<=levels[i-1]!))
    throw new TypeError("Resolution levels must be an ascending subset of 9, 17, 33.");
  if(!Number.isSafeInteger(maxWork)||maxWork<1||maxWork>2000000||!Number.isSafeInteger(maxEvaluations)||maxEvaluations<1||maxEvaluations>65536||
    control.deadlineMs!==undefined&&!finite(control.deadlineMs))throw new TypeError("Invalid study computation budget.");
  if(options.geodesic&&(!Array.isArray(options.geodesic.initial)||options.geodesic.initial.length!==2||!Array.isArray(options.geodesic.velocity)||
    options.geodesic.velocity.length!==2||![...options.geodesic.initial,...options.geodesic.velocity,options.geodesic.duration].every(finite)||
    options.geodesic.duration<=0||options.geodesic.duration>100))throw new TypeError("Invalid geodesic initial-value request.");
  if(rawOrientation.sign!==1&&rawOrientation.sign!==-1)return finish("unsupported","explicit-normal-orientation-required");
  const prepared=prepareSurfaceDocumentDifferential(document);
  if(prepared.status!=="ready")return finish(prepared.status,prepared.reason);
  const plan=prepared.plan;
  const raw:NativeCurvatureComparisonResult[]=[];
  for(const side of levels){
    const interrupted=stop(control);if(interrupted)return finish(interrupted,"study-interrupted");
    if(work>=maxWork||evaluations>=maxEvaluations)return finish("limit","aggregate-study-budget");
    const result=compareNativeSurfaceMeshCurvature(plan,side,{method:"automatic",maxWork:maxWork-work,maxEvaluations:maxEvaluations-evaluations},orientationSign,control);
    work+=result.work;evaluations+=result.evaluations;estimator=result.estimator;raw.push(result);
    const mesh=result.mesh;
    const publishable=!!mesh&&["completed","partial"].includes(result.status);
    if(publishable&&mesh)artifacts.push({side,mesh});
    evidence.push({side,status:result.status,reason:result.reason,vertexCount:result.vertexCount,faceCount:result.faceCount,compared:result.compared,
      expectedInterior:result.expectedInterior,meshChecksum:publishable&&mesh?nativeStudyMeshChecksum(mesh):null,bounds:result.bounds,
      vertexToCell:publishable&&mesh?[...mesh.vertexToCell]:[],K:result.K,H:result.H,commonK:null,commonH:null,cells:result.cells});
    if(result.status==="limit"||result.status==="cancelled")return finish(result.status,result.reason);
    if(!["completed","partial"].includes(result.status))return finish("partial",result.reason);
  }
  const coarse=raw[0]!,coarseSide=levels[0]!;
  const common=raw.map(()=>({K:[] as number[],H:[] as number[]}));
  for(let i=1;i<coarseSide-1;i++)for(let j=1;j<coarseSide-1;j++){
    const c=coarse.cells[coarseSide*i+j]!;
    const matches=raw.map((r,l)=>{const ratio=(levels[l]!-1)/(coarseSide-1);return r.cells[levels[l]!*(i*ratio)+j*ratio];});
    if(matches.every(m=>m?.status==="compared"&&m.errorK!==null&&m.errorH!==null&&m.parameter.every((v,k)=>v===c.parameter[k]))){
      commonSamples++;matches.forEach((m,l)=>{common[l]!.K.push(m!.errorK!);common[l]!.H.push(m!.errorH!);});
    }
  }
  evidence.forEach((entry,i)=>evidence[i]={...entry,commonK:stats(common[i]!.K),commonH:stats(common[i]!.H)});
  // Visualize only qualified non-umbilic native eigenvectors; directions are unoriented line segments.
  let attempted=0,withheld=0;
  for(let i=1;i<coarseSide-1;i+=Math.max(1,Math.floor(coarseSide/8)))for(let j=1;j<coarseSide-1;j+=Math.max(1,Math.floor(coarseSide/8))){
    const interrupted=stop(control);if(interrupted)return finish(interrupted,"direction-study-interrupted");
    if(work>=maxWork||evaluations>=maxEvaluations)return finish("limit","direction-study-budget");
    const c=coarse.cells[coarseSide*i+j];if(!c||c.status!=="compared"){withheld++;continue;}attempted++;
    const d=plan.evaluate(c.parameter,{method:"automatic",maxWork:maxWork-work,maxEvaluations:maxEvaluations-evaluations},control);
    work+=d.work;evaluations+=d.evaluations;
    if(d.status==="limit"||d.status==="cancelled")return finish(d.status,d.reason);
    const k=mathematicalSurfaceCurvatureFromDifferential(d,orientationSign);
    if(k.directionStatus==="value"&&k.principalDirections&&k.position&&k.k1!==null&&k.k2!==null)
      directions.push({parameter:c.parameter,position:k.position,directions:k.principalDirections,k1:k.k1,k2:k.k2});
    else withheld++;
  }
  directionStatus=directions.length?(directions.length===attempted&&withheld===0?"qualified":"partial"):"unavailable";
  if(options.geodesic){
    const interrupted=stop(control);if(interrupted)return finish(interrupted,"geodesic-interrupted");
    if(work>=maxWork||evaluations>=maxEvaluations)return finish("limit","geodesic-budget");
    const q=options.geodesic;
    geodesic=solveMathematicalSurfaceGeodesic(plan,q.initial,q.velocity,0,q.duration,{method:"adaptive-rk4",stepSize:q.duration/40,
      maxSteps:512,maxAttempts:1024,maxWork:maxWork-work,maxEvaluations:maxEvaluations-evaluations,stabilityCheck:false},control);
    work+=geodesic.ode.work;evaluations+=geodesic.ode.evaluations;
    if(geodesic.status==="cancelled"||geodesic.status==="limit")return finish(geodesic.status,geodesic.reason);
  }
  return finish(evidence.every(e=>e.status==="completed")&&commonSamples>0&&(!geodesic||geodesic.status==="completed")?"completed":"partial",
    commonSamples?"same-parameter-study":"no-common-qualified-samples");
}

/** Validate a particular frozen Mesh against a fresh run, not against an unverified vertex ordering or source name. */
export function nativeStudyMeshMatches(study:NativeGeometryStudy,source:SurfaceDocument,side:NativeGeometryLevel,checksum:string):boolean{
  const level=study.report.levels.find(l=>l.side===side),artifact=study.artifacts.find(a=>a.side===side);
  return normalizeSurfaceDocument(source).ok&&identityEqual(study.report.source.identity,source.identity)&&study.reportHash===structuralHash(study.report)&&
    !!level&&!!artifact&&level.meshChecksum===checksum&&nativeStudyMeshChecksum(artifact.mesh)===checksum;
}
export function nativeGeometryStudyJson(study:NativeGeometryStudy):string{
  if(study.reportHash!==structuralHash(study.report))throw new TypeError("Study report changed.");
  return canonicalJsonStringify({reportHash:study.reportHash,report:study.report});
}
export function nativeGeometryStudyCsv(study:NativeGeometryStudy):string{
  return ["side,cell,u,v,status,mesh_vertex,native_K,mesh_K,error_K,native_H,mesh_H_aligned,error_H",
    ...study.report.levels.flatMap(l=>l.cells.map((c,i)=>[l.side,i,...c.parameter,c.status,c.vertexIndex,c.nativeK,c.meshK,c.errorK,c.nativeH,c.meshHAligned,c.errorH].map(v=>v??"").join(",")))].join("\n")+"\n";
}
