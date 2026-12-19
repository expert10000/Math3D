import {structuralHash} from "@math3d/core";
import {computeMeshCurvatureWithAreas,MESH_CURVATURE_WARNING as warning,
  TRIANGLE_MESH_CURVATURE_PARAMETERS as method} from "../mesh/meshDifferentialGeometry";
import {catenoidReferenceAt,nativeCatenoid,type CatenoidStudy} from "./catenoidStudy";
import {checkCatenoidMesh,type CatenoidMesh} from "./catenoidMesh";

const limits={
  16:{K:[.02,.03],H:[.02,.025]},
  32:{K:[.005,.008],H:[.005,.007]},
  64:{K:[.002,.003],H:[.002,.003]}
};
export function estimateCatenoid(study:CatenoidStudy,linked:CatenoidMesh){
  checkCatenoidMesh(study,linked);
  const measured=computeMeshCurvatureWithAreas(linked.mesh);
  if(!measured)throw Error("Catenoid estimator unavailable.");
  const {field,dualArea}=measured;
  const samples=linked.binding.vertices.map(({index})=>({
    index,valid:field.validMask[index]===1,warning:field.warningMask[index],
    area:dualArea[index],K:field.K[index],H:field.H[index]
  }));
  return {method,mesh:linked.hash,samples};
}
type Estimate=ReturnType<typeof estimateCatenoid>;
export function pairedCatenoidErrors(study:CatenoidStudy,linked:CatenoidMesh,field:Estimate){
  checkCatenoidMesh(study,linked);
  const {vertices}=linked.binding;
  if(field.mesh!==linked.hash||structuralHash(field.method)!==structuralHash(method)||
    !Array.isArray(field.samples)||field.samples.length>vertices.length)throw Error("Unbound estimator.");
  const native=nativeCatenoid(study),a=study.radius;
  const rings=vertices.filter(v=>v.column===0).map(v=>native(v.u,v.v));
  const rows=vertices.map(locator=>{
    const {index,u,storedV,eligible}=locator;
    const s=field.samples[index];
    const reason=!s?"missing":s.index!==index?"locator mismatch":
      typeof s.valid!=="boolean"||!Number.isInteger(s.warning)||
      Boolean(s.warning&warning.BOUNDARY)===eligible?"mask mismatch":
      !eligible?"boundary":!s.valid?"invalid estimate":
      ![s.K,s.H,s.area].every(Number.isFinite)||s.area<=0?"invalid value":null;
    const reference=catenoidReferenceAt(study,u,eligible?storedV:locator.v);
    const errors=reason?null:{K:s.K-reference.K,H:s.H-reference.H};
    return {locator,reference,sample:s??null,reason,errors};
  });
  const expected=study.azimuth*(study.axial-1);
  const failed=rows.filter(r=>r.reason&&r.reason!=="boundary").length;
  function metrics(field:"K"|"H"){
    const norm=field==="K"?a*a:a;
    let sum=0,area=0,weighted=0,max=0,count=0;
    for(const row of rows){
      if(!row.errors||!row.sample)continue;
      const e=Math.abs(row.errors[field]);
      max=Math.max(max,e);sum+=e*e;weighted+=e*e*row.sample.area;area+=row.sample.area;count++;
    }
    const [rmseLimit,maxLimit]=limits[study.azimuth][field];
    if(!count||![sum,area,weighted].every(Number.isFinite))return null;
    const rmse=Math.sqrt(sum/count);
    return {rmse,max,areaWeightedRmse:Math.sqrt(weighted/area),count,
      normalizedRmse:norm*rmse,normalizedMax:norm*max,rmseLimit,maxLimit,
      passed:count===expected&&norm*rmse<=rmseLimit&&norm*max<=maxLimit};
  }
  const K=metrics("K"),H=metrics("H");
  const reviewed=study.lower===-a&&study.upper===a&&[.5,1,2].includes(a);
  const status=failed||!K||!H?"failed":!reviewed?"unreviewed":K.passed&&H.passed?"passed":"failed";
  return {status,study,mesh:linked.hash,method,native:rings,rows,expected,failed,K,H};
}
