import type { ComplexMapSweepSpec } from "./complexMapSweep";
import { compileComplexMapExpressions } from "./complexMapEvaluation";
import { compileAlgebraicEquation } from "./complexAlgebraic";
import { evalRiemannSheet } from "./riemannSphere";

export type MapValue = { re: number; im: number };
export type MapPoint3 = { x: number; y: number; z: number };
export type ComplexMapLinkedPoint = {
  u: number; v: number; sheet: number;
  value: MapValue; displayed: MapValue; clipped: boolean;
  points: MapPoint3[];
  source: "z" | "w" | "surface";
  inverse?: { target: MapValue; residual: number; converged: boolean; iterations: number };
  algebraicResidual?: number;
  rootSeparation?: number;
};

export function embedComplexMapValue(spec:ComplexMapSweepSpec,u:number,v:number,value:MapValue){
  const scale=Number.isFinite(spec.wScale)?spec.wScale:1;
  let displayed={re:value.re*scale,im:value.im*scale};
  const magnitude=Math.hypot(displayed.re,displayed.im),clipped=spec.clampAbs!=null&&spec.clampAbs>0&&magnitude>spec.clampAbs;
  if(clipped)displayed={re:displayed.re*spec.clampAbs!/magnitude,im:displayed.im*spec.clampAbs!/magnitude};
  const x=spec.sweepAxis==='v'?v:u,other=spec.sweepAxis==='v'?u:v;
  const points=spec.outputMode==='sweep'?[{x,y:displayed.re,z:displayed.im}]:spec.outputMode==='re'?[{x,y:displayed.re,z:other}]:spec.outputMode==='im'?[{x,y:displayed.im,z:other}]:[{x,y:displayed.re,z:other},{x,y:displayed.im,z:other}];
  return {displayed,clipped,points};
}

/** Display geometry and sampling do not change a pinned point's mathematical source. */
export function complexMapSourceKey(spec: ComplexMapSweepSpec) {
  return JSON.stringify([spec.algebraicEquation ?? null, spec.inputMode, spec.inputMode === "fz" ? spec.fExpr : [spec.reExpr, spec.imExpr],
    spec.uMin, spec.uMax, spec.vMin, spec.vMax, spec.mapMode,
    spec.mapMode === "riemann" ? [spec.sheetCount, spec.sheetIndex, spec.branchCutAngle] : null]);
}

export function reprojectComplexMapPin(point: ComplexMapLinkedPoint, before: ComplexMapSweepSpec, after: ComplexMapSweepSpec) {
  if (complexMapSourceKey(before) !== complexMapSourceKey(after)) return null;
  if (after.mapMode === "riemann" && after.sheetMode === "single" && point.sheet !== after.sheetIndex) return null;
  const next = createComplexMapInspector(after).evaluate(point.u, point.v, point.sheet, point.source);
  return next ? { ...next, inverse: point.inverse } : null;
}

/** Use the same sheet, scale, clipping and embedding as buildComplexMapSweep. */
export function createComplexMapInspector(spec: ComplexMapSweepSpec) {
  const compiled = compileComplexMapExpressions(spec.reExpr, spec.imExpr, spec.algebraicEquation?{inputMode:'fz',fExpr:'0'}:spec);
  const algebraic = spec.algebraicEquation ? compileAlgebraicEquation(spec.algebraicEquation) : null;
  const count = algebraic?.model?.degree ?? (spec.mapMode === "riemann" ? Math.max(2, Math.round(spec.sheetCount)) : 1);
  const activeSheet = Math.min(count - 1, Math.max(0, Math.round(spec.sheetIndex)));
  const evaluate = (u: number, v: number, sheet = activeSheet, source: ComplexMapLinkedPoint["source"] = "z"): ComplexMapLinkedPoint | null => {
    if (!compiled.reFn || !compiled.imFn || !Number.isFinite(u) || !Number.isFinite(v)) return null;
    if (u < Math.min(spec.uMin, spec.uMax) || u > Math.max(spec.uMin, spec.uMax) || v < Math.min(spec.vMin, spec.vMax) || v > Math.max(spec.vMin, spec.vMax)) return null;
    const re = compiled.reFn(u, v), im = compiled.imFn(u, v);
    if (!Number.isFinite(re) || !Number.isFinite(im)) return null;
    const roots = algebraic?.model?.rootsAt({ re: u, im: v });
    if (algebraic && (!roots?.qualified || !roots.roots[sheet])) return null;
    const value = roots ? roots.roots[sheet] : spec.mapMode === "riemann" ? evalRiemannSheet(re, im, sheet, count, spec.branchCutAngle) : { re, im };
    if (!value) return null;
    const {displayed,clipped,points}=embedComplexMapValue(spec,u,v,value);
    return { u, v, sheet, value, displayed, clipped, points, source, ...(roots ? { algebraicResidual: roots.residual, rootSeparation: roots.separation } : {}) };
  };
  return { evaluate, activeSheet, count, algebraic: algebraic?.model ?? null, error: algebraic?.error ?? compiled.error ?? null };
}
export type ComplexMapInspector = ReturnType<typeof createComplexMapInspector>;

/** Indexed builds retain a full nu*nv block per sheet, including omitted samples. */
export function complexMapSheetAtFace(spec: ComplexMapSweepSpec, indices: ArrayLike<number>, face: number | undefined, vertexSheets?: ArrayLike<number>) {
  if (face != null && face >= 0 && face * 3 < indices.length && vertexSheets) return vertexSheets[indices[face * 3]];
  const count = spec.mapMode === "riemann" ? Math.max(2, Math.round(spec.sheetCount)) : 1;
  if (spec.sheetMode !== "all" || count === 1 || face == null || !Number.isInteger(face) || face < 0 || face * 3 >= indices.length) {
    return Math.min(count - 1, Math.max(0, Math.round(spec.sheetIndex)));
  }
  return Math.floor(indices[face * 3] / (Math.max(2, Math.round(spec.nu)) * Math.max(2, Math.round(spec.nv)))) % count;
}

/** Only referenced finite vertices contribute; omitted pole samples contain zeros. */
export function complexMapBounds(mesh: { positions: ArrayLike<number>; indices: ArrayLike<number> | null }) {
  if (!mesh.indices) return null;
  const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i < mesh.indices.length; i++) {
    const offset = mesh.indices[i] * 3;
    const x = mesh.positions[offset], y = mesh.positions[offset + 1], z = mesh.positions[offset + 2];
    if (![x, y, z].every(Number.isFinite)) continue;
    min.x = Math.min(min.x, x); min.y = Math.min(min.y, y); min.z = Math.min(min.z, z);
    max.x = Math.max(max.x, x); max.y = Math.max(max.y, y); max.z = Math.max(max.z, z);
  }
  if (!Number.isFinite(min.x)) return null;
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  return { center, radius: Math.max(0.01, Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2) };
}
