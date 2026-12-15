import React, { useState } from "react";
import { formatMathematicalExpression, validateMathematicalAst, validateExactMathematicalMatrix,
  MATHEMATICAL_DERIVATION_OPERATION, MATHEMATICAL_DERIVATION_ARTIFACT_ROLE, mathematicalDerivationArtifactReference,
  readMathematicalDerivationArtifact, type AnalysisResultEnvelope, type Math3DProject,
  type MathematicalDerivation, type CanonicalJsonValue } from "@math3d/core";
import { projectResourceInventory, type ProjectResourceReader } from "../projects/projectResources";

function preview(value:CanonicalJsonValue,trace:MathematicalDerivation):string{
  try{return formatMathematicalExpression(validateMathematicalAst(value));}catch{/* try a recorded subtree */}
  try{
    const source=validateMathematicalAst((trace.request as {input:CanonicalJsonValue}).input);
    return formatMathematicalExpression(validateMathematicalAst({...source,root:value}));
  }catch{/* try exact matrix */}
  try{
    const matrix=validateExactMathematicalMatrix(value);
    return matrix.values.map(row=>row.map(v=>v.kind==="integer"?v.value:v.numerator+"/"+v.denominator).join("   ")).join("\n");
  }catch{/* generic bounded display */}
  const raw=JSON.stringify(value,null,2);return raw.length>4000?raw.slice(0,4000)+"\n… (display shortened)":raw;
}
export function MathematicalDerivationInspector({trace}:{trace:MathematicalDerivation}){
  const [selected,setSelected]=useState(0);
  const step=trace.steps[Math.min(selected,Math.max(0,trace.steps.length-1))];
  return <section aria-label="Mathematical derivation" data-testid="mathematical-derivation-inspector">
    <strong>Native derivation</strong>
    <p role="status">{trace.coverage==="complete"?"Replay verified":"Replay verified — truncated trace"} · Engine: {trace.nativeStatus}</p>
    <p>{trace.steps.length} recorded steps · {trace.conditionsIncluded?trace.conditions.length+" recorded conditions":"Conditions omitted by trace budget"}</p>
    {trace.coverage==="truncated"&&<p>The retained prefix matches replay; not every derivation step or payload is available.</p>}
    {trace.conditionsIncluded&&trace.conditions.length>0&&<details><summary>Assumptions and domain conditions</summary>
      <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:180,overflow:"auto"}}>{preview(trace.conditions,trace)}</pre></details>}
    {step?<><div className="project-results-links">
      <button type="button" disabled={selected===0} onClick={()=>setSelected(i=>Math.max(0,i-1))}>Previous</button>
      <span>Step {step.index+1} of {trace.steps.length}</span>
      <button type="button" disabled={selected>=trace.steps.length-1} onClick={()=>setSelected(i=>Math.min(trace.steps.length-1,i+1))}>Next</button>
    </div>
      <p><strong>{step.ruleId}</strong> · {step.checkStatus==="conditional"?"Conditional":"Recorded and replayed"} · v{step.ruleVersion}</p>
      <p>{step.explanation}</p>
      <div style={{display:"grid",gap:6}}>
        <div><strong>Input</strong><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:180,overflow:"auto"}}>{preview(step.before,trace)}</pre></div>
        <div><strong>Output</strong><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:180,overflow:"auto"}}>{preview(step.after,trace)}</pre></div>
      </div>
      <details><summary>Rule details and hashes</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:240,overflow:"auto"}}>{
        preview({inputHash:step.inputHash,outputHash:step.outputHash,conditions:step.conditions,detail:step.detail},trace)}</pre></details>
    </>:<p>No applied step was retained.</p>}
    {trace.resultIncluded&&<details><summary>Recorded native result</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:240,overflow:"auto"}}>{preview(trace.result,trace)}</pre></details>}
    {!trace.resultIncluded&&<p>Result payload omitted by the trace budget.</p>}
    <details><summary>Trace and result checksums</summary><p style={{overflowWrap:"anywhere"}}>{trace.traceHash}<br/>{trace.resultHash}</p></details>
  </section>;
}
export function ProjectMathematicalDerivationEvidence({project,result,readResource}:{project:Math3DProject;result:AnalysisResultEnvelope;readResource?:ProjectResourceReader}){
  const [state,setState]=useState<{trace:MathematicalDerivation|null;error:string|null}>({trace:null,error:null});
  if(result.provenance.operation.type!==MATHEMATICAL_DERIVATION_OPERATION)return null;
  const load=()=>{
    try{
      const handle=result.artifacts.find(h=>h.role===MATHEMATICAL_DERIVATION_ARTIFACT_ROLE);
      const artifact=project.workspace.artifacts.find(a=>a.handle.artifactId===handle?.artifactId);
      if(!artifact)throw Error("Derivation manifest unavailable.");
      const reference=mathematicalDerivationArtifactReference(result,artifact);
      const item=projectResourceInventory(project).find(r=>r.kind==="mathematical-derivation"&&r.id===reference.artifactId);
      const bytes=item&&readResource?.(item);
      if(!bytes)throw Error("Derivation bytes are unavailable; no replay claim can be made.");
      setState({trace:readMathematicalDerivationArtifact(reference,bytes),error:null});
    }catch(error){setState({trace:null,error:error instanceof Error?error.message:String(error)});}
  };
  return <section data-testid="project-mathematical-derivation" style={{border:"1px solid var(--border-color, #64748b)",borderRadius:8,padding:10}}>
    {!state.trace&&<><strong>Mathematical derivation</strong><p>Verify the stored trace against the native engine.</p>
      <button type="button" onClick={load} disabled={!readResource}>Replay derivation</button>
      {!readResource&&<p>Artifact reader unavailable.</p>}</>}
    {state.error&&<p role="alert">{state.error}</p>}
    {state.trace&&<MathematicalDerivationInspector trace={state.trace}/>}
  </section>;
}
