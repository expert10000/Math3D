import React,{useEffect,useRef,useState} from "react";
import type { ArchitectureCapability, ScientificWorkflowStep } from "@math3d/core";
import { ARCHITECTURE_EXAMPLES, prepareArchitectureExample, compareArchitectureExample, retainArchitectureExample } from "./architectureExamples";
import { startArchitectureWorkflow, ARCHITECTURE_EXAMPLE_TIMEOUT_MS, type WorkflowExecutionOutcome } from "./architectureExecution";
import type { Workbook } from "@math3d/workbook";
import { workbookFromArchitectureExample } from "./architectureWorkbook";
import { FlowStages } from "./ArchitectureExecutionFlow";

export function ArchitectureExamplesExplorer({capability,onOpenWorkflow,onOpenWorkbook}:{capability:ArchitectureCapability;onOpenWorkflow?:()=>void;onOpenWorkbook?:(workbook:Workbook)=>void}){
  const ids=new Set(capability.origin==="native-source"?[]:capability.operations.map(op=>op.id));
  const examples=ARCHITECTURE_EXAMPLES.filter(e=>ids.has(e.operationId));
  const [id,setId]=useState(examples[0]?.id??"");
  const example=examples.find(e=>e.id===id);
  const [running,setRunning]=useState(false);
  const [outcome,setOutcome]=useState<WorkflowExecutionOutcome|null>(null);
  const [saved,setSaved]=useState<ReturnType<typeof retainArchitectureExample>|null>(null);
  const [message,setMessage]=useState("");
  const ref=useRef<ReturnType<typeof startArchitectureWorkflow>|null>(null);
  const stepsRef=useRef<readonly ScientificWorkflowStep[]>([]);
  useEffect(()=>()=>{const current=ref.current;ref.current=null;current?.cancel();},[]);
  const start=()=>{
    if(!example||ref.current)return;
    setOutcome(null);setSaved(null);setMessage("");
    try{
      const {steps}=prepareArchitectureExample(example);stepsRef.current=steps;
      const execution=startArchitectureWorkflow(steps);ref.current=execution;setRunning(true);
      void execution.result.then(value=>{if(ref.current!==execution)return;ref.current=null;setRunning(false);setOutcome(value);});
    }catch{setMessage("Example contract or registered native workflow is unavailable.");}
  };
  if(!example)return <p>No reviewed runnable example for this capability. Source-only APIs and optional providers are not automatically dispatched.</p>;
  const comparison=outcome?.status==="succeeded"?compareArchitectureExample(example,outcome.run.steps[0]?.output):null;
  return <section aria-label="Runnable scientific examples">
    <h4>Runnable native workflow examples</h4>
    <label>Example <select value={id} disabled={running} onChange={e=>{setId(e.target.value);setOutcome(null);setSaved(null);setMessage("");}}>
      {examples.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}
    </select></label>
    <p>{example.reference}</p><p>{example.assumptions}</p>
    <p>Manifest v{example.version} · native registered workflow worker · {ARCHITECTURE_EXAMPLE_TIMEOUT_MS/1000}s deadline. No broker or external-provider execution is claimed.</p>
    <details><summary>Inputs, parameters and independent reference</summary><pre className="architecture-json">{JSON.stringify({input:example.input,parameters:example.parameters,expected:example.expected,tolerance:example.tolerance,units:example.units},null,2)}</pre></details>
    <div className="architecture-nav-actions"><button type="button" disabled={running} onClick={start}>Run example</button>
      <button type="button" disabled={!running} onClick={()=>ref.current?.cancel()}>Cancel</button></div>
    {(running||outcome)&&<FlowStages stages={[
      {name:"Validated manifest",state:"observed",detail:example.operationId},
      {name:"Registered workflow worker",state:running?"pending":outcome?.status==="succeeded"?"observed":"failed",detail:running?"Running":outcome?.status??""},
      {name:"Result contract",state:comparison?"observed":running?"pending":"not-recorded",detail:comparison?"Worker returned typed result":"No completed result"},
      {name:"Reference comparison",state:comparison?.outcome==="pass"?"observed":comparison?.outcome==="fail"?"failed":"not-recorded",
        detail:comparison?`${comparison.outcome} · max absolute error ${comparison.maximumAbsoluteError??"unavailable"} · tolerance ${comparison.tolerance} ${comparison.units}`:"Not compared"},
    ]}/>}
    {outcome&&<p role="status">{outcome.status} · {outcome.startedAt} → {outcome.finishedAt}</p>}
    {outcome?.status==="succeeded"&&<>
      <details><summary>Typed output</summary><pre className="architecture-json">{JSON.stringify(outcome.run.steps[0]?.output,null,2)}</pre></details>
      <button type="button" disabled={!!saved} onClick={()=>{
        try{setSaved(retainArchitectureExample(example,stepsRef.current,outcome.run));setMessage("Standalone workflow, experiment, result and comparison retained.");}
        catch{setMessage("Retention failed; existing stores may contain partial records. No successful evidence save is claimed.");}
      }}>Save result and evidence</button>
    </>}
    {saved&&<><p>Run: <code>{saved.stored.id}</code></p><button type="button" onClick={()=>{
      window.dispatchEvent(new CustomEvent("math3d:open-scientific-workflow",{detail:{workflowId:saved.workflow.id,module:saved.module}}));
      onOpenWorkflow?.();
    }}>Open saved scientific workflow</button>
    {onOpenWorkbook&&<button type="button" onClick={()=>{try{onOpenWorkbook(workbookFromArchitectureExample(example,saved));}catch{setMessage("Unable to create evidence Workbook.");}}}>Create evidence Workbook</button>}</>}
    {message&&<p role="status">{message}</p>}
  </section>;
}
