import {exportFieldProject,replayFieldProject} from "../projects/fieldStudyProject";
import {fieldBuffers,type FieldResult} from "../kernel/fieldStudy";
export type ProjectTask={file:File}|{result:FieldResult;index:number};
export type ProjectReply={raw:string}|{result:FieldResult;index:number;sent:number}|{error:string};
const worker=self as unknown as {postMessage:(reply:ProjectReply,transfer:Transferable[])=>void};
self.onmessage=async({data}:MessageEvent<ProjectTask>)=>{
  try{
    if("file" in data){
      const restored=replayFieldProject(await data.file.text());
      worker.postMessage({...restored,sent:performance.timeOrigin+performance.now()},fieldBuffers(restored.result));
    }else worker.postMessage({raw:exportFieldProject(data.result,data.index)},[]);
  }catch(error){worker.postMessage({error:String(error)},[]);}
};
