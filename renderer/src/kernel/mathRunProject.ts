import {canonicalJsonStringify as json,captureProjectResources,createMath3DProject,createMixedWorkspaceDocument,
  exportProjectPackage,mathResource,mathResourceReference,parseProjectPackage,readMathResource,requireBoundedMathData} from "@math3d/core";
import {checkOperationDefinition,readMathRunRecord,type MathRunRecord} from "./mathRunRecord";

function parts(record:MathRunRecord){
  const {request,policy,primary,comparison}=record.run;
  return {definition:{request,policy,context:record.context},
    output:{primary:primary.output,comparison:comparison?.output??null}};
}
export function exportMathRunProject(input:MathRunRecord) {
  const record=readMathRunRecord(input),p=parts(record);
  const definition=mathResource("math-definition",p.definition),output=mathResource("math-output",p.output);
  const run=mathResource("math-run",{record,definition:definition.id,output:output.id});
  const entries=[definition,output,run];
  const workspace=createMixedWorkspaceDocument({entries:[],activeDocumentIds:[],constructions:[],results:[],
    artifacts:entries.map(e=>e.artifact),relations:[],committedSelection:null});
  const project=createMath3DProject(workspace,{stableKey:run.id,title:"Kernel study · "+record.run.request.method});
  return exportProjectPackage(project,captureProjectResources(project,item=>entries.find(e=>e.id===item.id)?.bytes??null));
}

/** Read-only. No runtime discovery, user settings or worker calls on import. */
export function openMathRunProject(raw:string) {
  if(typeof raw!=="string"||raw.length>1048576)throw Error("Kernel study exceeds 1 MiB");
  const legacy=JSON.parse(raw);
  if(legacy?.format!=="math3d.project-package") {
    requireBoundedMathData(legacy);
    if(legacy?.version===1&&legacy?.contentHash)return {kind:"run" as const,record:readMathRunRecord(legacy)};
    if(!legacy||Object.keys(legacy).sort().join()!=="policy,request")throw Error("Unsupported operation file");
    checkOperationDefinition(legacy.request,legacy.policy);
    return {kind:"definition" as const,definition:{request:legacy.request,policy:legacy.policy}};
  }
  const {project,resources}=parseProjectPackage(raw);
  const read=(id:string,role:string)=>{
    const a=project.workspace.artifacts.find(x=>x.handle.artifactId===id);
    const bytes=resources.bytes({kind:"math-study",id});
    if(!a||!bytes||a.handle.role!==role)throw Error("Missing or incorrect "+role+" link");
    return readMathResource(mathResourceReference(a),bytes);
  };
  const handles=project.workspace.artifacts.filter(a=>a.handle.role==="math-run");
  if(handles.length!==1)throw Error("Expected one math run");
  const data=read(handles[0].handle.artifactId,"math-run") as {record:unknown;definition:string;output:string};
  if(Object.keys(data).length!==3||data.definition===data.output)throw Error("Invalid or duplicate math links");
  const record=readMathRunRecord(data.record),expected=parts(record);
  if(json(read(data.definition,"math-definition"))!==json(expected.definition)||
     json(read(data.output,"math-output"))!==json(expected.output))throw Error("Math links disagree with the run");
  return {kind:"run" as const,record};
}
