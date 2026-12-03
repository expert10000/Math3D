import {useEffect,useRef,useState} from "react";
import type {ReportComputeInput} from "./reportComputation";
import type {GeometryEvidenceField} from "./evidenceLayers";
export function useEvidenceWorker(onReady:(field:GeometryEvidenceField)=>void){
  const callback=useRef(onReady);callback.current=onReady;
  const worker=useRef<Worker|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const cancel=()=>{worker.current?.terminate();worker.current=null;setBusy(false);};
  useEffect(()=>()=>worker.current?.terminate(),[]);
  const start=(input:ReportComputeInput)=>{
    cancel();setError("");setBusy(true);
    const job=new Worker(new URL("./reportComputationWorker.ts",import.meta.url),{type:"module"});worker.current=job;
    job.onmessage=event=>{job.terminate();if(worker.current!==job)return;worker.current=null;setBusy(false);
      if(event.data.error)setError(event.data.error);else callback.current(event.data.field);};
    job.onerror=event=>{cancel();setError(event.message||"Evidence worker failed.");};
    job.postMessage({...input,evidenceOnly:true});
  };
  return{start,cancel,busy,error};
}
