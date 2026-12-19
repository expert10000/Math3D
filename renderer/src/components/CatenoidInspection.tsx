import {useState} from "react";
import {compareVertexCurvature} from "../mesh/quadraticCurvature";
import {bindCatenoidMesh} from "../kernel/catenoidMesh";
import {inspectCatenoid,type CatenoidReport} from "../kernel/catenoidInspection";

export function CatenoidInspection({report:r,index,select}:{report:CatenoidReport;index:number;select:(i:number)=>void}){
  const [fit,setFit]=useState<ReturnType<typeof compareVertexCurvature>["rows"][number]>();
  const {azimuth:n,axial:m,radius:a}=r.study;
  const maximum=Math.max(1e-14,...r.rows.map(row=>Math.abs(row.errors?.K??0)));
  const plots=["Chart · u, v","Mesh · oblique projection","Signed K error · vertex order"];
  return <>
    <label>Linked vertex <input type="range" min={0} max={r.rows.length-1} value={index}
      onChange={e=>select(Number(e.target.value))}/> {index}</label>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:8}}>
      {plots.map((label,plot)=>{
        const points=r.rows.map(({locator:l,errors})=>{
          const x=a*Math.cosh(l.v/a)*Math.cos(l.u),y=a*Math.cosh(l.v/a)*Math.sin(l.u);
          return plot===0?[8+184*l.column/(n-1),112-104*l.ring/m]:
            plot===1?[100+52*x/a,60-34*l.storedV/a+15*y/a]:
            [8+184*l.index/(r.rows.length-1),60-48*(errors?.K??0)/maximum];
        });
        return <div key={label}>{label}
          <svg viewBox="0 0 200 120" aria-label={label} style={{width:"100%",cursor:"pointer"}}>
            {plot===1&&<path fill="none" stroke="currentColor" opacity=".3" strokeWidth=".55"
              d={points.map((p,i)=>"M"+p+"L"+points[(i+1)%n?i+1:i+1-n]+(i>=n?"M"+p+"L"+points[i-n]:"")).join("")}/>}
            {plot===2&&<path stroke="currentColor" opacity=".45" d="M8 60H192"/>}
            {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={n===16?2:1.2}
              fill={r.rows[i].errors?"#189cbb":"#9b907e"} onClick={()=>select(i)}/>)}
            <circle cx={points[index][0]} cy={points[index][1]} r={4} fill="none" stroke="#f97316" strokeWidth={2} pointerEvents="none"/>
          </svg>
        </div>;
      })}
    </div>
    <button type="button" onClick={()=>setFit(compareVertexCurvature(bindCatenoidMesh(r.study).mesh,[index],r.study.unit).rows[0])}>
      Fit local quadratic at vertex {index}</button>
    {fit?.index===index&&<p>One ring · {fit.neighbours.length} neighbours · condition {fit.condition?.toPrecision(4)??"unavailable"}
      {fit.fit&&<> · K {fit.fit.K.toPrecision(6)} {r.study.units.K} · H {fit.fit.H.toPrecision(6)} {r.study.units.H}</>}
      {fit.reason&&" · "+fit.reason}</p>}
    <p>Grey vertices are excluded. The orange ring marks the selection in all three views.</p>
    <p style={{whiteSpace:"pre-line"}}>{inspectCatenoid(r,index).text}</p>
  </>;
}
