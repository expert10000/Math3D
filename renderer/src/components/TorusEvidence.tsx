import React,{useEffect,useRef,useState} from "react";
import {atlasReferenceUrl} from "@math3d/core";
import type {TorusStudy} from "../kernel/mathTorus";
import {runtimeSnapshot} from "../kernel/mathPreferences";
import {compareProviders} from "../kernel/providerComparison";
import {parseOperation} from "../kernel/mathProviders";

type Field="K"|"H"|"k1"|"k2";
export function TorusEvidence({study,initial="K",onExport}:{study:TorusStudy;initial?:Field;onExport:(field:Field)=>void}){
  const [field,setField]=useState<Field>(initial);
  const [point,setPoint]=useState(0),[comparison,setComparison]=useState("");
  const job=useRef<AbortController|null>(null);
  useEffect(()=>()=>job.current?.abort(),[]);
  const peak=Math.max(1e-12,...study.field.map(cell=>Math.abs(cell[field]??0)));
  const selected=study.field[point],{R,r}=study.reference.parameters;
  async function compare(){
    job.current?.abort();
    const c=new AbortController();job.current=c;
    const {policy,inventory}=runtimeSnapshot();
    setComparison("Comparing…");
    try{
      const data=[];
      for(const sign of [1,-1]){
        const request=parseOperation(r+"*("+R+(sign===1?"+":"-")+r+")*x-"+sign,"rationalRoots","real");
        const response=await compareProviders(request,policy,inventory,window.mathExecution,c.signal);
        c.signal.throwIfAborted();
        data.push({cosV:sign,request,response});
      }
      setComparison(JSON.stringify(data,null,2));
    }catch(error){if(!c.signal.aborted)setComparison(String(error));}
  }
  return <section aria-label="Atlas torus evidence">
    <h4>Atlas torus · R = {R}, r = {r}</h4>
    <a target="_blank" rel="noopener noreferrer" href={atlasReferenceUrl(study.reference)}>Open Atlas reference</a>
    <button type="button" onClick={()=>onExport(field)}>Export Surface and Mesh project</button>
    <p>K = cos(v) / (r (R + r cos(v))) · Area {study.integral.area.toPrecision(9)}</p>
    <label>Curvature field<select value={field} onChange={e=>setField(e.target.value as typeof field)}>
      {["K","H","k1","k2"].map(k=><option key={k}>{k}</option>)}</select></label>
    <svg viewBox="0 0 170 170" role="img" aria-label="Torus parameter map" style={{width:"100%",maxWidth:360}}>
      {study.field.map((cell,i)=>{
        const x=cell[field];
        return <rect key={i} x={10*Math.floor(i/study.side)} y={10*(i%study.side)} width={10} height={10}
          fill={x===null?"#555":'hsl('+(x<0?215:12)+' 75% '+(96-54*Math.abs(x)/peak)+'%)'}
          onPointerEnter={()=>setPoint(i)} stroke={point===i?"black":"none"}/>;
      })}
    </svg>
    <p>Blue −{peak.toPrecision(4)} · white 0 · red +{peak.toPrecision(4)} · grey unavailable</p>
    <input aria-label="UV sample" type="range" min={0} max={study.field.length-1} value={point} onChange={e=>setPoint(+e.target.value)}/>
    <p>(u, v) = ({selected.point.map(n=>n.toFixed(3)).join(", ")}) · {field} = {selected[field]}</p>
    <p>Mesh sides {study.levels.map(l=>l.side).join(" → ")}</p>
    {study.refinement.map(level=><p key={level.field}>{level.field} RMSE · {level.rmse.map(n=>n.toPrecision(4)).join(" → ")}</p>)}
    <details><summary>Derivatives, metric, normals and verification</summary>
      <pre className="architecture-json">{JSON.stringify([study.samples,study.checks],null,2)}</pre></details>
    <button type="button" onClick={()=>void compare()}>Compare exact inner and outer curvature equations</button>
    <pre className="architecture-json">{comparison}</pre>
  </section>;
}
