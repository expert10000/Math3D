import {parametricWitness} from "../kernel/catenoidParametric";
import {captureProjectResources,createMixedWorkspaceDocument,createMath3DProject,exportProjectPackage,
  mathResource,mathResourceReference,parseProjectPackage,readMathResource,structuralHash,
  upsertMath3DProjectWorkbook,SCIENCE_PROVIDER_VERSION} from "@math3d/core";
import {defineCatenoid,type CatenoidInput} from "../kernel/catenoidStudy";
import {bindCatenoidMesh} from "../kernel/catenoidMesh";
import {estimateCatenoid,pairedCatenoidErrors} from "../kernel/catenoidErrors";
import {catenoidWorkbook,inspectCatenoid,type CatenoidReport} from "../kernel/catenoidInspection";
import {MeshDocumentAdapter} from "../mesh/meshDocumentAdapter";
import {canonicalJsonStringify,createStableDocumentId,sha256Checksum} from "@math3d/core";

export const catenoidTolerance={absolute:1e-10,relative:1e-8} as const;
export function runCatenoidFlow(input:CatenoidInput){
  const study=defineCatenoid(input),mesh=bindCatenoidMesh(study);
  return {...pairedCatenoidErrors(study,mesh,estimateCatenoid(study,mesh)),parametric:parametricWitness(study)};
}

type FlowReport=ReturnType<typeof runCatenoidFlow>;
function snapshot(report:FlowReport,index:number){
  const {rows,...summary}=report;
  const linked=bindCatenoidMesh(report.study);
  if(linked.hash!==report.mesh||rows.length!==linked.binding.vertices.length||
    rows.some((r,i)=>structuralHash(r.locator)!==structuralHash(linked.binding.vertices[i])||r.sample?.index!==i||
      (r.locator.eligible?r.reason==="boundary":r.reason!=="boundary")))throw Error("Catenoid binding mismatch.");
  const adapter=MeshDocumentAdapter.fromMesh(linked.mesh),mesh=adapter.document();
  const parts=Array.from({length:Math.ceil(rows.length/48)},(_,i)=>
    mathResource("catenoid-study",{offset:i*48,rows:rows.slice(i*48,i*48+48)}));
  const manifest=mathResource("catenoid-study",{summary,index,provider:SCIENCE_PROVIDER_VERSION,
    tolerance:catenoidTolerance,parts:parts.map(p=>p.id)});
  const entries=[manifest,...parts];
  const workspace=createMixedWorkspaceDocument({
    entries:[{module:"mesh",checkpoint:mesh,expected:mesh.identity,replay:null}],activeDocumentIds:[mesh.identity.id],
    artifacts:entries.map(e=>e.artifact),results:[],relations:[],committedSelection:null,constructions:[]});
  const base=createMath3DProject(workspace,{stableKey:{catenoid:manifest.id},title:"Catenoid curvature"});
  const workbook={...catenoidWorkbook(report,index),updatedAt:0,
    id:createStableDocumentId("workbook",{projectId:base.identity.id,token:manifest.id})};
  const bytes=new TextEncoder().encode(canonicalJsonStringify(workbook));
  const book={bytes,reference:{id:workbook.id,title:workbook.title,revision:1,checksum:sha256Checksum(bytes),byteLength:bytes.length}};
  const project=upsertMath3DProjectWorkbook(base,book.reference);
  return {project,adapter,book,entries};
}
export function exportCatenoidProject(report:FlowReport,index:number){
  const {project,adapter,book,entries}=snapshot(report,index);
  return exportProjectPackage(project,captureProjectResources(project,item=>
    item.kind==="mesh-buffers"?adapter.resources.bytes(item.reference as never):
    item.id===book.reference.id?book.bytes:entries.find(e=>e.id===item.id)?.bytes??null));
}

// Rebuild only deterministic bindings. Never call AD, the estimator or an external provider on import.
export function openCatenoidProject(raw:string){
  const {project,resources}=parseProjectPackage(raw);
  const data=new Map(project.workspace.artifacts.map(artifact=>{
    const ref=mathResourceReference(artifact);
    if(ref.role!=="catenoid-study")throw Error("Expected Catenoid evidence.");
    return [ref.id,readMathResource(ref,resources.bytes({kind:"math-study",id:ref.id})!)];
  }));
  const manifest=[...data.values()].find(d=>d&&typeof d==="object"&&"summary" in d) as
    {summary:Omit<FlowReport,"rows">;index:number;parts:string[]};
  if(!manifest||!Array.isArray(manifest.parts)||manifest.parts.length>44||
    new Set(manifest.parts).size!==manifest.parts.length)throw Error("Invalid Catenoid manifest.");
  const rows=manifest.parts.flatMap(id=>(data.get(id) as Pick<CatenoidReport,"rows">).rows);
  const report={...manifest.summary,rows},index=manifest.index;
  const expected=snapshot(report,index);
  if(structuralHash(expected.project)!==structuralHash(project))throw Error("Catenoid study or Workbook changed.");
  return {report,index,project,selection:inspectCatenoid(report,index)};
}

// Compare discrete identity and masks exactly. Only measured values have a tolerance.
export function catenoidParity(a:CatenoidReport,b:CatenoidReport){
  const {absolute,relative}=catenoidTolerance;
  function same(x:unknown,y:unknown):boolean{
    if(typeof x==="number"&&typeof y==="number")return Math.abs(x-y)<=absolute+relative*Math.max(Math.abs(x),Math.abs(y));
    if(x&&y&&typeof x==="object"&&typeof y==="object"){
      const l=x as Record<string,unknown>,r=y as Record<string,unknown>;
      return Array.isArray(x)===Array.isArray(y)&&Object.keys(l).length===Object.keys(r).length&&
        Object.keys(l).every(k=>Object.hasOwn(r,k)&&same(l[k],r[k]));
    }
    return x===y;
  }
  return a.mesh===b.mesh&&a.study.hash===b.study.hash&&structuralHash(a.method)===structuralHash(b.method)&&
    a.rows.length===b.rows.length&&a.rows.every((row,i)=>{
      const other=b.rows[i];
      return structuralHash(row.locator)===structuralHash(other.locator)&&row.sample?.index===other.sample?.index&&
        row.sample?.valid===other.sample?.valid&&row.sample?.warning===other.sample?.warning&&row.reason===other.reason;
    })&&same(a,b);
}
