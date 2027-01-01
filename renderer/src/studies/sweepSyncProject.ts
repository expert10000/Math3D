import { structuralHash } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { checkedCurveMeshStations } from "../curveAnalysis/curveMeshStationBinding";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { captureComparisonMesh, readComparisonMesh, type MeshSnapshot } from "./comparisonCheckpoint";
import { meshFingerprint } from "./meshHandoff";
import { prepareSweepJourney } from "../journeys/nativeSweep";

type Source = Extract<SurfaceMeshData["source"],{kind:"derivedCurve"}>;
type Row = {parameter:number; face:number; angle:number};
type GroupRecipe = {
  project:string; id:string; curve:string; source:Source; snapshot:MeshSnapshot; fingerprint:string; rows:Row[];
};
export function captureSweepGroup(project:string, mesh:SurfaceMeshData, definition:CanonicalCurveDefinition, rows:Row[]) {
  if(mesh.source.kind!=="derivedCurve" || !rows.length || rows.length>4098) throw Error("Choose a verified sweep with measured stations.");
  const recipe:GroupRecipe = {project,id:crypto.randomUUID(),curve:definition.fingerprint,source:mesh.source,
    snapshot:captureComparisonMesh(mesh),fingerprint:meshFingerprint(mesh),rows};
  return JSON.stringify({...recipe,checksum:structuralHash(recipe)});
}
export function readSweepGroup(raw:string, project:string, definition:CanonicalCurveDefinition) {
  if (raw.length>2_500_000) throw Error("Sweep group exceeds its storage budget.");
  const {checksum,...recipe}=JSON.parse(raw) as GroupRecipe & {checksum:string};
  if (recipe.project!==project || recipe.curve!==definition.fingerprint ||
    !/^[a-f0-9-]{36}$/.test(recipe.id) || structuralHash(recipe)!==checksum ||
    !Array.isArray(recipe.rows) || recipe.rows.length<1 || recipe.rows.length>4098)
    throw Error("Synchronization group belongs to another Project or Curve revision.");
  const mesh={...readComparisonMesh(recipe.snapshot,"Linked sweep",recipe.fingerprint,0),source:recipe.source};
  const route=prepareSweepJourney(mesh,definition);
  const stations=checkedCurveMeshStations(mesh,definition.domain)!;
  const byParameter=new Map<number,Row>();
  const byFraction=new Map<number,Row>();
  for (const [i,row] of recipe.rows.entries()){
    if(!row || !Number.isFinite(row.angle) || row.angle<0 || row.angle>180 ||
      (i>0 && !(recipe.rows[i-1].parameter<row.parameter))) throw Error("Invalid sweep profile order or values.");
    const station=stations(row.face).find(p=>p.parameter===row.parameter);
    if(!station) throw Error("Sweep profile lost its exact station.");
    byParameter.set(row.parameter,row);
    byFraction.set(station.fraction,row);
  }
  return {...recipe,mesh,stations,byParameter,byFraction,revision:route.revision};
}
export const sweepGroupStorageKey=(project:string)=>"math3d.study-sweep-group.v1."+project;
