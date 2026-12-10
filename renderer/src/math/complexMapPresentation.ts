import type { ComplexMapSweepSpec } from "./complexMapSweep";
import { createComplexMapInspector, type MapValue } from "./complexMapInspection";

export type ComplexMapPresentation = {
  coloring: "phase" | "solid"; magnitudeBands: boolean;
  showZeros: boolean; showPoles: boolean; showBranchPoints: boolean; showCuts: boolean;
};
export const DEFAULT_COMPLEX_MAP_PRESENTATION: ComplexMapPresentation = {
  coloring: "phase", magnitudeBands: false, showZeros: true, showPoles: true, showBranchPoints: true, showCuts: true,
};
/** Cyclic hue: zero phase is red, ±pi are cyan. Zero has undefined phase and is neutral. */
export function complexMapPhaseColor(value: MapValue, bands = false) {
  const magnitude = Math.hypot(value.re, value.im);
  if (!Number.isFinite(magnitude) || magnitude === 0) return { r: .55, g: .55, b: .55 };
  const hue = ((Math.atan2(value.im, value.re) / (Math.PI * 2)) % 1 + 1) % 1;
  const brightness = .92 * (bands ? .7 + .3 * (.5 + .5 * Math.cos(2 * Math.PI * Math.log2(magnitude))) : 1);
  const channel = (offset: number) => {
    const k = (offset + hue * 6) % 6;
    return brightness * (1 - .8 * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return { r: channel(5), g: channel(3), b: channel(1) };
}
const linear = (channel: number) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
export function buildComplexMapPhaseColors(spec: ComplexMapSweepSpec, uvs: ArrayLike<number>, bands = false, vertexSheets?:ArrayLike<number>, errors?:ArrayLike<number>, tolerance=.025) {
  const inspector = errors ? null : createComplexMapInspector(spec);
  const colors = new Float32Array(Math.floor(uvs.length / 2) * 3);
  const block = Math.max(2, Math.round(spec.nu)) * Math.max(2, Math.round(spec.nv));
  for (let vertex = 0; vertex < colors.length / 3; vertex++) {
    const sheet = errors ? 0 : vertexSheets?.[vertex] ?? (spec.mapMode === "riemann" && spec.sheetMode === "all" ? Math.floor(vertex / block) % (inspector?.count ?? 1) : inspector!.activeSheet);
    // Float32 UVs can round a boundary coordinate a fraction outside its domain.
    const u = Math.min(Math.max(spec.uMin, spec.uMax), Math.max(Math.min(spec.uMin, spec.uMax), uvs[vertex * 2]));
    const v = Math.min(Math.max(spec.vMin, spec.vMax), Math.max(Math.min(spec.vMin, spec.vMax), uvs[vertex * 2 + 1]));
    const sample = inspector?.evaluate(u, v, sheet);
    const color = complexMapPhaseColor(sample?.value ?? { re: NaN, im: NaN }, bands);
    if(errors){const t=Math.max(0,Math.min(1,errors[vertex]/Math.max(1e-8,tolerance)));color.r=t;color.g=.2+.5*(1-Math.abs(2*t-1));color.b=1-t;}
    colors[vertex * 3] = linear(color.r); colors[vertex * 3 + 1] = linear(color.g); colors[vertex * 3 + 2] = linear(color.b);
  }
  return colors;
}
export const COMPLEX_MAP_FEATURE_COLORS = { zero: "#15803d", pole: "#dc2626", branch: "#9333ea", cut: "#b45309" } as const;
