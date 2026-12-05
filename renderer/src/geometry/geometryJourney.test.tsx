import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {getGeometryJourney,DEFAULT_GEOMETRY_JOURNEY,
  normalizeGeometryJourney,geometryJourneyPath,geometryJourneyTaskStatus,geometryJourneyEntryTask,type GeometryJourneyContext} from "./geometryJourney";
import {MODULE_WORKSPACE_FEATURES} from "../components/moduleWorkspaceFeatures";
import {GeometryJourneyNavbar,GeometryJourneyStages} from "../components/GeometryJourneyNavbar";
import {loadJourneyTreeDefinition,type JourneyTreeTask} from "../journeys/journeyTreeDefinition";
import {serializeGeometryStudy,restoreGeometryStudy,DEFAULT_GEOMETRY_STUDY_SETTINGS} from "./geometryStudy";
import {DEFAULT_REPORT_OPTIONS} from "./reportComputation";
import {DEFAULT_EVIDENCE_LAYER} from "./evidenceLayers";
import {createGeometryAnalysisResultStore} from "./analysisInfrastructure";
const {definition:GEOMETRY_JOURNEY,nodes:GEOMETRY_JOURNEY_NODES,tasks:GEOMETRY_JOURNEY_TASKS}=getGeometryJourney();
const context:GeometryJourneyContext={sourceId:"sphere",sourceKey:"sphere@3:abc",sourceLabel:"Sphere · r3",kind:"surface",meshAvailable:false,pairAvailable:false,savedSourceKeys:[],
  model:{selectedObjectId:"sphere",selectedObjectName:"Sphere",selectedRevision:3,sceneObjectCount:1,sources:[],features:[],results:[],lineage:[],lineageGroups:[],edge:null}};
const task=(id:string)=>GEOMETRY_JOURNEY_NODES.get(id) as JourneyTreeTask;
const registry={routes:[...new Set(GEOMETRY_JOURNEY_TASKS.map(task=>task.route))],featureIds:MODULE_WORKSPACE_FEATURES.geometry.map(feature=>feature.id)};
describe("native Geometry Journey",()=>{
  it("covers every registered Geometry feature and resolves canonical task paths",()=>{
    expect(new Set(GEOMETRY_JOURNEY_TASKS.map(task=>task.featureId))).toEqual(new Set(registry.featureIds));
    expect(GEOMETRY_JOURNEY.roots).toEqual(["create","place","transform","analyze","export"]);
    expect(geometryJourneyPath("curvature").map(node=>node.kind)).toEqual(["stage","flow","task"]);
    expect(GEOMETRY_JOURNEY.journeys).toHaveLength(4);
    expect(loadJourneyTreeDefinition(GEOMETRY_JOURNEY,registry)).toEqual(GEOMETRY_JOURNEY);
  });
  it("enters a branch through its own task and keeps the selected descendant when reopening it",()=>{
    const topologyFlow=geometryJourneyPath("source-topology")[1].id;
    expect(geometryJourneyEntryTask(topologyFlow,"metrics")?.id).toBe("source-topology");
    expect(geometryJourneyEntryTask(topologyFlow,"resolve")?.id).toBe("resolve");
    expect(geometryJourneyEntryTask("analyze","primitive")?.id).toBe("metrics");
    expect(geometryJourneyEntryTask("create","curvature")?.id).toBe("gallery");
    expect(geometryJourneyEntryTask("curvature")?.id).toBe("curvature");
    expect(geometryJourneyEntryTask("removed")).toBeNull();
  });
  it.each(["route","feature","reference","cycle","recipe","version"])("rejects invalid %s in native navigation data",kind=>{
    const draft=structuredClone(GEOMETRY_JOURNEY);
    if(kind==="route")(draft.nodes.find(node=>node.kind==="task") as {route:string}).route="execute.everything";
    if(kind==="feature")(draft.nodes.find(node=>node.kind==="task") as {featureId:string}).featureId="geometry.missing";
    if(kind==="reference")(draft.nodes[0] as {children:string[]}).children.push("missing");
    if(kind==="cycle")(draft.nodes[0] as {children:string[]}).children.push(draft.roots[0]);
    if(kind==="recipe")(draft.journeys[0].tasks as string[]).push("missing");
    if(kind==="version")(draft as {schemaVersion:number}).schemaVersion=99;
    expect(()=>loadJourneyTreeDefinition(draft,registry)).toThrow();
  });
  it("does not equate visiting a task with completion and invalidates source-bound reviews",()=>{
    const visited={...DEFAULT_GEOMETRY_JOURNEY,visited:["basis"]};
    expect(geometryJourneyTaskStatus(task("basis"),visited,context).complete).toBe(false);
    const reviewed={...visited,reviews:[{taskId:"basis",sourceKey:context.sourceKey}]};
    expect(geometryJourneyTaskStatus(task("basis"),reviewed,context).state).toBe("reviewed");
    expect(geometryJourneyTaskStatus(task("basis"),reviewed,{...context,sourceKey:"sphere@4:xyz"}).state).toBe("stale");
  });
  it("only accepts current evidence belonging to the selected source",()=>{
    const result={id:"one",sourceId:"other",kind:"surface-analysis",status:"current"} as GeometryJourneyContext["model"]["results"][number];
    const check=(sourceId:string,status:typeof result.status)=>geometryJourneyTaskStatus(task("curvature"),DEFAULT_GEOMETRY_JOURNEY,{...context,model:{...context.model,results:[{...result,sourceId,status}]}});
    expect(check("other","current").complete).toBe(false);
    expect(check("sphere","current").complete).toBe(true);
    for(const state of ["stale","frozen","broken","running","unavailable"] as const)expect(check("sphere",state).complete).toBe(false);
    expect(geometryJourneyTaskStatus(task("curve-analysis"),DEFAULT_GEOMETRY_JOURNEY,context).state).toBe("needs-source");
    expect(geometryJourneyTaskStatus(task("mesh-quality"),DEFAULT_GEOMETRY_JOURNEY,context).label).toContain("retained Mesh");
  });
  it("normalizes unknown saved IDs and round-trips the Project cursor without executing it",()=>{
    expect(normalizeGeometryJourney({taskId:"removed",recipeId:"missing",visited:["unknown",null],reviews:[null,{taskId:"basis",sourceKey:1}]})).toEqual(DEFAULT_GEOMETRY_JOURNEY);
    const journey={...DEFAULT_GEOMETRY_JOURNEY,mode:"guided" as const,taskId:"quality",reviews:[{taskId:"basis",sourceKey:context.sourceKey}]};
    const saved=serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[],options:DEFAULT_REPORT_OPTIONS,settings:DEFAULT_GEOMETRY_STUDY_SETTINGS,layer:DEFAULT_EVIDENCE_LAYER,
      field:null,results:createGeometryAnalysisResultStore(),revisions:{sphere:3},journey});
    expect(restoreGeometryStudy(saved)?.journey).toEqual(journey);
    delete saved.journey;expect(restoreGeometryStudy(saved)?.journey).toEqual(DEFAULT_GEOMETRY_JOURNEY);
  });
  it("renders horizontal stages, accessible task controls, breadcrumbs and source context",()=>{
    const html=renderToStaticMarkup(<><GeometryJourneyStages stage="analyze" onStage={()=>{}}/><GeometryJourneyNavbar state={{...DEFAULT_GEOMETRY_JOURNEY,taskId:"curvature"}} context={context} onChange={()=>{}} onNavigate={()=>{}} stage="analyze"/></>);
    expect(html).toContain('aria-label="Geometry Journey stages"');
    expect(html).toContain('aria-label="Geometry subflows"');
    expect(html).toContain('aria-label="Current Journey path"');
    expect(html).toContain("Sphere · r3");expect(html).toContain("Ready to compute");
  });
});
