import type { DiagnosticReport } from "./geometryEvidence";
import {useState} from "react";
import {geometryClasses,type Graph2DAuthoringAction} from "@math3d/core";
import {geometryIssueRows,geometryIssueSeries,geometryIssueAction,geometryIssueCsv,type GeometryFilter} from "./meshGeometrySeries";
import {pointTableStore} from "./pointTableStore";
import {planeDownload} from "./PlaneActions";
export function GeometryIssuePlot({report,selected,select,commit,filter,setFilter,component,setComponent}:{report:DiagnosticReport;selected:string;select:(id:string)=>void;commit?:(a:Graph2DAuthoringAction)=>void;filter:GeometryFilter;setFilter:(v:GeometryFilter)=>void;component:number|null;setComponent:(v:number|null)=>void}){
  const [page,setPage]=useState(0),[message,setMessage]=useState("");
  const rows=geometryIssueRows(report,filter,component),points=geometryIssueSeries(report,filter,component),last=Math.max(0,Math.ceil(rows.length/30)-1),current=Math.min(last,page);
  const x=(a:number)=>35+230*a/Math.max(1,report.faceCount-1),y=(b:number)=>250-230*b/Math.max(1,report.faceCount-1);
  const colors={crossing:"#c2410c","coplanar-overlap":"#7c3aed",contact:"#0d9488",unresolved:"#64748b"};
  return <section aria-label="Geometric issue distribution">
    <label>Pair classification <select aria-label="Geometric issue classification" value={filter} onChange={e=>{setFilter(e.target.value as GeometryFilter);setPage(0);setMessage("");}}><option value="all">All classifications</option>{geometryClasses.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Component filter <select aria-label="Geometric component filter" value={component??"all"} onChange={e=>{setComponent(e.target.value==="all"?null:+e.target.value);setPage(0);setMessage("");}}><option value="all">All components</option>{report.components.map(c=><option key={c.id} value={c.id}>Component {c.id}</option>)}</select></label>
    <p>{rows.length} retained pairs in filter · {report.issueCount} observed pairs total. Face indices are zero-based, dimensionless.</p>
    {(!report.complete||report.truncated)&&<p>Partial evidence; Graph snapshot export is disabled. CSV retains the incomplete/capped status.</p>}
    <svg role="img" aria-label="Geometric face pair scatter plot" viewBox="0 0 280 282" style={{width:"100%",maxHeight:280}}>
      <path d="M35 20 V250 H265" fill="none" stroke="currentColor"/><g fill="currentColor" fontSize="10"><text x="35" y="264">0</text><text x="265" y="264" textAnchor="end">{report.faceCount-1}</text><text x="30" y="22" textAnchor="end">{report.faceCount-1}</text><text x="150" y="278" textAnchor="middle">Face A index</text><text x="38" y="14">Face B index</text></g>
      {points.map(p=><circle key={p.id} data-testid="geometry-issue-point" cx={x(p.x)} cy={y(p.y)} r={p.id===selected?5:3} fill={colors[p.classification]} stroke={p.id===selected?"currentColor":"none"} strokeWidth={2} onClick={()=>select(p.id)}><title>{p.id}: {p.classification}</title></circle>)}
    </svg>
    <p>Crossing · orange; overlap · purple; contact · teal; unresolved · gray.</p>
    {rows.length>0&&<><div style={{overflowX:"auto"}}><table aria-label="Geometric issue table"><thead><tr><th>Faces</th><th>Components</th><th>Classification</th></tr></thead><tbody>{rows.slice(current*30,current*30+30).map(i=><tr key={i.id}><td><button type="button" aria-pressed={i.id===selected} onClick={()=>select(i.id)}>{i.faceA} / {i.faceB}</button></td><td>{i.componentA} / {i.componentB}</td><td>{i.classification}</td></tr>)}</tbody></table></div><p><button type="button" disabled={current===0} onClick={()=>setPage(current-1)}>Previous pairs</button>{" "}{current+1} / {last+1}{" "}<button type="button" disabled={current===last} onClick={()=>setPage(current+1)}>Next pairs</button></p></>}
    {commit&&<button type="button" disabled={!points.length||!report.complete||report.truncated} onClick={()=>{try{commit(geometryIssueAction(report,filter,component,pointTableStore));setMessage("Geometric issue snapshot added to Graph");}catch(e){setMessage((e as Error).message);}}}>Plot geometric issues in Graph</button>}{" "}
    <button type="button" onClick={()=>planeDownload("mesh-geometric-issues.csv",geometryIssueCsv(report),"text/csv")}>Download geometric issue CSV</button>
    {message&&<p role="status">{message}</p>}
  </section>;
}
