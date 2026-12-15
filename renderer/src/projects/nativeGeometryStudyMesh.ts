import {createDocumentRelation,createMixedWorkspaceDocument,matchesScientificSourceGeneration,viewerSourceFromDocument,readProjectCoordinateFrame,
  type MixedWorkspaceDocument,type SurfaceDocument,type MeshDocument} from "@math3d/core";
import {MeshDocumentAdapter} from "../mesh/meshDocumentAdapter";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import {NATIVE_GEOMETRY_STUDY_OPERATION,nativeStudyMeshMatches,type NativeGeometryStudy,type NativeGeometryLevel,type NativeGeometryStudyOptions} from "../surfaceAnalysis/nativeGeometryStudy";

export type NativeGeometryMeshBinding=Readonly<{side:NativeGeometryLevel;checksum:string;reportHash:string;source:SurfaceDocument;mesh:MeshDocument;options:NativeGeometryStudyOptions}>;
/** A persisted relation binds both document generations and the exact binary resource checksum.
 * Revisions, mappings and report hashes are compact provenance; the buffers remain in the artifact store. */
export function createNativeGeometryStudyMesh(workspace:MixedWorkspaceDocument,surface:SurfaceDocument,study:NativeGeometryStudy,side:NativeGeometryLevel){
  const level=study.report.levels.find(l=>l.side===side),artifact=study.artifacts.find(a=>a.side===side);
  if(!level?.meshChecksum||!artifact||!nativeStudyMeshMatches(study,surface,side,level.meshChecksum))throw new TypeError("The study mesh is not qualified for this Surface generation.");
  const generation=viewerSourceFromDocument(surface);
  if(!workspace.entries.some(e=>e.module==="surface"&&matchesScientificSourceGeneration(viewerSourceFromDocument({identity:e.expected}),generation)))
    throw new TypeError("Save the current Surface in this Project before promoting a study mesh.");
  const units=surface.source.units as {length?:string},length=units.length??"unitless";
  const meshId="native-study:"+level.meshChecksum.slice(7,39)+":"+side;
  const frame=readProjectCoordinateFrame(surface);
  const source:Extract<SurfaceMeshData["source"],{kind:"derivedSurface"}>&{nativeGeometryStudy:{side:NativeGeometryLevel;checksum:string;reportHash:string;sourceHash:string;chartPolicy:string;vertexToCell:readonly number[]}}={
    kind:"derivedSurface",role:"snapshot",state:"frozen-snapshot",meshId,meshRevision:1,sourceSurfaceId:surface.identity.id,
    sourceSurfaceRevision:surface.identity.revision,sourceSurfaceLabel:surface.metadata.title,sourceRepresentation:surface.source.representation,
    tessellationMethod:NATIVE_GEOMETRY_STUDY_OPERATION,backendId:"Math3D",correspondenceId:meshId,createdAt:0,
    units:{length,area:length+"^2",gaussianCurvature:length+"^-2",meanCurvature:length+"^-1"},
    ...(frame.status==="declared"&&frame.value?{math3dCoordinateFrame:frame.value}:{}),
    nativeGeometryStudy:{side,checksum:level.meshChecksum,reportHash:study.reportHash,sourceHash:surface.identity.structuralHash,
      chartPolicy:study.report.chartPolicy,vertexToCell:level.vertexToCell},
  };
  const adapter=MeshDocumentAdapter.fromMesh({label:surface.metadata.title.slice(0,120)+" · D07 grid "+side,
    positions:artifact.mesh.positions.slice(),indices:artifact.mesh.indices.slice(),normals:null,source});
  const document=adapter.document();
  if(document.source.resource.checksum!==level.meshChecksum)throw new TypeError("Mesh artifact checksum differs from the study.");
  const existing=workspace.entries.find(e=>e.expected.id===document.identity.id);
  if(existing){
    if(existing.checkpoint.format!=="math3d.mesh-document"||existing.expected.structuralHash!==document.identity.structuralHash||
      !nativeGeometryMeshBinding(workspace,surface,existing.checkpoint))throw new TypeError("An existing edited study mesh conflicts with this snapshot. Preserve it and create a new study.");
    return {workspace,adapter:new MeshDocumentAdapter(existing.checkpoint,adapter.resources),existing:true};
  }
  const relation=createDocumentRelation({kind:"generated-by",sources:[generation],sourceOrder:"ordered",
    target:{type:"document",generation:viewerSourceFromDocument(document)},operation:NATIVE_GEOMETRY_STUDY_OPERATION,
    parameters:{samplingSize:side,units:length,checksum:level.meshChecksum,reportHash:study.reportHash,chartPolicy:study.report.chartPolicy,
      settings:study.report.settings,summary:{status:study.report.status,commonSamples:study.report.commonSamples,
        levels:study.report.levels.map(l=>({side:l.side,compared:l.compared,commonK:l.commonK,commonH:l.commonH})),
        directionCount:study.report.directions.length,geodesicStatus:study.report.geodesic?.status??null}}});
  return {workspace:createMixedWorkspaceDocument({...workspace,entries:[...workspace.entries,{module:"mesh",checkpoint:document,expected:document.identity,replay:null}],
    activeDocumentIds:[...workspace.activeDocumentIds,document.identity.id],relations:[...workspace.relations,relation]}),adapter,existing:false};
}
export function nativeGeometryMeshBinding(workspace:MixedWorkspaceDocument,source:SurfaceDocument,mesh:MeshDocument):NativeGeometryMeshBinding|null{
  const relation=workspace.relations.find(r=>r.operation===NATIVE_GEOMETRY_STUDY_OPERATION&&r.target.type==="document"&&r.target.generation.documentId===mesh.identity.id);
  if(!relation||relation.sources.length!==1||relation.target.type!=="document"||
    !matchesScientificSourceGeneration(relation.sources[0]!,viewerSourceFromDocument(source))||
    !matchesScientificSourceGeneration(relation.target.generation,viewerSourceFromDocument(mesh)))return null;
  const p=relation.parameters as {samplingSize?:unknown;checksum?:unknown;reportHash?:unknown;settings?:NativeGeometryStudy["report"]["settings"]};
  const origin=mesh.source.origin as {nativeGeometryStudy?:{side?:unknown;checksum?:unknown;reportHash?:unknown;sourceHash?:unknown}};
  const stamp=origin?.nativeGeometryStudy,side=p.samplingSize;
  if((side!==9&&side!==17&&side!==33)||p.checksum!==mesh.source.resource.checksum||typeof p.reportHash!=="string"||
    !stamp||stamp.side!==side||stamp.checksum!==p.checksum||stamp.reportHash!==p.reportHash||stamp.sourceHash!==source.identity.structuralHash)return null;
  const settings=p.settings;
  if(!settings||!Array.isArray(settings.levels)||!settings.levels.includes(side)||
    !Number.isSafeInteger(settings.maxWork)||settings.maxWork<1||settings.maxWork>2000000||
    !Number.isSafeInteger(settings.maxEvaluations)||settings.maxEvaluations<1||settings.maxEvaluations>65536)return null;
  return {side,checksum:mesh.source.resource.checksum,reportHash:p.reportHash,source,mesh,
    options:{levels:settings.levels,maxWork:settings.maxWork,maxEvaluations:settings.maxEvaluations,...(settings.geodesic?{geodesic:settings.geodesic}:{})}};
}
