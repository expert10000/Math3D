import {useEffect,useRef,useState} from "react";
import type {ReportComputeInput} from "./reportComputation";
import type {GeometryEvidenceField} from "./evidenceLayers";
import {ContinuousPathQueue} from "./continuousPathQueue";
export function useEvidenceWorker(onReady:(field:GeometryEvidenceField)=>void){
  const callback=useRef(onReady);callback.current=onReady;
  const worker=useRef<Worker|null>(null),queue=useRef<ContinuousPathQueue|null>(null);
  if(!queue.current)queue.current=new ContinuousPathQueue(async request=>(await import("../services/geodesicSurfacePathClient")).runGeodesicSurfacePath(request));
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const cancel=()=>{worker.current?.terminate();worker.current=null;queue.current?.cancel();setBusy(false);};
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;queue.current?.cancel();},[]);
  const start=(input:ReportComputeInput)=>{
    cancel();setError("");setBusy(true);
    const job=new Worker(new URL("./reportComputationWorker.ts",import.meta.url),{type:"module"});worker.current=job;
    job.onmessage=event=>{
      if(worker.current!==job)return;
      if(event.data.stage==="continuous-path-request"){
        callback.current(event.data.field);
        void queue.current!.submit(event.data.request).then(response=>{
          if(worker.current===job&&response)job.postMessage({type:"continuous-path-result",id:input.id,response});
        });return;
      }
      job.terminate();worker.current=null;setBusy(false);
      if(event.data.error)setError(event.data.error);else callback.current(event.data.field);
    };
    job.onerror=event=>{if(worker.current!==job)return;cancel();setError(event.message||"Evidence worker failed.");};
    job.postMessage({...input,evidenceOnly:true});
  };
  return{start,cancel,busy,error};
}
