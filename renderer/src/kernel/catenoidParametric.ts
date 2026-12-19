import {MATH3D_PLATFORM_DISCOVERY,SCIENCE_PROVIDER_VERSION,type ScientificOperationDescriptor} from "@math3d/core";
import {parametricSurfaceCurvatureOperation,type ParametricSurfaceSource} from "../surfaceAnalysis/parametricCurvatureOperation";
import type {CatenoidStudy} from "./catenoidStudy";

export const curvatureOperation="surface.curvature.parametric";
const parameters={resolutionU:9,resolutionV:7,absoluteTolerance:.001,relativeTolerance:.01};
export const cylinderFixture={kind:"parametric",expressions:{x:"cos(u)",y:"sin(u)",z:"v"},
  domain:{u:{min:0,max:2*Math.PI,periodic:true},v:{min:-2,max:2}},lengthUnit:"scene-unit",referencePresetId:"cylinder"} as const;

export function parametricWitness(study:CatenoidStudy){
  const descriptor=MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",curvatureOperation) as ScientificOperationDescriptor;
  const [x,y,z]=study.coordinates;
  function sample(surface:ParametricSurfaceSource){
    const {field,validation}=parametricSurfaceCurvatureOperation.execute({surface,parameters});
    return {surface,validation,K:Array.from(field.gaussianCurvature),H:Array.from(field.meanCurvature),
      mask:Array.from(field.validityMask)};
  }
  return {operationId:curvatureOperation,version:descriptor.version,implementationId:descriptor.implementationId,
    provider:SCIENCE_PROVIDER_VERSION,parameters,cylinder:sample(cylinderFixture),
    catenoid:sample({kind:"parametric",expressions:{x,y,z},lengthUnit:study.unit,
      domain:{u:cylinderFixture.domain.u,v:{min:study.lower,max:study.upper}}})};
}
