import {mathResourceReference,readMathResource,parseProjectPackage,structuralHash,sha256Checksum} from "@math3d/core";
import {geometrySnapshot,saveExperiment} from "./geometryExperiment";
import {fieldProbe,runFieldStudy,type FieldResult,type FieldInput} from "../kernel/fieldStudy";

export const fieldProjectLimit=8*1024*1024;
function experiment(result:FieldResult,index:number){
  const {input,grid,convergence,identities,positions,indices}=result;
  const data={kind:"Poisson",version:1,input,probe:fieldProbe(result,index),boundary:grid.boundary,
    method:"five-point-cg-v1",convergence,identities,solution:sha256Checksum(new Uint8Array(grid.values.buffer))};
  return {data,mesh:{positions,indices,normals:null,label:"Poisson · "+input.domain,source:{kind:"proceduralObjects" as const}}};
}
export function exportFieldProject(result:FieldResult,index:number){
  const raw=saveExperiment(experiment(result,index));
  if(new TextEncoder().encode(raw).length>fieldProjectLimit)throw Error("Field Project exceeds 8 MiB.");
  return raw;
}
export function replayFieldProject(raw:string){
  if(raw.length>fieldProjectLimit||new TextEncoder().encode(raw).length>fieldProjectLimit)throw Error("Field Project exceeds 8 MiB.");
  const {project,resources}=parseProjectPackage(raw);
  if(project.workspace.artifacts.length!==1)throw Error("Expected one field study.");
  const ref=mathResourceReference(project.workspace.artifacts[0]);
  const {experiment:e}=readMathResource(ref,resources.bytes({kind:"math-study",id:ref.id})!) as
    {experiment:{kind:string;version:number;input:FieldInput;probe:{index:number}}};
  if(e.kind!=="Poisson"||e.version!==1)throw Error("Expected a Poisson study.");
  const result=runFieldStudy(e.input),index=e.probe.index;
  const fresh=geometrySnapshot(experiment(result,index));
  if(structuralHash(fresh.project)!==structuralHash(project))throw Error("Field or mesh replay mismatch.");
  return {result,index};
}
