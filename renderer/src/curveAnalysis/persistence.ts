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
import { emptyCurveScene, parseCurveScene, type CurveSceneState, type CurveSceneFinding } from "./curveScene";
import { parseWorkflowEvidence, type CurveWorkflowEvidence } from "./curveWorkflowEvidence";
import type { CanonicalJsonValue } from "@math3d/core";
import { parseCurveMeshState } from "./curveMeshPersistence";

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
  scene: CurveSceneState;
  meshStates: Record<string, CanonicalJsonValue>;
  sceneFindings: CurveSceneFinding[];
  sceneEvidence: CurveWorkflowEvidence[];
  sceneStudies: { id:string; name:string; createdAt:number; findings?:CurveSceneFinding[]; evidence?:CurveWorkflowEvidence[]; rows:{id:string;name:string;group:string;visible:boolean;locked:boolean;reportId:string;origin:string}[] }[];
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
const validFinding = (f: CurveSceneFinding) => !!f && typeof f.id === "string" && f.type === "sampled-intersections" && typeof f.method === "string"
  && Number.isFinite(f.tolerance) && f.tolerance > 0 && Array.isArray(f.sources) && f.sources.length === 2
  && f.sources.every(s => typeof s.id === "string" && Number.isSafeInteger(s.revision) && s.revision > 0)
  && Array.isArray(f.points) && f.points.length <= 65536 && f.points.every(p => [p.x,p.y,p.tA,p.tB].every(Number.isFinite));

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
  scene: input?.scene ?? emptyCurveScene(),
  meshStates: {...(input?.meshStates ?? {})},
  sceneFindings: [...(input?.sceneFindings ?? [])],
  sceneEvidence: [...(input?.sceneEvidence ?? [])],
  sceneStudies: [...(input?.sceneStudies ?? [])],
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
  const scene = parseCurveScene(value.scene);
  if(value.sceneEvidence!==undefined&&(!Array.isArray(value.sceneEvidence)||value.sceneEvidence.length>64))throw new Error("Invalid Curve workflow evidence collection.");
  const sceneEvidence=(value.sceneEvidence??[]).map(parseWorkflowEvidence);
  for(const study of value.sceneStudies??[])if(study.evidence) { if(!Array.isArray(study.evidence)||study.evidence.length>64)throw new Error("Invalid saved study evidence.");study.evidence.forEach(parseWorkflowEvidence); }
  if(value.sceneFindings!==undefined&&(!Array.isArray(value.sceneFindings)||value.sceneFindings.length>64||!value.sceneFindings.every(validFinding)))throw new Error("Invalid Curve scene findings.");
  if(value.meshStates!==undefined&&(!value.meshStates||typeof value.meshStates!=="object"||Array.isArray(value.meshStates)||Object.keys(value.meshStates).length>128))throw new Error("Invalid retained CurveMesh states.");
  Object.values(value.meshStates??{}).forEach(parseCurveMeshState);
  if(value.sceneStudies!==undefined&&(!Array.isArray(value.sceneStudies)||value.sceneStudies.length>12||value.sceneStudies.some(s=>!s||typeof s.id!=="string"||typeof s.name!=="string"||s.name.length>160||!Number.isFinite(s.createdAt)||!Array.isArray(s.rows)||s.rows.length>64||s.rows.some(r=>typeof r.reportId!=="string"||typeof r.id!=="string"||typeof r.name!=="string"||typeof r.group!=="string"||typeof r.origin!=="string"||typeof r.visible!=="boolean"||typeof r.locked!=="boolean")||s.findings!==undefined&&(!Array.isArray(s.findings)||s.findings.length>64||!s.findings.every(validFinding)))))throw new Error("Invalid Curve scene studies.");
  const constructions = (value.constructions ?? []).map((entry) => parseCurveConstruction(JSON.stringify(entry)));
  const kernelDocuments = (value.kernelDocuments ?? []).map((entry) => {
    const normalized = normalizeCurveDocument(entry);
    if (!normalized.ok) throw new Error(normalized.errors.join(" "));
    return normalized.value;
  });
  return createCurveAnalysisWorkspaceDocument({ ...value, savedProbes: value.savedProbes ?? [], annotations: value.annotations ?? [], constructions, kernelDocuments, reportSnapshots, scene, sceneEvidence });
};
