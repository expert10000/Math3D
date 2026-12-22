import type { DiagnosticReport } from "./geometryEvidence";
import {graph2DPointDomain,type GeometryClass,type Graph2DPointTableStore,type Graph2DAuthoringAction} from "@math3d/core";
export type GeometryFilter=GeometryClass|"all";
export function geometryIssueRows(report:DiagnosticReport,filter:GeometryFilter,component:number|null=null){
  return report.issues.filter(i=>(filter==="all"||i.classification===filter)&&(component===null||i.componentA===component||i.componentB===component));
}
export function geometryIssueSeries(report:DiagnosticReport,filter:GeometryFilter,component:number|null=null){
  return geometryIssueRows(report,filter,component).map(i=>({x:i.faceA,y:i.faceB,id:i.id,classification:i.classification}));
}
export function geometryIssueAction(report:DiagnosticReport,filter:GeometryFilter,component:number|null,store:Graph2DPointTableStore):Graph2DAuthoringAction{
  if(!report.complete||report.truncated)throw Error("Cannot export an incomplete or capped issue map as complete Graph evidence");
  const points=geometryIssueSeries(report,filter,component);
  if(!points.length)throw Error("No measured face pairs to plot");
  const rows=points.map((p,i)=>({x:p.x,y:p.y,id:"row_"+(i+1)}));
  return {type:"create-point-series",draft:{label:"Geometric face pairs · "+filter+(component===null?"":" · component "+component)+" · "+report.meshChecksum.slice(-8),table:store.publish(rows),mode:"points",domain:graph2DPointDomain(rows),style:{visible:true,color:"#7c3aed",lineWidth:2,lineStyle:"solid"}}};
}
export function geometryIssueCsv(report:DiagnosticReport){
  const meta=[report.method,report.meshChecksum,report.budget,report.complete,report.truncated,report.issueCount,report.unvisitedPairs,report.excludedAdjacency];
  return ["record,method,mesh_checksum,budget,complete,issue_list_capped,total_issues,unvisited_pairs,excluded_shared_vertex_pairs,issue_id,face_a,face_b,component_a,component_b,classification",
    ["summary",...meta,"","","","","",""].join(","),
    ...report.issues.map(i=>["issue",...meta,i.id,i.faceA,i.faceB,i.componentA,i.componentB,i.classification].join(","))
  ].join("\r\n")+"\r\n";
}
