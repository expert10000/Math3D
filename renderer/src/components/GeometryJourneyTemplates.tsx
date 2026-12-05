import {useEffect,useRef,useState} from "react";
import {captureGeometryJourneyTemplate,geometryJourneyRecipes,geometryJourneyTaskStatus,getGeometryJourney,normalizeJourneyTemplate,
  geometryJourneyReplayDescription,geometryJourneyReplaySection,type GeometryJourneyState,type GeometryJourneyContext,type GeometryJourneyTemplate} from "../geometry/geometryJourney";
import {GEOMETRY_OBJECT_REGISTRY} from "../geometry/proceduralObjects";
import {GEOMETRY_EXACT_SURFACE_PRESETS} from "../geometry/exactSurfaceAnalysis";
import {GEOMETRY_EXACT_CURVE_PRESETS} from "../geometry/exactCurveAnalysis";
import type {ReportComputeOptions} from "../geometry/reportComputation";
import type {JourneyTreeTask} from "../journeys/journeyTreeDefinition";

type Props={state:GeometryJourneyState;context:GeometryJourneyContext;options:ReportComputeOptions;initialTemplate?:GeometryJourneyTemplate;onChange:(state:GeometryJourneyState)=>void;
  onClose:()=>void;onStart:(template:GeometryJourneyTemplate,targetId:string|null)=>void;onNavigate:(task:JourneyTreeTask)=>void;
  onExecute:(taskId:string,expectedSourceKey:string,expectedOptions:string)=>Promise<string>};
export function GeometryJourneyTemplates({state,context,options,initialTemplate,onChange,onClose,onStart,onNavigate,onExecute}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [name,setName]=useState("My Geometry study"),[draft,setDraft]=useState<GeometryJourneyTemplate|null>(()=>initialTemplate?JSON.parse(JSON.stringify(initialTemplate)):null);
  const [target,setTarget]=useState(context.sourceId??""),[notice,setNotice]=useState("");
  const [preview,setPreview]=useState<{taskId:string;sourceKey:string;optionsKey:string}|null>(null),[busy,setBusy]=useState(false);
  useEffect(()=>{const prior=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>{dialog.current?.close();if(prior?.isConnected)prior.focus();};},[]);
  const task=getGeometryJourney().nodes.get(state.taskId) as JourneyTreeTask;
  const recipe=geometryJourneyRecipes(state).find(recipe=>recipe.id===state.recipeId);
  const canSave=state.mode==="guided"&&!!state.run&&!!recipe&&recipe.tasks.every(id=>geometryJourneyTaskStatus(getGeometryJourney().nodes.get(id) as JourneyTreeTask,state,context).complete);
  const action=state.run?.plan?.actions[task.id];
  const completed=geometryJourneyTaskStatus(task,state,context).complete;
  const requiresReferences=action?.kind==="create"&&!!String(action.object.params.sourceObjectIds??"").trim();
  const canExecute=!requiresReferences&&(!!action||task.completion==="report"||task.completion==="evidence"&&!!geometryJourneyReplaySection(task));
  const editAction=(id:string,update:(value:GeometryJourneyTemplate["actions"][string])=>GeometryJourneyTemplate["actions"][string])=>setDraft(current=>current?{...current,actions:{...current.actions,[id]:update(current.actions[id])}}:null);
  return <dialog ref={dialog} className="geometry-journey-template-dialog" aria-labelledby="geometry-journey-templates-title" data-testid="geometry-journey-templates" onCancel={event=>{event.preventDefault();onClose();}}>
    <header><div><h2 id="geometry-journey-templates-title">Journey templates</h2><p>Saved with the Project. Preview inputs and repeat each action explicitly.</p></div><button type="button" onClick={onClose} aria-label="Close Journey templates">Close</button></header>
    {notice&&<p role="status">{notice}</p>}
    {state.mode==="guided"&&state.run?.plan&&<section aria-label="Repeat the current step"><h3>Repeat step · {task.label}</h3>
      <p>{geometryJourneyReplayDescription(task,action,context.sourceLabel)}</p>
      {action&&<pre>{JSON.stringify(action.kind==="create"?{type:action.object.type,name:action.object.name,parameters:action.object.params}:action.delta,null,2)}</pre>}
      {requiresReferences&&<p>References must be chosen in the construction tool before committing this object.</p>}
      <button type="button" onClick={()=>{onNavigate(task);onClose();}}>Open native tool</button>{completed&&<p>This step is complete. Close this preview and continue with Next, or restart the sequence.</p>}{canExecute&&!completed&&<>
        <button type="button" data-testid="geometry-journey-preview-step" onClick={()=>{setPreview({taskId:task.id,sourceKey:context.sourceKey,optionsKey:JSON.stringify(options)});setNotice("");}}>Preview this step</button>
        {preview?.taskId===task.id&&<div className="geometry-journey-step-preview" data-testid="geometry-journey-step-preview"><strong>Target: {action?.kind==="create"?"a new object":context.sourceLabel}</strong>
          <p>{geometryJourneyReplayDescription(task,action,context.sourceLabel)}</p>
          <small>Analysis inputs: {options.basis} · u {options.u}, v {options.v} · {options.surfacePreset} / {options.curvePreset}. A transform can make existing results stale. Frozen products are not regenerated.</small>
          {(preview.sourceKey!==context.sourceKey||preview.optionsKey!==JSON.stringify(options))&&<p role="alert">Source changed. Preview this step again.</p>}
          <button type="button" data-testid="geometry-journey-apply-step" disabled={busy||(preview.sourceKey!==context.sourceKey||preview.optionsKey!==JSON.stringify(options))} onClick={async()=>{setBusy(true);try{const message=await onExecute(task.id,preview.sourceKey,preview.optionsKey);setNotice(message);setPreview(null);onClose();}catch(error){setNotice(error instanceof Error?error.message:String(error));}finally{setBusy(false);}}}>{busy?"Working…":"Apply this step"}</button>
        </div>}
      </>}
    </section>}
    <section><h3>Save a successful sequence</h3><label>Template name<input aria-label="Journey template name" maxLength={80} value={name} onChange={event=>setName(event.target.value)}/></label>
      <button type="button" data-testid="geometry-journey-save-template" disabled={!canSave||!name.trim()||state.templates.length>=12} onClick={()=>{
        const template=captureGeometryJourneyTemplate(state,context,name,options);
        if(!template){setNotice("The sequence has unfinished steps or unsupported inputs. Complete it before saving.");return;}
        onChange({...state,templates:[...state.templates,template]});setNotice(`Saved “${template.name}” in this Project's study.`);
      }}>Save completed study as template</button>
      {!canSave&&<p>Complete every step in the current study first. Opening a tool does not complete an action.</p>}
      {state.templates.length>=12&&<p>Project limit: 12 templates. Remove an unused template to save another.</p>}
    </section>
    <section><h3>Saved templates · {state.templates.length}</h3>{!state.templates.length&&<p>No templates saved in this Project yet.</p>}
      {state.templates.map(template=><article key={template.id}><div><strong>{template.name}</strong><small>{template.tasks.length} steps · {new Date(template.createdAt).toLocaleDateString()}</small></div>
        <button type="button" onClick={()=>{setDraft(JSON.parse(JSON.stringify(template)));setTarget(context.sourceId??"");setNotice("");}}>Edit inputs &amp; preview</button>
        <button type="button" aria-label={`Remove template ${template.name}`} disabled={state.recipeId===template.id} title={state.recipeId===template.id?"Choose another study before removing this active template":undefined} onClick={()=>{onChange({...state,templates:state.templates.filter(t=>t.id!==template.id)});if(draft?.id===template.id)setDraft(null);}}>Remove</button>
      </article>)}
    </section>
    {draft&&<section data-testid="geometry-journey-template-preview"><h3>Preview sequence · {draft.name}</h3>
      <p>Starting opens the first task. Each repeated creation, edit, analysis or report save requires its own preview and Apply action.</p>
      {!Object.values(draft.actions).some(action=>action.kind==="create")?<label>Target object<select aria-label="Template target object" value={target} onChange={event=>setTarget(event.target.value)}><option value="">Choose an object</option>{context.model.sources.map(source=><option key={source.id} value={source.id}>{source.label} · r{source.revision}</option>)}</select></label>
        :<p>The first creation step will create and bind a new source. Your current object will be kept.</p>}
      <div className="geometry-journey-template-inputs"><label>Analysis basis<select aria-label="Template analysis basis" value={draft.options.basis} onChange={event=>setDraft({...draft,options:{...draft.options,basis:event.target.value as ReportComputeOptions["basis"]}})}>
        <option value="object">Object definition or qualified Mesh fallback</option><option value="mesh">Display Mesh</option><option value="preset">Explicit preset</option></select></label>
        {(["u","v"] as const).map(key=><label key={key}>Normalized {key}<input aria-label={`Template ${key}`} type="number" min={0} max={1} step={.01} value={draft.options[key]} onChange={event=>setDraft({...draft,options:{...draft.options,[key]:Number(event.target.value)}})}/></label>)}
        {draft.options.basis==="preset"&&(["surfacePreset","curvePreset"] as const).map(key=><label key={key}>{key}<select aria-label={`Template ${key}`} value={draft.options[key]} onChange={event=>setDraft({...draft,options:{...draft.options,[key]:event.target.value}})}>{(key==="surfacePreset"?GEOMETRY_EXACT_SURFACE_PRESETS:GEOMETRY_EXACT_CURVE_PRESETS).map(preset=><option key={preset.id} value={preset.id}>{preset.label}</option>)}</select></label>)}
      </div>
      <ol>{draft.tasks.map(id=>{const step=getGeometryJourney().nodes.get(id) as JourneyTreeTask,operation=draft.actions[id];return <li key={id}><strong>{step.label}</strong><p>{geometryJourneyReplayDescription(step,operation,context.model.sources.find(source=>source.id===target)?.label??"the chosen object")}</p>
        {operation?.kind==="create"&&<div className="geometry-journey-template-inputs"><label>New object name<input aria-label={`Template object name ${id}`} value={operation.object.name} maxLength={80} onChange={event=>editAction(id,current=>current.kind==="create"?{...current,object:{...current.object,name:event.target.value}}:current)}/></label>
          {Object.entries(operation.object.params).filter(([,v])=>typeof v==="number").slice(0,12).map(([key,v])=>{const def=GEOMETRY_OBJECT_REGISTRY[operation.object.type]?.params.find(p=>p.id===key);return <label key={key}>{key}<input aria-label={`Template ${id} ${key}`} type="number" min={def?.min} max={def?.max} step={def?.step??"any"} value={Number(v)} onChange={event=>editAction(id,current=>current.kind==="create"?{...current,object:{...current.object,params:{...current.object.params,[key]:Number(event.target.value)}}}:current)}/></label>;})}
        </div>}
        {operation?.kind==="transform"&&<details><summary>Edit relative transform</summary><div className="geometry-journey-template-inputs">{(["position","rotation","scale"] as const).flatMap(group=>(["x","y","z"] as const).map(axis=><label key={`${group}-${axis}`}>{group} {axis}<input aria-label={`Template ${id} ${group} ${axis}`} type="number" step="any" value={operation.delta[group][axis]} onChange={event=>editAction(id,current=>current.kind==="transform"?{...current,delta:{...current.delta,[group]:{...current.delta[group],[axis]:Number(event.target.value)}}}:current)}/></label>))}</div></details>}
      </li>;})}</ol>
      <button type="button" data-testid="geometry-journey-start-template" disabled={!normalizeJourneyTemplate(draft)||!Object.values(draft.actions).some(a=>a.kind==="create")&&!context.model.sources.some(source=>source.id===target)} onClick={()=>{const checked=normalizeJourneyTemplate(draft);if(checked){onStart(checked,target||null);onClose();}}}>Start reviewed sequence</button>
    </section>}
  </dialog>;
}
