import { useState } from "react";
import type { MeshReferenceComparison,Graph2DAuthoringAction } from "@math3d/core";
import { profileMetrics,type ProfileMetric } from "./profileMetrics";
import { meshReferenceSeries,meshReferenceAction,meshReferenceCsv,referenceModes,type ReferenceMode } from "./meshReferenceSeries";
import { planeDownload } from "./PlaneActions";
import { pointTableStore } from "./pointTableStore";
import { meshNumber } from "../components/ClosedMeshDiagnostics";
export function MeshReferenceChart({comparison,metric,index,select,commit,mode,setMode}:{mode:ReferenceMode;setMode:(m:ReferenceMode)=>void;comparison:MeshReferenceComparison;metric:ProfileMetric;index:number;select:(n:number)=>void;commit?:(a:Graph2DAuthoringAction)=>void}){
  const [message,setMessage]=useState("");
  const native=meshReferenceSeries(comparison,metric,"native"),ref=meshReferenceSeries(comparison,metric,"reference"),residual=meshReferenceSeries(comparison,metric,"residual");
  const series=mode==="residual"?[{points:residual,color:"#d97706",label:"Native − reference"}]:[{points:native,color:"#148675",label:"Native"},{points:ref,color:"#6959c7",label:"Reference"}];
  const values=series.flatMap(s=>s.points.flatMap(p=>p.y===null?[]:[p.y])),lo=Math.min(0,...values),hi=Math.max(0,...values),span=hi-lo||1;
  const xmin=native[0].x,xmax=native.at(-1)!.x;
  const x=(t:number)=>38+286*(t-xmin)/(xmax-xmin||1),y=(v:number)=>116-100*(v-lo)/span;
  return <section aria-label="Mesh comparison profile">
    <label>Plot / export series <select aria-label="Reference profile series" value={mode} onChange={e=>{setMode(e.target.value as ReferenceMode);setMessage("");}}>{referenceModes.map(m=><option key={m}>{m}</option>)}</select></label>
    <p>{series.map(s=>s.label).join(" / ")} · {profileMetrics[metric]}</p>
    <svg role="img" aria-label="Mesh comparison plot" viewBox="0 0 344 153" style={{width:"100%",maxHeight:235}}>
      <g fill="currentColor" fontSize="10"><path d="M38 12 V116 H324" fill="none" stroke="currentColor"/><text x="34" y="119" textAnchor="end">{meshNumber(lo)}</text><text x="38" y="10">{meshNumber(hi)}</text><text x="38" y="130">{meshNumber(xmin)}</text><text x="324" y="130" textAnchor="end">{meshNumber(xmax)}</text><text x="181" y="147" textAnchor="middle">{metric==="cumulative"?"Upper boundary":"Midpoint offset"} (u)</text></g>
      {series.map(s=><g key={s.label}>{s.points.map((p,i)=>{
        const prior=s.points[i-1];
        return <g key={i}>{prior&&prior.y!==null&&p.y!==null&&<line x1={x(prior.x)} x2={x(p.x)} y1={y(prior.y)} y2={y(p.y)} stroke={s.color}/>}
          {p.y!==null&&<circle cx={x(p.x)} cy={y(p.y)} r={index===i?4.5:2.5} fill={s.color} onClick={()=>select(i)}><title>{s.label} · slab {i+1} · {meshNumber(p.y)}</title></circle>}</g>;
      })}</g>)}
    </svg>
    <p data-testid="reference-profile-selected">{series.map(s=>s.label+": "+meshNumber(s.points[index].y)).join(" · ")}</p>
    {commit&&<button type="button" onClick={()=>{try{commit(meshReferenceAction(comparison,metric,mode,pointTableStore));setMessage("Mesh comparison added to Graph");}catch(e){setMessage((e as Error).message);}}}>Plot mesh comparison in Graph</button>}{" "}
    <button type="button" onClick={()=>planeDownload("mesh-reference-profile.csv",meshReferenceCsv(comparison,metric),"text/csv")}>Download comparison CSV</button>
    {message&&<p role="status">{message}</p>}
  </section>;
}
