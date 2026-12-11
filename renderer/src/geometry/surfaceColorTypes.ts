import type {GeometryObject} from "./proceduralObjects";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";

export type SurfaceColorMode="normal"|"height"|"distance"|"distortion"|"thickness"|"deviation"|"custom";
export type SurfaceColorConfig={mode:SurfaceColorMode;formula:string;variables:"xyz"|"uv";axis:[number,number,number];
  normalMode:"rgb"|"angle";distortion:"u"|"v"|"anisotropy"|"obliqueness";referenceId:string|null;
  sourcePoint:[number,number,number]|null;targetPoint:[number,number,number]|null;contours:boolean;contourDetail?:"balanced"|"fine";distanceSolver?:"automatic"|"triangles"|"edge-graph";distanceDetail?:"balanced"|"fine"; keepDistanceSource?:boolean};
export const DEFAULT_SURFACE_COLOR:SurfaceColorConfig={mode:"custom",formula:"z-0.5",variables:"xyz",axis:[0,0,1],
  normalMode:"rgb",distortion:"anisotropy",referenceId:null,sourcePoint:null,targetPoint:null,contours:true,contourDetail:"balanced",distanceSolver:"automatic",distanceDetail:"balanced"};
export type SurfaceColorReference={sourceId:string;sourceRevision:number;object:GeometryObject|null;mesh:SurfaceMeshData};
export type SurfaceContourSampling={method:"adaptive-source"|"adaptive-triangle"|"triangle-linear";detail:"balanced"|"fine";evaluations:number;cells:number;maxDepth:number;
  depthLimitReached:boolean;budgetLimited:boolean;segmentLimitReached:boolean;sampledRange:[number,number]|null};
export type SurfaceColorData={version:1;key:string;config:SurfaceColorConfig;label:string;unit:string;method:string;notes:string[];
  values:(number|null)[];rgb:number[]|null;contours:Array<{level:number;points:[number,number,number][]}>;
  path:[number,number,number][];pathLength:number|null;chordLength:number|null;
  markers:Array<{point:[number,number,number];label:string}>;
  smoothPath?:{status:"ready"|"unavailable";message:string;refinementChange:number|null;residual:number|null};
  continuousPath?:{status:"computing"|"ready"|"unavailable"|"ineligible"|"disconnected";message:string};
  reference:{sourceId:string;sourceRevision:number;fingerprint:string}|null;contourSampling?:SurfaceContourSampling};
export function normalizeSurfaceColor(value:Partial<SurfaceColorConfig>|null|undefined):SurfaceColorConfig{
  const next={...DEFAULT_SURFACE_COLOR,...value};
  if(!["normal","height","distance","distortion","thickness","deviation","custom"].includes(next.mode))next.mode="custom";
  if(!["xyz","uv"].includes(next.variables))next.variables="xyz";
  if(!["rgb","angle"].includes(next.normalMode))next.normalMode="rgb";
  if(!["u","v","anisotropy","obliqueness"].includes(next.distortion))next.distortion="anisotropy";
  if(next.contourDetail!=="balanced"&&next.contourDetail!=="fine")next.contourDetail="balanced";
  if(next.distanceSolver!=="automatic"&&next.distanceSolver!=="triangles"&&next.distanceSolver!=="edge-graph")next.distanceSolver="automatic";
  if(next.distanceDetail!=="balanced"&&next.distanceDetail!=="fine")next.distanceDetail="balanced";
  if(next.keepDistanceSource!==true)delete next.keepDistanceSource;
  if(typeof next.formula!=="string")next.formula=DEFAULT_SURFACE_COLOR.formula;
  if(!Array.isArray(next.axis)||next.axis.length!==3)next.axis=[0,0,1];
  for(const key of ["sourcePoint","targetPoint"] as const)if(next[key]&&(!Array.isArray(next[key])||next[key]!.length!==3||!next[key]!.every(Number.isFinite)))next[key]=null;
  if(typeof next.referenceId!=="string")next.referenceId=null;
  return next;
}
export const GEOMETRY_SURFACE_COLOR_IMPLEMENTATION_VERSION=9;
export const surfaceColorKey=(value:SurfaceColorConfig)=>JSON.stringify({implementationVersion:GEOMETRY_SURFACE_COLOR_IMPLEMENTATION_VERSION,config:normalizeSurfaceColor(value)});

export const keepsDistanceSource=(config:SurfaceColorConfig)=>config.mode==="distance"&&config.distanceSolver==="triangles"&&config.keepDistanceSource===true;
export const distanceBandKey=(config:SurfaceColorConfig)=>surfaceColorKey({...config,targetPoint:null});
