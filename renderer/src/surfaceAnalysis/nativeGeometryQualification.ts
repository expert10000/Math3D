import {canonicalJsonStringify,integrateMathematicalClosedSurface,matchAtlasSurfaceDocument,mathematicalAtlasReferenceCurvature,
  normalizeSurfaceDocument,parseSurfaceDocument,serializeSurfaceDocument,structuralHash,
  type MathematicalClosedSurfaceIntegral,type ScientificControl,type SurfaceDocument} from "@math3d/core";
import {analyzeNativeGeometryTopology,type NativeGeometryTopologyEvidence} from "./nativeGeometryTopology";
import {nativeStudyMeshMatches,runNativeGeometryStudy,type NativeGeometryStudy,type NativeGeometryStudyOptions} from "./nativeGeometryStudy";

export const NATIVE_GEOMETRY_QUALIFICATION_POLICY=Object.freeze({
  version:1,analyticScaledTolerance:1e-8,plGaussBonnetTolerance:1e-8,orthonormalTolerance:1e-8,
  geodesicRelativeSpeedTolerance:1e-5,geodesicZeroSpeedTolerance:1e-8,refinementNoiseFloor:1e-5
});
type Check=Readonly<{id:string;status:"pass"|"fail"|"unavailable"|"not-applicable";detail:string}>;
type AnalyticalLevel=Readonly<{side:number;expected:number;compared:number;maxScaledK:number|null;maxScaledH:number|null}>;
type Refinement=Readonly<{field:"K"|"H";samples:number;rmse:readonly number[];observation:"decreased"|"numerical-floor"|"increased"|"unavailable"}>;
export type NativeGeometryQualificationReport=Readonly<{
  schemaVersion:1;operation:"surface.native-geometry-qualification.v1";source:SurfaceDocument;studyHash:string;
  settings:NativeGeometryStudy["report"]["settings"];policy:typeof NATIVE_GEOMETRY_QUALIFICATION_POLICY;
  status:"qualified"|"partial"|"failed"|"invalid"|"limit"|"cancelled";checks:readonly Check[];
  analytical:readonly AnalyticalLevel[];refinement:readonly Refinement[];topology:readonly NativeGeometryTopologyEvidence[];
  smoothIntegral:MathematicalClosedSurfaceIntegral|null;replayedStudyHash:string|null;
}>;
export type NativeGeometryQualification=Readonly<{report:NativeGeometryQualificationReport;reportHash:string}>;

const stopped=(control:ScientificControl)=>control.signal?.aborted||control.shouldCancel?.()?"cancelled":
  control.deadlineMs!==undefined&&Date.now()>control.deadlineMs?"limit":null;
/** Qualification is independent of the D07 report and does not modify its stored schema or artifacts.
 * No general proof of convergence or shortest paths; qualification is scoped to the specific checks and inputs.
 */
export type NativeGeometryQualificationPhase = "source and artifacts"|"serialized replay"|"analytical curvature"|"topology"|"directions and geodesic"|"smooth integral"|"final report";

// The same deterministic calculation is consumed synchronously by the worker
// and in bounded stages by the desktop renderer. Yields are scheduling points,
// not changes to samples, numerical policy, report contents or work limits.
export function* nativeGeometryQualificationSteps(study:NativeGeometryStudy,source:SurfaceDocument,control:ScientificControl={}):Generator<NativeGeometryQualificationPhase,NativeGeometryQualification,void>{
  const policy=NATIVE_GEOMETRY_QUALIFICATION_POLICY,checks:Check[]=[],analytical:AnalyticalLevel[]=[],refinement:Refinement[]=[],
    topology:NativeGeometryTopologyEvidence[]=[];
  let smoothIntegral:MathematicalClosedSurfaceIntegral|null=null,replayedStudyHash:string|null=null;
  const add=(id:string,status:Check["status"],detail:string)=>checks.push({id,status,detail});
  const finish=(status:NativeGeometryQualificationReport["status"]):NativeGeometryQualification=>{
    const report:NativeGeometryQualificationReport={schemaVersion:1,operation:"surface.native-geometry-qualification.v1",
      source:study.report.source,studyHash:study.reportHash,settings:study.report.settings,policy,status,checks,analytical,refinement,topology,smoothIntegral,replayedStudyHash};
    return {report,reportHash:structuralHash(report)};
  };
  if(control.deadlineMs!==undefined&&!Number.isFinite(control.deadlineMs)){add("request","fail","Invalid deadline.");return finish("invalid");}
  yield "source and artifacts";
  const interruption=stopped(control);if(interruption)return finish(interruption);
  const a=source.identity,b=study.report.source.identity;
  if(!normalizeSurfaceDocument(source).ok||!normalizeSurfaceDocument(study.report.source).ok||
    a.id!==b.id||a.revision!==b.revision||a.structuralHash!==b.structuralHash||study.reportHash!==structuralHash(study.report)){
    add("source-and-report","fail","Stale or inconsistent source generation/report hash.");return finish("invalid");
  }
  add("source-and-report","pass","Current source generation and D07 report hash agree.");
  const levels=study.report.levels,settings=study.report.settings;
  const artifactsOK=study.artifacts.length===levels.filter(l=>l.meshChecksum!==null).length&&
    levels.every(l=>l.meshChecksum===null||nativeStudyMeshMatches(study,source,l.side,l.meshChecksum)&&
      structuralHash(study.artifacts.find(a=>a.side===l.side)!.mesh.vertexToCell)===structuralHash(l.vertexToCell));
  if(!artifactsOK){add("mesh-artifacts","fail","Missing/altered mesh checksum or vertex-to-cell mapping.");return finish("failed");}
  add("mesh-artifacts",study.artifacts.length?"pass":"unavailable","Recorded mesh checksums and vertex-to-cell mappings verified.");
  add("study-completeness",study.report.status==="completed"&&levels.length===settings.levels.length?"pass":"unavailable",
    `D07 study: ${study.report.status}; ${levels.length}/${settings.levels.length} grids.`);
  if(study.report.status==="cancelled"||study.report.status==="limit"){add("serialized-replay","unavailable","Original study did not complete.");return finish(study.report.status);}
  if(!levels.length){add("serialized-replay","unavailable","No original study grids to replay.");return finish("partial");}
  yield "serialized replay";
  const stopBeforeReplay=stopped(control);if(stopBeforeReplay)return finish(stopBeforeReplay);
  try{
    const reopened=parseSurfaceDocument(serializeSurfaceDocument(study.report.source));
    const replay=runNativeGeometryStudy(reopened,{levels:settings.levels,maxWork:settings.maxWork,maxEvaluations:settings.maxEvaluations,
      ...(settings.geodesic?{geodesic:settings.geodesic}:{})},control);
    if(replay.report.status==="cancelled"||replay.report.status==="limit"){add("serialized-replay","unavailable",replay.report.reason);return finish(replay.report.status);}
    replayedStudyHash=replay.reportHash;
    const matches=replayedStudyHash===study.reportHash&&replay.artifacts.length===study.artifacts.length&&
      levels.every(l=>l.meshChecksum===null||nativeStudyMeshMatches(replay,reopened,l.side,l.meshChecksum)&&
        structuralHash(replay.artifacts.find(a=>a.side===l.side)!.mesh.vertexToCell)===structuralHash(l.vertexToCell));
    add("serialized-replay",matches?"pass":"fail",matches?"Cold source serialization/reparse reproduced report hash, all mesh bytes and UV mappings.":"Replayed report or mesh evidence differs.");
    if(!matches)return finish("failed");
  }catch{add("serialized-replay","fail","Source or settings could not be replayed.");return finish("failed");}
  yield "analytical curvature";
  const atlas=matchAtlasSurfaceDocument(source),id=atlas.status==="matched"?atlas.reference.surfaceId:null;
  if(atlas.status==="matched"){
    let mismatch=false,missing=false,total=0;
    for(const level of levels){
      let expected=0,compared=0,maxScaledK=0,maxScaledH=0;
      for(const cell of level.cells){
        const interruption=stopped(control);if(interruption)return finish(interruption);
        const ref=mathematicalAtlasReferenceCurvature(atlas.reference,cell.parameter);if(!ref)continue;expected++;
        if(cell.nativeK===null||cell.nativeH===null){missing=true;continue;}
        compared++;maxScaledK=Math.max(maxScaledK,Math.abs(cell.nativeK-ref.K)/Math.max(1,Math.abs(ref.K)));
        maxScaledH=Math.max(maxScaledH,Math.abs(cell.nativeH-ref.H)/Math.max(1,Math.abs(ref.H)));
      }
      mismatch ||=maxScaledK>policy.analyticScaledTolerance||maxScaledH>policy.analyticScaledTolerance;
      total+=compared;analytical.push({side:level.side,expected,compared,maxScaledK:compared?maxScaledK:null,maxScaledH:compared?maxScaledH:null});
    }
    add("analytic-curvature",mismatch?"fail":missing||!total?"unavailable":"pass",
      `${total} regular recipe sample(s) compared with independent analytical K/H at scaled tolerance ${policy.analyticScaledTolerance}. Singular reference points excluded.`);
  }else add("analytic-curvature","unavailable","No unchanged independent Atlas reference for this source.");
  for(const field of ["K","H"] as const){
    const statistics=levels.map(l=>field==="K"?l.commonK:l.commonH),count=study.report.commonSamples;
    const complete=levels.length>1&&count>0&&statistics.every(s=>s!==null&&s.count===count&&Number.isFinite(s.rmse));
    const rmse=complete?statistics.map(s=>s!.rmse):[];
    const coarse=rmse[0],fine=rmse.at(-1),observation=!complete?"unavailable":rmse.every(v=>v<=policy.refinementNoiseFloor)?"numerical-floor":
      fine!<coarse!?"decreased":"increased";
    refinement.push({field,samples:count,rmse,observation});
  }
  const observation=refinement.map(r=>r.field+": "+r.observation).join("; ");
  const available=refinement.every(r=>r.observation!=="unavailable");
  add("common-uv-refinement",levels.length<2?"not-applicable":!available?"unavailable":refinement.some(r=>r.observation==="increased")?"unavailable":"pass",
    observation+". Observed coarse-to-fine errors only; no certified convergence rate.");
  if(id==="sphere"||id==="cone")add("pl-topology","unavailable","Singular chart boundaries need explicit pole/apex treatment; no welded PL certificate.");
  else{
    const periodic=id==="torus"||id==="cylinder"||id==="catenoid";
    for(const level of levels){
      yield "topology";
      const e=analyzeNativeGeometryTopology(study,source,level.side,periodic?"atlas-periodic":"open-chart",control);
      topology.push(e);if(e.status==="cancelled"||e.status==="limit")return finish(e.status);
    }
    const expectedChi=periodic?0:1,expectedBoundary=id==="torus"?0:periodic?2:1,expectedGenus=id==="torus"?1:0;
    const all=topology.length>0&&topology.every(e=>e.status==="completed"&&e.topology?.components.length===1);
    const valid=all&&topology.every(e=>{
      const c=e.topology!.components[0]!;
      return c.eulerCharacteristic===expectedChi&&c.boundaryLoops===expectedBoundary&&c.orientable&&c.genus===expectedGenus&&
        Math.abs(c.gaussBonnetResidual)<=policy.plGaussBonnetTolerance;
    });
    add("pl-topology",!all?"unavailable":valid?"pass":"fail",`Expected χ=${expectedChi}, boundaries=${expectedBoundary}, genus=${expectedGenus}; separate piecewise-flat Gauss–Bonnet residual per grid.`);
  }
  yield "directions and geodesic";
  const directions=study.report.directions;
  const orthogonal=directions.every(g=>{
    const [x,y]=g.directions;
    return Math.abs(Math.hypot(...x)-1)<=policy.orthonormalTolerance&&Math.abs(Math.hypot(...y)-1)<=policy.orthonormalTolerance&&
      Math.abs(x.reduce((s,v,i)=>s+v*y[i]!,0))<=policy.orthonormalTolerance;
  });
  add("principal-directions",directions.length?orthogonal?"pass":"fail":id==="plane"||id==="sphere"?"not-applicable":"unavailable",
    `${directions.length} native direction pairs tested for orthonormality; umbilic axes are not invented.`);
  const path=study.report.geodesic;
  const speedOK=path&&path.status==="completed"&&(path.initialSpeed===0?path.maxAbsoluteSpeedDrift!==null&&path.maxAbsoluteSpeedDrift<=policy.geodesicZeroSpeedTolerance:
    path.maxRelativeSpeedDrift!==null&&path.maxRelativeSpeedDrift<=policy.geodesicRelativeSpeedTolerance);
  add("geodesic-speed",!settings.geodesic?"not-applicable":path?.status!=="completed"?"unavailable":speedOK?"pass":"fail",
    "Affine IVP speed conservation diagnostic only; not a distance-minimizing proof.");
  if(id==="torus"||id==="sphere"){
    yield "smooth integral";
    smoothIntegral=integrateMathematicalClosedSurface(source,{},control);
    if(smoothIntegral.status==="limit"||smoothIntegral.status==="cancelled")return finish(smoothIntegral.status);
    const fine=smoothIntegral.levels.at(-1),ok=fine&&Math.abs(fine.gaussBonnetResidual)<=smoothIntegral.absoluteGaussBonnetTolerance&&
      fine.areaRelativeError<=smoothIntegral.relativeAreaTolerance;
    add("smooth-gauss-bonnet",smoothIntegral.status!=="completed"?"unavailable":ok?"pass":"fail",
      "Independent bounded midpoint K dA and area on the unchanged closed recipe, against analytic area and 2πχ; not a rigorous quadrature error bound.");
  }else add("smooth-gauss-bonnet","not-applicable","No closed sphere or torus recipe.");
  yield "final report";
  const end=stopped(control);if(end)return finish(end);
  return finish(checks.some(c=>c.status==="fail")?"failed":checks.some(c=>c.status==="unavailable")?"partial":"qualified");
}
/** Direct synchronous API retained for callers, including the browser worker. */
export function qualifyNativeGeometryStudy(study:NativeGeometryStudy,source:SurfaceDocument,control:ScientificControl={},onPhase?:(phase:NativeGeometryQualificationPhase)=>void):NativeGeometryQualification{
  const steps=nativeGeometryQualificationSteps(study,source,control);
  for(let next=steps.next();;next=steps.next()){
    if(next.done)return next.value;
    onPhase?.(next.value);
  }
}
export function nativeGeometryQualificationJson(result:NativeGeometryQualification):string{
  if(result.reportHash!==structuralHash(result.report))throw new TypeError("Qualification report changed.");
  return canonicalJsonStringify(result);
}

/** Separate elapsed-time measurement, never part of deterministic scientific evidence hashes.
 * Repeat at most three times, honoring the caller's common control/deadline.
 */
export function benchmarkNativeGeometryStudy(source:SurfaceDocument,options:NativeGeometryStudyOptions={},repeats=3,control:ScientificControl={}){
  if(!Number.isSafeInteger(repeats)||repeats<1||repeats>3)throw new TypeError("Benchmark repeats must be 1–3.");
  const samples:{elapsedMs:number;studyHash:string;status:NativeGeometryStudy["report"]["status"];work:number;evaluations:number}[]=[];
  for(let i=0;i<repeats;i++){
    if(stopped(control))break;
    const start=performance.now(),study=runNativeGeometryStudy(source,options,control);
    samples.push({elapsedMs:performance.now()-start,studyHash:study.reportHash,status:study.report.status,work:study.report.work,evaluations:study.report.evaluations});
    if(study.report.status!=="completed")break;
  }
  const times=samples.map(s=>s.elapsedMs).sort((a,b)=>a-b),mid=Math.floor(times.length/2);
  return {samples,medianMs:times.length?times.length%2?times[mid]!:(times[mid-1]!+times[mid]!)/2:null,
    reproduced:samples.length===repeats&&samples.every(s=>s.status==="completed"&&s.studyHash===samples[0]!.studyHash)};
}
