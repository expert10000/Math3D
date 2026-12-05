import {useState,type KeyboardEvent} from "react";
import {getGeometryJourney,geometryJourneyPath,geometryJourneyTaskStatus,geometryJourneyEntryTask,
  type GeometryJourneyState,type GeometryJourneyContext} from "../geometry/geometryJourney";
import type {JourneyTreeTask} from "../journeys/journeyTreeDefinition";
import "./geometryJourneyNavbar.css";

type Props={state:GeometryJourneyState;context:GeometryJourneyContext;onChange:(state:GeometryJourneyState)=>void;onNavigate:(task:JourneyTreeTask)=>void;stage:string};
function moveFocus(event:KeyboardEvent<HTMLElement>){
  if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
  const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);if(index<0)return;
  event.preventDefault();buttons[event.key==="Home"?0:event.key==="End"?buttons.length-1:(index+(event.key==="ArrowRight"?1:-1)+buttons.length)%buttons.length]?.focus();
}
export function GeometryJourneyStages({stage,onStage}:{stage:string;onStage:(id:string)=>void}){
  const {definition:GEOMETRY_JOURNEY,nodes:GEOMETRY_JOURNEY_NODES}=getGeometryJourney();
  return <nav className="geometry-journey-stages" aria-label="Geometry Journey stages" data-testid="geometry-workflow-strip" onKeyDown={moveFocus}>
    <strong>Journey</strong>{GEOMETRY_JOURNEY.roots.map((id,index)=> <button key={id} type="button" data-testid={`geometry-workflow-step-${id}`}
      aria-current={stage===id?"step":undefined} onClick={()=>onStage(id)}><small>{index+1}</small>{id==="export"?"Save & share":GEOMETRY_JOURNEY_NODES.get(id)?.label.replace(/^\d\s*/,"")}</button>)}
  </nav>;
}
export function GeometryJourneyNavbar({state,context,onChange,onNavigate,stage}:Props){
  const {definition:GEOMETRY_JOURNEY,nodes:GEOMETRY_JOURNEY_NODES,tasks:GEOMETRY_JOURNEY_TASKS}=getGeometryJourney();
  const [query,setQuery]=useState("");
  const task=GEOMETRY_JOURNEY_NODES.get(state.taskId) as JourneyTreeTask;
  const path=geometryJourneyPath(task.id);
  const root=GEOMETRY_JOURNEY_NODES.get(stage);
  const flows=root&&root.kind!=="task"?root.children.map(id=>GEOMETRY_JOURNEY_NODES.get(id)!).filter(node=>node.kind!=="task"):[];
  const flow=flows.find(node=>node.id===path[1]?.id)??flows[0];
  const recipe=GEOMETRY_JOURNEY.journeys.find(recipe=>recipe.id===state.recipeId)!;
  const taskIndex=recipe.tasks.indexOf(task.id);
  const status=geometryJourneyTaskStatus(task,state,context);
  const tokens=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const tasks=tokens.length?GEOMETRY_JOURNEY_TASKS.filter(item=>tokens.every(token=>`${item.label} ${item.detail} ${geometryJourneyPath(item.id).map(node=>node.label).join(" ")}`.toLocaleLowerCase().includes(token)))
    :state.mode==="guided"?recipe.tasks.map(id=>GEOMETRY_JOURNEY_NODES.get(id) as JourneyTreeTask)
    :flow?flow.children.map(id=>GEOMETRY_JOURNEY_NODES.get(id)!).filter((node):node is JourneyTreeTask=>node.kind==="task"):[];
  const select=(next:JourneyTreeTask)=>{setQuery("");onChange({...state,taskId:next.id,visited:[...new Set([...state.visited,next.id])].slice(-256)});onNavigate(next);};
  return <section className="geometry-journey" aria-label="Geometry Journey" data-testid="geometry-journey">
    <div className="geometry-journey-toolbar">
      <div className="geometry-journey-modes" role="group" aria-label="Journey mode"><span>Mode</span>{(["explore","guided"] as const).map(mode=><button type="button" key={mode} aria-pressed={state.mode===mode} aria-describedby="geometry-journey-mode-help" onClick={()=>{
        setQuery("");
        const next=mode==="guided"&&!recipe.tasks.includes(task.id)?GEOMETRY_JOURNEY_NODES.get(recipe.tasks[0]) as JourneyTreeTask:task;
        onChange({...state,mode,taskId:next.id});if(next.id!==task.id)onNavigate(next);
      }}>{mode==="explore"?"Explore":"Guided"}</button>)}</div>
      <span className="geometry-journey-mode-help" id="geometry-journey-mode-help">{state.mode==="explore"?"Choose a subflow or task to open its tools.":"Follow a study. Next requires review or current evidence."}</span>
      {state.mode==="guided"&&<label className="geometry-journey-recipe">Study<select aria-label="Guided Journey" value={state.recipeId} onChange={event=>{const next=GEOMETRY_JOURNEY.journeys.find(recipe=>recipe.id===event.target.value)!;const first=GEOMETRY_JOURNEY_NODES.get(next.tasks[0]) as JourneyTreeTask;onChange({...state,recipeId:next.id,taskId:first.id});onNavigate(first);}}>{GEOMETRY_JOURNEY.journeys.map(recipe=><option key={recipe.id} value={recipe.id}>{recipe.label}</option>)}</select></label>}
      <label className="geometry-journey-search">Find a task<input aria-label="Find a Geometry task" placeholder="Area, curvature, edges…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <span className="geometry-journey-source" title={context.sourceId??"No selected source"}>{context.sourceLabel}</span>
    </div>
    {state.mode==="explore"&&!tokens.length&&<nav className="geometry-journey-row geometry-journey-flows" aria-label="Geometry subflows" onKeyDown={moveFocus}>{flows.map(item=><button key={item.id} type="button" aria-pressed={flow?.id===item.id} onClick={()=>{const next=geometryJourneyEntryTask(item.id,task.id);if(next)select(next);}}>{item.label}</button>)}</nav>}
    <nav className="geometry-journey-row geometry-journey-tasks" aria-label={tokens.length?"Task search results":"Geometry tasks"} onKeyDown={moveFocus}>
      {tasks.map(item=>{const result=geometryJourneyTaskStatus(item,state,context);return <button key={item.id} type="button" data-testid={`geometry-journey-task-${item.id}`} aria-current={item.id===task.id?"step":undefined} title={`${item.detail} · ${result.label}`} onClick={()=>select(item)}>
        <span aria-hidden="true">{result.complete?"✓":result.state==="stale"?"↻":result.state==="needs-source"?"○":"·"}</span>{item.label}</button>;})}
      {!tasks.length&&<span className="geometry-journey-empty" role="status">No tasks match “{query}”. Try area, Mesh or lineage.</span>}
    </nav>
    <div className="geometry-journey-context">
      <div><nav className="geometry-journey-breadcrumb" aria-label="Current Journey path">{path.map((node,index)=><span key={node.id}>{index>0&&" / "}{node.label}</span>)}</nav>
        <p>{task.detail} <strong data-state={status.state} data-testid="geometry-journey-task-status">{status.label}.</strong></p></div>
      <div className="geometry-journey-actions">
        <button type="button" onClick={()=>onNavigate(task)}>Open task ↗</button>
        {task.completion==="review"&&<button type="button" disabled={status.complete||status.state==="needs-source"||status.state==="unavailable"} onClick={()=>onChange({...state,reviews:[...state.reviews.filter(review=>review.taskId!==task.id),{taskId:task.id,sourceKey:context.sourceKey}].slice(-64)})}>Mark reviewed</button>}
        {state.mode==="guided"&&<><span className="geometry-journey-progress">{recipe.tasks.filter(id=>geometryJourneyTaskStatus(GEOMETRY_JOURNEY_NODES.get(id) as JourneyTreeTask,state,context).complete).length}/{recipe.tasks.length} complete</span>
          <button type="button" disabled={taskIndex<=0} onClick={()=>select(GEOMETRY_JOURNEY_NODES.get(recipe.tasks[taskIndex-1]) as JourneyTreeTask)}>Previous</button>
          <button type="button" disabled={!status.complete||taskIndex<0||taskIndex>=recipe.tasks.length-1} title={!status.complete?status.label:taskIndex>=recipe.tasks.length-1?"Last step in this study":"Open the next task"} onClick={()=>select(GEOMETRY_JOURNEY_NODES.get(recipe.tasks[taskIndex+1]) as JourneyTreeTask)}>Next →</button></>}
      </div>
    </div>
  </section>;
}
