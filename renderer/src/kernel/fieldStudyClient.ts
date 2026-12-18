import {checkFieldInput, type FieldInput,type FieldReply,type FieldResult} from "./fieldStudy";
type Port={onmessage:((event:MessageEvent<FieldReply>)=>void)|null;onerror:((event:ErrorEvent)=>void)|null;
  postMessage:(value:FieldInput)=>void;terminate:()=>void};
export type FieldDelivery={result:FieldResult;transferMs:number;elapsedMs:number;cached:boolean};

// At most one refinement in flight. Guard the message queue even after termination.
export function fieldStudyClient(create:()=>Port=()=>new Worker(new URL("../workers/fieldStudyWorker.ts",import.meta.url),{type:"module"})){
  let ticket=0,worker:Port|undefined;
  const cache=new Map<string,FieldResult>();
  const key=({domain,n,orientation}:FieldInput)=>[domain,n,orientation].join("/");
  function cancel(){ticket++;worker?.terminate();worker=undefined;}
  function run(input:FieldInput,accept:(reply:FieldDelivery)=>void,fail:(message:string)=>void,force=false){
    cancel();
    const id=ticket,start=performance.now();
    const reject=(message:string)=>{if(id===ticket){cancel();fail(message);}};
    try{
      checkFieldInput(input);
      const signature=key(input),hit=cache.get(signature);
      if(hit&&!force){
        queueMicrotask(()=>{
          if(id===ticket)accept({result:structuredClone(hit),transferMs:0,elapsedMs:performance.now()-start,cached:true});
        });
        return;
      }
      const port=worker=create();
      port.onerror=e=>reject(e.message||"Field worker failed.");
      port.onmessage=({data})=>{
        if(id!==ticket)return;
        if("error" in data){reject(data.error);return;}
        const {result,sent}=data,now=performance.now();
        if(key(result.input)!==signature){reject("Field parameters changed.");return;}
        cancel();
        cache.delete(signature);
        if(cache.size>=2)cache.delete(cache.keys().next().value!);
        cache.set(signature,structuredClone(result));
        accept({result,transferMs:Math.max(0,performance.timeOrigin+now-sent),elapsedMs:now-start,cached:false});
      };
      port.postMessage(input);
    }catch(error){reject(String(error));}
  }
  return {run,cancel,cacheSize:()=>cache.size};
}
