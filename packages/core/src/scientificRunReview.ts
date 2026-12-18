import {structuralHash} from "./documentIdentity";
import {openScienceProject} from "./scientificExecutionProject";
import {strictScienceReplay} from "./scientificReplay";
import type {ScientificOperationDescriptor} from "./platformDiscovery";

const cap="surface.area.spherical-cap", derivative="cas.differentiate.polynomial";
// These reviews qualify one fixture and one execution. Never infer a provider-wide rating.
export function scienceRunEvidence(raw:string){
  const run=openScienceProject(raw), replay=strictScienceReplay(run);
  const {request,result,integrity}=run.receipt;
  const id=request.operationId;
  const fixture=id===cap?{radius:2,colatitude:Math.PI/2}:id===derivative?{coefficients:[1,-4,0,1]}:null;
  if(!fixture||!replay.agrees||structuralHash(request.input)!==structuralHash(fixture)||
     structuralHash(request.parameters)!==structuralHash({}))throw Error("Unreviewed fixture or failed replay.");
  if(id===cap?!(Math.abs((result.output as {area:number}).area-8*Math.PI)<=1e-12):
    structuralHash(result.output)!==structuralHash({coefficients:[-4,0,3]}))throw Error("Reference mismatch.");
  const proofs={
    "versioned-execution":integrity.digest,
    "headless-parity":structuralHash(replay),
    "portable-evidence":structuralHash(JSON.parse(raw))
  };
  return (Object.keys(proofs) as (keyof typeof proofs)[]).map(kind=>({
    kind,operationId:id,status:"passed" as const,id:kind+":"+replay.run,
    reference:proofs[kind],run:replay.run,runId:run.runId,contract:replay.contract,providerVersion:run.providerVersion
  }));
}
export function matchesScienceRunEvidence(descriptor:ScientificOperationDescriptor,raw:string,records:readonly unknown[]){
  try{
    const required=scienceRunEvidence(raw);
    const c=required[0].contract;
    return c.operationId===descriptor.id&&c.version===descriptor.version&&c.implementationId===descriptor.implementationId&&
      required.every(expected=>records.some(record=>structuralHash(record)===structuralHash(expected)));
  }catch{return false;}
}
