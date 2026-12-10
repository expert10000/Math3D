import {computeGeometryColorField} from "./surfaceColorFields";
import {computeGeometryReportJob,type ReportComputeInput} from "./reportComputation";
import {computeGeometryEvidenceField,type GeometryEvidenceField} from "./evidenceLayers";
import {prepareContinuousSurfacePath,completeContinuousSurfacePath,type PreparedContinuousPath} from "./continuousSurfacePath";
import type {GeodesicSurfacePathResponse} from "@math3d/core";
let pending:{id:string;field:GeometryEvidenceField;prepared:PreparedContinuousPath}|null=null;
self.onmessage=(event:MessageEvent<ReportComputeInput|{type:"continuous-path-result";id:string;response:GeodesicSurfacePathResponse}>)=>{
  const input=event.data;
  try{
    if("type" in input){
      if(pending?.id!==input.id)return;
      const task=pending;pending=null;
      self.postMessage({id:input.id,field:completeContinuousSurfacePath(task.field,task.prepared,input.response)});return;
    }
    pending=null;
    if(!input.evidenceOnly){self.postMessage({id:input.id,result:computeGeometryReportJob(input)});return;}
    let field=input.colorBy?computeGeometryColorField(input):computeGeometryEvidenceField({...input,basis:input.options.basis==="mesh"?"mesh":"object"});
    const color=field.coloring,config=color?.config;
    if(color&&config?.mode==="distance"&&config.distanceSolver!=="edge-graph"&&config.sourcePoint&&config.targetPoint&&color.method.includes("graph-approximation")&&color.smoothPath?.status!=="ready"){
      try{
        const prepared=prepareContinuousSurfacePath(input.mesh,config.sourcePoint,config.targetPoint);
        field={...field,coloring:{...color,continuousPath:{status:"computing",message:"Computing a continuous triangle-surface path. The temporary path and distance bands use a sampled surface graph."}}};
        pending={id:input.id,field,prepared};
        self.postMessage({stage:"continuous-path-request",id:input.id,field,request:prepared.request});return;
      }catch(error){
        field={...field,coloring:{...color,continuousPath:{status:"ineligible",message:`${error instanceof Error?error.message:String(error)} The displayed path remains an edge-graph preview.`}}};
      }
    }
    self.postMessage({id:input.id,field});
  }catch(error){self.postMessage({id:input.id,error:error instanceof Error?error.message:String(error)});}
};
