import {MigrationPreview} from "./MigrationPreview";
import {openPinnedJourney,pinJourney} from "../kernel/journeyPins";
import {evidenceReport} from "../kernel/mathReport";
import {journeyProject,readJourneyProject} from "../kernel/mathJourneyProject";
import {stageLabDraft,type Destination} from "../kernel/labDraft";
import {TorusEvidence} from "./TorusEvidence";
import type {TorusStudy} from "../kernel/mathTorus";
import {retain} from "../kernel/mathArchive";
import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {structuralHash,type AtlasSurfaceReference} from "@math3d/core";
import {WORKBOOK_STAGE_ORDER,type Workbook} from "@math3d/workbook";
import {commands,examples,parseJourney,runJourney,validateJourney,type Journey,type Receipt,type Manifest,type Step} from "../kernel/mathJourney";
import {providers} from "../kernel/mathRuntime";
import {runtimeSnapshot,subscribeRuntime} from "../kernel/mathPreferences";

const key="math3d.journey.v1";
const json=(value:unknown)=>JSON.stringify(value,null,2);
function Download({name,data}:{name:string;data:unknown}){
  return <a download={name} href={"data:application/json,"+encodeURIComponent(json(data))}>{name}</a>;
}
function workbook(receipt:Receipt):Workbook{
  const id=()=>crypto.randomUUID();
  const book:Workbook={id:id(),title:"Scientific journey",updatedAt:Date.now(),
    stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:[]}))};
  book.stages[0].blocks.push({id:id(),type:"text",title:"Journey definition",text:json(receipt.journey)});
  for(const record of receipt.records.filter(r=>receipt.journey.outputs.includes(r.id))){
    book.stages[1].blocks.push({id:id(),type:"text",title:record.id,text:record.formula??summary(record.value)});
  }
  book.stages[3].blocks.push({id:id(),type:"text",title:"Reproducibility manifest",text:json(receipt.manifest)});
  return book;
}
function summary(value:unknown){
  if(value&&typeof value==="object"&&"studyHash" in value){
    const t=value as TorusStudy;
    return json({reference:t.reference,studyHash:t.studyHash,area:t.integral.area,refinement:t.refinement});
  }
  return json(value);
}
export function JourneyBuilder({onWorkbook,atlas,targets}:{targets?:Partial<Record<Destination,()=>void>>;atlas?:AtlasSurfaceReference;onWorkbook?:(book:Workbook)=>void}){
  const {inventory,policy}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [text,setText]=useState<string>(examples.algebra);
  const [receipt,setReceipt]=useState<Receipt>();
  const report=useMemo(()=>receipt?evidenceReport(receipt):null,[receipt]);
  const [pin,setPin]=useState<Manifest>();
  const [project,setProject]=useState<ReturnType<typeof openPinnedJourney>>();
  async function importPin(file?:File){
    if(!file||controller.current)return;
    setBusy(true);
    try{
      if(file.size>4000000)throw Error("Project too large");
      const data=openPinnedJourney(await file.text());
      edit(json(data.journey));setProject(data);setPin(data.manifest);
      setMessage("Pins opened. Replay checks the saved version and outputs. Run creates a fresh child.");
    }catch(error){setMessage(String(error));}
    finally{setBusy(false);}
  }
  const [restored,setRestored]=useState<ReturnType<typeof readJourneyProject>>();
  function exportProject(index:number,field:"K"|"H"|"k1"|"k2"){
    if(!receipt)return;
    try{
      const data=journeyProject(receipt,index,field);
      const url=URL.createObjectURL(new Blob([data],{type:"application/json"}));
      const link=document.createElement("a");link.href=url;link.download="torus.resources.math3d.project.json";link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setMessage(String(e));}
  }
  async function importProject(file?:File){
    if(!file)return;
    try{
      if(file.size>4000000)throw Error("Project too large");
      const data=readJourneyProject(await file.text());
      edit(json(data.journey));setRestored(data);setPin(data.manifest);setMessage("Surface and Mesh verified. Replay to regenerate results.");
    }catch(e){setMessage(String(e));}
  }
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [op,setOp]=useState<Step["op"]>("differentiate");
  const [id,setId]=useState("next");
  const [input,setInput]=useState("");
  const [revision,setRevision]=useState(1);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const parsed=useMemo(()=>{
    try{return {journey:parseJourney(text,undefined,"real",revision)};}
    catch(error){return {error:String(error)};}
  },[text,revision]);
  const j=parsed.journey;
  const [undo,setUndo]=useState<string[]>([]),[redo,setRedo]=useState<string[]>([]);
  function edit(value:string,remember=true){
    if(remember){setUndo(old=>[...old.slice(-19),text]);setRedo([]);}
    setProject(undefined);setRestored(undefined);setText(value);setRevision((j?.revision??revision)+1);setReceipt(undefined);setPin(undefined);setMessage("");setInput("");
  }
  function change(patch:Partial<Journey>){
    if(!j)return;
    try{edit(json(validateJourney({...j,...patch,revision:j.revision+1})));}
    catch(e){setMessage(String(e));}
  }
  const literal=op==="atlas"||op==="let"||op==="define";
  const source=op==="curvature"?"torus":literal?input:input||j?.steps[0]?.id||"";
  function append(){
    if(!j)return;
    change({steps:[...j.steps,{id,op,input:source}],outputs:[...j.outputs,id]});
    setId("step"+(j.steps.length+2));
  }
  async function run(replay?:Manifest){
    if(!j||controller.current)return;
    const job=new AbortController();
    controller.current=job;
    setBusy(true);setReceipt(undefined);setMessage("Running…");
    try{
      const snapshot=runtimeSnapshot();
      const result=await runJourney(j,{inventory,bridge:window.mathExecution,signal:job.signal,replay,
        current:()=>runtimeSnapshot()===snapshot?structuralHash(j):null});
      setReceipt(result);setPin(result.manifest);setMessage(replay?"Replay matched":"Journey complete");
      try{setProject(pinJourney(result,project?.id));}
      catch(e){setProject(undefined);setMessage("Journey complete. Cannot pin this result. "+String(e));}
    }catch(error){setMessage(job.signal.aborted?"Cancelled":String(error));}
    finally{controller.current=null;setBusy(false);}
  }
  function save(){
    try{
      if(!j)return;
      const data=JSON.stringify({journey:j,manifest:pin});
      localStorage.setItem(key,data);if(receipt)retain(localStorage,receipt);setMessage("Journey saved locally");
    }catch(e){setMessage(String(e));}
  }
  function reopen(){
    try{
      const raw=localStorage.getItem(key);
      if(!raw||raw.length>200000)throw Error("No valid saved journey");
      const data=JSON.parse(raw);
      const journey=validateJourney(data.journey);
      if(data.manifest&&data.manifest.sourceHash!==structuralHash(journey))throw Error("Saved source changed");
      edit(json(journey));setPin(data.manifest);setMessage("Journey reopened. Run to regenerate results.");
    }catch(e){setMessage(String(e));}
  }
  const blocked=j&&((policy.offline&&!j.policy.offline)||(policy.openSource&&!j.policy.openSource)||
    (policy.exact&&!j.policy.exact)||(policy.highPrecision&&!j.policy.highPrecision)||(policy.verify&&!j.policy.verify));
  return <section className="kernel-lab" aria-label="Scientific journey">
    <article className="lab-card">
      <h3>Journey builder</h3>
      <fieldset disabled={busy}>
        <button type="button" onClick={()=>edit(examples.algebra)}>Algebra example</button>
        <button type="button" onClick={()=>edit(examples.torus)}>Torus example</button>
        {atlas?.surfaceId==="torus"&&<button type="button" onClick={()=>edit(examples.torus.replace("3,1",atlas.parameters.R+","+atlas.parameters.r))}>Use linked Atlas torus</button>}
        <MigrationPreview source={text} context={{kind:"journey",blocked:!!blocked,options:{revision,inventory,manifest:pin}}}/>
        <button type="button" onClick={reopen}>Reopen journey</button>
        <button type="button" disabled={!undo.length} onClick={()=>{setRedo([...redo,text]);edit(undo.at(-1)!,false);setUndo(undo.slice(0,-1));}}>Undo edit</button>
        <button type="button" disabled={!redo.length} onClick={()=>{setUndo([...undo,text]);edit(redo.at(-1)!,false);setRedo(redo.slice(0,-1));}}>Redo edit</button>
        <label>Open pinned Project<input type="file" accept=".json" onChange={e=>{
          void importPin(e.target.files?.[0]);e.target.value="";
        }}/></label>
        {project&&<div style={{overflowWrap:"anywhere"}}>
          <a download="journey.math3d.project.json" href={"data:application/json,"+encodeURIComponent(project.raw)}>Export pinned Project</a>
          <p>Run {project.id} · {project.manifest.backend} {project.manifest.backendVersion}</p>
          {project.parent&&<p>Parent {project.parent}</p>}
        </div>}
        <label>Open torus project<input type="file" accept=".json" onChange={e=>void importProject(e.target.files?.[0])}/></label>
        <label>Steps or journey JSON<textarea rows={9} style={{width:"100%",fontFamily:"monospace"}} maxLength={80000}
          value={text} onChange={e=>edit(e.target.value)}/></label>
        <p>Declare a polynomial with let f = x^2. Refer to it with d = differentiate f. Use earlier IDs only.</p>
        {j&&<>
          <label>Engine<select value={j.policy.provider} onChange={e=>change({policy:{...j.policy,provider:e.target.value as Journey["policy"]["provider"]}})}>
            {providers.map(p=><option key={p} value={p}>{p} · {inventory[p]?.available?inventory[p]?.version:"unavailable"}</option>)}</select></label>
          <label>Domain<select value={j.domain} onChange={e=>change({domain:e.target.value as Journey["domain"]})}>
            <option value="real">Real x</option><option value="positive">Positive x</option></select></label>
          <button type="button" onClick={()=>change({policy:{...policy,provider:policy.provider==="auto"?j.policy.provider:policy.provider,fallback:false}})}>Apply runtime policy</button>
          <h4>Add an output step</h4>
          <label>Step ID<input value={id} maxLength={32} onChange={e=>setId(e.target.value)}/></label>
          <label>Command<select value={op} onChange={e=>{setOp(e.target.value as Step["op"]);setInput("");}}>
            {commands.map(c=><option key={c}>{c}</option>)}</select></label>
          {literal?<label>{op==="atlas"?"R,r":"Polynomial"}<input value={input} onChange={e=>setInput(e.target.value)}/></label>:
            op!=="curvature"&&<label>Input step<select value={source} onChange={e=>setInput(e.target.value)}>
              {j.steps.map(s=><option key={s.id}>{s.id}</option>)}</select></label>}
          <button type="button" onClick={append}>Add step</button>
          <button type="button" onClick={save}>Save journey</button>
          <Download name="journey.json" data={j}/>
          {blocked?<p>Apply your runtime restrictions before running this definition.</p>:<>
            <button type="button" className="lab-run" onClick={()=>void run()}>Run journey</button>
            {pin&&<button type="button" onClick={()=>void run(pin)}>Replay journey</button>}
          </>}
        </>}
      </fieldset>
      {busy&&<button type="button" onClick={()=>controller.current?.abort()}>Cancel journey</button>}
      <p role="status">{parsed.error||message}</p>
    </article>
    <article className="lab-card">
      <h3>Dependencies and results</h3>
      {j&&<><p>Revision {j.revision} · {j.policy.provider} · {j.domain} · outputs {j.outputs.join(", ")}</p>
        <ol>{j.steps.map((s,i)=>{
          const r=receipt?.records[i];
          return <li key={s.id}><strong>{s.id}</strong> ← {s.op} <code>{s.input}</code>
            {r&&<><output className="lab-formula">{r.formula??summary(r.value)}</output>
              {s.op==="atlas"&&<TorusEvidence study={r.value as TorusStudy} initial={restored?.index===i?restored.field:undefined}
                onExport={field=>exportProject(i,field)}/>}
              {r.check&&<p>{r.check.status} · {r.check.detail}</p>}
              {r.plot&&<svg viewBox="0 0 500 190" role="img" aria-label={"Plot "+s.id}>
                <path d={r.plot.path} fill="none" stroke="currentColor" strokeWidth="2"/></svg>}
              {r.run&&r.formula&&j.domain==="real"&&r.check?.status==="proven"&&
                (["graph","surface","algebra"] as const).map(target=>targets?.[target]&&<button type="button" key={target}
                  onClick={()=>{stageLabDraft(target,{formula:r.formula!,jobId:r.run!.primary.jobId});targets[target]?.();}}>Send to {target}</button>)}
              {r.run&&<details><summary>Job and provenance</summary><pre className="architecture-json">{json(r.run)}</pre></details>}</>}
          </li>;
        })}</ol></>}
      {receipt&&<><Download name="receipt.json" data={receipt}/>
        {report&&<p><a download="journey.md" href={"data:text/markdown;charset=utf-8,"+encodeURIComponent(report.md)}>Scientific report</a>
          {" · "}<a download="journey.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent(report.csv)}>Evidence CSV</a></p>}
        {onWorkbook&&<button type="button" onClick={()=>onWorkbook(workbook(receipt))}>Create journey Workbook</button>}</>}
    </article>
  </section>;
}
