import {normalizeSurfaceColor,surfaceColorKey} from "./surfaceColorTypes";
import {isDeviationTolerance} from "./deviationTolerance";
import type {GeometryAnalysisResultStore} from "./analysisInfrastructure";
import {normalizeGeometryJourney,type GeometryJourneyState} from "./geometryJourney";
import {createGeometryAnalysisResultStore} from "./analysisInfrastructure";
import type {GeometryReportEvidence} from "./geometryReport";
import {DEFAULT_REPORT_OPTIONS,type ReportComputeOptions} from "./reportComputation";
import {DEFAULT_EVIDENCE_LAYER,type EvidenceLayerSettings,type GeometryEvidenceField} from "./evidenceLayers";
import type {GeometryAnalysisPayload} from "./analysisPipeline";
import {normalizeReportFigures,type GeometryReportFigure,type ReportObjectView} from "./reportFigures";
export type GeometryStudySettings={checked:string[];workload:"all"|"measurements"|"topology"|"surfaces";before:number;after:number;beforeId?:string;afterId?:string;objectView?:ReportObjectView};
export const DEFAULT_GEOMETRY_STUDY_SETTINGS:GeometryStudySettings={checked:[],workload:"all",before:0,after:-1};
export type GeometryStudy={viewerStudies?:unknown;schema:"math3d.geometry-study/v1";reports:GeometryReportEvidence[];options:ReportComputeOptions;settings:GeometryStudySettings;
  layer:EvidenceLayerSettings;field:GeometryEvidenceField|null;results:GeometryAnalysisResultStore;revisions:Record<string,number>;figures?:GeometryReportFigure[];journey?:GeometryJourneyState};
export const serializeGeometryStudy=(study:GeometryStudy)=>JSON.parse(JSON.stringify(study,(_key,value)=>ArrayBuffer.isView(value)?Array.from(value as unknown as ArrayLike<number>):value));
export const validColorField=(field:GeometryEvidenceField):boolean=>{
  const c=field.coloring;if(!c)return true;const n=field.quality.length;
  const point=(p:unknown)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
  return c.version===1&&!!c.config&&typeof c.config==="object"&&Array.isArray(c.config.axis)&&c.config.axis.length===3&&c.config.axis.every(Number.isFinite)&&typeof c.key==="string"&&c.key===surfaceColorKey(c.config)
    &&typeof c.label==="string"&&typeof c.unit==="string"&&typeof c.method==="string"&&Array.isArray(c.notes)&&c.notes.every(n=>typeof n==="string")
    &&Array.isArray(c.values)&&c.values.length===n&&c.values.every(v=>v===null||Number.isFinite(v))
    &&(c.rgb===null||Array.isArray(c.rgb)&&c.rgb.length===3*n&&c.rgb.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    &&(!c.contourSampling||["adaptive-source","adaptive-triangle","triangle-linear"].includes(c.contourSampling.method)&&["balanced","fine"].includes(c.contourSampling.detail)
      &&[c.contourSampling.evaluations,c.contourSampling.cells,c.contourSampling.maxDepth].every(v=>Number.isInteger(v)&&v>=0)
      &&c.contourSampling.evaluations<=360000&&c.contourSampling.cells<=1000000&&c.contourSampling.maxDepth<=10
      &&[c.contourSampling.depthLimitReached,c.contourSampling.budgetLimited,c.contourSampling.segmentLimitReached].every(v=>typeof v==="boolean")
      &&(c.contourSampling.sampledRange===null||Array.isArray(c.contourSampling.sampledRange)&&c.contourSampling.sampledRange.length===2&&c.contourSampling.sampledRange.every(Number.isFinite)&&c.contourSampling.sampledRange[0]<=c.contourSampling.sampledRange[1]))
    &&Array.isArray(c.contours)&&c.contours.length<=25000&&c.contours.every(line=>!!line&&Number.isFinite(line.level)&&Array.isArray(line.points)&&line.points.length>=2&&line.points.length<=256&&line.points.every(point))
    &&(!c.smoothPath||["ready","unavailable"].includes(c.smoothPath.status)&&typeof c.smoothPath.message==="string"
      &&[c.smoothPath.refinementChange,c.smoothPath.residual].every(v=>v===null||Number.isFinite(v)&&v>=0)
      &&(c.smoothPath.status!=="ready"||Array.isArray(c.path)&&c.path.length>=2&&c.pathLength!==null&&c.smoothPath.refinementChange!==null&&c.smoothPath.residual!==null&&c.smoothPath.residual<.002))
    &&(!c.continuousPath||["computing","ready","unavailable","ineligible","disconnected"].includes(c.continuousPath.status)&&typeof c.continuousPath.message==="string"
      &&(c.continuousPath.status!=="ready"||Array.isArray(c.path)&&c.path.length>=2&&c.pathLength!==null))
    &&Array.isArray(c.path)&&c.path.length<=150000&&c.path.every(point)
    &&[c.pathLength,c.chordLength].every(v=>v===null||Number.isFinite(v)&&v>=0)
    &&Array.isArray(c.markers)&&c.markers.length<=4&&c.markers.every(m=>!!m&&point(m.point)&&typeof m.label==="string")
    &&(c.reference===null||!!c.reference&&typeof c.reference.sourceId==="string"&&Number.isFinite(c.reference.sourceRevision)&&typeof c.reference.fingerprint==="string");
};
const validField=(field:GeometryEvidenceField|undefined|null):field is GeometryEvidenceField=>{
  if(!field||typeof field.sourceId!=="string"||typeof field.fingerprint!=="string"||!Array.isArray(field.quality))return false;
  const n=field.quality.length;if(n<1||n>150000||!field.quality.every(value=>["valid","uncertain","boundary","sharp","unsupported"].includes(value)))return false;
  return ["positions","normals","d1","d2"].every(key=>Array.isArray(field[key as "positions"])&&field[key as "positions"].length===n*3&&field[key as "positions"].every(Number.isFinite))
    &&["K","H","k1","k2"].every(key=>Array.isArray(field[key as "K"])&&field[key as "K"].length===n&&field[key as "K"].every(value=>value===null||Number.isFinite(value)))
    &&Array.isArray(field.indices)&&field.indices.every(index=>Number.isInteger(index)&&index>=0&&index<n)
    &&Array.isArray(field.directionValid)&&field.directionValid.length===n&&Array.isArray(field.warnings)&&field.warnings.length===n
    &&validColorField(field)&&!!field.coverage&&Array.isArray(field.notes)&&typeof field.method==="string"&&typeof field.basis==="string"&&Number.isFinite(field.sourceRevision);
};
export function restoreGeometryStudy(value:unknown):GeometryStudy|null{
  if(!value||typeof value!=="object"||(value as GeometryStudy).schema!=="math3d.geometry-study/v1")return null;
  const saved=JSON.parse(JSON.stringify(value)) as GeometryStudy;
  const results=createGeometryAnalysisResultStore();
  for(const [key,entry]of Object.entries(saved.results?.entries??{})){
    if(["__proto__","constructor","prototype"].includes(key)||!entry?.identity||typeof entry.identity.sourceObjectId!=="string")continue;
    const payload=entry.payload as GeometryAnalysisPayload|null;
    if(payload?.sourceSnapshot?.mesh){const mesh=payload.sourceSnapshot.mesh;
      if(!Array.isArray(mesh.positions)||mesh.positions.length>450000||!mesh.positions.every(Number.isFinite))continue;
      mesh.positions=Float32Array.from(mesh.positions);mesh.indices=mesh.indices?Uint32Array.from(mesh.indices):null;
      mesh.normals=mesh.normals?Float32Array.from(mesh.normals):null;mesh.uvs=mesh.uvs?Float32Array.from(mesh.uvs):null;}
    if(payload?.evidenceField&&!validField(payload.evidenceField))delete payload.evidenceField;
    results.entries[key]=entry;
  }
  return{schema:saved.schema,...(saved.viewerStudies?{viewerStudies:saved.viewerStudies}:{}),reports:Array.isArray(saved.reports)?saved.reports.filter(report=>report.schema==="math3d.geometry-report/v1"&&report.scope&&Array.isArray(report.results)&&Array.isArray(report.lineage)&&Array.isArray(report.features)).slice(0,20).map(report=>({...report,figures:normalizeReportFigures(report.figures)})):[],
    options:{...DEFAULT_REPORT_OPTIONS,...saved.options},settings:{...DEFAULT_GEOMETRY_STUDY_SETTINGS,...saved.settings},layer:{...DEFAULT_EVIDENCE_LAYER,...saved.layer,quantity:["K","H","k1","k2","quality","color"].includes(saved.layer?.quantity)?saved.layer.quantity:"K",colorBy:normalizeSurfaceColor(saved.layer?.colorBy),
      ...(saved.layer?.deviationTolerance !== undefined ? {deviationTolerance:isDeviationTolerance(saved.layer.deviationTolerance)?saved.layer.deviationTolerance:null} : {})},
    field:validField(saved.field)?saved.field:null,results,revisions:saved.revisions??{},figures:normalizeReportFigures(saved.figures),journey:normalizeGeometryJourney(saved.journey)};
}
