import { graph2DPointDomain,type Graph2DPointTableStore,type Graph2DAuthoringAction,type MeshReferenceComparison } from "@math3d/core";
import { profileMetrics,type ProfileMetric } from "./profileMetrics";
export const referenceModes=["native","reference","residual"] as const;
export type ReferenceMode=typeof referenceModes[number];
export function meshReferenceSeries(c:MeshReferenceComparison,metric:ProfileMetric,mode:ReferenceMode){
  return c.rows.map(r=>{
    const v=r[metric],delta=v.native===null||v.reference===null?null:v.native-v.reference;
    return {x:metric==="cumulative"?r.upper:r.distance,y:mode==="residual"?delta:v[mode]};
  });
}
export function meshReferenceAction(c:MeshReferenceComparison,metric:ProfileMetric,mode:ReferenceMode,store:Graph2DPointTableStore):Graph2DAuthoringAction{
  const points=meshReferenceSeries(c,metric,mode);
  if(!points.length||points.some(p=>p.y===null||!Number.isFinite(p.y)))throw Error("Cannot connect an incomplete comparison profile");
  const rows=points.map((p,i)=>({x:p.x,y:p.y!,id:"row_"+(i+1)}));
  return {type:"create-point-series",draft:{label:"Mesh "+mode+" · "+c.reference.provider+" · "+profileMetrics[metric]+" · "+c.reference.planId.slice(-8),table:store.publish(rows),mode:"line",domain:graph2DPointDomain(rows),style:{visible:true,color:mode==="residual"?"#d97706":mode==="reference"?"#6959c7":"#148675",lineWidth:2,lineStyle:"solid"}}};
}
export function meshReferenceCsv(c:MeshReferenceComparison,metric:ProfileMetric){
  const quote=(s:string)=>'"'+s.replace(/"/g,'""')+'"';
  const units=profileMetrics[metric];
  return ["slab,midpoint,upper,width,quantity,native,reference,native_minus_reference,absolute_delta,relative_delta,tolerance_limit,status,provider,mesh_checksum,plan_id",
    ...c.rows.map((r,i)=>{
      const v=r[metric];
      return [i+1,r.distance,r.upper,r.width,quote(units),v.native,v.reference,v.native===null||v.reference===null?null:v.native-v.reference,v.absoluteDelta,v.relativeDelta,v.limit,v.status,c.reference.provider,c.reference.meshChecksum,c.reference.planId].join(",");
    })].join("\r\n")+"\r\n";
}
