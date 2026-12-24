import {useState,useEffect,useRef,type KeyboardEvent} from "react";
import {getGeometryJourney,geometryJourneyPath,geometryJourneyTaskStatus,geometryJourneyEntryTask,
  enterGeometryJourneyTask,startGeometryJourney,geometryJourneyRecipes,geometryJourneyRecommendations,type GeometryJourneyTemplate,
  type GeometryJourneyState,type GeometryJourneyContext} from "../geometry/geometryJourney";
import type {JourneyTreeTask} from "../journeys/journeyTreeDefinition";
import type {GeometryInteractionState} from "../geometry/interactionState";
import "./geometryJourneyNavbar.css";
import {GeometryJourneyTemplates} from "./GeometryJourneyTemplates";
import {DEFAULT_REPORT_OPTIONS,type ReportComputeOptions} from "../geometry/reportComputation";

type Props={viewerTasks?:{label:string;run:()=>void}[];state:GeometryJourneyState;context:GeometryJourneyContext;onChange:(state:GeometryJourneyState)=>void;onNavigate:(task:JourneyTreeTask)=>void;stage:string;interaction?:GeometryInteractionState;browseRequest?:number;templatesRequest?:number;options?:ReportComputeOptions;onStartTemplate?:(template:GeometryJourneyTemplate,targetId:string|null)=>void;onExecuteTemplateStep?:(taskId:string,expectedSourceKey:string,expectedOptions:string)=>Promise<string>};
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
export function GeometryJourneyNavbar({viewerTasks=[],state,context,onChange,onNavigate,stage,interaction,browseRequest=0,templatesRequest=0,options=DEFAULT_REPORT_OPTIONS,onStartTemplate,onExecuteTemplateStep}:Props){
  const {nodes,tasks:allTasks}=getGeometryJourney();
  const [query,setQuery]=useState("");
  const [expanded,setExpanded]=useState(false),[templatesOpen,setTemplatesOpen]=useState(false);
  const browseButton=useRef<HTMLButtonElement>(null);
  const [templateSelection,setTemplateSelection]=useState<GeometryJourneyTemplate>();
  useEffect(()=>{if(browseRequest)setExpanded(true);},[browseRequest]);
  useEffect(()=>{if(templatesRequest)setTemplatesOpen(true);},[templatesRequest]);
  const task=nodes.get(state.taskId) as JourneyTreeTask,path=geometryJourneyPath(task.id);
  if(interaction?.placement && task.route!=="geometry.place"){
    return <section className="geometry-journey" aria-label="Geometry Journey" data-testid="geometry-journey" data-compact="true">
      <div className="geometry-journey-compact">
        <div className="geometry-journey-current">
          <nav className="geometry-journey-breadcrumb" aria-label="Current Journey path">Place / Place an object</nav>
          <span data-testid="geometry-journey-task-status" data-phase={interaction.phase}>{interaction.instruction}</span>
        </div>
      </div>
    </section>;
  }
  const root=nodes.get(stage),flows=root&&root.kind!=="task"?root.children.map(id=>nodes.get(id)!).filter(node=>node.kind!=="task"):[];
  const flow=flows.find(node=>node.id===path[1]?.id)??flows[0];
  const recipes=geometryJourneyRecipes(state),recipe=recipes.find(recipe=>recipe.id===state.recipeId)!;
  const taskIndex=recipe.tasks.indexOf(task.id),status=geometryJourneyTaskStatus(task,state,context);
  const activeInstruction=interaction?.placement || interaction?.phase==="computing" || (interaction?.phase==="completed" && task.completion==="evidence" && status.complete)
    ? interaction.instruction : null;
  const tokens=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const studies=tokens.length?viewerTasks.filter(item=>tokens.every(t=>("study "+item.label).toLocaleLowerCase().includes(t))):[];
  const tasks=tokens.length?allTasks.filter(item=>tokens.every(token=>`${item.label} ${item.detail} ${geometryJourneyPath(item.id).map(node=>node.label).join(" ")}`.toLocaleLowerCase().includes(token)))
    :state.mode==="guided"?recipe.tasks.map(id=>nodes.get(id) as JourneyTreeTask)
    :flow?flow.children.map(id=>nodes.get(id)!).filter((node):node is JourneyTreeTask=>node.kind==="task"):[];
  const select=(next:JourneyTreeTask,fold=false)=>{setQuery("");if(fold){setExpanded(false);browseButton.current?.focus();}onChange(enterGeometryJourneyTask(state,next,context));onNavigate(next);};
  const begin=(id:string)=>{
    const saved=state.templates.find(template=>template.id===id);
    if(saved){setTemplateSelection(state.run?.plan?.id===id?state.run.plan:saved);setTemplatesOpen(true);return;}
    const next=startGeometryJourney(state,id,context);onChange(next);onNavigate(nodes.get(next.taskId) as JourneyTreeTask);
  };
  const recommend=(next:JourneyTreeTask)=>{
    setQuery("");setExpanded(false);
    onChange(enterGeometryJourneyTask(state.mode==="guided"&&!recipe.tasks.includes(next.id)?{...state,mode:"explore"}:state,next,context));onNavigate(next);
  };
  const suggestions=geometryJourneyRecommendations(state,context);
  return <section className="geometry-journey" aria-label="Geometry Journey" data-testid="geometry-journey" data-compact={!expanded}>
    <div className="geometry-journey-compact">
      <button ref={browseButton} type="button" className="geometry-journey-browse" data-testid="geometry-journey-browse" aria-expanded={expanded} aria-controls="geometry-journey-browser" onClick={()=>setExpanded(value=>!value)}>{expanded?"▴ Hide tasks":"▾ Browse tasks"}</button>
      <div className="geometry-journey-current"><nav className="geometry-journey-breadcrumb" aria-label="Current Journey path">{path.map((node,index)=><span key={node.id}>{index>0&&" / "}{node.label}</span>)}</nav>
        <span data-state={status.state} data-phase={activeInstruction ? interaction?.phase : undefined} data-testid="geometry-journey-task-status">{activeInstruction ?? `${status.label}.`}</span></div>
      <span className="geometry-journey-source" title={context.sourceId??"Choose a source"}>{state.mode==="guided"&&state.run?.sourceId?"Study target: ":""}{context.sourceLabel}</span>
      <div className="geometry-journey-actions">
        <button type="button" onClick={()=>onNavigate(task)}>Open task ↗</button>
        {task.completion==="review"&&<button type="button" disabled={status.complete||status.state==="needs-source"||status.state==="unavailable"} onClick={()=>onChange({...state,reviews:[...state.reviews.filter(review=>review.taskId!==task.id||review.sourceKey!==context.sourceKey),{taskId:task.id,sourceKey:context.sourceKey}].slice(-64)})}>Mark reviewed</button>}
        {state.mode==="guided"&&<><span className="geometry-journey-progress">{recipe.tasks.filter(id=>geometryJourneyTaskStatus(nodes.get(id) as JourneyTreeTask,state,context).complete).length}/{recipe.tasks.length} complete</span>
          <button type="button" disabled={taskIndex<=0} onClick={()=>select(nodes.get(recipe.tasks[taskIndex-1]) as JourneyTreeTask,true)}>Previous</button>
          <button type="button" disabled={!!interaction?.placement||!status.complete||taskIndex<0||taskIndex>=recipe.tasks.length-1} title={activeInstruction??(!status.complete?status.label:"Open the next task")} onClick={()=>select(nodes.get(recipe.tasks[taskIndex+1]) as JourneyTreeTask,true)}>Next →</button></>}
        {onStartTemplate&&<button type="button" data-testid="geometry-journey-open-templates" onClick={()=>setTemplatesOpen(true)}>{state.mode==="guided"&&state.run?.plan?"Preview repeat step":`Templates (${state.templates.length})`}</button>}
      </div>
    </div>
    {!expanded&&<nav className="geometry-journey-suggestions" aria-label="Recommended Geometry tasks"><span>Suggested next</span>{suggestions.map(({task:next,reason})=><button type="button" key={next.id} title={reason} onClick={()=>recommend(next)}>{next.label}<small>{reason}</small></button>)}</nav>}
    <div id="geometry-journey-browser" hidden={!expanded}>
      <div className="geometry-journey-toolbar">
        <div className="geometry-journey-modes" role="group" aria-label="Journey mode"><span>Mode</span>{(["explore","guided"] as const).map(mode=><button type="button" key={mode} aria-pressed={state.mode===mode} aria-describedby="geometry-journey-mode-help" onClick={()=>{
          setQuery("");
          if(mode==="guided"&&(!state.run||state.run.recipeId!==state.recipeId)){begin(state.recipeId);return;}
          const next=mode==="guided"&&!recipe.tasks.includes(task.id)?nodes.get(recipe.tasks[0]) as JourneyTreeTask:task;
          onChange(enterGeometryJourneyTask({...state,mode},next,context));if(next.id!==task.id)onNavigate(next);
        }}>{mode==="explore"?"Explore":"Guided"}</button>)}</div>
        <span className="geometry-journey-mode-help" id="geometry-journey-mode-help">{state.mode==="explore"?"Choose a subflow or task to open its tools.":"Actions complete only after committing a change or current evidence."}</span>
        {state.mode==="guided"&&<><label className="geometry-journey-recipe">Study<select aria-label="Guided Journey" value={state.recipeId} onChange={event=>begin(event.target.value)}>{recipes.map(recipe=><option key={recipe.id} value={recipe.id}>{recipe.label}</option>)}</select></label><button type="button" onClick={()=>begin(state.recipeId)}>Restart study</button></>}
        <label className="geometry-journey-search">Find a task<input aria-label="Find a Geometry task" placeholder="Area, curvature, edges…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      </div>
      {state.mode==="explore"&&!tokens.length&&<nav className="geometry-journey-row geometry-journey-flows" aria-label="Geometry subflows" onKeyDown={moveFocus}>{flows.map(item=><button key={item.id} type="button" aria-pressed={flow?.id===item.id} onClick={()=>{const next=geometryJourneyEntryTask(item.id,task.id);if(next)select(next);}}>{item.label}</button>)}</nav>}
      <nav className="geometry-journey-row geometry-journey-tasks" aria-label={tokens.length?"Task search results":"Geometry tasks"} onKeyDown={moveFocus}>
        {tasks.map(item=>{const result=geometryJourneyTaskStatus(item,state,context);return <button key={item.id} type="button" data-testid={`geometry-journey-task-${item.id}`} aria-current={item.id===task.id?"step":undefined} title={`${item.detail} · ${result.label}`} onClick={()=>select(item,true)}><span aria-hidden="true">{result.complete?"✓":result.state==="stale"?"↻":result.state==="needs-source"?"○":"·"}</span>{item.label}</button>;})}
        {studies.map(item=><button type="button" key={item.label} onClick={()=>{setExpanded(false);setQuery("");item.run()}}>{item.label} ↗</button>)}
        {!tasks.length&&!studies.length&&<span className="geometry-journey-empty" role="status">No tasks match “{query}”. Try area, Mesh or lineage.</span>}
      </nav>
      <p className="geometry-journey-detail">{task.detail}</p>
      <nav className="geometry-journey-suggestions" aria-label="Recommended Geometry tasks"><span>For this source</span>{suggestions.map(({task:next,reason})=><button type="button" key={next.id} title={reason} onClick={()=>recommend(next)}>{next.label}<small>{reason}</small></button>)}</nav>
    </div>
    {templatesOpen&&onStartTemplate&&onExecuteTemplateStep&&<GeometryJourneyTemplates state={state} context={context} options={options} initialTemplate={templateSelection} onChange={onChange} onClose={()=>{setTemplatesOpen(false);setTemplateSelection(undefined);}} onStart={onStartTemplate} onNavigate={onNavigate} onExecute={onExecuteTemplateStep}/>}
  </section>;
}
