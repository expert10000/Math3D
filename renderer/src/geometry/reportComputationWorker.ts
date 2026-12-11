import {computeGeometryColorField} from "./surfaceColorFields";
import {computeGeometryReportJob,type ReportComputeInput} from "./reportComputation";
import {computeGeometryEvidenceField,type GeometryEvidenceField} from "./evidenceLayers";
import {prepareContinuousSurfacePath,completeContinuousSurfacePath,type PreparedContinuousPath} from "./continuousSurfacePath";
import type {GeodesicSurfacePathResponse} from "@math3d/core";
import {prepareSurfaceDistanceBands} from "./surfaceDistanceBands";
import {distanceBandKey,keepsDistanceSource,type SurfaceColorConfig} from "./surfaceColorTypes";
import {distanceTargetPatch,mergeDistanceTarget,retainDistanceBands} from "./distanceSourceSession";
let pending:{id:string;field:GeometryEvidenceField;prepared:PreparedContinuousPath;targetOnly?:boolean}|null=null;
let distanceSource:{field:GeometryEvidenceField;routes:ReturnType<typeof prepareSurfaceDistanceBands>}|null=null;

type EvidenceMessage=(ReportComputeInput&{reuseDistanceSource?:boolean})|{type:"continuous-path-result";id:string;response:GeodesicSurfacePathResponse}
  |{type:"distance-target";id:string;config:SurfaceColorConfig};

function queryDistanceTarget(id:string,config:SurfaceColorConfig){
  pending=null;
  if(!distanceSource||distanceBandKey(config)!==distanceBandKey(distanceSource.field.coloring!.config)){
    self.postMessage({id,error:"The prepared distance source changed. Refresh the field."});return;
  }
  const field=retainDistanceBands(distanceSource.field,config)!;
  const patch=distanceTargetPatch(field.coloring!);
  if(!config.targetPoint){self.postMessage({id,stage:"distance-target",patch});return;}
  try{
    const preview=distanceSource.routes.query(config.targetPoint);
    patch.path=preview.path;patch.pathLength=preview.length;
    patch.chordLength=Math.hypot(...preview.native.source.map((v,i)=>v-preview.target[i]));
    patch.markers=[...patch.markers,{point:preview.target,label:"Destination (surface point)"}];
    if(preview.length===null){
      patch.continuousPath={status:"disconnected",message:"No continuous path connects these surface components."};
      self.postMessage({id,stage:"distance-target",patch});return;
    }
    patch.continuousPath={status:"computing",message:"Computing a continuous triangle-surface path. The temporary path uses the prepared distance bands."};
    pending={id,field:mergeDistanceTarget(field,patch),prepared:preview.native,targetOnly:true};
    self.postMessage({id,stage:"distance-target",patch,request:preview.native.request});
  }catch(error){
    patch.continuousPath={status:"ineligible",message:error instanceof Error?error.message:String(error)};
    self.postMessage({id,stage:"distance-target",patch});
  }
}
self.onmessage=(event:MessageEvent<EvidenceMessage>)=>{
  const input=event.data;
  try{
    if("type" in input){
      if(input.type==="distance-target"){queryDistanceTarget(input.id,input.config);return;}
      if(pending?.id!==input.id)return;
      const task=pending;pending=null;
      const field=completeContinuousSurfacePath(task.field,task.prepared,input.response);
      self.postMessage(task.targetOnly?{id:input.id,stage:"distance-target",patch:distanceTargetPatch(field.coloring!)}:{id:input.id,field});return;
    }
    pending=null;distanceSource=null;
    if(!input.evidenceOnly){self.postMessage({id:input.id,result:computeGeometryReportJob(input)});return;}
    if(input.reuseDistanceSource&&input.colorBy?.sourcePoint&&keepsDistanceSource(input.colorBy)){
      const config=input.colorBy;
      // Leave the ordinary fallback available when the display cannot qualify for a reusable graph.
      let routes:ReturnType<typeof prepareSurfaceDistanceBands>|null=null;
      try{routes=prepareSurfaceDistanceBands(input.mesh,input.colorBy.sourcePoint,config.distanceDetail,config.contours);}catch{ /* ordinary field supplies the eligibility message */ }
      if(routes){
        const field=computeGeometryColorField({...input,colorBy:{...config,targetPoint:null},preparedDistanceBands:routes.bands});
        distanceSource={field,routes};
        self.postMessage({id:input.id,stage:"distance-source",field,hasTarget:!!config.targetPoint});
        if(config.targetPoint)queryDistanceTarget(input.id,config);
        return;
      }
    }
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
