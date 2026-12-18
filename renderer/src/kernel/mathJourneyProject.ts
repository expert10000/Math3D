import {createAtlasSurfaceDocument,captureProjectResources,createMath3DProject,createMixedWorkspaceDocument,createProjectNote,
  exportProjectPackage,parseProjectPackage,upsertMath3DProjectNote,structuralHash} from "@math3d/core";
import {createNativeGeometryStudyMesh,nativeGeometryMeshBinding} from "../projects/nativeGeometryStudyMesh";
import {runNativeGeometryStudy} from "../surfaceAnalysis/nativeGeometryStudy";
import {atlasTorus,type TorusStudy} from "./mathTorus";
import {validateJourney,type Receipt} from "./mathJourney";
import {auditReceipt} from "./mathArchive";

const title="Torus journey replay";
export function journeyProject(receipt:Receipt,index:number,field:"K"|"H"|"k1"|"k2"){
  auditReceipt(receipt,{});
  if(receipt.journey.steps[index]?.op!=="atlas")throw Error("Select an Atlas result");
  const t=receipt.records[index].value as TorusStudy;
  const surface=t.surface;
  const study=runNativeGeometryStudy(surface);
  if(study.reportHash!==t.studyHash)throw Error("Changed study");
  const base=createMixedWorkspaceDocument({entries:[{module:"surface",checkpoint:surface,expected:surface.identity,replay:null}],
    activeDocumentIds:[surface.identity.id],constructions:[],results:[],artifacts:[],relations:[],committedSelection:null});
  const {workspace,adapter}=createNativeGeometryStudyMesh(base,surface,study,33);
  let project=createMath3DProject(workspace,{stableKey:["journey",receipt.manifest.sourceHash,index],title:"Torus curvature study"});
  const body=JSON.stringify({journey:receipt.journey,manifest:receipt.manifest,index,field,studyHash:t.studyHash});
  project=upsertMath3DProjectNote(project,createProjectNote({projectId:project.identity.id,stableKey:"torus-v1",
    kind:"text",title,body,createdAt:Date.now()}));
  return exportProjectPackage(project,captureProjectResources(project,item=>adapter.resources.bytes(item.reference as never)));
}
export function readJourneyProject(raw:string){
  const {project}=parseProjectPackage(raw);
  const surface=project.workspace.entries.find(e=>e.module==="surface")?.checkpoint;
  const mesh=project.workspace.entries.find(e=>e.module==="mesh")?.checkpoint;
  const notes=project.notes?.filter(n=>n.title===title);
  if(notes?.length!==1||surface?.format!=="math3d.surface-document"||mesh?.format!=="math3d.mesh-document")
    throw Error("Missing journey project data");
  const data=JSON.parse(notes[0].body);
  const journey=validateJourney(data.journey);
  const binding=nativeGeometryMeshBinding(project.workspace,surface,mesh);
  if(!binding||binding.reportHash!==data.studyHash||data.manifest?.sourceHash!==structuralHash(journey)||
    !Number.isInteger(data.index)||journey.steps[data.index]?.op!=="atlas"||!["K","H","k1","k2"].includes(data.field)||
    createAtlasSurfaceDocument(atlasTorus(journey.steps[data.index].input)).identity.structuralHash!==surface.identity.structuralHash||
    runNativeGeometryStudy(surface,binding.options).reportHash!==binding.reportHash)throw Error("Project evidence changed");
  return {journey,manifest:data.manifest as Receipt["manifest"],field:data.field as "K"|"H"|"k1"|"k2",index:data.index as number};
}
