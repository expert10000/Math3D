/// <reference lib="webworker" />
import { executeCurvePublication } from "../curveAnalysis/curvePublicationExecution";
import type { CurvePublicationMessage, CurvePublicationRequest } from "../curveAnalysis/curvePublicationProtocol";
const scope=self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage=(event:MessageEvent<CurvePublicationRequest>)=>{
  const {requestId,key,format}=event.data;
  const post=(value:CurvePublicationMessage)=>scope.postMessage(value);
  try{
    post({type:"progress",requestId,key,format,phase:`Formatting ${format.toUpperCase()} publication`});
    post({type:"result",requestId,key,format,text:executeCurvePublication(event.data)});
  }catch(error){post({type:"error",requestId,key,format,message:String(error)});}
};
