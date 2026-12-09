import {computeGeometryColorField} from "./surfaceColorFields";
import { computeGeometryReportJob, type ReportComputeInput } from "./reportComputation";
import {computeGeometryEvidenceField} from "./evidenceLayers";
self.onmessage=(event:MessageEvent<ReportComputeInput>)=>{
  try { self.postMessage(event.data.evidenceOnly?{id:event.data.id,field:event.data.colorBy?computeGeometryColorField(event.data):computeGeometryEvidenceField({...event.data,basis:event.data.options.basis==="mesh"?"mesh":"object"})}:{id:event.data.id,result:computeGeometryReportJob(event.data)}); }
  catch(error) { self.postMessage({id:event.data.id,error:error instanceof Error?error.message:String(error)}); }
};
