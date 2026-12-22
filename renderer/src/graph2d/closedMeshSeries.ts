import { graph2DPointDomain, type ClosedMeshVolume, type Graph2DAuthoringAction, type Graph2DPointTableStore } from "@math3d/core";
import { profileMetrics, type ProfileMetric } from "./profileMetrics";
export function closedMeshRows(r: ClosedMeshVolume) {
  let cumulative: number | null = 0;
  return r.rows.map(row => {
    cumulative = cumulative === null || row.contribution === null ? null : cumulative + row.contribution;
    return { ...row, cumulative };
  });
}
export function closedMeshSeries(r: ClosedMeshVolume, metric: ProfileMetric) {
  return closedMeshRows(r).map(row => ({ x: metric === "cumulative" ? row.upper : row.distance, y: row[metric] }));
}
export function closedMeshAction(r: ClosedMeshVolume, metric: ProfileMetric, store: Graph2DPointTableStore): Graph2DAuthoringAction {
  const values = closedMeshSeries(r, metric);
  if (!values.length || values.some(p => p.y === null || !Number.isFinite(p.y)))
    throw Error("Cannot connect an incomplete closed mesh profile");
  const rows = values.map((p, i) => ({x:p.x,y:p.y!,id:"row_"+(i+1)}));
  return { type:"create-point-series", draft:{ label:"Closed mesh · "+profileMetrics[metric]+" · "+r.slabs+" slabs",
    table:store.publish(rows), mode:"line", domain:graph2DPointDomain(rows),
    style:{visible:true,color:"#148675",lineWidth:2,lineStyle:"solid"} } };
}
export function closedMeshCsv(r: ClosedMeshVolume) {
  return ["slab,lower,midpoint,upper,width,status,paths,holes,area,perimeter,contribution,cumulative",
    ...closedMeshRows(r).map((p,i)=>[i+1,p.lower,p.distance,p.upper,p.width,p.status,p.paths,p.holes,p.area,p.perimeter,p.contribution,p.cumulative].join(","))
  ].join("\r\n")+"\r\n";
}
