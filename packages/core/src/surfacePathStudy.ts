import {prepareSurfaceDocumentDifferential} from "./mathematicalParametricDocuments"
import {prepareNativeSurface,type SurfaceCommandPoint} from "./nativeSurfaceCommands"
import type {SurfaceDocument} from "./surfaceDocument"
import {meshSection} from "./meshSection"
import {solveMathematicalSurfaceGeodesic} from "./mathematicalSurfaceGeodesic"
export type PathRequest={point:SurfaceCommandPoint;angle:number;length:number;steps:8|16|32|64}
export function surfacePathStudy(document:SurfaceDocument,request:PathRequest,signal?:AbortSignal){
 const {point,angle,length,steps}=request
 if(![8,16,32,64].includes(steps)||!Number.isFinite(angle)||!(length>0&&length<=50)||point.length!==2||!point.every(Number.isFinite))throw Error("Invalid geodesic settings")
 const prepared=prepareSurfaceDocumentDifferential(document)
 if(prepared.status!=="ready")throw Error(prepared.reason)
 const jet=prepareNativeSurface(document).differential(point)
 const seed=meshSection(jet,angle)
 const normal=meshSection(jet,angle+Math.PI/2)
 if(!seed||!normal)throw Error("A regular tangent frame is required")
 const solve=(n:number)=>solveMathematicalSurfaceGeodesic(prepared.plan,point,seed.velocity,0,length,{
 method:"rk4",transport:[normal.velocity[0],normal.velocity[1]],stepSize:length/n,continuePeriodic:true,stabilityCheck:false,maxSteps:n+2},{signal})
 const fine=solve(steps)
 return {request,fine}
}
