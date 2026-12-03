import { useMemo, useState } from "react";
import type { GeometryReportEvidence } from "../geometry/geometryReport";
import { compareGeometryReports } from "../geometry/reportComparison";

export function GeometryReportComparison({saved,current,onFocus,before=0,after=-1,onPairChange}:{saved:readonly GeometryReportEvidence[];current:GeometryReportEvidence;onFocus:(id:string)=>void;before?:number;after?:number;onPairChange?:(before:number,after:number)=>void}){
  const setBefore=(value:number)=>onPairChange?.(value,after),setAfter=(value:number)=>onPairChange?.(before,value);
  const [showUnchanged,setShowUnchanged]=useState(false);
  const left=saved[before],right=after<0?current:saved[after];
  const comparison=useMemo(()=>left&&right?compareGeometryReports(left,right):null,[left,right]);
  if(!saved.length)return <div className="geometry-report-empty">Save a report to compare it with the live scene or another saved revision.</div>;
  const label=(snapshot:GeometryReportEvidence,index:number)=>`${index+1}. ${snapshot.scope.selectedObjectName??"Scene"} · ${new Date(snapshot.createdAt).toLocaleString()}`;
  return <section aria-label="Saved report comparison">
    <div className="geometry-report-section-head"><h3>Revision comparison</h3></div>
    <div className="geometry-report-comparison-select"><label>Before<select aria-label="Before" value={before} onChange={event=>setBefore(Number(event.target.value))}>
      {saved.map((snapshot,index)=><option value={index} key={index}>{label(snapshot,index)}</option>)}</select></label>
      <label>After<select aria-label="After" value={after} onChange={event=>setAfter(Number(event.target.value))}><option value={-1}>Live scene</option>
        {saved.map((snapshot,index)=><option value={index} key={index}>{label(snapshot,index)}</option>)}</select></label></div>
    <p className="geometry-report-muted">Deltas require matching source, method, parameters, basis and units. Saved values remain evidence of their recorded revision.</p>
    {comparison&&<>
      <h4>Changed sources · {comparison.sources.length}</h4>
      {comparison.sources.map(source=><button type="button" className="geometry-report-lineage" key={source.id}
        onClick={()=>onFocus(source.id)} disabled={!current.sources?.some(s=>s.id===source.id)}>
        <strong>{source.label}</strong><span>r{source.before??"absent"} → r{source.after??"absent"} · Highlight</span></button>)}
      <h4>Numeric evidence · {comparison.scalars.length}</h4>
      <label className="geometry-report-muted"><input type="checkbox" checked={showUnchanged} onChange={event=>setShowUnchanged(event.target.checked)}/> Show unchanged quantities</label>
      <div className="geometry-report-table-wrap"><table data-testid="geometry-report-deltas"><thead><tr><th>Object / quantity</th><th>Before</th><th>After</th><th>Δ</th></tr></thead>
        <tbody>{comparison.scalars.filter(row=>showUnchanged||row.delta!==0).sort((a,b)=>Number(b.delta!==null)-Number(a.delta!==null)).map(row=><tr key={row.key}><th><button type="button" onClick={()=>onFocus(row.sourceId)}
          disabled={!current.sources?.some(s=>s.id===row.sourceId)}>{row.sourceLabel}</button><small>{row.quantity} · {row.unit}</small></th>
          <td>{row.before?.toPrecision(6)??"—"}</td><td>{row.after?.toPrecision(6)??"—"}</td>
          <td>{row.delta===null?"—":row.delta.toPrecision(5)}{row.percent!==null&&<small>{row.percent.toFixed(2)}%</small>}<small>{row.reason}</small></td></tr>)}</tbody></table></div>
      {!showUnchanged&&comparison.scalars.every(row=>row.delta===0)&&<p>No numeric quantities changed.</p>}
      <h4>Changed dependencies · {comparison.dependencies.length}</h4>
      {comparison.dependencies.map(node=><div key={node.id} className="geometry-report-lineage"><strong>{node.label}</strong>
        <span>{node.change} · {node.before} → {node.after}</span></div>)}
      {!comparison.sources.length&&!comparison.dependencies.length&&<p>No source revisions or recorded dependencies changed.</p>}
    </>}
  </section>;
}
