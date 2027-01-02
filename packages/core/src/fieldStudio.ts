import { isDocumentIdentity, type DocumentIdentity } from "./documentIdentity";
import type { ScientificFieldTransfer } from "./scientificFieldDocument";
import type { VectorField3DWorkspace } from "./vectorField3DDocument";

export const fieldPresetKeys = ["layout", "selectedLayer", "sliceCoordinates", "probe", "linkedProbe",
  "clipBounds", "cameraPreset", "cameraState", "viewsLinked", "viewZoom", "viewCenter",
  "scalarOverlay", "complexOverlay", "sliceChannel", "obliquePlane", "advancedDisplay", "explorer"] as const;
export type FieldPresetView = Pick<VectorField3DWorkspace, typeof fieldPresetKeys[number]>;
export type FieldTimeCursor = Readonly<{ source: DocumentIdentity; time: number; path?: DocumentIdentity }>;
export type FieldPresentation = Readonly<{
  palette: "cool-warm" | "viridis" | "gray";
  opacity: number;
  legend: boolean;
  vectors: boolean;
  surfaces: boolean;
  paths: boolean;
  section: boolean;
  lighting: number;
  quality: "adaptive" | "full" | "draft";
  scalarRange: ScientificFieldTransfer | null;
}>;
export type FieldWorkspacePreset = Readonly<{ name: string; source: DocumentIdentity; scalar?: DocumentIdentity; view: FieldPresetView;
  presentation: FieldPresentation; cursor: FieldTimeCursor | null }>;
export type FieldStudio = Readonly<{ presentation: FieldPresentation; cursor: FieldTimeCursor | null;
  presets: readonly FieldWorkspacePreset[] }>;

export const defaultFieldStudio: FieldStudio = {
  presentation: { palette: "cool-warm", opacity: 1, legend: true, vectors: true,
    surfaces: true, paths: true, section: true, lighting: 0, quality: "adaptive",
    scalarRange: null },
  cursor: null, presets: [],
};
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const within = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const validRange = (v: unknown) => object(v) && (v.mode === "manual" ?
  Object.keys(v).length === 3 && within(v.min, -1e100, 1e100) && within(v.max, -1e100, 1e100) && v.min < v.max :
  Object.keys(v).length === 1 && ["data", "symmetric", "percentile"].includes(String(v.mode)));
const validCursor = (v: unknown) => v === null || object(v) && Object.keys(v).length === ("path" in v ? 3 : 2) &&
  isDocumentIdentity(v.source) && v.source.id.startsWith("math3d:temporal-field") && within(v.time, -1e12, 1e12) &&
  (!("path" in v) || isDocumentIdentity(v.path) && v.path.id.startsWith("math3d:curve"));
const bools = ["legend", "vectors", "surfaces", "paths", "section"] as const;
const validPresentation = (v: unknown) => object(v) && Object.keys(v).length === 10 &&
  ["cool-warm", "viridis", "gray"].includes(String(v.palette)) &&
  bools.every(key => typeof v[key] === "boolean") && within(v.opacity, 0, 1) &&
  within(v.lighting, 0, 1) && ["adaptive", "full", "draft"].includes(String(v.quality)) &&
  (v.scalarRange === null || validRange(v.scalarRange));

export function isFieldStudio(v: unknown): v is FieldStudio {
  return object(v) && Object.keys(v).length === 3 && validPresentation(v.presentation) &&
    validCursor(v.cursor) && Array.isArray(v.presets) && v.presets.length <= 8 && v.presets.every(p =>
      object(p) && Object.keys(p).length === ("scalar" in p ? 6 : 5) && typeof p.name === "string" &&
      p.name === p.name.trim() && p.name.length > 0 && p.name.length <= 48 &&
      !/[\u0000-\u001f]/.test(p.name) && isDocumentIdentity(p.source) && validCursor(p.cursor) &&
      (!("scalar" in p) || isDocumentIdentity(p.scalar)) &&
      validPresentation(p.presentation) && object(p.view) && Object.keys(p.view).every(key =>
        (fieldPresetKeys as readonly string[]).includes(key)) &&
      fieldPresetKeys.slice(0, 14).every(key => Object.prototype.hasOwnProperty.call(p.view, key))) &&
    new Set(v.presets.map(p => p.name)).size === v.presets.length;
}

export function captureFieldPresetView(view: VectorField3DWorkspace): FieldPresetView {
  return Object.fromEntries(fieldPresetKeys.filter(key => view[key] !== undefined)
    .map(key => [key, view[key]])) as FieldPresetView;
}
export const sameFieldGeneration = (a: DocumentIdentity, b: DocumentIdentity) =>
  a.id === b.id && a.revision === b.revision && a.structuralHash === b.structuralHash;

export const isFieldPresetCurrent = (preset: FieldWorkspacePreset, source: DocumentIdentity, scalar?: DocumentIdentity) =>
  sameFieldGeneration(preset.source, source) &&
  (scalar ? !!preset.scalar && sameFieldGeneration(preset.scalar, scalar) : !preset.scalar);
