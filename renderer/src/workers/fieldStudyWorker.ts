import {runFieldStudy,fieldBuffers,type FieldInput,type FieldReply} from "../kernel/fieldStudy";
const worker=self as unknown as {postMessage:(reply:FieldReply,transfer:Transferable[])=>void};
self.onmessage=({data}:MessageEvent<FieldInput>)=>{
  try{
    const result=runFieldStudy(data);
    worker.postMessage({result,sent:performance.timeOrigin+performance.now()},fieldBuffers(result));
  }catch(error){worker.postMessage({error:String(error)},[]);}
};
