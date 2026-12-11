import { useEffect,useState } from "react";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { archivedArcLengthStudy } from "../curveAnalysis/curveArcLengthBudgetComparison";
import { appendWorkflowEvidence } from "../curveAnalysis/curveSceneEvidence";
import { CurveArcLengthBudgetComparison } from "./CurveArcLengthBudgetComparison";
import { useCurvePublication,CurvePublicationStatus,downloadCurvePublication } from "./useCurvePublication";
export function CurveSceneEvidence({ workspace,onChange,labVisible }:{workspace:CurveAnalysisWorkspaceDocument;onChange:(workspace:CurveAnalysisWorkspaceDocument)=>void;labVisible?:boolean}){
  const [id,setId]=useState(""),[notice,setNotice]=useState(""),[pdfBusy,setPdfBusy]=useState(false);
  const evidence=workspace.sceneEvidence.find(e=>e.id===id)??workspace.sceneEvidence.at(-1);
  const archived=evidence&&labVisible!==undefined?archivedArcLengthStudy(evidence):null;
  const previewJob=useCurvePublication(evidence),publicationJob=useCurvePublication(evidence);
  const [preview,setPreview]=useState<{source:typeof evidence;html:string}|null>(null);
  const refreshPreview=previewJob.run;
  useEffect(()=>{
    if(evidence)void refreshPreview({kind:"workflow",evidence},"preview").then(html=>{if(html!==null)setPreview({source:evidence,html});});
  },[evidence,refreshPreview]);
  const exportDocument=async(format:"json"|"csv"|"html")=>{
    if(!evidence)return;setNotice("");const text=await publicationJob.run({kind:"workflow",evidence},format);
    if(text!==null)downloadCurvePublication(`curve-workflow.${format}`,text,format==="json"?"application/json":format==="csv"?"text/csv":"text/html");
  };
  const pdf=async()=>{
    if(!evidence)return;const key=publicationJob.key;setPdfBusy(true);setNotice("");
    try{
      if(!window.curveReportPdf)throw new Error("PDF export requires the desktop host; HTML can be printed in a browser.");
      const html=await publicationJob.run({kind:"workflow",evidence},"pdf");if(html===null||!publicationJob.isCurrent(key))return;
      const result=await window.curveReportPdf.render(html,true);
      if(publicationJob.isCurrent(key))setNotice(result.cancelled?"PDF save cancelled.":"Workflow PDF saved.");
    }catch(error){if(publicationJob.isCurrent(key))setNotice(String(error));}
    finally{if(publicationJob.isCurrent(key))setPdfBusy(false);}
  };
  useEffect(()=>{setPdfBusy(false);},[evidence]);
  return <section className="curve-scene-tool" data-testid="curve-scene-workflow-evidence"><h4>Retained workflow evidence</h4><p>{workspace.sceneEvidence.length} / 64 studies. Reports retain the source generations, settings, numerical rows, plots and limitations for each operation.</p>
    <label>Workflow study<select aria-label="Retained Curve workflow" value={evidence?.id??""} onChange={event=>{setId(event.target.value);setNotice("");}}><option value="">Choose a study</option>{workspace.sceneEvidence.map((e,index)=><option key={e.id} value={e.id}>{index+1}. {e.label}</option>)}</select></label>
    {evidence&&<><p>{evidence.sources.some(s=>workspace.scene.entries.find(e=>e.id===s.id)?.definition.fingerprint!==s.fingerprint)?"Contains archived or missing source generations. Retained values remain readable.":"Recorded source generations match the scene."}</p>
      <div className="curve-scene-actions">{(["json","csv","html"] as const).map(format=><button key={format} disabled={publicationJob.busy||pdfBusy} onClick={()=>void exportDocument(format)}>Export workflow {format.toUpperCase()}</button>)}
        <button disabled={publicationJob.busy||pdfBusy} onClick={()=>void pdf()}>Export workflow PDF</button>
        <button onClick={()=>{onChange({...workspace,sceneEvidence:workspace.sceneEvidence.filter(e=>e.id!==evidence.id)});setId("");setNotice("Removed the live journal entry. Existing report snapshots and studies retain their frozen copies.");}}>Remove workflow journal entry</button></div>
      {archived&&<CurveArcLengthBudgetComparison key={evidence.id} archived={archived} baseline={evidence} visible={!!labVisible} onSave={comparison=>{
        onChange(appendWorkflowEvidence(workspace,comparison));setId(comparison.id);setNotice("Saved sample budget comparison.");
      }}/>}
      <div data-testid="curve-workflow-preview-state" data-state={previewJob.state} aria-live="polite">{previewJob.busy?"Formatting workflow preview…":previewJob.message}</div>
      {(previewJob.state==="failed"||previewJob.state==="timed-out")&&<button onClick={()=>void refreshPreview({kind:"workflow",evidence},"preview").then(html=>{if(html!==null)setPreview({source:evidence,html});})}>Retry workflow preview</button>}
      {preview?.source===evidence&&<div className="curve-workflow-preview" dangerouslySetInnerHTML={{__html:preview.html}}/>}
    </>}
    <CurvePublicationStatus job={publicationJob} testId="curve-workflow-publication-status"/>{notice&&<p role="status">{notice}</p>}
  </section>;
}
