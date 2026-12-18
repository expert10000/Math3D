import {EventEmitter} from "node:events";
import path from "node:path";
import {invokeWorker,cancelWorker} from "../../src/main/ipc/mathWorker";
import {type MathBridge,type Provider} from "../../packages/core/src/mathExecution";
import {local,providers,type Inventory,type Policy} from "../../renderer/src/kernel/mathRuntime";

export async function host(policy:Policy,signal:AbortSignal){
  const owner=Object.assign(new EventEmitter(),{id:0});
  const root=path.resolve(__dirname,"../..");
  const inventory:Inventory={...local};
  const permission=process.env.MATH3D_ALLOW_WOLFRAM==="1"?policy:undefined;
  const bridge:MathBridge={
    async probe(p){
      try{
        const version=await invokeWorker(owner,root,false,p,"probe-"+p,{method:"probe"},false,permission);
        if(typeof version!=="string"||!version.trim()||version.length>80)throw Error("Invalid version");
        return {available:true,version};
      }catch(e){return {available:false,version:"",reason:String(e)};}
    },
    async run(p,id,input){signal.throwIfAborted();return invokeWorker(owner,root,false,p,id,input,false,permission);},
    async cancel(id){cancelWorker(owner.id,id);},
  };
  signal.throwIfAborted();
  signal.addEventListener("abort",()=>owner.emit("destroyed"),{once:true});
  const selected:Provider[]=policy.provider==="auto"||policy.verify?providers:[policy.provider];
  for(const p of selected){
    if(p==="native"||p==="wolfram"&&(policy.offline||policy.openSource||process.env.MATH3D_ALLOW_WOLFRAM!=="1"))continue;
    inventory[p]=await bridge.probe(p);
    signal.throwIfAborted();
  }
  return {inventory,bridge,signal};
}
