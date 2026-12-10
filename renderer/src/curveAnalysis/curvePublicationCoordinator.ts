import { checkCurvePublicationInput, CURVE_PUBLICATION_LIMITS, type CurvePublicationRequest, type CurvePublicationMessage } from "./curvePublicationProtocol";
export type CurvePublicationWorkerLike={onmessage:((event:MessageEvent<CurvePublicationMessage>)=>void)|null;onerror:((event:Event)=>void)|null;
  onmessageerror:((event:MessageEvent)=>void)|null;postMessage:(request:CurvePublicationRequest)=>void;terminate:()=>void};
export type CurvePublicationOutcome={state:"ready";text:string}|{state:"cancelled"|"stale"|"superseded"|"failed"|"timed-out";message:string};
type Pending={request:CurvePublicationRequest;worker:CurvePublicationWorkerLike|null;timer:ReturnType<typeof setTimeout>|null;resolve:(result:CurvePublicationOutcome)=>void};
export class CurvePublicationCoordinator{
  private active:Pending|null=null;private sequence=0;
  private readonly factory:()=>CurvePublicationWorkerLike;private readonly currentKey:()=>string;
  constructor(factory:()=>CurvePublicationWorkerLike,currentKey:()=>string){this.factory=factory;this.currentKey=currentKey;}
  submit(input:Omit<CurvePublicationRequest,"requestId">,options:{timeoutMs?:number;onProgress?:(phase:string)=>void}={}){
    this.cancel("superseded");let resolve!:(result:CurvePublicationOutcome)=>void;
    const promise=new Promise<CurvePublicationOutcome>(done=>{resolve=done;});
    const request={...input,requestId:`curve-publication:${++this.sequence}`},pending:Pending={request,worker:null,timer:null,resolve};this.active=pending;
    const fail=(message:string)=>{if(this.active===pending)this.finish(pending,{state:"failed",message});};
    try{
      if(request.key!==this.currentKey())this.cancel("stale");
      else{
        checkCurvePublicationInput(request.input);
        const captured=structuredClone(request),worker=this.factory();pending.worker=worker;
        worker.onmessage=event=>{
          if(this.active!==pending)return;const message=event.data;
          if(!message||message.requestId!==request.requestId)return;
          if(this.currentKey()!==request.key){this.cancel("stale");return;}
          if(message.key!==request.key||message.format!==request.format){fail("Publication worker returned a mismatched report or format.");return;}
          if(message.type==="progress"){options.onProgress?.(message.phase);return;}
          if(message.type==="error"){fail(message.message);return;}
          if(message.type!=="result"||typeof message.text!=="string"||message.text.length>CURVE_PUBLICATION_LIMITS.outputBytes){fail("Publication worker returned invalid or oversized output.");return;}
          this.finish(pending,{state:"ready",text:message.text});
        };
        worker.onerror=()=>fail("Publication worker could not start or format this report. Retry the export.");
        worker.onmessageerror=()=>fail("Publication worker returned unreadable data. Retry the export.");
        pending.timer=setTimeout(()=>{if(this.active===pending)this.finish(pending,{state:"timed-out",message:"Publication formatting exceeded its deadline. Export fewer sources or studies, then retry."});},options.timeoutMs??CURVE_PUBLICATION_LIMITS.timeoutMs);
        worker.postMessage(captured);
      }
    }catch(error){fail(`Publication formatting could not start: ${String(error)}`);}
    return{promise,cancel:()=>{if(this.active===pending)this.cancel();}};
  }
  cancel(state:"cancelled"|"stale"|"superseded"="cancelled"){
    if(this.active)this.finish(this.active,{state,message:state==="stale"?"Publication changed; the old formatting job was discarded.":state==="superseded"?"A newer export superseded this formatting job.":"Publication formatting cancelled. No export was sent."});
  }
  dispose(){this.cancel();}
  private finish(pending:Pending,result:CurvePublicationOutcome){
    if(pending.timer!==null)clearTimeout(pending.timer);
    if(pending.worker){pending.worker.onmessage=null;pending.worker.onerror=null;pending.worker.onmessageerror=null;pending.worker.terminate();}
    this.active=null;pending.resolve(result);
  }
}
export const createCurvePublicationCoordinator=(key:()=>string)=>new CurvePublicationCoordinator(
  ()=>new Worker(new URL("../workers/curvePublicationWorker.ts",import.meta.url),{type:"module"}) as unknown as CurvePublicationWorkerLike,key);
