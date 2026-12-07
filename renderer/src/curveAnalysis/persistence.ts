import type {
  CanonicalCurveDefinition,
  CurveIdentity,
  CurveRepresentation,
  CurveResultKind,
} from "./contracts";
import type { SemanticCurvePick } from "./probe";
import { parseCurveConstruction, type CurveConstructionRecord } from "./curveConstructionKernel";
import { normalizeCurveDocument, type CurveDocument } from "@math3d/core";
import { parseCurveReportSnapshot, type CurveReportSnapshot, MAX_CURVE_REPORT_SNAPSHOTS } from "./curveReportSnapshot";

export type SavedCurveResultReference = {
  id: string;
  resultKey: string;
  kind: CurveResultKind;
  variant: string;
  identity: CurveIdentity;
  label: string;
  visible: boolean;
};
export type CurveAnalysisWorkspaceDocument = {
  version: 1;
  definitions: CanonicalCurveDefinition[];
  savedResults: SavedCurveResultReference[];
  savedProbes: SemanticCurvePick[];
  annotations: SavedCurveAnnotation[];
  constructions: CurveConstructionRecord[];
  kernelDocuments: CurveDocument[];
  reportSnapshots: CurveReportSnapshot[];
};

export type CurveAnnotationKind = "distance" | "segment-length" | "point" | "parameter" | "curvature" | "torsion" | "radius" | "tangent" | "frame";
export type SavedCurveAnnotation = {
  id: string;
  pickId: string;
  identity: CurveIdentity;
  kind: CurveAnnotationKind;
  label: string;
  value: string;
  visible: boolean;
};

const REPRESENTATIONS: ReadonlySet<CurveRepresentation> = new Set([
  "parametric", "explicit", "implicit", "polar", "bezier", "b-spline", "nurbs", "polyline", "curve-on-surface", "derived",
]);

export const createCurveAnalysisWorkspaceDocument = (
  input?: Partial<CurveAnalysisWorkspaceDocument>
): CurveAnalysisWorkspaceDocument => ({
  version: 1,
  definitions: [...(input?.definitions ?? [])],
  savedResults: [...(input?.savedResults ?? [])],
  savedProbes: [...(input?.savedProbes ?? [])],
  annotations: [...(input?.annotations ?? [])],
  constructions: [...(input?.constructions ?? [])],
  kernelDocuments: [...(input?.kernelDocuments ?? [])],
  reportSnapshots: [...(input?.reportSnapshots ?? [])],
});

export const serializeCurveAnalysisWorkspace = (document: CurveAnalysisWorkspaceDocument): string => JSON.stringify(document);

export const parseCurveAnalysisWorkspace = (serialized: string): CurveAnalysisWorkspaceDocument => {
  const value = JSON.parse(serialized) as Partial<CurveAnalysisWorkspaceDocument> | null;
  if (!value || value.version !== 1 || !Array.isArray(value.definitions) || !Array.isArray(value.savedResults)) {
    throw new Error("Unsupported Curve Analysis workspace document.");
  }
  for (const definition of value.definitions) {
    if (definition?.version !== 1 || !definition.fingerprint || !definition.identity || !REPRESENTATIONS.has(definition.representation)) {
      throw new Error("Invalid canonical Curve definition.");
    }
    if (definition.identity.curveId !== definition.identity.curveId.trim() || definition.identity.curveRevision < 0) {
      throw new Error("Invalid Curve identity.");
    }
    if (!Number.isFinite(definition.domain.min) || !Number.isFinite(definition.domain.max) || definition.domain.max <= definition.domain.min) {
      throw new Error("Invalid Curve domain.");
    }
  }
  for (const reference of value.savedResults) {
    if (!reference?.id || !reference.resultKey || !reference.identity || !reference.kind || !reference.variant) {
      throw new Error("Invalid saved Curve result reference.");
    }
  }
  if (value.savedProbes != null && !Array.isArray(value.savedProbes)) throw new Error("Invalid saved Curve probes.");
  if (value.annotations != null && !Array.isArray(value.annotations)) throw new Error("Invalid saved Curve annotations.");
  if (value.constructions != null && !Array.isArray(value.constructions)) throw new Error("Invalid Curve constructions.");
  if (value.kernelDocuments != null && !Array.isArray(value.kernelDocuments)) throw new Error("Invalid Curve kernel documents.");
  if (value.reportSnapshots != null && (!Array.isArray(value.reportSnapshots) || value.reportSnapshots.length > MAX_CURVE_REPORT_SNAPSHOTS)) throw new Error("Invalid saved Curve reports.");
  const reportSnapshots = (value.reportSnapshots ?? []).map(parseCurveReportSnapshot);
  const constructions = (value.constructions ?? []).map((entry) => parseCurveConstruction(JSON.stringify(entry)));
  const kernelDocuments = (value.kernelDocuments ?? []).map((entry) => {
    const normalized = normalizeCurveDocument(entry);
    if (!normalized.ok) throw new Error(normalized.errors.join(" "));
    return normalized.value;
  });
  return createCurveAnalysisWorkspaceDocument({ ...value, savedProbes: value.savedProbes ?? [], annotations: value.annotations ?? [], constructions, kernelDocuments, reportSnapshots });
};
