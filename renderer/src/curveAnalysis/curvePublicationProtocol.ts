import type { CanonicalCurveDefinition } from "./contracts";
import type { CurveReportSnapshot } from "./curveReportSnapshot";
import type { CurveReportEntry } from "./curveReport";
import type { CurveResultCard } from "./resultLifecycle";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";
import type { CurveWorkflowEvidence } from "./curveWorkflowEvidence";

export type CurvePublicationSnapshot = Omit<CurveReportSnapshot,"schema"|"checksum">;
export type CurvePublicationInput =
  | { kind:"snapshot"; snapshot:CurvePublicationSnapshot }
  | { kind:"scene"; study:CurveAnalysisWorkspaceDocument["sceneStudies"][number]; reports:CurveReportSnapshot[] }
  | { kind:"results"; definition:CanonicalCurveDefinition; entries:CurveReportEntry[] }
  | { kind:"result"|"receipt"; definition:CanonicalCurveDefinition; card:CurveResultCard }
  | { kind:"workflow"; evidence:CurveWorkflowEvidence };
export type CurvePublicationFormat = "html"|"csv"|"json"|"preview"|"pdf";
export type CurvePublicationRequest = {requestId:string;key:string;input:CurvePublicationInput;format:CurvePublicationFormat};
export type CurvePublicationMessage = {requestId:string;key:string;format:CurvePublicationFormat} & (
  {type:"result";text:string}|{type:"error";message:string}|{type:"progress";phase:string});
export const CURVE_PUBLICATION_LIMITS={inputBytes:32*1024*1024,outputBytes:16*1024*1024,pdfLayoutBytes:4*1024*1024,timeoutMs:45_000,nodes:250_000} as const;

/** Bound structured-clone input without serializing the publication on the UI thread. */
export function checkCurvePublicationInput(input:unknown):void {
  const pending:unknown[]=[input],seen=new WeakSet<object>();let bytes=0,nodes=0;
  while(pending.length){
    const value=pending.pop();
    if(typeof value==="string")bytes+=value.length*2;
    else if(value&&typeof value==="object"&&!seen.has(value)){
      seen.add(value);if(++nodes>CURVE_PUBLICATION_LIMITS.nodes)throw new Error("Publication input exceeds its object budget. Export fewer sources or studies.");
      if(ArrayBuffer.isView(value))bytes+=value.byteLength;
      else if(value instanceof ArrayBuffer)bytes+=value.byteLength;
      else{bytes+=32;for(const [key,child] of Object.entries(value)){bytes+=key.length*2+8;pending.push(child);}}
    }else bytes+=8;
    if(bytes>CURVE_PUBLICATION_LIMITS.inputBytes)throw new Error("Publication input exceeds 32 MiB. Export fewer sources or studies.");
  }
}
