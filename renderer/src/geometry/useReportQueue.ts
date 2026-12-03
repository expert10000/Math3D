import { useEffect, useRef, useState } from "react";
import type { ReportComputeInput, ReportSection } from "./reportComputation";
import type { GeometryAnalysisResult } from "./analysisInfrastructure";
import type { GeometryAnalysisPayload } from "./analysisPipeline";

export type ReportQueueItem = {id:string;sourceId:string;label:string;section:ReportSection;status:"queued"|"running"|"complete"|"failed"|"cancelled";error?:string};
export function useReportQueue(args:{prepare:(id:string,section:ReportSection)=>ReportComputeInput;
  publish:(input:ReportComputeInput,result:GeometryAnalysisResult<GeometryAnalysisPayload>)=>void;
  fail?:(input:ReportComputeInput,error:string)=>void}) {
  const callbacks=useRef(args); callbacks.current=args;
  const [items,setItems]=useState<ReportQueueItem[]>([]);
  const [busy,setBusy]=useState(false);
  const active=useRef<{worker:Worker|null;cancel:()=>void}|null>(null);
  const cancel=()=>{
    active.current?.cancel(); active.current?.worker?.terminate(); active.current=null;
    setItems(previous=>previous.map(item=>item.status==="queued"||item.status==="running"?{...item,status:"cancelled"}:item));
    setBusy(false);
  };
  useEffect(()=>()=>{active.current?.cancel();active.current?.worker?.terminate();},[]);
  const start=async(sources:readonly {id:string;label:string}[],sections:readonly ReportSection[])=>{
    if(active.current||!sources.length) return;
    const plan=sources.flatMap(source=>sections.map(section=>({id:crypto.randomUUID(),sourceId:source.id,label:source.label,section,status:"queued" as const})));
    setItems(plan); setBusy(true);
    let cancelled=false;
    let abortStep:()=>void=()=>{};
    const run={worker:null as Worker|null,cancel:()=>{cancelled=true;abortStep();}}; active.current=run;
    const update=(id:string,patch:Partial<ReportQueueItem>)=>setItems(previous=>previous.map(item=>item.id===id?{...item,...patch}:item));
    try { for(const item of plan){
      if(cancelled) break;
      update(item.id,{status:"running"});
      let input:ReportComputeInput|null=null;
      try {
        input=callbacks.current.prepare(item.sourceId,item.section);
        input.id=item.id;
        const result=await new Promise<GeometryAnalysisResult<GeometryAnalysisPayload>>((resolve,reject)=>{
          const worker=new Worker(new URL("./reportComputationWorker.ts",import.meta.url),{type:"module"}); run.worker=worker;
          abortStep=()=>reject(new Error("Cancelled"));
          worker.onmessage=event=>{worker.terminate();run.worker=null; event.data.error?reject(new Error(event.data.error)):resolve(event.data.result);};
          worker.onerror=event=>{worker.terminate();run.worker=null;reject(new Error(event.message||"Analysis worker failed."));};
          worker.postMessage(input);
        });
        if(cancelled) break;
        callbacks.current.publish(input,result);
        update(item.id,{status:"complete"});
      } catch(error) {run.worker?.terminate();run.worker=null;if(!cancelled) {
        const message=error instanceof Error?error.message:String(error);
        if(input)callbacks.current.fail?.(input,message);
        update(item.id,{status:"failed",error:message});
      }}
    }} finally {if(active.current===run){active.current=null;setBusy(false);}}
  };
  return {items,busy,start,cancel};
}
