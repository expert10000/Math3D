import { useCallback,useEffect,useRef,useState } from "react";
import { createCurvePublicationCoordinator, type CurvePublicationCoordinator } from "../curveAnalysis/curvePublicationCoordinator";
import type { CurvePublicationFormat,CurvePublicationInput } from "../curveAnalysis/curvePublicationProtocol";

export function useCurvePublication(scope:unknown){
  const identity=useRef(scope),version=useRef(0);if(identity.current!==scope){identity.current=scope;version.current++;}
  const mounted=useRef(true),generation=useRef(0),coordinator=useRef<CurvePublicationCoordinator|null>(null),pending=useRef(false);
  if(!coordinator.current)coordinator.current=createCurvePublicationCoordinator(()=>String(version.current));
  const [status,setStatus]=useState({state:"idle",phase:"",message:""});
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;coordinator.current?.dispose();};},[]);
  useEffect(()=>{if(pending.current)coordinator.current?.cancel("stale");},[scope]);
  const run=useCallback(async(input:CurvePublicationInput,format:CurvePublicationFormat):Promise<string|null>=>{
    const token=++generation.current;pending.current=true;setStatus({state:"running",phase:"Preparing publication",message:""});
    const job=coordinator.current!.submit({key:String(version.current),input,format},{onProgress:phase=>{
      if(mounted.current&&generation.current===token)setStatus({state:"running",phase,message:""});
    }});
    const result=await job.promise;
    if(!mounted.current||generation.current!==token)return null;
    pending.current=false;setStatus({state:result.state,phase:"",message:result.state==="ready"?"":result.message});
    return result.state==="ready"?result.text:null;
  },[]);
  const cancel=useCallback(()=>coordinator.current?.cancel(),[]);
  const isCurrent=useCallback((key:string)=>mounted.current&&key===String(version.current),[]);
  return{run,cancel,isCurrent,key:String(version.current),busy:status.state==="running",...status};
}
export function CurvePublicationStatus({job,testId="curve-publication-status"}:{job:ReturnType<typeof useCurvePublication>;testId?:string}){
  return <div data-testid={testId} data-state={job.state} aria-live="polite">
    {job.busy&&<><span>{job.phase}</span><button type="button" data-testid="curve-publication-cancel" onClick={job.cancel}>Cancel publication formatting</button></>}
    {job.message&&<p>{job.message}</p>}
  </div>;
}
export function downloadCurvePublication(name:string,text:string,type:string){
  const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
