import {canonicalJsonStringify as json,structuralHash} from "./documentIdentity";
import {createMath3DProject,upsertMath3DProjectNote} from "./math3dProject";
import {createMixedWorkspaceDocument} from "./mixedWorkspace";
import {createProjectNote} from "./projectNotes";
import {mathResource,mathResourceReference,readMathResource} from "./mathRunResource";
import {captureProjectResources,exportProjectPackage,parseProjectPackage} from "./projectResources";
import {requireBoundedMathData} from "./mathematicalCertificate";

// Bump when the Native scientific bindings change independently of their schemas.
export const SCIENCE_PROVIDER_VERSION="2.0.1";
export type ScienceExecution={
  provider:"math3d-native";providerVersion:string;runId:string;
  receipt:{format:string;schemaVersion:number;kind:string;createdAt:string;serverOrigin:string;
    contracts:{operationId:string;version:string;implementationId:string}[];
    request:{operationId:string;input:unknown;parameters:unknown};
    result:{operationId:string;operationVersion:string;output:unknown};
    integrity:{algorithm:string;digest:string}};
};
export function checkScienceExecution(value:unknown){
  requireBoundedMathData(value);
  const run=value as ScienceExecution;
  const {integrity,...body}=run.receipt;
  const {request,result,contracts}=body;
  if(typeof run.runId!=="string"||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(run.runId)||
    run.provider!=="math3d-native"||typeof run.providerVersion!=="string"||!run.providerVersion.trim()||
    body.format!=="math3d.scientific-cli-receipt"||body.schemaVersion!==1||body.kind!=="operation"||
    !Number.isFinite(Date.parse(body.createdAt))||typeof body.serverOrigin!=="string"||
    !Array.isArray(contracts)||contracts.length!==1||
    ![contracts[0].operationId,contracts[0].implementationId,contracts[0].version].every(v=>typeof v==="string"&&v.length)||
    request.operationId!==contracts[0].operationId||result.operationId!==request.operationId||
    result.operationVersion!==contracts[0].version||!("input" in request)||!("parameters" in request)||!("output" in result)||
    integrity.algorithm!=="sha256"||"sha256:"+integrity.digest!==structuralHash(body))
    throw Error("Invalid scientific execution or receipt digest.");
  return run;
}
export function exportScienceProject(value:unknown){
  const run=checkScienceExecution(value),entry=mathResource("science-execution",run);
  const workspace=createMixedWorkspaceDocument({entries:[],activeDocumentIds:[],constructions:[],results:[],
    artifacts:[entry.artifact],relations:[],committedSelection:null});
  const title=run.receipt.request.operationId;
  const base=createMath3DProject(workspace,{stableKey:entry.id,title});
  const project=upsertMath3DProjectNote(base,createProjectNote({projectId:base.identity.id,stableKey:entry.id,
    kind:"text",title,createdAt:Date.parse(run.receipt.createdAt),
    body:[run.provider+" "+run.providerVersion,entry.id,json(run.receipt.request),json(run.receipt.result)].join("\n").slice(0,4000)}));
  return exportProjectPackage(project,captureProjectResources(project,item=>item.id===entry.id?entry.bytes:null));
}
/** Offline import never executes the saved request or contacts its origin. */
export function openScienceProject(raw:string){
  const {project,resources}=parseProjectPackage(raw);
  const matches=project.workspace.artifacts.filter(a=>a.handle.role==="science-execution");
  if(matches.length!==1)throw Error("Expected one science execution.");
  const ref=mathResourceReference(matches[0]);
  const bytes=resources.bytes({kind:"math-study",id:ref.id});
  if(!bytes)throw Error("Missing execution.");
  return checkScienceExecution(readMathResource(ref,bytes));
}
