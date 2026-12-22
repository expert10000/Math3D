import { useState } from "react";
import type { ClosedMeshVolume, Graph2DAuthoringAction } from "@math3d/core";
import { profileMetrics, type ProfileMetric } from "./profileMetrics";
import { closedMeshSeries, closedMeshAction, closedMeshCsv } from "./closedMeshSeries";
import { pointTableStore } from "./pointTableStore";
import { planeDownload } from "./PlaneActions";
import { meshNumber } from "../components/ClosedMeshDiagnostics";
export function ClosedMeshChart({report, index, select, metric, setMetric, commit}: {
  report:ClosedMeshVolume; index:number; select:(n:number)=>void; metric:ProfileMetric; setMetric:(m:ProfileMetric)=>void;
  commit?:(a:Graph2DAuthoringAction)=>void;
}) {
  const points=closedMeshSeries(report,metric), peak=Math.max(1e-300,...points.map(p=>p.y??0));
  const [message,tell]=useState("");
  const x=(t:number)=>38+286*(t-report.min)/(report.max-report.min);
  const y=(v:number)=>116-100*v/peak;
  return <section aria-label="Closed mesh profile">
    <label>Mesh profile quantity <select aria-label="Closed mesh profile quantity" value={metric} onChange={e=>{setMetric(e.target.value as ProfileMetric);tell("");}}>
      {Object.entries(profileMetrics).map(([m,label])=><option key={m} value={m}>{label}</option>)}
    </select></label>
    <svg role="img" aria-label="Closed mesh slice profile" viewBox="0 0 344 153" style={{width:"100%",maxHeight:235}}>
      <g fill="currentColor" fontSize="10">
        <path d="M38 12 V116 H324" fill="none" stroke="currentColor" opacity=".6" />
        <text x="34" y="119" textAnchor="end">0</text><text x="38" y="10">{meshNumber(peak)}</text>
        <text x="38" y="130">{meshNumber(report.min)}</text><text x="324" y="130" textAnchor="end">{meshNumber(report.max)}</text>
        <text x="181" y="147" textAnchor="middle">{metric==="cumulative"?"Upper slab boundary":"Midpoint offset"} (u, relative origin)</text>
      </g>
      {points.map((p,i)=>{
        const prior=points[i-1];
        return <g key={i}>
          {prior?.y!==undefined&&prior.y!==null&&p.y!==null&&<line x1={x(prior.x)} x2={x(p.x)} y1={y(prior.y)} y2={y(p.y)} stroke="currentColor" opacity=".65"/>}
          {p.y!==null && <circle data-testid="closed-mesh-sample" cx={x(p.x)} cy={y(p.y)} r={index===i?4.5:2.5} fill={index===i?"#ea8d30":"#148675"} onClick={()=>select(i)}><title>Slab {i+1} · {meshNumber(p.y)}</title></circle>}
        </g>;
      })}
    </svg>
    <p>{points[index] && meshNumber(points[index].y)} · {profileMetrics[metric]}</p>
    {commit&&<button type="button" onClick={()=>{try{commit(closedMeshAction(report,metric,pointTableStore));tell("Closed mesh profile added to Graph");}catch(e){tell((e as Error).message);}}}>Plot closed mesh profile in Graph</button>}{" "}
    <button type="button" onClick={()=>planeDownload("closed-mesh-profile.csv",closedMeshCsv(report),"text/csv")}>Download mesh profile CSV</button>
    {message&&<p role="status">{message}</p>}
  </section>;
}
