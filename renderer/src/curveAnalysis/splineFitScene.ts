import { createCurveWorkspaceAttachment, createSplineDefinition, structuralHash, type CanonicalSplineDefinition, type SplineCurve } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";
import { curveDependencyCacheKey, curveWorkerInputFingerprint, type CurveComputationArtifact, type CurveWorkerRequest } from "./curveComputation";
import { unpackSplineFitArtifact } from "./splineFitArtifact";
import { adaptCurveDefinition } from "./infrastructure";
import { addSceneCurve, curveFromSceneDefinition, curvePlainJson } from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";

export const FITTED_SPLINE_EDIT_LIMITS = { controls: 256, observations: 8192 } as const;
const geometry = (s: CanonicalSplineDefinition) => structuralHash({ kind:s.kind,dimension:s.dimension,degree:s.degree,
  points:s.controlPoints,knots:s.knotVector,weights:s.weights,domain:{tMin:s.domain.tMin,tMax:s.domain.tMax},closed:s.closed,periodic:s.periodic });

/** Creation residuals are immutable historical evidence; handle edits do not recertify a fit. */
export function fittedSplineCreationInfo(definition: CanonicalCurveDefinition): { changed: boolean; accepted: boolean; maximum: number; rms: number; tolerance: number } | null {
  const raw=definition.source.settings?.fitStudy;if(typeof raw!=="string")return null;
  try{
    const data=JSON.parse(raw),original=createSplineDefinition(data.spline),curve=curveFromSceneDefinition(definition) as SplineCurve;
    if(!curve.spline||typeof data.accepted!=="boolean"||![data.maximum,data.rms,data.options?.tolerance].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0))return null;
    return{changed:geometry(original)!==geometry(curve.spline),accepted:data.accepted,maximum:data.maximum,rms:data.rms,tolerance:data.options.tolerance};
  }catch{return null;}
}

/** Promote the measured worker result as a new independent authored source. */
export function retainWorkerFittedSpline(workspace: CurveAnalysisWorkspaceDocument, artifact: CurveComputationArtifact, request: CurveWorkerRequest,
  currentSource: CanonicalCurveDefinition): CurveAnalysisWorkspaceDocument {
  if(artifact.operation!=="spline-fit"||request.operation!=="spline-fit"||!["ready","cached"].includes(artifact.state)
    ||artifact.curveId!==request.curveId||artifact.curveRevision!==request.curveRevision||artifact.cacheKey!==curveDependencyCacheKey({...request,inputFingerprint:curveWorkerInputFingerprint(request.positions,request.parameterValues)})
    ||currentSource.identity.curveId!==request.curveId||currentSource.identity.curveRevision!==request.curveRevision||currentSource.fingerprint!==request.curveFingerprint)
    throw new Error("This fit no longer matches the active Curve source. Run the fit again before creating an editable source.");
  const fit=unpackSplineFitArtifact(artifact),spline=fit.definition;
  if(fit.tolerance!==request.tolerance||typeof request.parameters?.degree==="number"&&spline.degree!==request.parameters.degree
    ||typeof request.parameters?.controlPoints==="number"&&spline.controlPoints.length!==request.parameters.controlPoints)
    throw new Error("Fitted spline settings do not match the recorded request.");
  if(spline.dimension!==currentSource.dimension)throw new Error("Fitted spline dimension does not match the source.");
  if(spline.controlPoints.length>FITTED_SPLINE_EDIT_LIMITS.controls||fit.parameters.length>FITTED_SPLINE_EDIT_LIMITS.observations)
    throw new Error("Scene handle editing supports at most 256 controls and 8192 observations. Reduce the fit budget, or download the complete large fit and residuals.");
  const name=`${currentSource.identity.label} fitted spline`.slice(0,160);
  const provided=fit.parameterization==="provided",units={...currentSource.units,parameter:provided?currentSource.units.parameter:"normalized chord parameter"};
  const points=Array.from(fit.parameters,(_,i)=>({x:fit.observations[i*spline.dimension],y:fit.observations[i*spline.dimension+1],z:spline.dimension===3?fit.observations[i*spline.dimension+2]:0}));
  const source={curveId:request.curveId,revision:request.curveRevision,fingerprint:request.curveFingerprint,dependencies:[...request.dependencies],units:currentSource.units};
  const options={degree:spline.degree,controls:spline.controlPoints.length,tolerance:fit.tolerance,parameterization:fit.parameterization,units:units.position};
  let definition=adaptCurveDefinition({id:"worker-fit",revision:1,label:name,representation:"b-spline",dimension:spline.dimension,degree:spline.degree,
    controlPoints:spline.controlPoints.map(p=>"z" in p?[p.x,p.y,p.z]:[p.x,p.y]),knots:[...spline.knotVector],
    domain:{parameter:provided?currentSource.domain.parameter:"u",min:spline.domain.tMin,max:spline.domain.tMax,closed:spline.closed,periodic:false},units});
  const scope="Original fit generation only. Later control, knot or weight edits do not recompute these residuals or retain measured tolerance acceptance for the edited geometry.";
  definition={...definition,coordinateSystem:currentSource.coordinateSystem,
    source:{...definition.source,weights:[...spline.weights],settings:{...definition.source.settings,fitArtifactId:artifact.artifactId,
      fitStudy:JSON.stringify({version:1,scope,source,artifactId:artifact.artifactId,cacheKey:artifact.cacheKey,method:fit.method,residualBasis:fit.residualBasis,
        options,spline,points,parameters:Array.from(fit.parameters),residuals:Array.from(fit.residuals),maximum:fit.maximumResidual,rms:fit.rmsResidual,accepted:fit.accepted})}},
    derivatives:{position:"provided",first:"provided",second:"provided",third:"provided",arcLength:"quadrature"},
    dependencies:[{module:currentSource.identity.sourceModule,objectId:request.curveId,revision:String(request.curveRevision),relation:"fitted-from-recorded-samples",correspondence:fit.residualBasis}],
    warnings:[...fit.warnings,scope,...(!fit.accepted?["The creation fit did not meet its measured tolerance; editing this source does not imply acceptance."]:[])]};
  const scene=addSceneCurve(workspace.scene,definition,null,{name}),entry=scene.entries.at(-1)!;
  const stride=Math.max(1,Math.ceil(points.length/2048)),indices=Array.from({length:points.length},(_,i)=>i).filter(i=>i%stride===0||i===points.length-1||fit.residuals[i]===fit.maximumResidual);
  // Repeated equal residuals must not expand the displayed table beyond its budget.
  const displayed=Array.from(new Set([...indices.filter((_,i)=>i<2048),points.length-1,fit.residuals.findIndex(r=>r===fit.maximumResidual)])).sort((a,b)=>a-b);
  const evidence=makeWorkflowEvidence({kind:"fit",label:`Created editable fitted spline: ${name}`,sources:[workflowSource(entry.definition)],settings:{...options,source:curvePlainJson(source),artifactId:artifact.artifactId},
    method:fit.method,warnings:[scope,"Residuals measure the recorded corresponding parameters; no global error bound is claimed.",...(points.length>displayed.length?[`Table and plot show ${displayed.length} observations including the maximum; all ${points.length} observations and residuals are retained in the source.`]:[])],
    summary:{"Input points":points.length,"Spline controls":spline.controlPoints.length,"Maximum residual at creation":fit.maximumResidual,"RMS residual at creation":fit.rmsResidual,"Tolerance accepted at creation":fit.accepted,"Original source":request.curveId,"Source revision":request.curveRevision},
    columns:["Input index","Parameter","x","y","z","Residual"],rows:displayed.map(i=>[i,fit.parameters[i],points[i].x,points[i].y,points[i].z,fit.residuals[i]]),
    series:[{label:"Creation fit residuals",xLabel:"Recorded parameter",yLabel:units.position,points:displayed.map(i=>({x:fit.parameters[i],y:fit.residuals[i]}))}]});
  const next=appendWorkflowEvidence({...workspace,scene},evidence);createCurveWorkspaceAttachment(curvePlainJson(next));return next;
}
