import { createCurveReportSnapshot, parseCurveReportSnapshot } from "./curveReportSnapshot";
import { curveReportPublicationHtml, curveReportPublicationCsv } from "./curveReportPublication";
import { curveScenePublicationHtml } from "./curveScenePublication";
import { curveWorkflowDocument } from "./curveWorkflowPublication";
import { parseWorkflowEvidence, workflowEvidenceCsv, workflowEvidenceHtml } from "./curveWorkflowEvidence";
import { curveReportHtml } from "./curveReport";
import { curveResultPublication, curveResultToCsv, curveResultToJson } from "./resultLifecycle";
import { resultPublicationJson } from "../results/resultPublication";
import { checkCurvePublicationInput, CURVE_PUBLICATION_LIMITS, type CurvePublicationRequest } from "./curvePublicationProtocol";

/** Pure existing formatters run only in the worker; no scientific recomputation. */
export function executeCurvePublication(request:CurvePublicationRequest):string {
  checkCurvePublicationInput(request.input);
  const {input,format}=request;let text:string|undefined;
  if(input.kind==="snapshot"){
    const snapshot=createCurveReportSnapshot(input.snapshot);
    if(format==="html"||format==="pdf")text=curveReportPublicationHtml(snapshot);
    if(format==="csv")text=curveReportPublicationCsv(snapshot);
    if(format==="json")text=JSON.stringify(snapshot,null,2);
  }else if(input.kind==="scene"&&(format==="html"||format==="pdf")){
    input.reports.forEach(parseCurveReportSnapshot);text=curveScenePublicationHtml(input.study,input.reports);
  }else if(input.kind==="results"&&format==="html")text=curveReportHtml(input.definition,input.entries);
  else if(input.kind==="result"){
    if(format==="json")text=curveResultToJson(input.card,input.definition);
    if(format==="csv")text=curveResultToCsv(input.card,input.definition);
  }else if(input.kind==="receipt"&&format==="json")text=resultPublicationJson(curveResultPublication(input.card,input.definition));
  else if(input.kind==="workflow"){
    parseWorkflowEvidence(input.evidence);
    if(format==="html"||format==="pdf")text=curveWorkflowDocument(input.evidence);
    if(format==="preview")text=workflowEvidenceHtml(input.evidence);
    if(format==="csv")text=workflowEvidenceCsv(input.evidence);
    if(format==="json")text=JSON.stringify(input.evidence,null,2);
  }
  if(text===undefined)throw new Error("Unsupported Curve publication format.");
  const bytes=new TextEncoder().encode(text).length;
  if(format==="pdf"&&bytes>CURVE_PUBLICATION_LIMITS.pdfLayoutBytes)throw new Error("PDF layout exceeds the desktop 4 MiB limit. Export HTML or select fewer sources or studies.");
  if(bytes>CURVE_PUBLICATION_LIMITS.outputBytes)throw new Error("Formatted publication exceeds 16 MiB. Export fewer sources or studies.");
  return text;
}
