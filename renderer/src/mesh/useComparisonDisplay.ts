import {useEffect,useMemo} from "react";
import ComparisonWorker from "../workers/comparisonDisplayWorker.ts?worker&inline";
import type {ComparisonDisplay,ComparisonInput,ComparisonStage} from "./comparisonDisplayModel";

type Source=Omit<ComparisonInput,"indices"> & {indices?:ArrayLike<number>|null};
type Job={owners:Set<ComparisonDisplay>; data:Partial<ComparisonDisplay>; worker:Worker|null; done:boolean};
const sources=new WeakMap<Float32Array,WeakMap<Uint32Array,Job>>();
function retain(source:ComparisonInput, display:ComparisonDisplay) {
  let index=sources.get(source.positions);
  if(!index){index=new WeakMap();sources.set(source.positions,index);}
  let found=index.get(source.indices);
  if(!found){
    const worker=new ComparisonWorker();
    const job:Job={owners:new Set(),data:{},worker,done:false};
    found=job;
    index.set(source.indices,job);
    function finish(){
      worker.terminate();
      job.worker=null;
      job.done=true;
    }
    worker.onmessage=({data}:MessageEvent<ComparisonStage>)=>{
      if(!job.worker)return;
      if(data.kind==="error"){job.data.error=data.message;finish();}
      else if(data.kind==="exact"){
        job.data.tree=data.tree;
        job.data.normals=data.normals;
        finish();
      }else job.data[data.kind]=data.tier;
      for(const owner of job.owners)Object.assign(owner,job.data);
    };
    worker.onerror=()=>{
      job.data.error="Comparison preparation failed.";
      finish();
      for(const owner of job.owners)Object.assign(owner,job.data);
    };
    worker.postMessage(source);
  }
  const job=found;
  job.owners.add(display);
  Object.assign(display,job.data);
  return ()=>{
    job.owners.delete(display);
    if(job.owners.size===0 && !job.done){job.worker?.terminate();job.worker=null;index.delete(source.indices);}
  };
}
export function useComparisonDisplay(sources:readonly Source[], enabled=true) {
  const motion=useMemo(()=>({until:-Infinity,pointer:0}),[]);
  const states=useMemo(()=>sources.map(mesh=>enabled && mesh.indices instanceof Uint32Array && mesh.indices.length>24_000
    ? {motion} as ComparisonDisplay : undefined),[sources,enabled,motion]);
  useEffect(()=>{
    const cleanups=states.map((display,i)=>{
      const mesh=sources[i];
      if(display && mesh.indices instanceof Uint32Array) {
        return retain({positions:mesh.positions,indices:mesh.indices,normals:mesh.normals},display);
      }
    });
    return ()=>{for(const cleanup of cleanups)cleanup?.();};
  },[states,sources]);
  return states;
}
