import rawDefinition from "../journeys/definitions/geometry-navigation.v2.json";
import {loadJourneyTreeDefinition, journeyTreePath, type JourneyTreeNode, type JourneyTreeTask} from "../journeys/journeyTreeDefinition";
import {MODULE_WORKSPACE_FEATURES} from "../components/moduleWorkspaceFeatures";
import type {GeometryReportModel} from "./geometryReport";
import {GEOMETRY_EXACT_SURFACE_PRESETS} from "./exactSurfaceAnalysis";
import {GEOMETRY_EXACT_CURVE_PRESETS} from "./exactCurveAnalysis";
import type {GeometryObject,GeometryObjectTransform} from "./proceduralObjects";
import {DEFAULT_REPORT_OPTIONS,type ReportComputeOptions,type ReportSection} from "./reportComputation";

// Initialize after module evaluation: the registry also references Geometry components.
// Reading its exports while feature chunks initialize creates a production-only import cycle.
let cached: {definition:ReturnType<typeof loadJourneyTreeDefinition>;nodes:Map<string,JourneyTreeNode>;tasks:JourneyTreeTask[]}|undefined;
export function getGeometryJourney(){
  if(cached)return cached;
  const features = MODULE_WORKSPACE_FEATURES.geometry;
  const routes = ["geometry.workspace", "geometry.construct", "geometry.place", "geometry.transform", "geometry.report", "geometry.atlas", "geometry.mesh", "geometry.project", "geometry.feature"];
  const curated = loadJourneyTreeDefinition(rawDefinition, {routes, featureIds: features.map(feature => feature.id)});
  const represented = new Set(curated.nodes.flatMap(node => node.kind === "task" ? [node.featureId] : []));
  const stageForGroup: Record<string,string> = {Create:"create",Edit:"transform",View:"place",Analyze:"analyze",Study:"analyze",Export:"export"};
  const extraNodes: JourneyTreeNode[] = [];
  const roots = curated.nodes.map(node => {
    if(node.kind !== "stage") return node;
    const extra = features.filter(feature => !represented.has(feature.id) && stageForGroup[feature.group] === node.id);
    if(!extra.length) return node;
    const groupId = `catalog-${node.id}`;
    const children = extra.map(feature => {
      const id = `feature-${feature.id.replace(/[^a-z0-9]+/g,"-")}`;
      extraNodes.push({kind:"task",id,label:feature.title,detail:feature.detail,route:"geometry.feature",target:feature.id,
        featureId:feature.id,requirement:"none",completion:feature.id.startsWith("geometry.construct.")?"create":["geometry.modify.translate","geometry.modify.rotate","geometry.modify.scale","geometry.modify.align"].includes(feature.id)?"transform":"review",resultKinds:[]});
      return id;
    });
    extraNodes.push({kind:"flow",id:groupId,label:"More registered tools",children});
    return {...node,children:[...node.children,groupId]};
  });
  const definition = loadJourneyTreeDefinition({...curated,nodes:[...roots,...extraNodes]}, {routes,featureIds:features.map(feature=>feature.id)});
  const nodes = new Map(definition.nodes.map(node=>[node.id,node]));
  const tasks = definition.nodes.filter((node):node is JourneyTreeTask=>node.kind==="task");
  cached={definition,nodes,tasks};return cached;
}
export const geometryJourneyPath = (id:string) => journeyTreePath(getGeometryJourney().definition,id);
/** A branch opens its current task, or its first task when entering a different branch. */
export function geometryJourneyEntryTask(nodeId:string,currentTaskId?:string):JourneyTreeTask|null {
  const {nodes}=getGeometryJourney();
  const current=currentTaskId?nodes.get(currentTaskId):undefined;
  if(current?.kind==="task"&&geometryJourneyPath(current.id).some(node=>node.id===nodeId))return current;
  const find=(id:string):JourneyTreeTask|null=>{
    const node=nodes.get(id);if(!node)return null;if(node.kind==="task")return node;
    for(const child of node.children){const found=find(child);if(found)return found;}return null;
  };
  return find(nodeId);
}
export type JourneyAction={taskId:string;kind:"create"|"transform"|"place";sourceId:string;at:number;object?:GeometryObject;before?:GeometryObjectTransform;after?:GeometryObjectTransform};
export type JourneyReplayAction={kind:"create";object:GeometryObject}|{kind:"transform";delta:GeometryObjectTransform};
export type GeometryJourneyTemplate={id:string;name:string;tasks:string[];createdAt:number;actions:Record<string,JourneyReplayAction>;options:ReportComputeOptions};
export type GeometryJourneyRun={id:string;recipeId:string;sourceId:string|null;startedAt:number;
  entry:{taskId:string;sourceId:string|null;transform:GeometryObjectTransform|null};actions:JourneyAction[];plan?:GeometryJourneyTemplate};
export type GeometryJourneyState = {schema:"geometry-journey/v1";mode:"explore"|"guided";taskId:string;recipeId:string;
  visited:string[];reviews:{taskId:string;sourceKey:string}[];run:GeometryJourneyRun|null;exploration:Pick<GeometryJourneyRun,"entry"|"actions">|null;templates:GeometryJourneyTemplate[]};
export const DEFAULT_GEOMETRY_JOURNEY:GeometryJourneyState={schema:"geometry-journey/v1",mode:"explore",taskId:"gallery",recipeId:"surface-study",visited:[],reviews:[],run:null,exploration:null,templates:[]};
const clone=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const bounded=(value:unknown,max=180):value is string=>typeof value==="string"&&value.length>0&&value.length<=max&&!/[\u0000-\u001f]/.test(value);
const validTransform=(value:unknown):value is GeometryObjectTransform=>!!value&&typeof value==="object"&&["position","rotation","scale"].every(group=>{
  const vector=(value as Record<string,unknown>)[group];return !!vector&&typeof vector==="object"&&["x","y","z"].every(axis=>{const n=(vector as Record<string,unknown>)[axis];return typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=1e6;});});
function validObject(value:unknown):value is GeometryObject {
  if(!value||typeof value!=="object")return false;const object=value as GeometryObject;
  return bounded(object.id)&&bounded(object.name)&&["sphere","box","polygon","cylinder","cone","torus","plane","polyhedron","constructed"].includes(object.type)
    &&validTransform(object.transform)&&!!object.params&&typeof object.params==="object"&&Object.keys(object.params).length<=64
    &&Object.entries(object.params).every(([key,v])=>!['__proto__','constructor','prototype'].includes(key)&&bounded(key)&&
      (typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e6||typeof v==="string"&&v.length<=20000));
}
export function normalizeJourneyTemplate(value:unknown):GeometryJourneyTemplate|null {
  if(!value||typeof value!=="object")return null;const t=value as GeometryJourneyTemplate;
  if(!bounded(t.id)||!bounded(t.name,80)||!Array.isArray(t.tasks)||!t.tasks.length||t.tasks.length>32||new Set(t.tasks).size!==t.tasks.length
    ||t.tasks.some(id=>getGeometryJourney().nodes.get(id)?.kind!=="task"))return null;
  const actions:Record<string,JourneyReplayAction>={};
  for(const [id,action]of Object.entries(t.actions??{})){
    if(!t.tasks.includes(id)||!action)return null;
    const task=getGeometryJourney().nodes.get(id) as JourneyTreeTask;
    if(action.kind==="create"&&task.completion!=="create"||action.kind==="transform"&&!["transform","place"].includes(task.completion))return null;
    if(action.kind==="create"&&validObject(action.object))actions[id]={kind:"create",object:clone(action.object)};
    else if(action.kind==="transform"&&validTransform(action.delta)&&Object.values(action.delta.scale).every(n=>Math.abs(n)>1e-8))actions[id]={kind:"transform",delta:clone(action.delta)};
    else return null;
  }
  const o=t.options??DEFAULT_REPORT_OPTIONS;
  if(!["object","preset","mesh"].includes(o.basis)||!Number.isFinite(o.u)||!Number.isFinite(o.v)||o.u<0||o.u>1||o.v<0||o.v>1||!GEOMETRY_EXACT_SURFACE_PRESETS.some(p=>p.id===o.surfacePreset)||!GEOMETRY_EXACT_CURVE_PRESETS.some(p=>p.id===o.curvePreset))return null;
  return{id:t.id,name:t.name,tasks:[...t.tasks],createdAt:Number.isFinite(t.createdAt)?t.createdAt:0,actions,options:{basis:o.basis,u:o.u,v:o.v,surfacePreset:o.surfacePreset,curvePreset:o.curvePreset}};
}
export function normalizeGeometryJourney(value:unknown):GeometryJourneyState {
  const saved = value && typeof value === "object" ? value as Partial<GeometryJourneyState> : {};
  const taskExists=(id:unknown):id is string=>typeof id==="string"&&getGeometryJourney().nodes.get(id)?.kind==="task";
  const templates=Array.isArray(saved.templates)?saved.templates.map(normalizeJourneyTemplate).filter((t):t is GeometryJourneyTemplate=>!!t).filter((t,i,all)=>all.findIndex(other=>other.id===t.id)===i).slice(0,12):[];
  const recipes=[...getGeometryJourney().definition.journeys,...templates];
  let run:GeometryJourneyRun|null=null;
  const normalizeActions=(actions:unknown):JourneyAction[]=>Array.isArray(actions)?actions.filter(a=>a&&taskExists(a.taskId)&&bounded(a.sourceId)&&Number.isFinite(a.at)&&
    (getGeometryJourney().nodes.get(a.taskId) as JourneyTreeTask).completion===a.kind&&
    (a.kind==="create"&&validObject(a.object)&&a.object.id===a.sourceId||(a.kind==="transform"||a.kind==="place")&&validTransform(a.before)&&validTransform(a.after))).slice(-64).map(clone):[];
  const candidate=saved.run;
  if(candidate&&bounded(candidate.id)&&recipes.some(recipe=>recipe.id===candidate.recipeId)&&taskExists(candidate.entry?.taskId)){
    const actions=normalizeActions(candidate.actions);
    run={id:candidate.id,recipeId:candidate.recipeId,sourceId:bounded(candidate.sourceId)?candidate.sourceId:null,startedAt:Number.isFinite(candidate.startedAt)?candidate.startedAt:0,
      entry:{taskId:candidate.entry.taskId,sourceId:bounded(candidate.entry.sourceId)?candidate.entry.sourceId:null,transform:validTransform(candidate.entry.transform)?clone(candidate.entry.transform):null},actions,
      ...(normalizeJourneyTemplate(candidate.plan)?{plan:normalizeJourneyTemplate(candidate.plan)!}:{})};
  }
  return {...DEFAULT_GEOMETRY_JOURNEY,mode:saved.mode==="guided"?"guided":"explore",
    taskId:taskExists(saved.taskId)?saved.taskId:DEFAULT_GEOMETRY_JOURNEY.taskId,
    recipeId:recipes.some(recipe=>recipe.id===saved.recipeId)?saved.recipeId!:DEFAULT_GEOMETRY_JOURNEY.recipeId,
    templates,run,exploration:saved.exploration&&taskExists(saved.exploration.entry?.taskId)?{
      entry:{taskId:saved.exploration.entry.taskId,sourceId:bounded(saved.exploration.entry.sourceId)?saved.exploration.entry.sourceId:null,
        transform:validTransform(saved.exploration.entry.transform)?clone(saved.exploration.entry.transform):null},actions:normalizeActions(saved.exploration.actions)}:null,
    visited:Array.isArray(saved.visited)?[...new Set(saved.visited.filter(taskExists))].slice(-256):[],
    reviews:Array.isArray(saved.reviews)?saved.reviews.filter(review=>review&&taskExists(review.taskId)&&typeof review.sourceKey==="string"&&review.sourceKey.length<4096).slice(-64).map(({taskId,sourceKey})=>({taskId,sourceKey})):[]};
}
export type GeometryJourneyContext = {sourceId:string|null;sourceLabel:string;sourceKey:string;kind:"object"|"curve"|"surface"|"solid"|"mesh";
  object?:GeometryObject|null;
  meshAvailable:boolean;pairAvailable:boolean;model:GeometryReportModel;savedSourceKeys:readonly string[]};
export type JourneyTaskStatus = {state:"ready"|"needs-source"|"reviewed"|"current"|"stale"|"unavailable";label:string;complete:boolean};
export function geometryJourneyTaskStatus(task:JourneyTreeTask,state:GeometryJourneyState,context:GeometryJourneyContext):JourneyTaskStatus {
  const feature=MODULE_WORKSPACE_FEATURES.geometry.find(feature=>feature.id===task.featureId);
  if(feature?.availability==="registered-only") return {state:"unavailable",label:"Registered; runtime action unavailable",complete:false};
  const needed = task.requirement;
  const missing = needed!=="none" && (!context.sourceId || needed==="curve"&&context.kind!=="curve" || needed==="surface"&&!["surface","solid","mesh"].includes(context.kind)
    || needed==="mesh"&&!context.meshAvailable || needed==="pair"&&!context.pairAvailable);
  if(missing) return {state:"needs-source",label:needed==="mesh"?"Needs a retained Mesh handoff":needed==="pair"?"Needs an exact source and discrete target":`Choose ${needed==="object"?"an object":`a ${needed}`} to continue`,complete:false};
  if(["create","transform","place"].includes(task.completion)){
    const journal=state.mode==="guided"?state.run:state.exploration;
    const action=journal?.actions.find(a=>a.taskId===task.id&&a.sourceId===context.sourceId);
    if(action?.kind==="create"&&context.model.sources.some(source=>source.id===action.sourceId))return{state:"current",label:state.mode==="guided"?"Object added to this study":"Object added",complete:true};
    if(action?.after&&context.object){
      let checkpoint=action.after;const actions=journal?.actions??[];
      for(const later of actions.slice(actions.indexOf(action)+1))if(later.sourceId===action.sourceId&&later.before&&later.after&&JSON.stringify(later.before)===JSON.stringify(checkpoint))checkpoint=later.after;
      if(JSON.stringify(checkpoint)===JSON.stringify(context.object.transform))return{state:"current",label:task.completion==="place"?"Placement applied":"Transform applied",complete:true};
    }
    const target=state.mode==="guided"?"study":"selected";
    return{state:action?"stale":"ready",label:action?"The applied change was replaced; apply this step again":task.completion==="create"?"Add an object to complete this step":task.completion==="place"?`Place the ${target} object to continue`:`Apply a transform to the ${target} object to continue`,complete:false};
  }
  if(task.completion==="evidence") {
    const results=context.model.results.filter(result=>result.sourceId===context.sourceId&&task.resultKinds.includes(result.kind));
    if(results.some(result=>result.status==="current")) return {state:"current",label:"Current evidence",complete:true};
    if(results.length) return {state:"stale",label:`Evidence ${results[0].status}; recompute explicitly`,complete:false};
    return {state:"ready",label:"Ready to compute in the tool",complete:false};
  }
  if(task.completion==="report") {
    const complete=context.savedSourceKeys.includes(context.sourceKey);
    return {state:complete?"current":"ready",label:complete?"Snapshot saved for this revision":"Save a report snapshot to complete",complete};
  }
  const reviews=state.reviews.filter(review=>review.taskId===task.id);
  const complete=reviews.some(review=>review.sourceKey===context.sourceKey);
  return {state:complete?"reviewed":reviews.length?"stale":"ready",label:complete?"Reviewed for this source revision":reviews.length?"Source changed; review again":"Explore, then mark reviewed",complete};
}

export const geometryJourneyRecipes=(state:GeometryJourneyState)=>[...getGeometryJourney().definition.journeys,...state.templates.map(t=>({id:t.id,label:t.name,tasks:t.tasks}))];
export function startGeometryJourney(state:GeometryJourneyState,recipeId:string,context:GeometryJourneyContext,plan?:GeometryJourneyTemplate):GeometryJourneyState {
  const recipe=geometryJourneyRecipes(state).find(r=>r.id===recipeId);if(!recipe)return state;
  const first=getGeometryJourney().nodes.get(recipe.tasks[0]) as JourneyTreeTask;
  const sourceId=first.completion==="create"?null:context.sourceId;
  return{...state,mode:"guided",recipeId,taskId:first.id,reviews:[],run:{id:`study-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,recipeId,sourceId,startedAt:Date.now(),
    entry:{taskId:first.id,sourceId,transform:sourceId&&context.object?clone(context.object.transform):null},actions:[],...(plan?{plan:clone(plan)}:{})}};
}
export function enterGeometryJourneyTask(state:GeometryJourneyState,task:JourneyTreeTask,context:GeometryJourneyContext):GeometryJourneyState {
  return {...state,taskId:task.id,visited:[...new Set([...state.visited,task.id])].slice(-256),
    exploration:state.mode==="explore"?{entry:{taskId:task.id,sourceId:context.sourceId,transform:context.object?clone(context.object.transform):null},actions:state.exploration?.actions??[]}:state.exploration,
    run:state.mode==="guided"&&state.run?{...state.run,entry:{taskId:task.id,sourceId:state.run.sourceId??context.sourceId,
      transform:context.object?clone(context.object.transform):null}}:state.run};
}
export function recordGeometryJourneyCreated(state:GeometryJourneyState,object:GeometryObject):GeometryJourneyState {
  if(state.mode==="guided"&&!state.run||getGeometryJourney().nodes.get(state.taskId)?.kind!=="task"||(getGeometryJourney().nodes.get(state.taskId) as JourneyTreeTask).completion!=="create")return state;
  const action:JourneyAction={taskId:state.taskId,kind:"create",sourceId:object.id,at:Date.now(),object:clone(object)};
  if(state.mode==="explore")return{...state,exploration:{entry:{taskId:state.taskId,sourceId:object.id,transform:clone(object.transform)},actions:[action]}};
  return{...state,reviews:[],run:{...state.run!,sourceId:object.id,actions:[action]}};
}
export function recordGeometryJourneyTransform(state:GeometryJourneyState,object:GeometryObject):GeometryJourneyState {
  const task=getGeometryJourney().nodes.get(state.taskId),run=state.mode==="guided"?state.run:state.exploration;
  if(!run||run.entry.sourceId!==object.id||run.entry.taskId!==state.taskId||task?.kind!=="task"||!["transform","place"].includes(task.completion)||!run.entry.transform)return state;
  const previous=run.actions.find(a=>a.taskId===task.id&&a.sourceId===object.id),before=previous?.before??run.entry.transform;
  if(JSON.stringify(run.entry.transform)===JSON.stringify(object.transform)||JSON.stringify(previous?.after??before)===JSON.stringify(object.transform))return state;
  const actions=run.actions.filter(a=>a.taskId!==task.id||a.sourceId!==object.id);
  if(JSON.stringify(before)!==JSON.stringify(object.transform))actions.push({taskId:task.id,kind:task.completion as "transform"|"place",sourceId:object.id,at:Date.now(),before:clone(before),after:clone(object.transform)});
  return state.mode==="guided"?{...state,run:{...state.run!,actions:actions.slice(-64)}}:{...state,exploration:{...run,actions:actions.slice(-64)}};
}
export function geometryJourneyRecommendations(state:GeometryJourneyState,context:GeometryJourneyContext):{task:JourneyTreeTask;reason:string}[]{
  const choices:[string,string][]=[];
  const affected=new Set(context.model.results.filter(result=>result.sourceId===context.sourceId&&["stale","broken"].includes(result.status)).map(result=>result.id));
  for(const node of context.model.lineageGroups.find(group=>group.sourceId===context.sourceId)?.descendants??[])if(["stale","broken","failed"].includes(node.status))affected.add(node.resultId??node.id);
  const sourceNeedsReview=context.model.sources.some(source=>source.id===context.sourceId&&["stale","broken","failed"].includes(source.status));
  if(affected.size||sourceNeedsReview)choices.push(["triage",affected.size?`${affected.size} affected result${affected.size===1?"":"s"} need review`:"Inspect the selected source's stale or broken dependencies"]);
  if(!context.sourceId)choices.push(["primitive","Create a source object"],["gallery","Browse prepared scenes"]);
  else if(context.kind==="curve")choices.push(["curve-analysis","Inspect this curve's definition"],["atlas","Trace the curve's construction"],["frame","Locate the curve in the scene"]);
  else if(context.kind==="object")choices.push(["atlas","Trace source relationships"],["frame","Locate the selected construction"],["source-topology","Inspect its representation"]);
  else if(context.kind==="mesh")choices.push(["quality","Check qualified Mesh coverage"],["source-topology","Inspect indexed and geometric boundaries"],["curvature","Inspect discrete curvature estimates"]);
  else if(context.kind==="solid")choices.push(["metrics","Measure this solid's display and qualified volume"],["source-topology","Inspect boundary and connectivity"],["curvature","Inspect smooth regions and sharp edges"]);
  else choices.push(["curvature","Inspect local curvature"],["directions","Explore principal directions"],["quality","Check supported and uncertain regions"]);
  if(context.meshAvailable)choices.push(["mesh-quality","Inspect the retained Mesh handoff"]);
  return choices.filter(([id],index)=>id!==state.taskId&&choices.findIndex(([other])=>other===id)===index).slice(0,3).map(([id,reason])=>({task:getGeometryJourney().nodes.get(id) as JourneyTreeTask,reason}));
}
export function journeyTransformDelta(before:GeometryObjectTransform,after:GeometryObjectTransform):GeometryObjectTransform {
  const vector=(group:"position"|"rotation"|"scale")=>Object.fromEntries((["x","y","z"] as const).map(axis=>[axis,group==="scale"?after[group][axis]/before[group][axis]:after[group][axis]-before[group][axis]])) as GeometryObjectTransform["position"];
  return{position:vector("position"),rotation:vector("rotation"),scale:vector("scale")};
}
export function applyJourneyTransform(transform:GeometryObjectTransform,delta:GeometryObjectTransform):GeometryObjectTransform {
  const next=clone(transform);for(const group of ["position","rotation","scale"] as const)for(const axis of ["x","y","z"] as const)next[group][axis]=group==="scale"?transform[group][axis]*delta[group][axis]:transform[group][axis]+delta[group][axis];
  if(!validTransform(next)||Object.values(next.scale).some(n=>Math.abs(n)<1e-8))throw new Error("Transform inputs produce an invalid or collapsed object.");return next;
}
export function captureGeometryJourneyTemplate(state:GeometryJourneyState,context:GeometryJourneyContext,name:string,options:ReportComputeOptions):GeometryJourneyTemplate|null {
  const recipe=geometryJourneyRecipes(state).find(r=>r.id===state.recipeId);
  if(state.mode!=="guided"||!state.run||!recipe||!name.trim()||!recipe.tasks.every(id=>geometryJourneyTaskStatus(getGeometryJourney().nodes.get(id) as JourneyTreeTask,state,context).complete))return null;
  const actions:Record<string,JourneyReplayAction>={};
  for(const action of state.run.actions){
    if(!recipe.tasks.includes(action.taskId))continue;
    if(action.kind==="create"&&action.object)actions[action.taskId]={kind:"create",object:clone(action.object)};
    else if(action.before&&action.after)actions[action.taskId]={kind:"transform",delta:journeyTransformDelta(action.before,action.after)};
  }
  return normalizeJourneyTemplate({id:`template-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name:name.trim(),createdAt:Date.now(),tasks:[...recipe.tasks],actions,options});
}
export function geometryJourneyReplaySection(task:JourneyTreeTask):ReportSection|null {
  const sections:Record<string,ReportSection>={"basic-metrics":"measurements","topology-summary":"topology","surface-analysis":"surfaces","curve-analysis":"curves","intrinsic-geometry":"intrinsic",comparison:"comparison"};
  return sections[task.resultKinds[0]]??null;
}
export function geometryJourneyReplayDescription(task:JourneyTreeTask,action:JourneyReplayAction|undefined,sourceLabel:string):string {
  if(action?.kind==="create")return `Add a new ${action.object.type} named “${action.object.name}”. The study will follow the new object.`;
  if(action?.kind==="transform")return `Apply the displayed relative translation, rotation and scale to ${sourceLabel}. Existing results may become stale.`;
  if(task.completion==="evidence"&&geometryJourneyReplaySection(task))return `Compute ${task.label} for ${sourceLabel} using the displayed analysis inputs.`;
  if(task.completion==="report")return `Save a new report snapshot containing ${sourceLabel}.`;
  return "Open the existing tool and complete this step there. Review steps still require your review.";
}
