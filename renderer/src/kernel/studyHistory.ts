import {structuralHash} from "@math3d/core";
export type StudyEntry={id:string;time:number;operation:string;engine:string;status:string;input:string;result:string};
const key="math3d.kernel.session.v1",limit=50;
export function readStudyEntries(raw:string):StudyEntry[]{
  try{
    if(raw.length>900000)return [];
    const data=JSON.parse(raw);
    if(!Array.isArray(data)||data.length>limit)return [];
    return data.filter(e=>{
      if(!e||!Number.isSafeInteger(e.time)||e.time<0||e.time>8640000000000000||
        ![e.operation,e.engine,e.status,e.input,e.result].every(x=>typeof x==="string"&&x.length<=12500))return false;
      const {id,...body}=e;
      return id===structuralHash(body);
    });
  }catch{return [];}
}
function initial(){
  try{return readStudyEntries(window.sessionStorage.getItem(key)??"[]");}catch{return [];}
}
let entries=initial();
const listeners=new Set<()=>void>();
export const studySnapshot=()=>entries;
export function subscribeStudies(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
function update(next:StudyEntry[]){
  entries=next;
  while(JSON.stringify(entries).length>900000)entries.pop();
  try{
    if(entries.length)window.sessionStorage.setItem(key,JSON.stringify(entries));
    else window.sessionStorage.removeItem(key);
  }catch{/* Memory history remains usable in restricted browser profiles. */}
  listeners.forEach(fn=>fn());
}
export const clearStudies=()=>update([]);
const describe=(value:unknown)=>{
  const text=JSON.stringify(value,(_,v)=>typeof v==="bigint"?String(v):v,2)??"";
  return text.length>12000?text.slice(0,12000)+"… [summary truncated]":text;
};
export function recordStudy(operation:string,input:unknown,result:unknown,status="completed",engine="Native"){
  const body={time:Date.now(),operation,engine,status,input:describe(input),result:describe(result)};
  const id=structuralHash(body);
  update([{...body,id},...entries.filter(e=>e.id!==id)].slice(0,limit));
}
