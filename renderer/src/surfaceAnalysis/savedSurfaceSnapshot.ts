import { analysisResultKey } from "../analysis/resultStore";
import type { CanonicalSurfaceDefinition, SurfaceIdentity } from "./contracts";
import type { SurfaceAnalysisResult, SurfaceAnalysisResultStore } from "./infrastructure";
import { parseSurfaceAnalysisWorkspace, serializeSurfaceAnalysisWorkspace,
  type SavedSurfaceResultReference, type SurfaceAnalysisWorkspaceDocument } from "./persistence";
import { presentSurfaceAnalysisResult } from "./surfaceResultPresentation";
import { qualifySurfaceLayerResult } from "./surfaceLayerQualification";
import type { SurfaceReportModel } from "./surfaceReport";
import type { SurfaceChartPatchMesh } from "./surfaceConvergence";
import type { ColorPalette } from "@math3d/core";
import type { SurfaceCurvatureScalar } from "../components/SurfaceAnalysisWorkspacePanels";
import type { ReportRangeMode } from "./surfaceReportInteraction";
import { MAX_SURFACE_ARTIFACT_BYTES, MAX_SURFACE_PORTABLE_FILE_BYTES } from "./surfaceSnapshotArtifactTypes";
import { surfaceSnapshotDefinitionShape, surfaceSnapshotLayerShape, surfaceSnapshotProbeShape,
  surfaceSnapshotReportShape, surfaceSnapshotResultShape } from "./surfaceSnapshotValidation";

export const MAX_SURFACE_SNAPSHOT_CHARACTERS = 4 * 1024 * 1024;
const ARRAY_TAG = "$surfaceArray";
const NUMBER_TAG = "$surfaceNumber";
const arrays = { Float64Array, Float32Array, Uint32Array, Int32Array, Uint16Array, Int16Array, Uint8Array, Int8Array, Uint8ClampedArray };
const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

type SavedSurfaceReport = SurfaceReportModel & { recordedPatchMesh?: SurfaceChartPatchMesh };

export type SavedSurfaceSnapshot = Readonly<{
  version: 1;
  definition: CanonicalSurfaceDefinition;
  result: SurfaceAnalysisResult;
  targetId?: string;
  report?: SavedSurfaceReport;
  reportView?: { field: SurfaceCurvatureScalar; palette: ColorPalette; rangeMode: ReportRangeMode;
    range: { min: number; max: number } | null; viewerImage: string | null };
}>;

const sameIdentity = (a: SurfaceIdentity, b: SurfaceIdentity) => a.key === b.key && a.surfaceId === b.surfaceId &&
  a.surfaceRevision === b.surfaceRevision && a.representation === b.representation;
const fail = (): never => { throw new Error("Saved Surface snapshot is malformed or inconsistent."); };
// Detect accidental corruption; this is not a signature or independent mathematical check.
const checksum = (text: string) => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  return (value >>> 0).toString(16).padStart(8, "0");
};
const encode = (_key: string, value: unknown): unknown => {
  if (typeof value === "number" && (!Number.isFinite(value) || Object.is(value, -0))) return { [NUMBER_TAG]: Object.is(value, -0) ? "-0" : String(value) };
  if (ArrayBuffer.isView(value)) {
    if (!Object.hasOwn(arrays, value.constructor.name) || value instanceof DataView) return fail();
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    let binary = "";
    for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
    return { [ARRAY_TAG]: value.constructor.name, bytes: btoa(binary), endian: littleEndian ? "LE" : "BE" };
  }
  if (value && typeof value === "object" && (Object.hasOwn(value, ARRAY_TAG) || Object.hasOwn(value, NUMBER_TAG))) return fail();
  return value;
};
const base64 = (value: string): boolean => {
  if (value.length % 4) return false;
  const end = value.length - (value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0);
  // Repeated regex groups exhaust V8's backtracking stack on multi-MiB arrays.
  // Scan the alphabet and terminal padding in constant auxiliary space instead.
  for (let index = 0; index < end; index++) {
    const code = value.charCodeAt(index);
    if (!((code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||
        (code >= 48 && code <= 57) || code === 43 || code === 47)) return false;
  }
  return true;
};
const decode = (_key: string, value: any): unknown => {
  if (!value || typeof value !== "object") return value;
  if (Object.hasOwn(value, NUMBER_TAG)) {
    if (Object.keys(value).length !== 1 || !["NaN", "Infinity", "-Infinity", "-0"].includes(value[NUMBER_TAG])) return fail();
    return Number(value[NUMBER_TAG]);
  }
  if (!Object.hasOwn(value, ARRAY_TAG)) return value;
  if (Object.keys(value).length !== 3 || !Object.hasOwn(arrays, value[ARRAY_TAG]) || typeof value.bytes !== "string" ||
      !["LE", "BE"].includes(value.endian) || !base64(value.bytes)) return fail();
  const ctor = arrays[value[ARRAY_TAG] as keyof typeof arrays];
  const binary = atob(value.bytes);
  if (binary.length % ctor.BYTES_PER_ELEMENT) return fail();
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  if ((value.endian === "LE") !== littleEndian) {
    for (let offset = 0; offset < bytes.length; offset += ctor.BYTES_PER_ELEMENT) bytes.subarray(offset, offset + ctor.BYTES_PER_ELEMENT).reverse();
  }
  return new ctor(bytes.buffer);
};
const vector = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const probeShape = surfaceSnapshotProbeShape;
const layerShape = (layer: any, identity: SurfaceIdentity, feature: boolean) => layer && sameIdentity(layer.identity ?? {}, identity) &&
  surfaceSnapshotLayerShape(layer, feature) && typeof layer.layerId === "string" && typeof layer.label === "string" && Array.isArray(layer.polylines) &&
  layer.polylines.every((line: any) => Array.isArray(line) && line.every(vector)) && layer.statistics &&
  layer.parameters && layer.selectionSource && layer.policy && Array.isArray(layer.warnings) &&
  (!feature || (Array.isArray(layer.points) && layer.points.every(vector) && layer.confidence instanceof Float32Array));

function validate(snapshot: SavedSurfaceSnapshot, reference: SavedSurfaceResultReference): void {
  const { definition, result, report } = snapshot ?? {};
  if (snapshot?.version !== 1 || !definition || !result?.identity || !result.payload || !sameIdentity(definition.identity ?? {} as SurfaceIdentity, reference.identity) ||
      !sameIdentity(result.identity, reference.identity) || result.kind !== reference.kind || result.variant !== reference.variant ||
      reference.resultKey !== analysisResultKey(reference.identity, reference.kind, reference.variant) || result.state !== "ready" ||
      !reference.resultReceipt || result.resultVersion !== reference.resultReceipt.resultVersion ||
      result.updatedAt !== reference.resultReceipt.updatedAt || result.parameterHash !== reference.resultReceipt.parameterHash ||
      snapshot.targetId !== reference.targetId) fail();
  // Reuse the version-1 identity/metadata checks without recursively interpreting the snapshot.
  parseSurfaceAnalysisWorkspace(JSON.stringify({ version: 1, definitions: [definition], savedResults: [{ ...reference, snapshot: undefined }] }));
  if (!surfaceSnapshotDefinitionShape(definition) || !surfaceSnapshotResultShape(result)) fail();
  const payload = result.payload!;
  if (payload.version !== 1 || payload.surfaceId !== reference.identity.surfaceId || payload.surfaceRevision !== reference.identity.surfaceRevision ||
      payload.representation !== reference.identity.representation || !Array.isArray(result.dependencies) ||
      !result.parameters || typeof result.backend !== "string" || !payload.units || !payload.orientation || !Array.isArray(payload.warnings)) fail();
  const data = payload.data;
  if (reference.kind === "surface-probe") {
    if (!probeShape(data) || data.kind !== "local-probe" || data.probeId !== reference.targetId) fail();
  } else if (reference.kind === "surface-curves" || reference.kind === "surface-features") {
    const feature = reference.kind === "surface-features";
    if (data.kind !== (feature ? "feature-layers" : "curve-layers") || !("layers" in data) || data.layers.length !== 1 ||
        data.layers[0].layerId !== reference.targetId || !layerShape(data.layers[0], reference.identity, feature)) fail();
  } else if (reference.kind === "surface-report") {
    if (data.kind !== "report" || data.schema !== "math3d.surface-report/v1" || !report || !surfaceSnapshotReportShape(report) ||
        !surfaceSnapshotDefinitionShape(report.definition) || report.sourceStatus !== "current" || !sameIdentity(report.definition?.identity ?? {} as SurfaceIdentity, reference.identity) ||
        report.definition.fingerprint !== definition.fingerprint || !Array.isArray(report.sections) || !Array.isArray(report.curveLayers) ||
        !Array.isArray(report.featureLayers) || !Array.isArray(report.derivedMeshes) ||
        !report.curveLayers.every(layer => layerShape(layer, reference.identity, false)) ||
        !report.featureLayers.every(layer => layerShape(layer, reference.identity, true)) || (report.probe !== null && !probeShape(report.probe))) fail();
    const view = snapshot.reportView;
    if (view && (!["K", "H", "k1", "k2", "shapeIndex", "curvedness"].includes(view.field) ||
        !["blueRed", "rainbow", "grayscale", "redYellow"].includes(view.palette) ||
        !["automatic", "percentile", "symmetric"].includes(view.rangeMode) ||
        (view.range !== null && (!Number.isFinite(view.range?.min) || !Number.isFinite(view.range?.max) || view.range.min > view.range.max)) ||
        (view.viewerImage !== null && (typeof view.viewerImage !== "string" || !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(view.viewerImage))))) fail();
  } else fail();
}

/** Freeze exactly the requested target. Do not retain siblings occupying a mutable default slot. */
export function captureSavedSurfaceSnapshot(reference: SavedSurfaceResultReference, definition: CanonicalSurfaceDefinition,
  result: SurfaceAnalysisResult, store: SurfaceAnalysisResultStore, report?: SavedSurfaceReport, reportView?: SavedSurfaceSnapshot["reportView"],
  maximumCharacters = MAX_SURFACE_SNAPSHOT_CHARACTERS): string {
  if (!Number.isSafeInteger(maximumCharacters) || maximumCharacters < 1 || maximumCharacters > MAX_SURFACE_ARTIFACT_BYTES) fail();
  if (!presentSurfaceAnalysisResult(definition, result, store).canUseCurrentValues ||
      ((reference.kind === "surface-curves" || reference.kind === "surface-features") && !qualifySurfaceLayerResult(definition, result, store).canUseCurrentActions)) {
    throw new Error("Only a current qualified Surface result can be saved as a snapshot.");
  }
  const data = result.payload!.data;
  const isolated = data.kind === "curve-layers" || data.kind === "feature-layers"
    ? { ...result, payload: { ...result.payload!, data: { ...data, layers: data.layers.filter(layer => layer.layerId === reference.targetId) } } } as SurfaceAnalysisResult
    : result;
  const snapshot: SavedSurfaceSnapshot = { version: 1, definition, result: isolated, targetId: reference.targetId, report, reportView };
  validate(snapshot, reference);
  const sizeError = () => new Error(`Surface snapshot exceeds the ${maximumCharacters / (1024 * 1024)} MiB encoded-data limit. Reduce the saved report or layer size.`);
  let minimumCharacters = 0;
  const body = JSON.stringify(snapshot, (key, value: unknown) => {
    // Stop oversized arrays before allocating their base64 string. This is a lower
    // bound; the exact envelope length is checked after serialization as well.
    if (ArrayBuffer.isView(value) && minimumCharacters + Math.ceil(value.byteLength / 3) * 4 > maximumCharacters) throw sizeError();
    if (typeof value === "string") minimumCharacters += value.length;
    else if (value === null || typeof value === "number" || typeof value === "boolean") minimumCharacters += String(value).length;
    if (minimumCharacters > maximumCharacters) throw sizeError();
    return encode(key, value);
  });
  const serialized = JSON.stringify({ version: 1, checksum: checksum(body), body });
  if (serialized.length > maximumCharacters) throw sizeError();
  // Also reject reserved-tag collisions or unrepresentable application data before committing a reference.
  validate(JSON.parse(body, decode), reference);
  return serialized;
}

function parseSnapshot(serialized: string, maximumCharacters: number): SavedSurfaceSnapshot {
  if (serialized.length > maximumCharacters) throw new Error("Saved Surface snapshot exceeds the supported size limit.");
  const envelope = JSON.parse(serialized);
  if (envelope?.version !== 1 || typeof envelope.body !== "string" || envelope.checksum !== checksum(envelope.body)) fail();
  return JSON.parse(envelope.body, decode);
}

const cache = new WeakMap<SavedSurfaceResultReference, { serialized: string | undefined; binding: string; snapshot: SavedSurfaceSnapshot | null; error: string | null }>();
export function readSavedSurfaceSnapshot(reference: SavedSurfaceResultReference,
  maximumCharacters = reference.snapshotArtifact ? MAX_SURFACE_ARTIFACT_BYTES : MAX_SURFACE_SNAPSHOT_CHARACTERS): { snapshot: SavedSurfaceSnapshot | null; error: string | null } {
  const cached = cache.get(reference);
  const binding = JSON.stringify({ ...reference, snapshot: undefined, maximumCharacters });
  if (cached && cached.serialized === reference.snapshot && cached.binding === binding) return { snapshot: cached.snapshot, error: cached.error };
  let snapshot: SavedSurfaceSnapshot | null = null, error: string | null = null;
  if (reference.snapshot !== undefined) try {
    snapshot = parseSnapshot(reference.snapshot, maximumCharacters);
    validate(snapshot!, reference);
  } catch (reason) { snapshot = null; error = reason instanceof Error ? reason.message : "Saved Surface snapshot is unavailable."; }
  const entry = { serialized: reference.snapshot, binding, snapshot, error };
  cache.set(reference, entry);
  return { snapshot, error };
}

const portableMetadata = (reference: SavedSurfaceResultReference): SavedSurfaceResultReference => ({ id: reference.id,
  resultKey: reference.resultKey, kind: reference.kind, variant: reference.variant, identity: reference.identity, label: reference.label,
  visible: reference.visible, targetId: reference.targetId, resultReceipt: reference.resultReceipt });

/** Self-contained portable package. The inner snapshot bytes are retained exactly. */
export function exportPortableSurfaceSnapshot(reference: SavedSurfaceResultReference): string {
  const recovered = readSavedSurfaceSnapshot(reference, MAX_SURFACE_ARTIFACT_BYTES);
  if (!recovered.snapshot || !reference.snapshot) throw new Error(recovered.error ?? "Load the saved Surface snapshot before exporting it.");
  return JSON.stringify({ format: "math3d.surface-snapshot-package", version: 1, reference: portableMetadata(reference), snapshot: reference.snapshot });
}

/** Read both the portable package and the original exact-snapshot JSON export. No source is activated. */
export function importPortableSurfaceSnapshot(serialized: string): SavedSurfaceResultReference {
  if (serialized.length > MAX_SURFACE_PORTABLE_FILE_BYTES) throw new Error("Surface snapshot import exceeds the supported file size limit.");
  const envelope = JSON.parse(serialized);
  let reference: SavedSurfaceResultReference, snapshot: string;
  if (envelope?.format === "math3d.surface-snapshot-package") {
    if (envelope.version !== 1 || !envelope.reference || typeof envelope.snapshot !== "string") throw new Error("Unsupported portable Surface snapshot package.");
    reference = portableMetadata(envelope.reference);
    snapshot = envelope.snapshot;
  } else {
    const restored = parseSnapshot(serialized, MAX_SURFACE_ARTIFACT_BYTES);
    const result = restored?.result;
    if (!result?.identity || !restored.definition) fail();
    const data = result.payload?.data;
    const label = data?.kind === "local-probe" ? `${data.probeId} · ${restored.definition.identity.label}`
      : data?.kind === "curve-layers" || data?.kind === "feature-layers" ? data.layers?.[0]?.label : `Surface report · ${restored.definition.identity.label}`;
    reference = { id: "imported-snapshot", resultKey: analysisResultKey(result.identity, result.kind, result.variant), kind: result.kind,
      variant: result.variant, identity: result.identity, label: label ?? result.kind, visible: false, targetId: restored.targetId,
      resultReceipt: { resultVersion: result.resultVersion, updatedAt: result.updatedAt, parameterHash: result.parameterHash } };
    snapshot = serialized;
  }
  reference = { ...reference, snapshot };
  parseSurfaceAnalysisWorkspace(JSON.stringify({ version: 1, definitions: [], savedResults: [portableMetadata(reference)] }));
  const recovered = readSavedSurfaceSnapshot(reference, MAX_SURFACE_ARTIFACT_BYTES);
  if (!recovered.snapshot) throw new Error(recovered.error ?? "Invalid portable Surface snapshot.");
  return reference;
}

/** Commit to durable storage before acknowledging a saved snapshot in the workspace UI. */
export function persistSavedSurfaceReference(document: SurfaceAnalysisWorkspaceDocument, reference: SavedSurfaceResultReference,
  key: string, storage: Pick<Storage, "setItem">): SurfaceAnalysisWorkspaceDocument {
  if (reference.snapshot !== undefined && !readSavedSurfaceSnapshot(reference).snapshot) throw new Error("Cannot save an invalid Surface snapshot.");
  const next = { ...document, savedResults: [...document.savedResults.filter(entry => entry.id !== reference.id), reference] };
  storage.setItem(key, serializeSurfaceAnalysisWorkspace(next));
  return next;
}
