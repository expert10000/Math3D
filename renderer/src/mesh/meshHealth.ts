import type { GeometryMeshReadinessReport } from "../geometry/meshReadiness";
import type { MeshTopologyInspectorDetails } from "./topologyInspector";

export type MeshHealthState = "Healthy" | "Warning" | "Invalid" | "Unverified";
export type MeshHealthBackend = "math3d" | "cgal" | "hybrid";

export type MeshHealthSelfIntersection = {
  checked: boolean;
  /** AABB overlaps only. These are not findings of triangle contact. */
  candidatePairs?: number;
  suspectedPairs: number;
  sampledFaces: number;
  truncated: boolean;
  complete?: boolean;
  method?: string;
};

export type MeshHealthResult = {
  state: MeshHealthState;
  backend: MeshHealthBackend;
  /** No known surface defects. Use getMeshHealthBlockers for solid qualification. */
  cleanMesh: boolean;
  trianglesValid: boolean;
  vertexCount: number;
  faceCount: number;
  edgeCount: number | null;
  componentCount: number | null;
  invalidVertexCount: number;
  invalidFaceCount: number;
  degenerateTriangleCount: number;
  boundaryEdgeCount: number;
  boundaryLoopCount: number;
  nonManifoldEdgeCount: number;
  duplicateVertexCount: number;
  duplicateVertexGroups: number[][];
  duplicateFaceCount: number;
  eulerCharacteristic: number | null;
  manifold: boolean | null;
  watertight: boolean | null;
  orientable: boolean | null;
  orientationConsistent: boolean | null;
  selfIntersection: MeshHealthSelfIntersection;
  /** Compatibility field for existing analysis and visualization consumers. */
  selfIntersectionPairs: number;
  weldTolerance: number;
  diagnostics: string[];
  warnings: string[];
  sphereSeamWarning: boolean;
};

/** UI wording for valid triangle surfaces that fail a closed-solid topology requirement. */
export const meshSurfaceSuitabilityLabel = (health: MeshHealthResult | null): string | null => {
  if (!health || !health.trianglesValid || health.faceCount === 0 ||
      health.invalidVertexCount > 0 || health.invalidFaceCount > 0 || health.degenerateTriangleCount > 0) return null;
  if (health.nonManifoldEdgeCount > 0 || health.manifold === false) return "Non-manifold mesh (not closed solid)";
  if (health.boundaryEdgeCount > 0) return "Open sheet (not closed solid)";
  return null;
};

export type MeshHealthValidation = {
  vertexCount: number;
  faceCount: number;
  edgeCount: number;
  componentCount: number;
  boundaryEdgeCount: number;
  nonManifoldEdgeCount: number;
  invalidFaceCount: number;
  degenerateFaceCount: number;
  duplicateFaceCount: number;
  watertight: boolean;
  manifold: boolean;
  oriented: boolean;
  selfIntersection: MeshHealthSelfIntersection;
  diagnostics: string[];
  warnings: string[];
};

type MeshHealthStateInput = Pick<
  MeshHealthResult,
  | "faceCount"
  | "trianglesValid"
  | "invalidVertexCount"
  | "invalidFaceCount"
  | "degenerateTriangleCount"
  | "boundaryEdgeCount"
  | "nonManifoldEdgeCount"
  | "duplicateVertexCount"
  | "duplicateFaceCount"
  | "manifold"
  | "watertight"
  | "orientable"
  | "orientationConsistent"
  | "selfIntersection"
>;

const nonNegative = (value: number | null | undefined): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value ?? 0)) : 0;

export const hasFullIntersectionCheck = ({ faceCount, selfIntersection: check }:
  Pick<MeshHealthResult, "faceCount" | "selfIntersection">): boolean =>
  Number.isSafeInteger(faceCount) && faceCount > 0 && check.checked === true &&
  check.complete === true && check.truncated === false && check.sampledFaces === faceCount;

export const deriveMeshHealthState = (health: MeshHealthStateInput): MeshHealthState => {
  if (
    health.faceCount <= 0 ||
    !health.trianglesValid ||
    health.invalidVertexCount > 0 ||
    health.invalidFaceCount > 0 ||
    health.degenerateTriangleCount > 0 ||
    health.boundaryEdgeCount > 0 ||
    health.nonManifoldEdgeCount > 0 ||
    health.manifold === false ||
    health.watertight === false ||
    health.orientable === false
  ) {
    return "Invalid";
  }
  if (
    health.duplicateVertexCount > 0 ||
    health.duplicateFaceCount > 0 ||
    health.orientationConsistent === false ||
    health.selfIntersection.suspectedPairs > 0
  ) {
    return "Warning";
  }
  if (
    health.manifold === true &&
    health.watertight === true &&
    health.orientationConsistent === true &&
    hasFullIntersectionCheck(health)
  ) {
    return "Healthy";
  }
  return "Unverified";
};

const finalizeMeshHealth = (health: Omit<MeshHealthResult, "state" | "cleanMesh">): MeshHealthResult => {
  const state = deriveMeshHealthState(health);
  return { ...health, state, cleanMesh: state === "Healthy" || state === "Unverified" };
};

export type CreateLocalMeshHealthOptions = {
  duplicateVertexGroups?: number[][];
  sphereSeamWarning?: boolean;
};

export const createLocalMeshHealthResult = (
  readiness: GeometryMeshReadinessReport,
  topology: MeshTopologyInspectorDetails | null,
  options: CreateLocalMeshHealthOptions = {}
): MeshHealthResult => {
  const trianglesValid =
    readiness.stats.invalidVertexCount === 0 &&
    readiness.stats.invalidFaceCount === 0 &&
    readiness.stats.degenerateTriangleCount === 0 &&
    readiness.stats.faceCount > 0;
  const selfIntersection: MeshHealthSelfIntersection = {
    checked: false,
    suspectedPairs: 0,
    candidatePairs: nonNegative(readiness.stats.suspectedSelfIntersectionPairs),
    sampledFaces: 0,
    truncated: false,
  };

  return finalizeMeshHealth({
    backend: "math3d",
    trianglesValid,
    vertexCount: readiness.stats.vertexCount,
    faceCount: readiness.stats.faceCount,
    edgeCount: topology?.edgeCount ?? null,
    componentCount: topology?.connectedComponentCount ?? null,
    invalidVertexCount: nonNegative(readiness.stats.invalidVertexCount),
    invalidFaceCount: nonNegative(readiness.stats.invalidFaceCount),
    degenerateTriangleCount: nonNegative(readiness.stats.degenerateTriangleCount),
    boundaryEdgeCount: nonNegative(topology?.boundaryEdgeCount ?? readiness.stats.boundaryEdgeCount),
    boundaryLoopCount: topology?.boundaryLoops.length ?? 0,
    nonManifoldEdgeCount: nonNegative(topology?.nonManifoldEdgeCount ?? readiness.stats.nonManifoldEdgeCount),
    duplicateVertexCount: nonNegative(readiness.stats.duplicateVertexCount),
    duplicateVertexGroups: options.duplicateVertexGroups ?? [],
    duplicateFaceCount: 0,
    eulerCharacteristic: topology?.eulerCharacteristic ?? null,
    manifold: topology?.manifold ?? null,
    watertight: topology?.watertight ?? null,
    orientable: topology?.orientable ?? null,
    orientationConsistent: topology?.orientationConsistent ?? null,
    selfIntersection,
    selfIntersectionPairs: selfIntersection.suspectedPairs,
    weldTolerance: readiness.suggestions.weldTolerance,
    diagnostics: readiness.notes,
    warnings: readiness.checks
      .filter((check) => check.status === "warning" || check.status === "error")
      .map((check) => check.detail),
    sphereSeamWarning: options.sphereSeamWarning ?? false,
  });
};

export const mergeCgalMeshHealthResult = (
  local: MeshHealthResult,
  validation: MeshHealthValidation
): MeshHealthResult => {
  const selfIntersection = {
    checked: validation.selfIntersection.checked,
    suspectedPairs: nonNegative(validation.selfIntersection.suspectedPairs),
    sampledFaces: nonNegative(validation.selfIntersection.sampledFaces),
    truncated: validation.selfIntersection.truncated,
    complete: validation.selfIntersection.complete,
    method: validation.selfIntersection.method,
  };
  return finalizeMeshHealth({
    ...local,
    backend: "hybrid",
    trianglesValid: validation.invalidFaceCount === 0 && validation.degenerateFaceCount === 0 && validation.faceCount > 0,
    vertexCount: nonNegative(validation.vertexCount),
    faceCount: nonNegative(validation.faceCount),
    edgeCount: nonNegative(validation.edgeCount),
    componentCount: nonNegative(validation.componentCount),
    invalidFaceCount: nonNegative(validation.invalidFaceCount),
    degenerateTriangleCount: nonNegative(validation.degenerateFaceCount),
    boundaryEdgeCount: nonNegative(validation.boundaryEdgeCount),
    nonManifoldEdgeCount: nonNegative(validation.nonManifoldEdgeCount),
    duplicateFaceCount: nonNegative(validation.duplicateFaceCount),
    manifold: validation.manifold,
    watertight: validation.watertight,
    orientationConsistent: validation.oriented,
    selfIntersection,
    selfIntersectionPairs: selfIntersection.suspectedPairs,
    diagnostics: [...validation.diagnostics],
    warnings: [...validation.warnings],
  });
};

const topologyBlockers = (health: Omit<MeshHealthStateInput, "invalidVertexCount" | "duplicateVertexCount" | "orientable">): string[] => {
  const blockers: string[] = [];
  if (!health.trianglesValid || health.faceCount <= 0) blockers.push("valid triangles required");
  if (health.watertight == null) blockers.push("watertightness unknown");
  if (health.manifold == null) blockers.push("manifold status unknown");
  if (health.orientationConsistent == null) blockers.push("orientation unknown");
  if (health.watertight === false) blockers.push("not watertight");
  if (health.manifold === false || health.nonManifoldEdgeCount > 0) {
    blockers.push(
      health.nonManifoldEdgeCount > 0
        ? `${health.nonManifoldEdgeCount.toLocaleString()} non-manifold edges`
        : "non-manifold edges"
    );
  }
  if (health.boundaryEdgeCount > 0) blockers.push(`${health.boundaryEdgeCount.toLocaleString()} boundary edges`);
  if (health.invalidFaceCount > 0) blockers.push(`${health.invalidFaceCount.toLocaleString()} invalid faces`);
  if (health.degenerateTriangleCount > 0) blockers.push(`${health.degenerateTriangleCount.toLocaleString()} degenerate faces`);
  if (health.duplicateFaceCount > 0) blockers.push(`${health.duplicateFaceCount.toLocaleString()} duplicate faces`);
  if (health.orientationConsistent === false) blockers.push("inconsistent orientation");
  if (health.selfIntersection.suspectedPairs > 0) {
    blockers.push(`${health.selfIntersection.suspectedPairs.toLocaleString()} self-intersections suspected`);
  }
  return blockers;
};

export const getMeshHealthBlockers = (health: MeshHealthStateInput | null | undefined): string[] => {
  if (!health) return ["Run Validate first"];
  const blockers = topologyBlockers(health);
  if (health.invalidVertexCount > 0) blockers.push(`${health.invalidVertexCount.toLocaleString()} invalid vertices`);
  if (health.duplicateVertexCount > 0) blockers.push(`${health.duplicateVertexCount.toLocaleString()} coincident vertices`);
  if (health.orientable === false) blockers.push("non-orientable surface");
  if (!hasFullIntersectionCheck(health)) blockers.push("full self-intersection check required");
  return blockers;
};

/** Native corefinement has its own operand checks. This preflight does not qualify a solid. */
export const getBooleanValidationBlockers = (validation?: MeshHealthValidation | null): string[] => {
  if (!validation) return ["Run Validate first"];
  const blockers = topologyBlockers({
    ...validation,
    trianglesValid: validation.faceCount > 0 && validation.invalidFaceCount === 0 && validation.degenerateFaceCount === 0,
    degenerateTriangleCount: validation.degenerateFaceCount,
    orientationConsistent: validation.oriented,
  });
  if (!validation.selfIntersection.checked) blockers.push("self-intersections not checked");
  return blockers;
};
