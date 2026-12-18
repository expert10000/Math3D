import {recordStudy} from "../kernel/studyHistory";
import {CatenoidInspection} from "./CatenoidInspection";
import {catenoidWorkbook} from "../kernel/catenoidInspection";
import type {Workbook} from "@math3d/workbook";
import {useState} from "react";
import {runCatenoidFlow,exportCatenoidProject,openCatenoidProject} from "../projects/catenoidProject";

type Report=ReturnType<typeof runCatenoidFlow>;
export function CatenoidStudyPanel({onWorkbook}:{onWorkbook?:(book:Workbook)=>void}){
  const [index,setIndex]=useState(0);
  const [radius,setRadius]=useState(1),[azimuth,setGrid]=useState<16|32|64>(16);
  const [report,setReport]=useState<Report>(),[message,setMessage]=useState("");
  function compute(){
    try{
      const result=runCatenoidFlow({radius,lower:-radius,upper:radius,unit:"m",azimuth,revision:1});
      recordStudy("Catenoid",result.study,{mesh:result.mesh,K:result.K,H:result.H},result.status);
      setIndex(azimuth*azimuth/4);setReport(result);setMessage(result.status+" · "+(result.K?.count??0)+" / "+result.expected+" interior vertices");
    }catch(e){setReport(undefined);setMessage(String(e));}
  }
  async function reopen(file:File){
    try{
      if(file.size>32*1024*1024)throw Error("Project exceeds 32 MiB.");
      const saved=openCatenoidProject(await file.text());
      setReport(saved.report);setIndex(saved.index);setRadius(saved.report.study.radius);setGrid(saved.report.study.azimuth);
      setMessage("Offline snapshot · "+saved.report.status+" · no recalculation");
    }catch(e){setReport(undefined);setMessage(String(e));}
  }
  function save(r:Report,project=false){
    const link=document.createElement("a");
    link.download="catenoid-"+radius+"m-"+azimuth+(project?".math3d.json":".json");
    link.href=URL.createObjectURL(new Blob([project?exportCatenoidProject(r,index):JSON.stringify(r,null,2)],{type:"application/json"}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <details className="lab-card"><summary>Catenoid · Native and Mesh curvature</summary>
    <p>Compare K and H on the periodic chart with −a ≤ v ≤ a. The two boundary rings are excluded.</p>
    <label>Neck radius a (m)<select value={radius} onChange={e=>{setRadius(Number(e.target.value));setReport(undefined);setMessage("");}}>
      {[.5,1,2].map(a=><option key={a}>{a}</option>)}
    </select></label>
    <label>Azimuth × axial segments<select value={azimuth} onChange={e=>{setGrid(Number(e.target.value) as typeof azimuth);setReport(undefined);setMessage("");}}>
      {[16,32,64].map(n=><option key={n} value={n}>{n} × {n/2}</option>)}
    </select></label>
    <button type="button" onClick={compute}>Compare curvature</button>
    <label>Open offline Project<input type="file" accept=".json" onChange={e=>{
      const file=e.target.files?.[0];if(file)void reopen(file);e.target.value="";
    }}/></label>
    <p role="status">{message}</p>
    {report&&<>
      <CatenoidInspection key={report.mesh} report={report} index={index} select={setIndex}/>
      {onWorkbook&&<button type="button" onClick={()=>onWorkbook(catenoidWorkbook(report,index))}>Open vertex in Workbook</button>}
      <p>Native maximum scaled error · {Math.max(...report.native.map(r=>r.error)).toExponential(3)}</p>
      <table><caption>Dimensionless Mesh errors</caption><thead><tr><th>Field</th><th>RMSE</th><th>Maximum</th><th>Max limit</th></tr></thead>
        <tbody>{(["K","H"] as const).map(field=>{
          const m=report[field];
          return m&&<tr key={field}><th>{field==="K"?"a²K":"aH"}</th><td>{m.normalizedRmse.toPrecision(4)}</td>
            <td>{m.normalizedMax.toPrecision(4)}</td><td>{m.maxLimit}</td></tr>;
        })}</tbody>
      </table>
      <p>At the waist K = {-1/(radius*radius)} m⁻² and H = 0 m⁻¹.</p>
      <button type="button" onClick={()=>save(report,true)}>Export portable Project</button>
      <button type="button" onClick={()=>save(report)}>Export paired vertex evidence</button>
    </>}
  </details>;
}
