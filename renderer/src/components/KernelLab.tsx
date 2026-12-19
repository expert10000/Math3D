import {recordStudy} from "../kernel/studyHistory";
import {StudyHistory} from "./StudyHistory";
import {NativeStudyComparison} from "./NativeStudyComparison";
import {MatrixExplorer,OdeExplorer,OptimizationExplorer} from "./NativeExplorer";
import {GeometryExperiments} from "./GeometryExperiments";
import {WolframTransfer} from "./WolframTransfer";
import {NativeNumerics} from "./NativeNumerics";
import {CatenoidStudyPanel} from "./CatenoidStudyPanel";
import { ExactStudies } from "./ExactStudies";
import { RationalStudy } from "./RationalStudy";
import { MathExpressionEditor } from "./MathExpressionEditor";
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { WORKBOOK_STAGE_ORDER, type Workbook } from "@math3d/workbook";
import { matrixMethod, type Request } from "@math3d/core/mathExecution";
import { parseOperation } from "../kernel/mathProviders";
import { executeMath, previewMathRoute, providers, type Policy } from "../kernel/mathRuntime";
import { runtimeSnapshot, subscribeRuntime, savePolicy } from "../kernel/mathPreferences";
import { unavailable } from "../kernel/providerComparison";
import { describeInput, initial, samplePlot, readLab, recipes, resultFormula, saveLab,
  type LabInput, type Snapshot } from "../kernel/kernelLab";
import { algorithms, traceAlgorithm, type Algorithm } from "../kernel/algorithmTrace";
import { torusCheck } from "../kernel/mathVerification";
import { stageLabDraft, type Destination } from "../kernel/labDraft";
import { MathRuntimeManager } from "./MathRuntimeManager";
import { TraceInspector } from "./AlgorithmExplorer";
import { MathCheck } from "./MathCheck";

const Surface = React.lazy(async()=>({default:(await import("./SurfaceViewer")).SurfaceViewer}));
const engines={auto:"Automatic",native:"Math3D Native",sage:"SageMath",python:"Python Scientific",wolfram:"Wolfram Engine"};
type Props={example?:LabInput;separateStudies?:boolean;onCell?:(input:LabInput)=>void;onWorkbook?:(book:Workbook)=>void;onGraph?:()=>void;onSurface?:()=>void;onAlgebra?:()=>void};
const id=()=>crypto.randomUUID();

function workbook(snapshot:Snapshot,formula:string|null):Workbook {
  const {input,run}=snapshot;
  const book:Workbook={id:id(),title:"Kernel Lab · "+input.method,updatedAt:Date.now(),
    stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:[]}))};
  book.stages[0].blocks.push({id:id(),type:"text",title:"Input · "+describeInput(input),text:input.text});
  if(formula) book.stages[1].blocks.push({id:id(),type:"formula",title:"Result · "+run.primary.backendId,formula});
  book.stages[1].blocks.push({id:id(),type:"text",title:"Kernel Lab execution snapshot",text:JSON.stringify(snapshot)});
  book.stages[3].blocks.push({id:id(),type:"text",title:"Verification · "+run.primary.evidence.check.status,
    text:JSON.stringify(run.primary.evidence,null,2)});
  return book;
}
function Derivation({input}:{input:LabInput}) {
  const trace=useMemo(()=>{
    try {return traceAlgorithm(input.text,input.method as Algorithm,input.domain);}
    catch {return null;}
  },[input]);
  return trace?<TraceInspector key={trace.traceHash} trace={trace}/>:<p>Native derivation unavailable for this input.</p>;
}

function Result({snapshot,onCell,onWorkbook,onAlgebra,onGraph,onSurface,onSave}:Props & {snapshot:Snapshot;onSave:()=>void}) {
  const {input,run}=snapshot;
  const {primary,comparison}=run;
  const [surface,setSurface]=useState(false),[trace,setTrace]=useState(false);
  const [message,setMessage]=useState("");
  const formula=resultFormula(run);
  const [sample,selectSample]=useState(100);
  const sampled=useMemo(()=>{
    try {return formula?samplePlot(formula,input.domain):null;} catch {return null;}
  },[formula,input.domain]);
  const plot=sampled?.plot, point=sampled?.samples[sample];
  const safe=primary.evidence.check.status!=="discrepant" && run.verified!==false;
  const transfer=(target:Destination)=>{
    if(!formula || !safe || input.domain==="positive")return;
    stageLabDraft(target,{formula,jobId:primary.jobId});
    if(target==="graph")onGraph?.(); else if(target==="surface")onSurface?.(); else onAlgebra?.();
  };
  return <article className="lab-card" aria-label="Checked result">
    <h3>{primary.backendId} · {primary.backendVersion} · {primary.output.precision}</h3>
    <p>{describeInput(input)} · {primary.output.kind} · {run.elapsedMs} ms</p>
    <output className="lab-formula">{formula??JSON.stringify(primary.output.value)}</output>
    <MathCheck result={primary.evidence.check}/>
    {run.fallback&&<p>{run.fallback}</p>}
    {comparison&&<><h4>{comparison.backendId} · {run.verified?"Agreement":"Disagreement"}</h4>
      <pre className="architecture-json">{JSON.stringify(comparison.output.value)}</pre>
      <MathCheck result={comparison.evidence.check}/></>}
    {plot&&point&&<figure>
      <svg viewBox="0 0 500 205" role="img" aria-label={"Result plot for "+formula}
        onPointerMove={e=>{
          const transform=e.currentTarget.getScreenCTM();
          if(!transform)return;
          const local=new DOMPoint(e.clientX,e.clientY).matrixTransform(transform.inverse());
          if(Number.isFinite(local.x))selectSample(Math.min(200,Math.max(0,Math.round((local.x-38)/2.2))));
        }}>
        <path stroke="currentColor" opacity=".4" d={`M38 ${plot.axisY}H478 M${plot.axisX} 23V168`}/>
        <path stroke="var(--arch-accent)" fill="none" strokeWidth="2.5" d={plot.path}/>
        <path stroke="currentColor" strokeDasharray="3 4" opacity=".6" d={`M${point.cx} 23V168`}/>
        <circle cx={point.cx} cy={point.cy} r={5} fill="#df7525"/>
        <g fill="currentColor" fontSize="12"><text x="38" y="188">{plot.left}</text><text x="474" y="188">{plot.right}</text>
          <text x="5" y="14">{plot.max.toPrecision(3)}</text><text x="5" y="166">{plot.min.toPrecision(3)}</text></g>
      </svg>
      <label>Plot probe<input type="range" min={0} max={200} value={sample}
        onChange={e=>selectSample(Number(e.target.value))}/></label>
      <figcaption>x = {Number(point.x.toPrecision(7))} · y = {Number(point.y.toPrecision(7))} · 201 samples · x from {plot.left} to {plot.right}</figcaption>
    </figure>}
    <div className="architecture-nav-actions">
      <button type="button" onClick={onSave}>Save run</button>
      <a download="kernel-lab.json" href={"data:application/json,"+encodeURIComponent(JSON.stringify(snapshot,null,2))}>Export JSON</a>
      {plot&&<><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(plot.latex);setMessage("LaTeX copied.");}
        catch{setMessage("Copy manually · "+plot.latex);}}}>Copy LaTeX</button>
        <a download="kernel-result.tex" href={"data:text/plain,"+encodeURIComponent(plot.latex)}>Export LaTeX</a></>}
      {onWorkbook&&<button type="button" onClick={()=>onWorkbook(workbook(snapshot,formula))}>Create Workbook</button>}
    </div>
    {safe&&formula&&input.domain==="real"&&<div className="architecture-nav-actions">
      {onCell&&["differentiate","simplify","expand","integrate","factor"].includes(input.method)&&!run.request.outer&&
        <button type="button" onClick={()=>onCell(input)}>Add calculation to notebook</button>}
      {onGraph&&<button type="button" onClick={()=>transfer("graph")}>Send to Graph</button>}
      {onAlgebra&&<button type="button" onClick={()=>transfer("algebra")}>Send to Algebra</button>}
      {onSurface&&<button type="button" title="Load from an explicit Surface document’s formula controls" onClick={()=>transfer("surface")}>Send to Surface</button>}
      <button type="button" aria-pressed={surface} onClick={()=>setSurface(!surface)}>Surface preview</button>
    </div>}
    {!safe&&<p role="alert">Resolve the discrepancy before transferring this result.</p>}
    {input.domain==="positive"&&<p>Graph, Algebra and Surface transfers require an unrestricted real domain.</p>}
    {surface&&formula&&safe&&<div style={{height:320,position:"relative"}}>
      <React.Suspense fallback={<p>Loading Surface Viewer…</p>}><Surface surfaceId="graph_custom" graphExpr={formula}/></React.Suspense>
    </div>}
    {message&&<p role="status">{message}</p>}
    {algorithms.includes(input.method as Algorithm)&&<details onToggle={e=>setTrace(e.currentTarget.open)}>
      <summary>Native derivation for this input</summary>{trace&&<Derivation input={input}/>}</details>}
    <details><summary>Dependencies and receipt</summary>
      <p>Input → portable request → F08 → {primary.backendId} → {primary.evidence.check.rule}</p>
      <pre className="architecture-json">{JSON.stringify(run,null,2)}</pre>
    </details>
  </article>;
}

export function LabStudies(){
  return <section className="kernel-lab" aria-label="Interactive studies">
    <div><MatrixExplorer/><NativeNumerics/><OptimizationExplorer/></div>
    <div><OdeExplorer/><GeometryExperiments/></div>
  </section>;
}

export function KernelLab(props:Props) {
  const {policy,inventory,scanning}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [input,setInput]=useState<LabInput>(initial);
  const [history,setHistory]=useState<Snapshot[]>([]);
  const [snapshot,setSnapshot]=useState<Snapshot>();
  const [state,setState]=useState("Ready"),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const controller=useRef<AbortController|null>(null);
  const matrix=matrixMethod(input.method);
  const parsed=useMemo(()=>{
    try {return {request:parseOperation(input.text,input.method,input.domain),error:""};}
    catch(e){return {request:null,error:(e as Error).message};}
  },[input]);
  const choices=providers.map(p=>({p,reason:parsed.request?unavailable(p,parsed.request,policy,inventory):parsed.error}));
  const ready=choices.filter(c=>!c.reason);
  const plan=parsed.request?previewMathRoute(parsed.request,policy,inventory):null;
  const blocked=!plan||!!plan.blocked;
  useEffect(()=>{
    try {setHistory(readLab(window.localStorage));} catch {setNotice("Saved history is unavailable or invalid.");}
  },[]);
  useEffect(()=>()=>controller.current?.abort(),[policy]);
  useEffect(()=>{
    if(!props.example)return;
    controller.current?.abort();
    setInput(props.example);setSnapshot(undefined);setNotice("Loaded from Architecture Explorer");setState("Ready");
  },[props.example]);
  const policyChanged=!!snapshot && JSON.stringify(snapshot.run.policy)!==JSON.stringify(policy);
  function edit(changes:Partial<LabInput>) {
    setInput({...input,...changes});setNotice("");setState(snapshot?"Stale · run the changed input":"Ready");setSnapshot(undefined);
  }
  async function run() {
    if(!parsed.request || controller.current || blocked)return;
    const job=new AbortController();controller.current=job;
    setBusy(true);setSnapshot(undefined);setNotice("");setState("Queued");
    try {
      await new Promise(resolve=>setTimeout(resolve,0));
      job.signal.throwIfAborted();setState("Running");
      const receipt=await executeMath(parsed.request,policy,inventory,window.mathExecution,job.signal);
      job.signal.throwIfAborted();
      recordStudy(input.method,input,{job:receipt.primary.jobId,output:receipt.primary.output,comparison:receipt.comparison?.output},
        receipt.verified===false?"discrepant":receipt.primary.evidence.check.status,receipt.primary.backendId);
      setSnapshot({input,run:receipt});
      setState(receipt.verified===false||receipt.primary.evidence.check.status==="discrepant"?"Discrepancy":
        input.domain==="positive"?"Completed under x > 0":"Completed");
    } catch(e) {setState(job.signal.aborted?"Cancelled":"Execution failed · "+(e as Error).message);}
    finally {controller.current=null;setBusy(false);}
  }
  return <section className="kernel-lab" aria-label="Kernel Lab">
    <div>
      <form className="lab-card" onSubmit={e=>{e.preventDefault();void run();}}>
        <h3>Kernel Lab</h3>
        <fieldset disabled={busy}>
          <label>Operation<select aria-label="Lab operation" value={input.method} onChange={e=>{
            const method=e.target.value as LabInput["method"];
            edit({method,...(matrixMethod(method)!==matrix?{text:matrix?"x^3 - 3*x + 1":"1 2; 3 4",domain:"real" as const}:{})});
          }}>{Object.keys(recipes).map(m=><option key={m}>{m}</option>)}</select></label>
          <p>{recipes[input.method]}</p>
          {matrix?<label>Rational matrix<input aria-label="Lab input" value={input.text}
            maxLength={2048} onChange={e=>edit({text:e.target.value})}/></label>:
            <MathExpressionEditor label="Lab input" value={input.text} onChange={text=>edit({text})}/>}
          {!matrix&&<label>Domain<select value={input.domain} onChange={e=>edit({domain:e.target.value as Request["domain"]})}>
            <option value="real">Real x</option><option value="positive">Positive x</option></select></label>}
          <label>Engine<select aria-label="Lab engine" value={policy.provider}
            onChange={e=>savePolicy({...policy,provider:e.target.value as Policy["provider"]})}>
            <option value="auto">Automatic</option>
            {choices.map(({p,reason})=><option disabled={!!reason} value={p} key={p}>{engines[p]}{reason?" · "+reason:""}</option>)}
          </select></label>
          <label><input type="checkbox" checked={policy.verify} onChange={e=>savePolicy({...policy,verify:e.target.checked})}/> Compare independently</label>
          {plan&&<details><summary>{plan.mode} · {plan.arithmetic} · {plan.domain} · {plan.blocked??plan.order.join(" → ")}</summary>
            {plan.candidates.map(c=><p key={c.provider}>{engines[c.provider]} · {c.reason??
              (plan.order.includes(c.provider)?"Eligible":plan.comparison.includes(c.provider)?"Comparison only":"Outside primary route")}</p>)}
            <p>Maximum attempts per provider · {plan.attemptLimit}</p>
          </details>}
          <button type="submit" className="lab-run" disabled={blocked||scanning}>Run calculation</button>
        </fieldset>
        {busy&&<button type="button" onClick={()=>controller.current?.abort()}>Cancel calculation</button>}
        <p role="status">{parsed.error?"Unsupported · "+parsed.error:blocked?"Unavailable · check provider, comparison and precision requirements":state}</p>
        {policyChanged&&<p>Saved result uses different settings. Run again to apply the selected policy.</p>}
        {notice&&<p role="status">{notice}</p>}
      </form>
      <ExactStudies/>
      {!props.separateStudies&&<><NativeNumerics/><GeometryExperiments/></>}
      <WolframTransfer onGraph={props.onGraph}/>
      <CatenoidStudyPanel onWorkbook={props.onWorkbook}/>
      {!matrix && input.domain==="real" && <RationalStudy text={input.text} key={input.text}/>}
      <MathRuntimeManager workbench="kernel-lab" settingsOnly/>
      <details className="lab-card"><summary>Saved runs and timings ({history.length})</summary>
        <p>Observed elapsed time includes comparison jobs and worker startup.</p>
        {history.map(s=><button type="button" disabled={busy} key={s.run.primary.jobId}
          onClick={()=>{setInput(s.input);setSnapshot(s);setState("Historical result · rerun to refresh");setNotice("");}}>
          {s.input.method} · {s.input.text.slice(0,40)} · {s.run.primary.backendId} · {s.run.elapsedMs} ms</button>)}
      </details>
    </div>
    <div>
      {snapshot?<Result {...props} key={snapshot.run.primary.jobId} snapshot={snapshot} onSave={()=>{
        try {setHistory(saveLab(window.localStorage,snapshot));setNotice("Run and verification saved locally.");}
        catch(e){setNotice((e as Error).message);}
      }}/>:<article className="lab-card"><h3>Result and verification</h3>
        <p>Run a calculation or reopen a saved run to inspect its evidence.</p>
        <p>Available for this input · {ready.map(c=>engines[c.p]).join(", ")||"None"}</p>
        {choices.filter(c=>c.reason).map(({p,reason})=><p key={p}>{engines[p]} · {reason}</p>)}
      </article>}
      <NativeStudyComparison key={JSON.stringify([input,policy])} request={parsed.request} policy={policy} inventory={inventory}/>
      {!props.separateStudies&&<><MatrixExplorer/><OdeExplorer/><OptimizationExplorer/><StudyHistory saved={history}/></>}
      <TorusExample/>
    </div>
  </section>;
}
function TorusExample() {
  const [n,setN]=useState(64);
  const [open,setOpen]=useState(false);
  return <details className="lab-card" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Verification example · torus curvature</summary>
    <label>Grid subdivisions<select value={n} onChange={e=>setN(Number(e.target.value))}>
      {[16,32,64,128].map(k=><option key={k}>{k}</option>)}</select></label>
    {open&&<MathCheck result={torusCheck(n)}/>}
  </details>;
}
