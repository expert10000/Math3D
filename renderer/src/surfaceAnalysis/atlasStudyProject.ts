import {createMath3DProject,createMixedWorkspaceDocument,createProjectNote,upsertMath3DProjectNote,normalizeSurfaceDocument,type AtlasGeodesicRequest,type AtlasPoint3,type SurfaceDocument} from "@math3d/core";
import {captureProjectResources,exportProjectPackage,parseProjectPackage} from "../projects/projectResources";
import {restoreAtlasImplicitPreview,type AtlasPreviewSettings} from "./atlasImplicitEvidence";
export type AtlasStudyState={settings:AtlasPreviewSettings;view:"projection"|"3d";fieldMode?:"mean"|"gaussian"|"directions";probe?:AtlasPoint3;pathStart?:AtlasPoint3;meshPath?:boolean;geodesic?:AtlasGeodesicRequest;resolutionStudy?:boolean;polynomial?:boolean;mixed?:boolean;angle?:number};
const TITLE="Atlas study replay inputs";
const point=(x:unknown):x is AtlasPoint3=>Array.isArray(x)&&x.length===3&&x.every(v=>typeof v==="number"&&Number.isFinite(v));
function validate(raw:unknown):AtlasStudyState{
  const x=raw as AtlasStudyState;
  if(!x||typeof x!=="object"||!["projection","3d"].includes(x.view)||
    x.fieldMode!==undefined&&!["mean","gaussian","directions"].includes(x.fieldMode)||
    x.probe!==undefined&&!point(x.probe)||x.pathStart!==undefined&&!point(x.pathStart)||
    x.polynomial!==undefined&&typeof x.polynomial!=="boolean"||x.mixed!==undefined&&typeof x.mixed!=="boolean"||x.angle!==undefined&&(!Number.isFinite(x.angle)||x.angle<0||x.angle>360)||x.meshPath!==undefined&&typeof x.meshPath!=="boolean"||x.resolutionStudy!==undefined&&typeof x.resolutionStudy!=="boolean"||
    x.geodesic!==undefined&&(!x.geodesic||!point(x.geodesic.point)||!point(x.geodesic.direction)||!Number.isFinite(x.geodesic.length)||x.geodesic.length<=0))
    throw Error("Invalid Atlas study replay inputs.");
  const s=x.settings;
  if(!(s?.method==="adaptive"&&Number.isInteger(s.depth)&&s.depth>=4&&s.depth<=6||s?.method==="uniform"&&Number.isInteger(s.cells)&&s.cells>=8&&s.cells<=48))throw Error("Invalid Atlas mesh settings.");
  return {settings:s,view:x.view,...(x.fieldMode?{fieldMode:x.fieldMode}:{}),...(x.probe?{probe:x.probe}:{}),
    ...(x.pathStart?{pathStart:x.pathStart}:{}),...(x.meshPath?{meshPath:true}:{}),...(x.geodesic?{geodesic:{point:x.geodesic.point,direction:x.geodesic.direction,length:x.geodesic.length}}:{}),
    ...(x.resolutionStudy?{resolutionStudy:true}:{}),...(x.polynomial?{polynomial:true}:{}),...(x.mixed?{mixed:true}:{}),...(x.angle!==undefined?{angle:x.angle}:{})};
}
/** A genuine portable Project package, with an exact source checkpoint and
 * small replay inputs in a retained note. Derived numerical evidence is not trusted. */
export function exportAtlasStudyProject(document:SurfaceDocument,state:AtlasStudyState){
  const valid=normalizeSurfaceDocument(document);if(!valid.ok)throw Error("Invalid Atlas source.");
  const d=valid.value,inputs=validate(state);
  let project=createMath3DProject(createMixedWorkspaceDocument({entries:[{module:"surface",checkpoint:d,expected:d.identity,replay:null}],
    activeDocumentIds:[d.identity.id],constructions:[],results:[],artifacts:[],relations:[],committedSelection:null}),{stableKey:["atlas-study",d.identity.id],title:"Atlas surface study"});
  project=upsertMath3DProjectNote(project,createProjectNote({projectId:project.identity.id,stableKey:"atlas-study-replay-v1",kind:"text",title:TITLE,
    body:JSON.stringify({schema:"math3d.atlas.study-inputs.v1",sourceHash:d.identity.structuralHash,inputs}),createdAt:Date.now()}));
  return exportProjectPackage(project,captureProjectResources(project,()=>null));
}
export function restoreAtlasStudyProject(document:SurfaceDocument,raw:string){
  const {project}=parseProjectPackage(raw),entries=project.workspace.entries.filter(e=>e.module==="surface");
  if(entries.length!==1||entries[0]!.checkpoint.identity.structuralHash!==document.identity.structuralHash)throw Error("Project belongs to a different Atlas source.");
  const note=project.notes?.filter(n=>n.title===TITLE);
  if(note?.length!==1)throw Error("Atlas study replay note unavailable.");
  const r=JSON.parse(note[0]!.body);
  if(r.schema!=="math3d.atlas.study-inputs.v1"||r.sourceHash!==document.identity.structuralHash)throw Error("Atlas study note does not match the source.");
  const state=validate(r.inputs);
  const restored=restoreAtlasImplicitPreview(document,JSON.stringify({schema:"math3d.atlas.implicit-preview.v1",source:document,sourceHash:r.sourceHash,settings:state.settings}));
  return {project,state,mesh:restored.mesh};
}
