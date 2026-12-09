import type {SurfaceColorConfig,SurfaceColorReference} from "./surfaceColorTypes";
import type { GeometryObject } from "./proceduralObjects";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { createGeometryAnalysisSnapshot, evaluateGeometryAnalysisEligibility } from "./analysisBridge";
import { createGeometryAnalysisRegistry, createGeometryAnalysisResultStore } from "./analysisInfrastructure";
import { createGeometryAnalysisRequest, executeGeometryAnalysisRequest, DEFAULT_GEOMETRY_ANALYSIS_IMPLEMENTATIONS,
  type GeometryAnalysisExecutionContext, type GeometryAnalysisOutput } from "./analysisPipeline";
import { getGeometryExactSurfacePreset } from "./exactSurfaceAnalysis";
import { getGeometryExactCurvePreset } from "./exactCurveAnalysis";
import { geometryReportObjectSurface } from "./reportSurfaceSource";
import {geometryConstructionCurve} from "./constructionAnalysisSource";
import {computeGeometryEvidenceField} from "./evidenceLayers";
import {geometryBoxPlanarSource} from "./boxPlanarSource";

export type ReportSection = "measurements"|"curves"|"surfaces"|"topology"|"intrinsic"|"comparison";
export type ReportComputeOptions = { basis:"object"|"preset"|"mesh"; surfacePreset:string; curvePreset:string; u:number; v:number };
export const DEFAULT_REPORT_OPTIONS: ReportComputeOptions = {basis:"object",surfacePreset:"sphere",curvePreset:"helix",u:.25,v:.5};
export type ReportComputeInput = { id:string; sourceId:string; sourceName:string; sourceRevision:number;
  object:GeometryObject|null; mesh:SurfaceMeshData; section:ReportSection; options:ReportComputeOptions; evidenceOnly?:boolean;colorBy?:SurfaceColorConfig;reference?:SurfaceColorReference|null };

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
  const planarBox=section==="surfaces"&&options.basis==="object"&&!!geometryBoxPlanarSource(input.object);
  const meshFallback=section==="surfaces"&&!surface&&!planarBox;
  const evidence=meshFallback||planarBox?computeGeometryEvidenceField({...input,basis:options.basis==="mesh"?"mesh":"object"}):null;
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
    parameters:{reportBasis:section==="measurements"||section==="topology"||meshFallback?"mesh":options.basis,reportFidelity:planarBox?"exact-planar-regions":surface?.capabilities.second??curve?.capabilities.second??"mesh",
      ...(planarBox?{reportRegion:"smooth-face-interiors"}:{}),
      ...(surface?{surfaceDefinitionId:surface.id}:{}),...(section==="curves"&&curve?{curveDefinitionId:curve.id}:{}),u,v},
    requestedOutputs:["scalar","table","summary","vector"],sampling:{strategy:section==="measurements"||section==="topology"||meshFallback?"mesh":"exact"},precision:{mode:"double",digits:10,tolerance:1e-9}});
  const implementations=new Map(DEFAULT_GEOMETRY_ANALYSIS_IMPLEMENTATIONS);
  if(planarBox) implementations.set("surface-analysis",()=>{
    if(evidence!.coverage.unsupported)throw new Error("Display vertices do not match this Box definition. Refresh the source or explicitly choose Mesh analysis.");
    const outputs:GeometryAnalysisOutput[]=([ ["K","Gaussian curvature K"],["H","Mean curvature H"],["k1","Principal curvature k1"],["k2","Principal curvature k2"] ] as const)
      .map(([id,label])=>({id,label:`${label} · planar face interiors`,kind:"scalar",value:0,unit:id==="K"?"1/scene-unit²":"1/scene-unit"}));
    outputs.push({id:"box-regions",label:"Box curvature regions",kind:"table",columns:["Region","Curvature qualification"],
      rows:[["Six planar face interiors","K = H = k1 = k2 = 0"],["Sharp edges and corners","Smooth pointwise values withheld"],["Principal directions","Not unique on flat faces (umbilic)"]]});
    return{algorithm:"box-planar-face-interiors-v1",backend:"Geometry Box definition",outputs,summary:{planarFaces:6},
      warnings:["Values describe smooth face interiors only. A Box is not globally smooth; curvature at sharp edges and corners is withheld.",
        ...(evidence!.coverage.valid===0?["Every current display vertex lies on an edge or corner. Refine tessellation to expose planar face-interior layer samples."]:[])]};
  });
  if(meshFallback) implementations.set("surface-analysis",()=>{
    const field=evidence!,sampleCount=field.K.filter(value=>value!==null).length;
    if(!sampleCount)throw new Error(field.coverage.sharp+field.coverage.boundary===field.quality.length?
      "No smooth interior samples: all display vertices lie on sharp edges or boundaries. This does not imply holes or self-intersections. Inspect the quality map or preview finer tessellation.":
      "No reliable curvature samples in this display mesh. Inspect the quality map for unsupported or degenerate neighborhoods, or open Mesh diagnostics.");
    const outputs:GeometryAnalysisOutput[]=[];
    for(const [key,label] of [["k1","Principal curvature k1"],["k2","Principal curvature k2"],["H","Mean curvature H"],["K","Gaussian curvature K"]] as const){
      const values=field[key].filter((value):value is number=>value!==null&&Number.isFinite(value));
      const total=values.reduce((sum,n)=>sum+n,0);
      outputs.push({id:key,label:`${label} · qualified vertex mean`,kind:"scalar",value:total/values.length,unit:key==="K"?"1/scene-unit²":"1/scene-unit"});
    }
    outputs.push({id:"mesh-quality",label:"Mesh curvature coverage",kind:"table",columns:["Qualified samples","Valid","Uncertain","Boundary withheld","Sharp withheld","Unsupported"],
      rows:[[sampleCount,field.coverage.valid,field.coverage.uncertain,field.coverage.boundary,field.coverage.sharp,field.coverage.unsupported]]});
    const first=field.directionValid.findIndex(n=>n>0);
    if(first>=0) for(const [id,label,values] of [["principal-d1","Principal direction d1 at first reliable vertex",field.d1],["principal-d2","Principal direction d2 at first reliable vertex",field.d2]] as const)
      outputs.push({id,label,kind:"vector",value:[values[first*3],values[first*3+1],values[first*3+2]]});
    return {algorithm:"mesh-angle-defect-cotan-qualified-interiors-v3",backend:"Geometry Mesh curvature worker",outputs,
      summary:{validVertices:sampleCount},warnings:["Discrete estimates over qualified display vertices only. Boundary, sharp-edge and unsupported values are excluded from the means; uncertain samples remain estimates."]};
  });
  const execution=executeGeometryAnalysisRequest({store:createGeometryAnalysisResultStore(),registry:createGeometryAnalysisRegistry(),request,snapshot,context,implementations});
  if(execution.result.state!=="ready") throw new Error(execution.result.error??"Analysis failed.");
  if(execution.result.payload){
    if(section==="surfaces"&&options.basis!=="preset")execution.result.payload.evidenceField=evidence??computeGeometryEvidenceField({...input,basis:options.basis});
    if(surface?.capabilities.second==="sampled"||section==="curves"&&curve?.capabilities.second==="sampled"){
      execution.result.payload.provenance.algorithm="construction-source-sampled-derivatives-v1";
      execution.result.payload.warnings.push("Uses the actual procedural source with sampled derivatives. Spline-named templates follow the scene builder's evaluator; they are not certified NURBS control-net evaluations.");
    }
  }
  return execution.result;
}
