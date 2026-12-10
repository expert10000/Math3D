import type { CanonicalSurfaceDefinition, SurfaceIdentity, SurfaceRepresentation, SurfaceResultKind } from "./contracts";
import type { DerivedSurfaceMeshRecord } from "./derivedSurfaceMesh";
import { normalizeCommandEnvelope, normalizeDocumentRelation, normalizeMeshDocument, normalizeSurfaceDocument, type SurfaceDocument } from "@math3d/core";
import type { SurfaceMeshKernelHandoffRecord } from "./surfaceMeshKernelHandoff";
import type { SurfaceReplayBundle } from "./surfaceDocumentAdapter";
import { isSurfaceSnapshotArtifact, type SurfaceSnapshotArtifact } from "./surfaceSnapshotArtifactTypes";

export type SavedSurfaceResultReference = {
  id: string;
  resultKey: string;
  kind: SurfaceResultKind;
  variant: string;
  identity: SurfaceIdentity;
  label: string;
  visible: boolean;
  /** Exact in-memory computation receipt; payload arrays are not persisted. */
  resultReceipt?: { resultVersion: number; updatedAt: number; parameterHash: string };
  /** Probe or layer within a mutable aggregate result slot. */
  targetId?: string;
  /** Immutable, versioned snapshot; older references remain metadata-only. */
  snapshot?: string;
  /** Durable artifact descriptor; hydrated snapshot strings are never written back to localStorage. */
  snapshotArtifact?: SurfaceSnapshotArtifact;
};

export type SurfaceAnalysisWorkspaceDocument = {
  version: 1;
  definitions: CanonicalSurfaceDefinition[];
  savedResults: SavedSurfaceResultReference[];
  derivedMeshes: DerivedSurfaceMeshRecord[];
  kernelDocuments: SurfaceDocument[];
  kernelHandoffs: SurfaceMeshKernelHandoffRecord[];
  kernelReplayBundles: { surfaceId: string; bundle: SurfaceReplayBundle }[];
};

const REPRESENTATIONS: ReadonlySet<SurfaceRepresentation> = new Set([
  "explicit", "implicit", "parametric", "spline", "constructed", "weierstrass", "mesh-backed",
]);

const isNonemptyString = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

const isSurfaceIdentity = (value: unknown): value is SurfaceIdentity => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const identity = value as Partial<SurfaceIdentity>;
  return isNonemptyString(identity.surfaceId) && identity.surfaceId === identity.surfaceId.trim() &&
    Number.isSafeInteger(identity.surfaceRevision) && identity.surfaceRevision! >= 0 &&
    identity.revision === String(identity.surfaceRevision) &&
    REPRESENTATIONS.has(identity.representation!) && isNonemptyString(identity.key) &&
    isNonemptyString(identity.label) && isNonemptyString(identity.sourceLabel);
};

export const createSurfaceAnalysisWorkspaceDocument = (input?: Partial<SurfaceAnalysisWorkspaceDocument>): SurfaceAnalysisWorkspaceDocument => ({
  version: 1,
  definitions: [...(input?.definitions ?? [])],
  savedResults: [...(input?.savedResults ?? [])],
  derivedMeshes: [...(input?.derivedMeshes ?? [])],
  kernelDocuments: [...(input?.kernelDocuments ?? [])],
  kernelHandoffs: [...(input?.kernelHandoffs ?? [])],
  kernelReplayBundles: [...(input?.kernelReplayBundles ?? [])],
});

export const serializeSurfaceAnalysisWorkspace = (document: SurfaceAnalysisWorkspaceDocument): string => JSON.stringify({ ...document,
  savedResults: document.savedResults.map(reference => reference.snapshotArtifact ? { ...reference, snapshot: undefined } : reference) });

export const parseSurfaceAnalysisWorkspace = (serialized: string): SurfaceAnalysisWorkspaceDocument => {
  const value = JSON.parse(serialized) as Partial<SurfaceAnalysisWorkspaceDocument> | null;
  if (!value || value.version !== 1 || !Array.isArray(value.definitions) || !Array.isArray(value.savedResults)) {
    throw new Error("Unsupported Surface Analysis workspace document.");
  }
  for (const definition of value.definitions) {
    if (definition?.version !== 1 || !isNonemptyString(definition.fingerprint) || !REPRESENTATIONS.has(definition.representation)) {
      throw new Error("Invalid canonical Surface definition.");
    }
    if (!isSurfaceIdentity(definition.identity) || definition.identity.representation !== definition.representation) {
      throw new Error("Invalid Surface identity.");
    }
  }
  const savedIds = new Set<string>();
  for (const reference of value.savedResults) {
    if (!reference || !isNonemptyString(reference.id) || !isNonemptyString(reference.resultKey) ||
        !isSurfaceIdentity(reference.identity) || !isNonemptyString(reference.kind) ||
        !isNonemptyString(reference.variant) || !isNonemptyString(reference.label) || typeof reference.visible !== "boolean") {
      throw new Error("Invalid saved Surface result reference.");
    }
    const receipt = reference.resultReceipt;
    if (savedIds.has(reference.id) || (reference.snapshot !== undefined && typeof reference.snapshot !== "string") ||
        (reference.snapshotArtifact !== undefined && !isSurfaceSnapshotArtifact(reference.snapshotArtifact)) ||
        (reference.targetId !== undefined && !isNonemptyString(reference.targetId)) ||
        (receipt !== undefined && (!receipt || !Number.isSafeInteger(receipt.resultVersion) || receipt.resultVersion < 1 ||
          !Number.isFinite(receipt.updatedAt) || receipt.updatedAt < 0 || !isNonemptyString(receipt.parameterHash)))) {
      throw new Error("Invalid saved Surface result reference receipt.");
    }
    savedIds.add(reference.id);
  }
  for (const mesh of value.derivedMeshes ?? []) {
    if (mesh?.version !== 1 || !mesh.identity?.meshId || mesh.identity.version !== 1 || !mesh.identity.source?.surfaceId || !Array.isArray(mesh.history)) {
      throw new Error("Invalid derived SurfaceMesh metadata.");
    }
  }
  for (const document of value.kernelDocuments ?? []) {
    if (!normalizeSurfaceDocument(document).ok) throw new Error("Invalid kernel Surface document.");
  }
  for (const handoff of value.kernelHandoffs ?? []) {
    if (handoff?.version !== 1 || !handoff.meshId || !handoff.handle?.artifactId || !handoff.source?.documentId || !Array.isArray(handoff.relations)) {
      throw new Error("Invalid kernel Surface-to-Mesh handoff.");
    }
    if (handoff.relations.some((relation) => !normalizeDocumentRelation(relation).ok) ||
        (handoff.meshDocument && !normalizeMeshDocument(handoff.meshDocument).ok)) {
      throw new Error("Invalid kernel Surface-to-Mesh lineage.");
    }
  }
  for (const replay of value.kernelReplayBundles ?? []) {
    if (!replay?.surfaceId || !replay.bundle?.checkpoint || !normalizeSurfaceDocument(replay.bundle.checkpoint).ok || !Array.isArray(replay.bundle.transactions) ||
        !Number.isSafeInteger(replay.bundle.cursor) || replay.bundle.cursor < 0 || replay.bundle.cursor > replay.bundle.transactions.length) {
      throw new Error("Invalid Surface command replay bundle.");
    }
    if (replay.bundle.transactions.some((transaction) => !normalizeCommandEnvelope(transaction.forward).ok || !normalizeCommandEnvelope(transaction.inverse).ok)) {
      throw new Error("Invalid Surface command replay transaction.");
    }
  }
  return createSurfaceAnalysisWorkspaceDocument({ ...value,
    savedResults: value.savedResults.map(reference => reference.snapshotArtifact ? { ...reference, snapshot: undefined } : reference) });
};
