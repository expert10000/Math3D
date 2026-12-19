import {captureProjectResources,createMath3DProject,createMixedWorkspaceDocument,exportProjectPackage,
  isStructuralHash,mathResource,mathResourceReference,parseProjectPackage,readMathResource,structuralHash} from "@math3d/core";
import {auditReceipt} from "./mathArchive";
import {validateJourney,type Manifest,type Receipt} from "./mathJourney";
import {createMathRunRecord,readMathRunRecord} from "./mathRunRecord";

type Index={version:1;definition:string;generation:number;manifest:Manifest;parent:string|null;steps:(string|null)[]};
const limit=4000000;

export function pinJourney(receipt:Receipt,parent:string|null=null){
  auditReceipt(receipt,{});
  const {journey,manifest,records}=receipt;
  const definition=mathResource("math-definition",journey);
  const links=[definition];
  const steps=records.map(entry=>{
    if(!entry.run)return null;
    const link=mathResource("math-run",{step:entry.id,record:createMathRunRecord(entry.run)});
    links.push(link);
    return link.id;
  });
  const index:Index={version:1,definition:definition.id,generation:journey.revision,manifest,parent,steps};
  const output=mathResource("math-output",index);
  links.push(output);
  const workspace=createMixedWorkspaceDocument({entries:[],activeDocumentIds:[],constructions:[],results:[],
    artifacts:links.map(e=>e.artifact),relations:[],committedSelection:null});
  const project=createMath3DProject(workspace,{stableKey:output.id,title:"Pinned mathematical journey"});
  const raw=exportProjectPackage(project,captureProjectResources(project,item=>links.find(e=>e.id===item.id)?.bytes??null));
  return openPinnedJourney(raw);
}

// Import verifies immutable resources only. Regenerating plots and derived outputs needs explicit replay.
export function openPinnedJourney(raw:string){
  if(raw.length>limit)throw Error("Journey Project too large");
  const {project,resources}=parseProjectPackage(raw);
  const pending=new Set(project.workspace.artifacts);
  const take=(role:string,id?:string)=>{
    const a=[...pending].find(x=>x.handle.role===role&&(id===undefined||x.handle.artifactId===id));
    if(!a)throw Error("Missing "+role+" resource");
    pending.delete(a);
    const ref=mathResourceReference(a);
    const bytes=resources.bytes({kind:"math-study",id:ref.id});
    if(!bytes)throw Error("Missing journey data");
    return readMathResource(ref,bytes);
  };
  const index=take("math-output") as Index;
  const {definition,generation,parent,manifest,steps}=index;
  const journey=validateJourney(take("math-definition",definition));
  const id=structuralHash(index);
  if(index.version!==1||typeof definition!=="string"||generation!==journey.revision||
    (parent!==null&&(!isStructuralHash(parent)||parent===id))||manifest.version!==1||
    manifest.sourceHash!==structuralHash(journey)||manifest.backend!==journey.policy.provider||
    typeof manifest.backendVersion!=="string"||!manifest.backendVersion||
    !Array.isArray(steps)||!Array.isArray(manifest.results)||steps.length!==journey.steps.length||
    manifest.results.length!==steps.length)throw Error("Invalid source, lineage or manifest");
  journey.steps.forEach((s,i)=>{
    const result=manifest.results[i],link=steps[i];
    const executed=["differentiate","solve","evaluate","integrate","quadrature"].includes(s.op);
    if(result.id!==s.id||!isStructuralHash(result.hash)||executed!==(typeof link==="string")||
      (!executed&&(link!==null||result.comparison!==null)))throw Error("Invalid pin for "+s.id);
    if(!link){if(executed)throw Error("Missing run");return;}
    const data=take("math-run",link) as {step:string;record:unknown};
    const {run}=readMathRunRecord(data.record);
    const {source,primary,comparison,request,policy}=run;
    const method=s.op==="solve"?"rationalRoots":s.op==="evaluate"?"simplify":s.op;
    if(data.step!==s.id||source.generation!==generation||source.revision!==generation||
      source.structuralHash!==manifest.sourceHash||primary.backendId!==manifest.backend||
      primary.backendVersion!==manifest.backendVersion||structuralHash(policy)!==structuralHash(journey.policy)||
      request.domain!==journey.domain||request.method!==method||(policy.verify&&run.verified!==true)||
      result.comparison!==(comparison?comparison.backendId+"@"+comparison.backendVersion:null)||
      result.hash!==structuralHash([primary.output.value,primary.evidence.check.status,null]))
      throw Error("Run disagrees with step "+s.id);
  });
  if(pending.size)throw Error("Unlinked resources in journey");
  return {raw,id,parent,journey,manifest};
}
