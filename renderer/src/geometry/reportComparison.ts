import type { GeometryReportEvidence } from "./geometryReport";
export type ReportScalarChange = {key:string;sourceId:string;sourceLabel:string;quantity:string;unit:string;before:number|null;after:number|null;
  delta:number|null;percent:number|null;reason:string};
export function compareGeometryReports(before:GeometryReportEvidence,after:GeometryReportEvidence){
  const values=(report:GeometryReportEvidence)=>{
    const map=new Map<string,{result:GeometryReportEvidence["results"][number];output:Extract<GeometryReportEvidence["results"][number]["outputs"][number],{kind:"scalar"}>}>();
    for(const result of [...report.results].sort((a,b)=>b.updatedAt-a.updatedAt)) for(const output of result.outputs)
      if(output.kind==="scalar") {const key=[result.sourceId,result.kind,output.id].join("|"); if(!map.has(key))map.set(key,{result,output});}
    return map;
  };
  const left=values(before),right=values(after);
  const scalars:ReportScalarChange[]=[...new Set([...left.keys(),...right.keys()])].map(key=>{
    const a=left.get(key),b=right.get(key),entry=b??a!;
    const compatible=!!a&&!!b&&a.result.status==="current"&&b.result.status==="current"
      &&a.result.method===b.result.method&&a.result.basis===b.result.basis&&a.result.parameterKey===b.result.parameterKey
      &&a.output.unit===b.output.unit&&Number.isFinite(a.output.value)&&Number.isFinite(b.output.value);
    const delta=compatible?b!.output.value-a!.output.value:null;
    return {key,sourceId:entry.result.sourceId,sourceLabel:entry.result.sourceLabel,quantity:entry.output.label,unit:entry.output.unit??"",
      before:a?.output.value??null,after:b?.output.value??null,delta,
      percent:delta!==null&&a!.output.value!==0?delta/Math.abs(a!.output.value)*100:null,
      reason:compatible?"Same method, basis, parameters and unit":!a?"Added quantity":!b?"Removed or withheld quantity":"Different method, basis, parameters, unit or freshness; no delta"};
  });
  const nodeKeys=new Set([...before.lineage.map(n=>n.id),...after.lineage.map(n=>n.id)]);
  const dependencies=[...nodeKeys].flatMap(id=>{
    const a=before.lineage.find(n=>n.id===id),b=after.lineage.find(n=>n.id===id);
    if(JSON.stringify(a)===JSON.stringify(b))return [];
    return [{id,label:b?.label??a!.label,sourceId:b?.sourceId??a?.sourceId??null,
      change:!a?"added":!b?"removed":"changed",before:a?.status??"absent",after:b?.status??"absent"}];
  });
  const sources=[...new Set([...(before.sources??[]).map(s=>s.id),...(after.sources??[]).map(s=>s.id)])].flatMap(id=>{
    const a=before.sources?.find(s=>s.id===id),b=after.sources?.find(s=>s.id===id);
    return !a||!b||a.revision!==b.revision?[{id,label:b?.label??a!.label,before:a?.revision??null,after:b?.revision??null}]:[];
  });
  return {scalars,dependencies,sources};
}
