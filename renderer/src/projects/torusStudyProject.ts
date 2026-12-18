import {captureProjectResources,createMixedWorkspaceDocument,exportProjectPackage,mathResource,mathResourceReference,
  parseProjectPackage,readMathResource,replaceMath3DProjectWorkspace,SCIENCE_PROVIDER_VERSION,structuralHash,
  upsertMath3DProjectWorkbook} from "@math3d/core";
import {createNotebookReference,WORKBOOK_STAGE_ORDER,type Workbook} from "@math3d/workbook";
import {currentTorusRecord,readWolframTorusRecord,type TorusInvestigation} from "../journeys/runWolframTorus";
import {sampleScientificComputationTorus} from "../journeys/scientificComputationTorus";
import {alignTorusRings,compareTorusRings} from "../kernel/wolframTorusAlignment";
import {MeshDocumentAdapter} from "../mesh/meshDocumentAdapter";
import {prepareProjectWorkbook,readProjectWorkbook} from "./projectWorkbookBinding";
import {createTorusInvestigationProject,readTorusInvestigationProject} from "./torusInvestigationProject";

type Alignment=ReturnType<typeof alignTorusRings>;
function snapshot(investigation:TorusInvestigation,saved?:Alignment){
  const record=readWolframTorusRecord(currentTorusRecord(investigation));
  if(!record)throw Error("Compute the current revision before exporting a linked study.");
  const alignment=saved?compareTorusRings(record.result,saved.native,saved.nativeVersion):alignTorusRings(record.result);
  if(typeof alignment.nativeVersion!=="string"||!alignment.nativeVersion.trim())throw Error("Missing Native version.");
  const base=createTorusInvestigationProject(investigation,record.runId);
  const adapter=MeshDocumentAdapter.fromMesh(sampleScientificComputationTorus(record.result.input));
  const mesh=adapter.document();
  const linked=replaceMath3DProjectWorkspace(base,createMixedWorkspaceDocument({...base.workspace,
    entries:[...base.workspace.entries,{module:"mesh",checkpoint:mesh,expected:mesh.identity,replay:null}],
    activeDocumentIds:[...base.workspace.activeDocumentIds,mesh.identity.id]}));
  const book:Workbook={id:"torus-rings",title:"Torus curvature · 24 rings",updatedAt:Date.parse(record.completedAt),
    stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:[]}))};
  book.stages[0].blocks.push({id:"exact",type:"reference",title:"Wolfram "+record.result.version+" · revision "+record.source.revision,
    notebookReference:createNotebookReference(linked,"result",record.runId)});
  book.stages[1].blocks.push({id:"native",type:"text",title:"Native "+alignment.nativeVersion+" · v (rad), K, H",
    text:alignment.native.coordinates.map((v,i)=>[v,alignment.native.gaussian[i],alignment.native.mean[i]].join(", ")).join("\n")});
  book.stages[2].blocks.push({id:"mesh",type:"reference",title:"Periodic Mesh · 48 × 24",
    notebookReference:createNotebookReference(linked,"document",mesh.identity.id)});
  book.stages[3].blocks.push({id:"checks",type:"text",title:"Absolute tolerance 10⁻¹⁰ · −n·Xij",
    text:alignment.checks.map(c=>c.field+" · "+c.count+" rings · maximum error "+c.maxAbsoluteError+" "+c.unit).join("\n")});
  const workbook=prepareProjectWorkbook(linked,book,record.runId);
  const entry=mathResource("torus-alignment",{alignment,runId:record.runId,source:record.source,
    revisions:base.workspace.entries.map(e=>e.expected),results:structuralHash(base.workspace.results),
    mesh:mesh.identity,workbook:workbook.reference});
  const project=upsertMath3DProjectWorkbook(replaceMath3DProjectWorkspace(linked,
    createMixedWorkspaceDocument({...linked.workspace,artifacts:[entry.artifact]})),workbook.reference);
  return {project,entry,adapter,workbook,alignment,record};
}

export function exportTorusStudy(investigation:TorusInvestigation){
  const {project,entry,adapter,workbook}=snapshot(investigation);
  return exportProjectPackage(project,captureProjectResources(project,item=>{
    if(item.id===entry.id)return entry.bytes;
    if(item.id===workbook.reference.id)return workbook.bytes;
    return item.kind==="mesh-buffers"?adapter.resources.bytes(item.reference as never):null;
  }));
}

// Recreate the links from the saved evidence, without probing or executing either provider.
export function openTorusStudy(raw:string,versions?:{wolfram:string;native:string}){
  const {project,resources}=parseProjectPackage(raw);
  const workspace=project.workspace;
  const investigation=readTorusInvestigationProject(workspace,workspace.activeDocumentIds[0]);
  const artifacts=workspace.artifacts.filter(a=>a.handle.role==="torus-alignment");
  if(!investigation||artifacts.length!==1||project.workbooks?.length!==1)throw Error("Incomplete torus study.");
  const ref=mathResourceReference(artifacts[0]);
  const data=readMathResource(ref,resources.bytes({kind:"math-study",id:ref.id})!) as {alignment:Alignment};
  if(!data.alignment)throw Error("Missing saved alignment.");
  const expected=snapshot(investigation,data.alignment);
  if(expected.entry.id!==ref.id||structuralHash(expected.project)!==structuralHash(project))
    throw Error("Torus run, source revisions, Mesh or Workbook changed.");
  const workbook=readProjectWorkbook(resources.bytes({kind:"workbook-payload",id:project.workbooks[0].id})!,project.workbooks[0]);
  const {alignment,record}=expected;
  const strictReplay=versions?.wolfram===record.result.version&&versions.native===alignment.nativeVersion&&
    versions.native===SCIENCE_PROVIDER_VERSION?"eligible":"blocked";
  return {project,investigation,alignment,workbook,strictReplay};
}
