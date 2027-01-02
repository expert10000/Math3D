import { readRHManifest, structuralHash, type RHManifest } from "@math3d/core";
import type { StudyProfile } from "./studyProfile";

type ArchiveBody = {
  format: "math3d.rh-experiment"; version: 1;
  evidence: "numerical"; algorithm: "rh-research-profiles-v2";
  manifest: RHManifest; profile: StudyProfile; caption: string; selected: number | null;
};
export type RHExperimentArchive = ArchiveBody & {checksum:string};

export function archiveRHExperiment(manifest:RHManifest,profile:StudyProfile,caption:string,selected:number|null):RHExperimentArchive {
  const body:ArchiveBody = {format:"math3d.rh-experiment",version:1,evidence:"numerical",
    algorithm:"rh-research-profiles-v2",manifest,profile,caption,selected};
  return {...body,checksum:structuralHash(body)};
}

export function readRHExperiment(value:unknown): RHExperimentArchive | null {
  if (!value || typeof value !== "object") return null;
  const {checksum,...body} = value as RHExperimentArchive;
  const {profile,selected} = body;
  const text = (s:unknown) => typeof s === "string" && s.length <= 512;
  if (Object.keys(body).length !== 8 || body.format !== "math3d.rh-experiment" || body.version !== 1 ||
      body.evidence !== "numerical" || body.algorithm !== "rh-research-profiles-v2" || !readRHManifest(body.manifest) ||
      !text(body.caption) || !profile || !text(profile.unit) || !text(profile.axis) ||
      !Array.isArray(profile.x) || profile.x.length < 1 || profile.x.length > 512 ||
      profile.x.some((x,i)=>!Number.isFinite(x) || (i > 0 && x <= profile.x[i-1])) ||
      (selected !== null && (!Number.isInteger(selected) || selected < 0 || selected >= profile.x.length)) ||
      !Array.isArray(profile.series) || profile.series.length < 1 || profile.series.length > 8 ||
      profile.series.some(line => !line || !text(line.label) || typeof line.color !== "string" ||
        !/^#[a-f0-9]{6}$/i.test(line.color) || !Array.isArray(line.values) || line.values.length !== profile.x.length ||
        line.values.some((v:unknown)=>v !== null && !Number.isFinite(v)))) return null;
  try { return structuralHash(body) === checksum ? { ...body, checksum } : null; }
  catch { return null; }
}

export function compareRHProfiles(a:StudyProfile,b:StudyProfile) {
  if (a.axis !== b.axis || a.unit !== b.unit || a.x.length !== b.x.length || a.x.some((x,i)=>x !== b.x[i])) return null;
  const series = a.series.flatMap(line=>{
    const other = b.series.find(row=>row.label === line.label);
    if (!other) return [];
    return [{label:`${line.label} (B − A)`, color:line.color, values:line.values.map((v,i)=>{
      const w = other.values[i];
      return v === null || w === null || !Number.isFinite(w-v) ? null : w-v;
    })}];
  });
  return series.length ? {axis:a.axis,unit:`Difference in ${a.unit}`,x:a.x,series} : null;
}
