import type {GeometryEvidenceField} from "./evidenceLayers";
import {distanceBandKey,keepsDistanceSource,surfaceColorKey,type SurfaceColorConfig,type SurfaceColorData} from "./surfaceColorTypes";

export type DistanceTargetPatch = Pick<SurfaceColorData,"key"|"config"|"markers"|"path"|"pathLength"|"chordLength"|"continuousPath"|"notes">;

export function distanceTargetPatch(color:SurfaceColorData):DistanceTargetPatch {
  const {key,config,markers,path,pathLength,chordLength,continuousPath,notes}=color;
  return {key,config,markers,path,pathLength,chordLength,continuousPath,notes};
}

export function mergeDistanceTarget(field:GeometryEvidenceField,patch:DistanceTargetPatch):GeometryEvidenceField {
  return {...field,coloring:{...field.coloring!,...patch},notes:patch.notes};
}

/** Show the current source while a replacement destination is pending. Omit the old path and destination. */
export function retainDistanceBands(field:GeometryEvidenceField|null,config:SurfaceColorConfig):GeometryEvidenceField|null {
  const color=field?.coloring;
  if(!field||!color||!keepsDistanceSource(config)||!config.sourcePoint||color.method!=="triangle-interior-graph-approximation"
    ||distanceBandKey(config)!==distanceBandKey(color.config))return null;
  return mergeDistanceTarget(field,{...distanceTargetPatch(color),key:surfaceColorKey(config),config,
    markers:color.markers.slice(0,1),path:[],pathLength:null,chordLength:null,continuousPath:undefined,
    notes:color.continuousPath?color.notes.filter(note=>note!==color.continuousPath?.message):color.notes});
}

export const DISTANCE_ROUTE_A_COLOR = 0x2073ff;
export const DISTANCE_ROUTE_B_COLOR = 0xff38d1;

export type DistanceRouteMeasurements = {length:number;chord:number;detour:number};
export type PinnedDistanceRoute = DistanceRouteMeasurements & {
  targetPoint: NonNullable<SurfaceColorConfig["targetPoint"]>;
  path: SurfaceColorData["path"];
};

export function distanceRouteMeasurements(color:SurfaceColorData|null|undefined):DistanceRouteMeasurements|null {
  if(!color || color.path.length<2) return null;
  const {pathLength:length,chordLength:chord}=color;
  if(length===null || chord===null || !Number.isFinite(length) || !Number.isFinite(chord)) return null;
  const detour=length-chord;
  return {length,chord,detour:detour>32*Number.EPSILON*Math.max(length,chord)?detour:0};
}

export function pinDistanceRoute(color:SurfaceColorData|null|undefined):PinnedDistanceRoute|null {
  if(!color || !keepsDistanceSource(color.config) || color.continuousPath?.status!=="ready" || !color.config.targetPoint) return null;
  const measurements=distanceRouteMeasurements(color);
  return measurements ? {...measurements,targetPoint:color.config.targetPoint,path:color.path} : null;
}

export function isPinnedDistanceTarget(route:PinnedDistanceRoute,target:SurfaceColorConfig["targetPoint"]):boolean {
  return target!==null && target.every((coordinate,index)=>coordinate===route.targetPoint[index]);
}
