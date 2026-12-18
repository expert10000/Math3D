import {auditReceipt} from "./mathArchive";
import type {Receipt} from "./mathJourney";
import type {TorusStudy} from "./mathTorus";

const clean=(value:unknown)=>String(value??"").replace(/[\r\n|<>`]/g," ");
export function evidenceReport(receipt:Receipt){
  const {checked}=auditReceipt(receipt,{});
  const {journey,manifest,records}=receipt;
  const lines=["# Math3D scientific journey","",
    "Source `"+manifest.sourceHash+"` · revision "+journey.revision,
    "","Engine "+manifest.backend+" "+clean(manifest.backendVersion)+" · "+journey.domain+" domain · "+checked+" checked operations",
    "","Outputs "+journey.outputs.join(", "),"","## Methods and results","",
    "| Step | Operation | Input | Result | Verification |","|---|---|---|---|---|"];
  const rows=[["step","operation","input","result","status","rule","residual","tolerance","backend","version","job","hash"]];
  const notes:string[]=[];
  records.forEach((record,i)=>{
    const step=journey.steps[i],c=record.check,job=record.run?.primary;
    let value=JSON.stringify(record.value);
    if(step.op==="atlas"||step.op==="show"&&record.value&&typeof record.value==="object"&&"studyHash" in record.value){
      const t=record.value as TorusStudy;
      value="Area "+t.integral.area;
      if(step.op==="atlas"){
        notes.push("### Torus "+step.id,"","R = "+t.reference.parameters.R+", r = "+t.reference.parameters.r+
          ". Outward normal, binary64. The reference area is 4π²Rr.",
          "","Mesh study `"+t.studyHash+"` · qualification `"+t.reportHash+"`",
          "","| Grid | Compared | Gaussian RMSE | Mean RMSE |","|---|---|---|---|",
          ...t.levels.map((l,k)=>"| "+[l.side,l.compared,...t.refinement.map(f=>f.rmse[k])].join(" | ")+" |"),
          "","Errors use common interior UV samples. Mesh refinement alone does not prove convergence.",
          "","| v | K | Reference K | H | Reference H |","|---|---|---|---|---|",
          ...t.samples.map(s=>"| "+[s.point[1],s.values.K,s.reference?.K,s.values.H,s.reference?.H].join(" | ")+" |"),"");
      }
    }
    const cells=[step.id,step.op,step.input,value,c?.status??"—"];
    lines.push("| "+cells.map(clean).join(" | ")+" |");
    rows.push([...cells,c?.rule??"",String(c?.residual??""),String(c?.tolerance??""),manifest.backend,
      manifest.backendVersion,job?.jobId??"",manifest.results[i].hash]);
    if(job||c){
      notes.push("**"+step.id+"** "+clean(c?.rule)+" · "+clean(c?.detail),
        ...(c?.residual!==undefined?["","Residual "+c.residual+" · tolerance "+c.tolerance]:[]),
        ...(job?["","Job `"+job.jobId+"` · "+clean(job.output.precision)+" · "+record.run!.elapsedMs+" ms",
          "","Output `"+job.evidence.outputHash+"`"]:[]),
        ...(manifest.results[i].comparison?["","Compared with "+clean(manifest.results[i].comparison)]:[]),"");
    }
  });
  const md=[...lines,"","## Evidence","",...notes,"## Reproduction","",
    "Save the accompanying receipt as receipt.json and run `node output/math/journey.cjs replay receipt.json`.",
    "","Numerical agreement is tolerance-dependent. Shared normalization may correlate provider results.",
    "","~~~json",JSON.stringify(journey,null,2),"~~~",""].join("\n");
  const csv=rows.map(row=>row.map(cell=>{
    const safe=/^\s*[=+@-]/.test(cell)&&!Number.isFinite(Number(cell))?"'"+cell:cell;
    return '"'+safe.replaceAll('"','""')+'"';
  }).join(",")).join("\r\n");
  return {md,csv};
}
