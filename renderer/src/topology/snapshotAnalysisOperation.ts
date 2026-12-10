import { createStableDocumentId, structuralHash, type ScientificSourceGeneration } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { analyzeGeometryTopologySnapshot, preflightTopologySnapshotInput, TOPOLOGY_ADAPTER_EXACT_LIMITS,
  type TopologyAdapterAnalysisResult, type TopologyGeometryAdapterInput, type TopologyMeshAdapterInput } from "./adapters";
import { analyzeRevisionedMeshTopologyHandoff, createRevisionedMeshTopologyHandoff, type TopologyMeshSnapshotHandoff } from "./meshSnapshotHandoff";

export const TOPOLOGY_SNAPSHOT_OPERATION = "topology.snapshot-analysis";
export type TopologySnapshotInput =
  | { kind: "Mesh"; input: TopologyMeshAdapterInput }
  | { kind: "Geometry"; input: TopologyGeometryAdapterInput }
  | { kind: "Captured"; handoff: TopologyMeshSnapshotHandoff };
export type TopologySnapshotPayload =
  | { kind: "Mesh" | "Geometry"; label: string; vertexCount: number; indices: number[] | null;
      sourceObjectId: string; sourceObjectRevision: string;
      conversion?: { method: string; fidelity: TopologyGeometryAdapterInput["fidelity"]; correspondence: TopologyGeometryAdapterInput["correspondence"]; unresolvedTrims?: boolean } }
  | { kind: "Captured"; handoff: TopologyMeshSnapshotHandoff };
export type TopologySnapshotOutput = { result: TopologyAdapterAnalysisResult; meshHandoff?: TopologyMeshSnapshotHandoff };

export const topologySnapshotSource = (input: TopologySnapshotInput): ScientificSourceGeneration => {
  const kind = input.kind === "Geometry" ? "Geometry" : "Mesh";
  const id = input.kind === "Captured" ? input.handoff.source.meshId : input.input.sourceObjectId;
  const revision = input.kind === "Captured" ? input.handoff.source.meshRevision : input.input.sourceObjectRevision;
  return {
    documentId: createStableDocumentId("topology-snapshot", { kind, id }), revision: 1, generation: 1,
    structuralHash: structuralHash({ kind, id, revision, snapshotHash: input.kind === "Captured" ? input.handoff.snapshotHash : null }),
  };
};

export const prepareTopologySnapshotPayload = (input: TopologySnapshotInput): { payload: TopologySnapshotPayload } | TopologySnapshotOutput => {
  if (input.kind === "Captured") {
    const s = input.handoff.snapshot;
    if (s.vertexIds.length > TOPOLOGY_ADAPTER_EXACT_LIMITS.vertices || s.edges.length > TOPOLOGY_ADAPTER_EXACT_LIMITS.edges || s.faces.length > TOPOLOGY_ADAPTER_EXACT_LIMITS.faces) {
      // This path returns the existing budget diagnostic without traversing its source maps.
      return { result: analyzeRevisionedMeshTopologyHandoff(input.handoff), meshHandoff: input.handoff };
    }
    return { payload: { kind: "Captured", handoff: input.handoff } };
  }
  const refused = preflightTopologySnapshotInput(input.input);
  if (refused) return { result: refused };
  const value = input.input;
  return { payload: {
    kind: input.kind, label: value.mesh.label, vertexCount: Math.floor(value.mesh.positions.length / 3),
    indices: value.mesh.indices ? Array.from(value.mesh.indices) : null,
    sourceObjectId: value.sourceObjectId, sourceObjectRevision: value.sourceObjectRevision,
    ...(input.kind === "Geometry" ? { conversion: { method: input.input.conversionMethod,
      fidelity: input.input.fidelity, correspondence: input.input.correspondence,
      ...(input.input.unresolvedTrims === undefined ? {} : { unresolvedTrims: input.input.unresolvedTrims }) } } : {}),
  } };
};

export const executeTopologySnapshotPayload = (value: unknown): TopologySnapshotOutput => {
  const payload = value as TopologySnapshotPayload;
  if (!payload || typeof payload !== "object") throw new TypeError("Invalid Topology snapshot request.");
  if (payload.kind === "Captured") {
    if (!payload.handoff?.snapshot || !payload.handoff.source || !payload.handoff.locateBack) throw new TypeError("Invalid captured Mesh handoff.");
    return { result: analyzeRevisionedMeshTopologyHandoff(payload.handoff), meshHandoff: payload.handoff };
  }
  if (!["Mesh", "Geometry"].includes(payload.kind) || typeof payload.label !== "string" ||
      typeof payload.sourceObjectId !== "string" || typeof payload.sourceObjectRevision !== "string" ||
      !Number.isSafeInteger(payload.vertexCount) || payload.vertexCount < 0 || payload.vertexCount > TOPOLOGY_ADAPTER_EXACT_LIMITS.vertices ||
      (payload.indices !== null && (!Array.isArray(payload.indices) || payload.indices.length > TOPOLOGY_ADAPTER_EXACT_LIMITS.faces * 3 ||
        !payload.indices.every((index) => Number.isSafeInteger(index) && index >= 0 && index <= 0xffffffff)))) {
    throw new TypeError("Invalid or oversized Topology snapshot request.");
  }
  const mesh: SurfaceMeshData = { label: payload.label, positions: new Float32Array(payload.vertexCount * 3),
    indices: payload.indices === null ? null : new Uint32Array(payload.indices), source: { kind: "polyhedronPreset", id: "topology-worker" } };
  const input = { mesh, sourceObjectId: payload.sourceObjectId, sourceObjectRevision: payload.sourceObjectRevision };
  if (payload.kind === "Mesh") {
    const handoff = createRevisionedMeshTopologyHandoff(input);
    return { result: analyzeRevisionedMeshTopologyHandoff(handoff), meshHandoff: handoff };
  }
  if (!payload.conversion || !["exact-incidence", "tessellated-approximation"].includes(payload.conversion.fidelity) ||
      !["complete", "partial", "none"].includes(payload.conversion.correspondence) || typeof payload.conversion.method !== "string") {
    throw new TypeError("Geometry snapshot has no valid conversion contract.");
  }
  return { result: analyzeGeometryTopologySnapshot({ ...input, conversionMethod: payload.conversion.method,
    fidelity: payload.conversion.fidelity, correspondence: payload.conversion.correspondence, unresolvedTrims: payload.conversion.unresolvedTrims }) };
};

export const isTopologySnapshotOutput = (value: unknown): value is TopologySnapshotOutput => {
  const result = (value as TopologySnapshotOutput)?.result;
  const canonical = result?.status === "accepted" ? result.topologyObject?.canonical : null;
  const analyzed = result?.status === "accepted" ? result.analysis?.topologyObject?.canonical : null;
  return !!result && ["accepted", "unsupported", "failed"].includes(result.status) && result.readOnly === true &&
    typeof result.method === "string" && ["exact-incidence", "tessellated-approximation"].includes(result.fidelity) &&
    ["complete", "partial", "none"].includes(result.correspondence) && Array.isArray(result.diagnostics) &&
    result.diagnostics.every((entry) => entry && typeof entry.code === "string" && typeof entry.message === "string") &&
    (result.status !== "accepted" || (!!canonical && !!analyzed &&
      [canonical.vertices, canonical.edges, canonical.faces, analyzed.vertices, analyzed.edges, analyzed.faces].every(Array.isArray) &&
      !!result.analysis?.homology && (!result.analysis.homology.value ||
        (Array.isArray(result.analysis.homology.value.integer?.groups) && Array.isArray(result.analysis.homology.value.mod2?.groups)))));
};
