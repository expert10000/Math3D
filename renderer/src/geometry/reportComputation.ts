import type { GeometryObject } from "./proceduralObjects";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshDifferentialGeometry } from "../mesh/meshDifferentialGeometry";
import { createGeometryAnalysisSnapshot, evaluateGeometryAnalysisEligibility } from "./analysisBridge";
import { createGeometryAnalysisRegistry, createGeometryAnalysisResultStore } from "./analysisInfrastructure";
import { createGeometryAnalysisRequest, executeGeometryAnalysisRequest, DEFAULT_GEOMETRY_ANALYSIS_IMPLEMENTATIONS,
  type GeometryAnalysisExecutionContext, type GeometryAnalysisOutput } from "./analysisPipeline";
import { getGeometryExactSurfacePreset } from "./exactSurfaceAnalysis";
import { getGeometryExactCurvePreset } from "./exactCurveAnalysis";
import { geometryReportObjectSurface } from "./reportSurfaceSource";
import {geometryConstructionCurve} from "./constructionAnalysisSource";
import {computeGeometryEvidenceField} from "./evidenceLayers";

export type ReportSection = "measurements"|"curves"|"surfaces"|"topology"|"intrinsic"|"comparison";
export type ReportComputeOptions = { basis:"object"|"preset"|"mesh"; surfacePreset:string; curvePreset:string; u:number; v:number };
export const DEFAULT_REPORT_OPTIONS: ReportComputeOptions = {basis:"object",surfacePreset:"sphere",curvePreset:"helix",u:.25,v:.5};
export type ReportComputeInput = { id:string; sourceId:string; sourceName:string; sourceRevision:number;
  object:GeometryObject|null; mesh:SurfaceMeshData; section:ReportSection; options:ReportComputeOptions; evidenceOnly?:boolean };

export function computeGeometryReportJob(input:ReportComputeInput) {
  const eligibility=evaluateGeometryAnalysisEligibility(input.mesh);
  if (!eligibility.eligible) throw new Error(eligibility.reason ?? "Object is not ready for analysis.");
  const snapshot=createGeometryAnalysisSnapshot({mesh:input.mesh,sourceObjectId:input.sourceId,sourceObjectName:input.sourceName,
    snapshotSequence:0,createdAt:Date.now()});
  snapshot.id=input.id;
  const {options,section}=input;
  const surface=options.basis==="preset" ? getGeometryExactSurfacePreset(options.surfacePreset)
    : options.basis==="object" ? geometryReportObjectSurface(input.object,input.sourceRevision) : null;
  const curve=options.basis==="preset"?getGeometryExactCurvePreset(options.curvePreset):geometryConstructionCurve(input.object);
  if(section==="curves"&&!curve)throw new Error("Selected object has no supported curve source. Select a constructed curve, or choose an explicit analytic preset.");
  const u=surface ? surface.domain.u.min+options.u*(surface.domain.u.max-surface.domain.u.min) : 0;
  const v=surface ? surface.domain.v.min+options.v*(surface.domain.v.max-surface.domain.v.min) : 0;
  const kind=({measurements:"basic-metrics",topology:"topology-summary",surfaces:"surface-analysis",curves:"curve-analysis",
    intrinsic:"intrinsic-geometry",comparison:"comparison"} as const)[section];
  const meshFallback=section==="surfaces"&&!surface;
  if ((section==="intrinsic"||section==="comparison")&&!surface)
    throw new Error("This object has no supported analytic chart. Choose an explicit surface preset, or compute Mesh curvature instead.");
  const context:GeometryAnalysisExecutionContext={};
  if(section==="surfaces"&&surface) context.exactSurface={definition:surface,u,v,uCount:17,vCount:17,normalCurvatureAngle:0,tolerance:1e-9};
  if(section==="curves"&&curve) context.exactCurve={definition:curve,parameter:curve.domain.min+options.u*(curve.domain.max-curve.domain.min),sampleCount:65,tolerance:1e-9};
  if(section==="intrinsic"&&surface) context.intrinsicGeometry={definition:surface,start:{u,v},destination:{u:surface.domain.u.min+.7*(surface.domain.u.max-surface.domain.u.min),v:surface.domain.v.min+.6*(surface.domain.v.max-surface.domain.v.min)},evaluation:{u,v},sampleCount:65,gridResolution:17,tolerance:1e-9};
  if(section==="comparison"&&surface) context.analyticDiscreteComparison={definition:surface,
    targets:[{ id:input.sourceId,label:input.sourceName,kind:"display-tessellation",sourceRevision:input.sourceRevision,mesh:input.mesh,
      tessellation:{chordTolerance:0,angularTolerance:0,maximumEdgeLength:0,parameterDensity:17},engine:"Geometry display mesh" }],uCount:17,vCount:17,absoluteTolerance:1e-3,relativeTolerance:.01};
  const request=createGeometryAnalysisRequest({id:input.id,kind,snapshot,sourceRevision:input.sourceRevision,sceneEntityId:null,
    selection:null,domain:section==="measurements"||section==="topology"?"object":section==="curves"?"curve":"surface",
    parameters:{reportBasis:meshFallback?"mesh":options.basis,reportFidelity:surface?.capabilities.second??curve?.capabilities.second??"mesh",
      ...(surface?{surfaceDefinitionId:surface.id}:{}),...(section==="curves"&&curve?{curveDefinitionId:curve.id}:{}),u,v},
    requestedOutputs:["scalar","table","summary","vector"],sampling:{strategy:meshFallback?"mesh":"exact"},precision:{mode:"double",digits:10,tolerance:1e-9}});
  const implementations=new Map(DEFAULT_GEOMETRY_ANALYSIS_IMPLEMENTATIONS);
  if(meshFallback) implementations.set("surface-analysis",()=>{
    const differential=computeMeshDifferentialGeometry(input.mesh);
    if(!differential||!differential.summary.validVertexCount) throw new Error("Mesh curvature has no valid vertices. Check boundaries, degenerate faces and manifold state.");
    const outputs:GeometryAnalysisOutput[]=[];
    for(const [key,label] of [["k1","Principal curvature k1"],["k2","Principal curvature k2"],["H","Mean curvature H"],["K","Gaussian curvature K"]] as const){
      const values=Array.from(differential[key]).filter((n,i)=>differential.validMask[i]&&Number.isFinite(n));
      const total=values.reduce((sum,n)=>sum+n,0);
      outputs.push({id:key,label:`${label} · vertex mean`,kind:"scalar",value:total/values.length,unit:key==="K"?"1/scene-unit²":"1/scene-unit"});
    }
    outputs.push({id:"mesh-quality",label:"Mesh curvature coverage",kind:"table",columns:["Valid vertices","Direction vertices","Boundary vertices","Non-manifold vertices"],
      rows:[[differential.summary.validVertexCount,differential.summary.directionValidVertexCount,differential.summary.boundaryVertexCount,differential.summary.nonManifoldVertexCount]]});
    const first=differential.directionValidMask.findIndex(n=>n>0);
    if(first>=0) for(const [id,label,field] of [["principal-d1","Principal direction d1 at first reliable vertex",differential.d1],["principal-d2","Principal direction d2 at first reliable vertex",differential.d2]] as const)
      outputs.push({id,label,kind:"vector",value:[field[first*3],field[first*3+1],field[first*3+2]]});
    return {algorithm:"mesh-angle-defect-cotan-shape-operator-v2",backend:"Geometry Mesh curvature worker",outputs,
      summary:{validVertices:differential.summary.validVertexCount},warnings:["Discrete display-mesh estimates; sharp edges, boundaries and coarse sampling affect accuracy. Values are vertex means, not pointwise analytic curvature."]};
  });
  const execution=executeGeometryAnalysisRequest({store:createGeometryAnalysisResultStore(),registry:createGeometryAnalysisRegistry(),request,snapshot,context,implementations});
  if(execution.result.state!=="ready") throw new Error(execution.result.error??"Analysis failed.");
  if(execution.result.payload){
    if(section==="surfaces"&&options.basis!=="preset")execution.result.payload.evidenceField=computeGeometryEvidenceField({...input,basis:options.basis});
    if(surface?.capabilities.second==="sampled"||section==="curves"&&curve?.capabilities.second==="sampled"){
      execution.result.payload.provenance.algorithm="construction-source-sampled-derivatives-v1";
      execution.result.payload.warnings.push("Uses the actual procedural source with sampled derivatives. Spline-named templates follow the scene builder's evaluator; they are not certified NURBS control-net evaluations.");
    }
  }
  return execution.result;
}
