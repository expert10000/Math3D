import rawDefinition from "../journeys/definitions/geometry-navigation.v2.json";
import {loadJourneyTreeDefinition, journeyTreePath, type JourneyTreeNode, type JourneyTreeTask} from "../journeys/journeyTreeDefinition";
import {MODULE_WORKSPACE_FEATURES} from "../components/moduleWorkspaceFeatures";
import type {GeometryReportModel} from "./geometryReport";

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
        featureId:feature.id,requirement:"none",completion:"review",resultKinds:[]});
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
export type GeometryJourneyState = {schema:"geometry-journey/v1";mode:"explore"|"guided";taskId:string;recipeId:string;
  visited:string[];reviews:{taskId:string;sourceKey:string}[]};
export const DEFAULT_GEOMETRY_JOURNEY:GeometryJourneyState={schema:"geometry-journey/v1",mode:"explore",taskId:"gallery",recipeId:"surface-study",visited:[],reviews:[]};
export function normalizeGeometryJourney(value:unknown):GeometryJourneyState {
  const saved = value && typeof value === "object" ? value as Partial<GeometryJourneyState> : {};
  const taskExists=(id:unknown):id is string=>typeof id==="string"&&getGeometryJourney().nodes.get(id)?.kind==="task";
  return {...DEFAULT_GEOMETRY_JOURNEY,mode:saved.mode==="guided"?"guided":"explore",
    taskId:taskExists(saved.taskId)?saved.taskId:DEFAULT_GEOMETRY_JOURNEY.taskId,
    recipeId:getGeometryJourney().definition.journeys.some(recipe=>recipe.id===saved.recipeId)?saved.recipeId!:DEFAULT_GEOMETRY_JOURNEY.recipeId,
    visited:Array.isArray(saved.visited)?[...new Set(saved.visited.filter(taskExists))].slice(-256):[],
    reviews:Array.isArray(saved.reviews)?saved.reviews.filter(review=>review&&taskExists(review.taskId)&&typeof review.sourceKey==="string"&&review.sourceKey.length<4096).slice(-64).map(({taskId,sourceKey})=>({taskId,sourceKey})):[]};
}
export type GeometryJourneyContext = {sourceId:string|null;sourceLabel:string;sourceKey:string;kind:"object"|"curve"|"surface";
  meshAvailable:boolean;pairAvailable:boolean;model:GeometryReportModel;savedSourceKeys:readonly string[]};
export type JourneyTaskStatus = {state:"ready"|"needs-source"|"reviewed"|"current"|"stale"|"unavailable";label:string;complete:boolean};
export function geometryJourneyTaskStatus(task:JourneyTreeTask,state:GeometryJourneyState,context:GeometryJourneyContext):JourneyTaskStatus {
  const feature=MODULE_WORKSPACE_FEATURES.geometry.find(feature=>feature.id===task.featureId);
  if(feature?.availability==="registered-only") return {state:"unavailable",label:"Registered; runtime action unavailable",complete:false};
  const needed = task.requirement;
  const missing = needed!=="none" && (!context.sourceId || needed==="curve"&&context.kind!=="curve" || needed==="surface"&&context.kind!=="surface"
    || needed==="mesh"&&!context.meshAvailable || needed==="pair"&&!context.pairAvailable);
  if(missing) return {state:"needs-source",label:needed==="mesh"?"Needs a retained Mesh handoff":needed==="pair"?"Needs an exact source and discrete target":`Choose ${needed==="object"?"an object":`a ${needed}`} to continue`,complete:false};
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
