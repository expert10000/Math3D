import {structuralHash} from "@math3d/core";
import type {NativeGeometryStudy,NativeGeometryLevel} from "./nativeGeometryStudy";

export const NATIVE_GEOMETRY_FIELDS=["nativeK","nativeH","meshK","meshHAligned","errorK","errorH"] as const;
export type NativeGeometryField=typeof NATIVE_GEOMETRY_FIELDS[number];
export type NativeGeometryFieldSample=Readonly<{
  cell:number;row:number;column:number;parameter:readonly[number,number];
  status:NativeGeometryStudy["report"]["levels"][number]["cells"][number]["status"];value:number|null;
}>;
export type NativeGeometryFieldMap=Readonly<{
  studyHash:string;side:NativeGeometryLevel;field:NativeGeometryField;
  cells:readonly NativeGeometryFieldSample[];qualified:number;minimum:number|null;maximum:number|null;absoluteScale:number|null;
}>;
/** Preserve original row-major D07 UV correspondence. Only qualified comparisons may supply discrete/error values.
 * Native boundary values can still be mathematically qualified, independently of mesh-estimator eligibility.
 */
export function nativeGeometryFieldMap(study:NativeGeometryStudy,side:NativeGeometryLevel,field:NativeGeometryField):NativeGeometryFieldMap|null{
  const level=study.report.levels.find(l=>l.side===side);
  if(!level||level.cells.length!==side*side||!NATIVE_GEOMETRY_FIELDS.includes(field)||study.reportHash!==structuralHash(study.report))return null;
  const native=field==="nativeK"||field==="nativeH";
  const cells=level.cells.map((c,i):NativeGeometryFieldSample=>{
    const v=c[field],value=(native||c.status==="compared")&&typeof v==="number"&&Number.isFinite(v)?v:null;
    return {cell:i,row:Math.floor(i/side),column:i%side,parameter:c.parameter,status:c.status,value};
  });
  const values=cells.flatMap(c=>c.value===null?[]:[c.value]),minimum=values.length?Math.min(...values):null,maximum=values.length?Math.max(...values):null;
  return {studyHash:study.reportHash,side,field,cells,qualified:values.length,minimum,maximum,
    absoluteScale:minimum===null||maximum===null?null:Math.max(Math.abs(minimum),Math.abs(maximum))};
}
/** Symmetric signed scale: blue negative, neutral zero, red positive; unavailable is not zero. */
export function nativeGeometryFieldColor(value:number|null,scale:number|null):string{
  if(value===null||scale===null||!Number.isFinite(value)||!Number.isFinite(scale)||scale<0)return "#64748b";
  const q=scale===0?0:Math.max(-1,Math.min(1,value/scale)),base=[241,245,249],end=q<0?[29,78,216]:[185,28,28];
  return "rgb("+base.map((v,i)=>Math.round(v+Math.abs(q)*(end[i]!-v))).join(",")+")";
}
