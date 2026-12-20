import {useState} from "react";
import type {CurvePoint} from "@math3d/core";
import {compareFits} from "../curveAnalysis/fitComparison";
import {readArchivedFit} from "../curveAnalysis/curveFitRecheck";
import type {CanonicalCurveDefinition} from "../curveAnalysis/contracts";

const fmt=(x:number|null)=>x===null?"Unavailable":String(+x.toPrecision(6));
export function SplineFitComparison({definition}:{definition:CanonicalCurveDefinition}){
  const [fits,show]=useState<ReturnType<typeof compareFits>>(),[id,select]=useState(1),[error,warn]=useState("");
  return <details><summary>Compare parameterizations</summary>
    <button type="button" onClick={()=>{
      try{
        const {points,spline,tolerance}=readArchivedFit(definition);
        if(!Array.isArray(points))throw Error("Missing observations");
        const result=compareFits(points as CurvePoint[],{id:spline.id,name:spline.name,dimension:spline.dimension,degree:spline.degree,
          closed:spline.closed,controlPoints:spline.controlPoints.length,tolerance},definition.units.position);
        show(result);select(result[0].worst.id);warn("");
      }catch(e){warn(String(e));}
    }}>Refit archived rows</button>
    {error&&<p role="alert">{error}</p>}
    {fits&&<><p>Endpoint-constrained fits · equal weights · Euclidean residual at each fit’s own parameter. G1 matches direction. C1 also matches derivative magnitude.</p>
    <label>Observation {id}<input type="range" min={1} max={fits[0].rows.length} value={id} onChange={e=>select(+e.target.value)}/></label>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,180px),1fr))",gap:8}}>
    {fits.map(({spacing,rows,worst,rms})=>{
      const r=rows[id-1];
      return <section key={spacing}><strong>{spacing}</strong>
        <p>RMS {fmt(rms)} · max {fmt(worst.error)} {r.units}</p>
        <button type="button" onClick={()=>select(worst.id)}>Worst row {worst.id}</button>
        <svg viewBox="0 0 202 64" aria-label={spacing+" residual comb"} role="img">
          <path stroke="currentColor" d={rows.map((p,i)=>"M"+(1+200*i/(rows.length-1))+" 62v-"+(60*p.error/(worst.error||1))).join("")}/>
          <path stroke="#e47421" strokeWidth="2" d={"M"+(1+200*(id-1)/(rows.length-1))+" 0v64"}/>
        </svg>
        <p>t = {fmt(r.t)} · row {r.id} ({r.source.map(fmt).join(", ")})</p>
        <p>Fit ({r.fitted.map(fmt).join(", ")}) · Δ ({r.residual.map(fmt).join(", ")}) {r.units}</p>
        <p>Spatial κ {fmt(r.spatial)} · XY κ {fmt(r.projected)}</p>
      </section>;
    })}</div></>}
  </details>;
}
