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
