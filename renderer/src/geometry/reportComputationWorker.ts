import { computeGeometryReportJob, type ReportComputeInput } from "./reportComputation";
self.onmessage=(event:MessageEvent<ReportComputeInput>)=>{
  try { self.postMessage({id:event.data.id,result:computeGeometryReportJob(event.data)}); }
  catch(error) { self.postMessage({id:event.data.id,error:error instanceof Error?error.message:String(error)}); }
};
