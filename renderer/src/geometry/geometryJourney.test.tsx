import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {getGeometryJourney,DEFAULT_GEOMETRY_JOURNEY,
  normalizeGeometryJourney,geometryJourneyPath,geometryJourneyTaskStatus,geometryJourneyEntryTask,type GeometryJourneyContext} from "./geometryJourney";
import {startGeometryJourney,enterGeometryJourneyTask,recordGeometryJourneyCreated,recordGeometryJourneyTransform,geometryJourneyRecommendations,
  captureGeometryJourneyTemplate,normalizeJourneyTemplate,applyJourneyTransform} from "./geometryJourney";
import {createGeometryObject} from "./proceduralObjects";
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
  const box=createGeometryObject("box","created-box");
  const boxContext=(object=box):GeometryJourneyContext=>({...context,sourceId:object.id,sourceKey:`${object.id}@3`,sourceLabel:object.name,object,kind:"solid",
    model:{...context.model,sources:[{id:object.id,label:object.name,revision:3,status:"current",currentResults:0,affectedResults:0,area:null,volume:null}]}});
  it("records Explore actions separately and preserves a resumable guided study",()=>{
    const guided=startGeometryJourney(DEFAULT_GEOMETRY_JOURNEY,"surface-study",context);
    let explore=enterGeometryJourneyTask({...guided,mode:"explore"},task("primitive"),context);
    explore=recordGeometryJourneyCreated(explore,box);
    expect(geometryJourneyTaskStatus(task("primitive"),explore,boxContext()).complete).toBe(true);
    explore=enterGeometryJourneyTask(explore,task("move"),boxContext());
    expect(recordGeometryJourneyTransform(explore,box)).toBe(explore);
    const changed={...box,transform:{...box.transform,position:{x:4,y:0,z:0}}};
    explore=recordGeometryJourneyTransform(explore,changed);
    expect(geometryJourneyTaskStatus(task("move"),explore,boxContext(changed)).complete).toBe(true);
    expect(explore.run).toEqual(guided.run);
    expect(normalizeGeometryJourney(JSON.parse(JSON.stringify(explore)))).toEqual(explore);
  });
  it("binds a study only after creation and requires a committed transform rather than navigation",()=>{
    let study=startGeometryJourney(DEFAULT_GEOMETRY_JOURNEY,"build-inspect",context);
    expect(study.run?.sourceId).toBeNull();
    expect(geometryJourneyTaskStatus(task("primitive"),study,context).complete).toBe(false);
    study=recordGeometryJourneyCreated(study,box);
    expect(study.run?.sourceId).toBe(box.id);
    expect(geometryJourneyTaskStatus(task("primitive"),study,boxContext()).complete).toBe(true);
    expect(normalizeGeometryJourney({...study,run:{...study.run!,actions:[{...study.run!.actions[0],taskId:"move"}]}}).run?.actions).toEqual([]);
    study=enterGeometryJourneyTask(study,task("move"),boxContext());
    expect(geometryJourneyTaskStatus(task("move"),study,boxContext()).complete).toBe(false);
    expect(recordGeometryJourneyTransform(study,box)).toBe(study);
    const changed={...box,transform:{...box.transform,position:{x:2,y:0,z:0}}};
    study=recordGeometryJourneyTransform(study,changed);
    expect(geometryJourneyTaskStatus(task("move"),study,boxContext(changed)).complete).toBe(true);
    expect(geometryJourneyTaskStatus(task("move"),study,boxContext()).complete).toBe(false);
    const outside={...changed,transform:{...changed.transform,position:{x:9,y:0,z:0}}};
    study=enterGeometryJourneyTask(study,task("move"),boxContext(outside));
    expect(recordGeometryJourneyTransform(study,outside)).toBe(study);
    expect(geometryJourneyTaskStatus(task("move"),study,boxContext(outside)).complete).toBe(false);
    expect(geometryJourneyTaskStatus(task("primitive"),study,{...boxContext(),sourceId:null,model:{...context.model,sources:[]}}).complete).toBe(false);
  });
  it("keeps earlier applied milestones through a continuous chain and captures a replayable successful study",()=>{
    let study=recordGeometryJourneyCreated(startGeometryJourney(DEFAULT_GEOMETRY_JOURNEY,"build-inspect",context),box);
    study=enterGeometryJourneyTask(study,task("place-grid"),boxContext());
    const placed={...box,transform:{...box.transform,position:{x:2,y:0,z:0}}};
    study=recordGeometryJourneyTransform(study,placed);
    study=enterGeometryJourneyTask(study,task("move"),boxContext(placed));
    const moved={...placed,transform:{...placed.transform,rotation:{x:0,y:30,z:0}}};
    study=recordGeometryJourneyTransform(study,moved);
    const current=boxContext(moved);
    current.model={...current.model,results:["basic-metrics","topology-summary"].map(kind=>({id:kind,sourceId:box.id,kind,status:"current"} as GeometryJourneyContext["model"]["results"][number]))};
    current.savedSourceKeys=[current.sourceKey];
    expect(geometryJourneyTaskStatus(task("place-grid"),study,current).complete).toBe(true);
    const template=captureGeometryJourneyTemplate(study,current,"Measured box",DEFAULT_REPORT_OPTIONS)!;
    expect(template).not.toBeNull();expect(template.tasks).toEqual(["primitive","place-grid","move","metrics","source-topology","save-report"]);
    const placement=template.actions["place-grid"],move=template.actions.move;
    expect(placement.kind).toBe("transform");expect(move.kind).toBe("transform");
    if(placement.kind==="transform"&&move.kind==="transform")expect(applyJourneyTransform(applyJourneyTransform(box.transform,placement.delta),move.delta)).toEqual(moved.transform);
    expect(normalizeJourneyTemplate(JSON.parse(JSON.stringify(template)))).toEqual(template);
    const saved=normalizeGeometryJourney({...study,templates:[template]});
    const repeat=startGeometryJourney(saved,template.id,current,template);
    expect(repeat.run?.sourceId).toBeNull();expect(repeat.run?.actions).toEqual([]);
    expect(repeat.run?.plan).toEqual(template);expect(geometryJourneyTaskStatus(task("primitive"),repeat,current).complete).toBe(false);
    const restored=restoreGeometryStudy(serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[],options:DEFAULT_REPORT_OPTIONS,settings:DEFAULT_GEOMETRY_STUDY_SETTINGS,layer:DEFAULT_EVIDENCE_LAYER,field:null,results:createGeometryAnalysisResultStore(),revisions:{},journey:repeat}));
    expect(restored?.journey).toEqual(repeat);
    const forged={...template,actions:{metrics:template.actions.primitive}};
    expect(normalizeJourneyTemplate(forged)).toBeNull();
    expect(normalizeJourneyTemplate({...template,options:{...template.options,surfacePreset:"invented"}})).toBeNull();
    expect(()=>applyJourneyTransform(box.transform,{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:0,y:1,z:1}})).toThrow();
  });
  it("does not save unfinished studies and recommends tasks using source type and stale evidence",()=>{
    expect(captureGeometryJourneyTemplate(startGeometryJourney(DEFAULT_GEOMETRY_JOURNEY,"build-inspect",context),context,"Too early",DEFAULT_REPORT_OPTIONS)).toBeNull();
    expect(geometryJourneyRecommendations(DEFAULT_GEOMETRY_JOURNEY,{...context,kind:"curve"})[0].task.id).toBe("curve-analysis");
    expect(geometryJourneyRecommendations(DEFAULT_GEOMETRY_JOURNEY,boxContext())[0].task.id).toBe("metrics");
    const stale={...context,model:{...context.model,results:[{sourceId:context.sourceId,status:"stale"} as GeometryJourneyContext["model"]["results"][number]]}};
    expect(geometryJourneyRecommendations(DEFAULT_GEOMETRY_JOURNEY,stale)[0].task.id).toBe("triage");
    const frozen={...stale,model:{...stale.model,results:[{...stale.model.results[0],status:"frozen" as const}]}};
    expect(geometryJourneyRecommendations(DEFAULT_GEOMETRY_JOURNEY,frozen).some(item=>item.task.id==="triage")).toBe(false);
    const derived={...context,model:{...context.model,lineageGroups:[{sourceId:context.sourceId!,sourceLabel:"Sphere",sourceRevision:3,descendants:[{id:"mesh:one",lane:"mesh" as const,kind:"mesh",label:"Mesh",status:"stale" as const}]}]}};
    expect(geometryJourneyRecommendations(DEFAULT_GEOMETRY_JOURNEY,derived)[0].task.id).toBe("triage");
    expect(geometryJourneyRecommendations(DEFAULT_GEOMETRY_JOURNEY,{...derived,model:{...derived.model,lineageGroups:[{...derived.model.lineageGroups[0],descendants:[{...derived.model.lineageGroups[0].descendants[0],status:"frozen"}]}]}}).some(item=>item.task.id==="triage")).toBe(false);
  });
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
