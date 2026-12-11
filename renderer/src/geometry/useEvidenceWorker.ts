import {useEffect,useRef,useState} from "react";
import type {ReportComputeInput} from "./reportComputation";
import type {GeometryEvidenceField} from "./evidenceLayers";
import type {SurfaceColorConfig} from "./surfaceColorTypes";
import {ContinuousPathQueue} from "./continuousPathQueue";
import {mergeDistanceTarget,type DistanceTargetPatch} from "./distanceSourceSession";
import type {GeodesicSurfacePathRequest} from "@math3d/core";

type DestinationQuery={id:string;config:SurfaceColorConfig};
type EvidenceJob={worker:Worker;id:string;sourceKey:string|null;base:GeometryEvidenceField|null;queuedTarget:DestinationQuery|null};
const sendTarget=(job:EvidenceJob,target:DestinationQuery)=>{
  job.id=target.id;
  job.queuedTarget=null;
  job.worker.postMessage({type:"distance-target",...target});
};
type NativeRequest=Omit<GeodesicSurfacePathRequest,"jobId">;

export function useEvidenceWorker(onReady:(field:GeometryEvidenceField)=>void){
  const callback=useRef(onReady);callback.current=onReady;
  const active=useRef<EvidenceJob|null>(null),queue=useRef<ContinuousPathQueue|null>(null);
  if(!queue.current)queue.current=new ContinuousPathQueue(async request=>(await import("../services/geodesicSurfacePathClient")).runGeodesicSurfacePath(request));
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const cancel=()=>{active.current?.worker.terminate();active.current=null;queue.current?.cancel();setBusy(false);};
  useEffect(()=>()=>{active.current?.worker.terminate();active.current=null;queue.current?.cancel();},[]);
  const start=(input:ReportComputeInput,sourceKey:string|null=null)=>{
    cancel();setError("");setBusy(true);
    const worker=new Worker(new URL("./reportComputationWorker.ts",import.meta.url),{type:"module"});
    const job:EvidenceJob={worker,id:input.id,sourceKey,base:null,queuedTarget:null};active.current=job;
    const requestNative=(id:string,request:NativeRequest)=>{
      void queue.current!.submit(request).then(response=>{
        if(active.current===job&&job.id===id&&response)worker.postMessage({type:"continuous-path-result",id,response});
      });
    };
    worker.onmessage=event=>{
      if(active.current!==job||event.data.id!==job.id)return;
      if(event.data.stage==="distance-source"){
        job.base=event.data.field;
        if(job.queuedTarget)sendTarget(job,job.queuedTarget);
        else if(!event.data.hasTarget){setBusy(false);callback.current(job.base!);}
        return;
      }
      if(event.data.stage==="distance-target"&&job.base){
        callback.current(mergeDistanceTarget(job.base,event.data.patch as DistanceTargetPatch));
        if(event.data.request)requestNative(job.id,event.data.request);else setBusy(false);
        return;
      }
      if(job.queuedTarget){
        const next=job.queuedTarget;
        start({...input,id:next.id,colorBy:next.config});return;
      }
      if(event.data.stage==="continuous-path-request"){
        callback.current(event.data.field);
        requestNative(job.id,event.data.request);return;
      }
      worker.terminate();active.current=null;setBusy(false);
      if(event.data.error)setError(event.data.error);else callback.current(event.data.field);
    };
    worker.onerror=event=>{if(active.current!==job)return;cancel();setError(event.message||"Evidence worker failed.");};
    worker.postMessage({...input,evidenceOnly:true,reuseDistanceSource:!!sourceKey});
  };
  const retainSource=(sourceKey:string|null)=>{
    if(!sourceKey||active.current?.sourceKey!==sourceKey)cancel();
    else queue.current?.cancel();
  };
  const retarget=(id:string,sourceKey:string|null,config:SurfaceColorConfig)=>{
    const job=active.current;
    if(!sourceKey||job?.sourceKey!==sourceKey)return false;
    queue.current?.cancel();setError("");setBusy(true);
    if(job.base)sendTarget(job,{id,config});else job.queuedTarget={id,config};
    return true;
  };
  return{start,cancel,retainSource,retarget,busy,error};
}
