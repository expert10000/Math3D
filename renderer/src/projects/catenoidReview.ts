import {structuralHash,SCIENTIFIC_INVENTORY_EVIDENCE,scientificOperationMaturity,
  MATH3D_PLATFORM_DISCOVERY,type ScientificOperationDescriptor} from "@math3d/core";
import {curvatureOperation} from "../kernel/catenoidParametric";
import {openCatenoidProject,runCatenoidFlow,catenoidParity} from "./catenoidProject";

// Explicit review is the only replay path. Scope is the saved run and these two charts.
export function curvatureEvidence(raw:string){
  const {report:r,project}=openCatenoidProject(raw);
  const a=r.study.radius;
  if(r.status!=="passed"||r.study.unit!=="m"||r.study.lower!==-a||r.study.upper!==a||![.5,1,2].includes(a))
    throw Error("Outside reviewed Catenoid scope.");
  const replay=runCatenoidFlow(r.study);
  if(!catenoidParity(r,replay)||structuralHash(r.parametric.parameters)!==structuralHash(replay.parametric.parameters))
    throw Error("Changed method or failed headless parity.");
  for(const name of ["cylinder","catenoid"] as const){
    const p=r.parametric[name];
    if(p.mask.length!==63||!p.validation.finiteValues||p.mask.some(v=>v!==1)||
      name==="cylinder"&&(p.validation.referenceStatus!=="passed"||p.validation.referenceComparedCount!==63))
      throw Error("Incomplete parametric reference.");
    for(let i=0;i<63;i++){
      const cylinder=name==="cylinder",v=-1+(i%7)/3;
      const K=cylinder?0:-1/Math.cosh(v)**4,H=cylinder ? .5 : 0,scale=cylinder?1:a;
      if(!(Math.abs(p.K[i]*scale**2-K)<=.001&&Math.abs(p.H[i]*scale-H)<=.001))
        throw Error("Independent curvature check failed.");
    }
  }
  const run=structuralHash({project:project.identity,method:r.method,contract:r.parametric});
  const proofs={"versioned-execution":structuralHash(r.parametric),"headless-parity":structuralHash(replay),
    "portable-evidence":structuralHash(JSON.parse(raw))};
  return (Object.keys(proofs) as (keyof typeof proofs)[]).map(kind=>({kind,operationId:curvatureOperation,
    id:kind+":"+run,run,reference:proofs[kind],status:"passed" as const}));
}

export function reviewCurvature(raw:string,records:readonly unknown[]){
  try{
    const descriptor=MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",curvatureOperation) as ScientificOperationDescriptor;
    const required=curvatureEvidence(raw);
    return scientificOperationMaturity(descriptor,SCIENTIFIC_INVENTORY_EVIDENCE)==="C4"&&
      required.every(proof=>records.some(r=>structuralHash(r)===structuralHash(proof)))?"C5":"open";
  }catch{return "open";}
}
