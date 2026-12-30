import { capturedCurveSources } from "./capturedCurveSources";
import { additionalReplayEditable } from "./additionalProjectSession";
import { captureProjectResources, projectResourceInventory, verifyProjectResourceBytes, parseProjectPackage, MAX_PROJECT_PACKAGE_BYTES, type VerifiedProjectResources } from "./projectResources";
import { meshReplayEditable } from "./nativeMeshRestore";
import type { MeshReplayBundle } from "../mesh/meshReplay";
import { geometryDocumentEditable, projectConstructionsEditable } from "./nativeGeometryRestore";
import { nativeDocumentEditable } from "./nativeProjectRestore";
import { parseCurveAnalysisWorkspace } from "../curveAnalysis/persistence";
import { curveFromSceneDefinition, curveSceneDocument } from "../curveAnalysis/curveScene";
import { scientificDocumentEditable } from "./nativeScientificRestore";
import { volumeDocumentEditable, volumePayloadRequired, validateNativeVolumeReplay } from "./nativeVolumeRestore";
import type { VolumeReplayBundle } from "../volume/volumeDocumentAdapter";
import { canonicalJsonStringify, createMixedWorkspaceDocument, matchesScientificSourceGeneration, viewerSourceFromDocument, MAX_MATH3D_PROJECT_BYTES, parseMath3DProject,
  serializeMath3DProject, replaceMath3DProjectWorkspace, type Graph2DPointTableReference,
  mergeGraph2DHandoffCheckpoint,
  PROJECT_SCIENTIFIC_SELECTIONS_CAPABILITY,
  PROJECT_DERIVED_FIELDS_CAPABILITY,
  type Math3DProject, type MixedWorkspaceDocument } from "@math3d/core";
import { verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import { planProjectMigration, type ProjectMigrationPlan } from "./projectMigrationPlan";

export const MAX_PROJECT_IMPORT_BYTES = MAX_MATH3D_PROJECT_BYTES + 64 * 1024;
export type ProjectCompatibilityOptions = {
  resources?: VerifiedProjectResources;
  artifactAvailable?: (id: string, hash: string | null) => boolean;
  tableAvailable?: (reference: Graph2DPointTableReference) => boolean;
};
type Resource = { id: string; kind: string; checksum: string | null; byteLength: number | null; requiredForSource: boolean; available: boolean };
const promotions = new Set(["graph2d.promote-curve", "graph2d.revolve-surface", "graph2d.extrude-surface", "graph2d.promote-geometry"]);

/** Every module is replay-verified; native editing is qualified by its supported source adapter. */
export const inspectProjectCompatibility = (project: Math3DProject, options: ProjectCompatibilityOptions = {}) => {
  const canonical = parseMath3DProject(serializeMath3DProject(project)), resolved = verifyMixedWorkspaceReplay(canonical.workspace);
  const reasons: string[] = [], resources = new Map<string, Resource>();
  const sceneGenerations = new Map<string, { revision: number; structuralHash: string }>();
  if (canonical.workspace.curveWorkspace) {
    try {
      const state = parseCurveAnalysisWorkspace(JSON.stringify(canonical.workspace.curveWorkspace.payload));
      for (const entry of state.scene.entries) {
        curveFromSceneDefinition(entry.definition);
        const document = curveSceneDocument(entry), saved = resolved.get(document.identity.id);
        if (!saved || saved.identity.revision !== document.identity.revision || saved.identity.structuralHash !== document.identity.structuralHash) throw new TypeError("A scene source does not match its saved native Curve generation.");
        sceneGenerations.set(document.identity.id, document.identity);
      }
    } catch (error) { reasons.push(`Curves project state cannot be restored: ${String(error)}`); }
  }
  const add = (resource: Omit<Resource, "available">, availableOverride?: boolean) => {
    let available = false;
    try { available = availableOverride ?? (resource.checksum !== null && (options.artifactAvailable?.(resource.id, resource.checksum) ?? false)); } catch { /* unknown bytes remain unavailable */ }
    const key = `${resource.kind}:${resource.id}`, old = resources.get(key);
    if (old && old.checksum !== resource.checksum) throw new TypeError("Conflicting external resource checksums.");
    resources.set(key, { ...resource, requiredForSource: resource.requiredForSource || (old?.requiredForSource ?? false), available });
  };
  for (const artifact of canonical.workspace.artifacts) if (artifact.handle.role !== "mathematical-derivation") add({ id: artifact.handle.artifactId, kind: `analysis-${artifact.handle.kind}`,
    checksum: artifact.contentHash, byteLength: artifact.byteLength, requiredForSource: false });
  const requiredCapabilities = new Set<string>();
  if (canonical.workspace.scientificSelections?.length)
    requiredCapabilities.add(PROJECT_SCIENTIFIC_SELECTIONS_CAPABILITY);
  if (canonical.workspace.derivedFields?.length)
    requiredCapabilities.add(PROJECT_DERIVED_FIELDS_CAPABILITY);
  for (const document of resolved.values()) {
    if (document.format === "math3d.graph2d-document") {
      document.requiredCapabilities.forEach((capability) => requiredCapabilities.add(capability));
      for (const object of document.source.objects) if (object.kind === "point-series") {
        let available = false; try { available = options.tableAvailable?.(object.table) ?? false; } catch { /* table unavailable */ }
        add({ id: object.table.id, kind: "graph-point-table", checksum: object.table.checksum, byteLength: null, requiredForSource: true }, available);
      }
    } else if (document.format === "math3d.mesh-document") add({ id: document.source.resource.id, kind: "mesh-buffers", checksum: document.source.resource.checksum, byteLength: null, requiredForSource: true });
    else if (document.format === "math3d.volume-document" && document.source.payload) add({ id: document.source.payload.handle, kind: "volume-payload", checksum: null, byteLength: document.source.payload.byteLength, requiredForSource: volumePayloadRequired(document) });
    else if (document.format === "math3d.surface-document" && document.source.definition.meshId && !resolved.has(document.source.definition.meshId)) {
      const id = document.source.definition.meshId, mesh = [...resolved.values()].find((item) => item.format === "math3d.mesh-document" && item.source.resource.id === id);
      add({ id, kind: "mesh-buffers", checksum: mesh?.format === "math3d.mesh-document" ? mesh.source.resource.checksum : null, byteLength: null, requiredForSource: true });
    }
  }
  for (const item of projectResourceInventory(canonical)) {
    const bytes = options.resources?.bytes(item);
    if (bytes) verifyProjectResourceBytes(item, bytes);
    const available = !!bytes || (item.kind === "graph-point-table" && (options.tableAvailable?.(item.reference as Graph2DPointTableReference) ?? false));
    add({ id: item.id, kind: item.kind, checksum: item.checksum, byteLength: bytes?.length ?? (item.kind === "volume-payload" ? (item.reference as { byteLength: number }).byteLength : null), requiredForSource: item.required }, available);
  }
  if (!canonical.workspace.entries.length && !canonical.workspace.rhLaboratory)
    reasons.push("The project has no documents to open.");
  const capturedCurves = capturedCurveSources(canonical.workspace);
  const documents = canonical.workspace.entries.map((entry) => {
    let editable = entry.module === "graph2d" || entry.module === "vector3d" || entry.module === "vector2d" || entry.module === "field";
    if (entry.module === "curve" || entry.module === "surface") {
      const parents = canonical.workspace.relations.filter((relation) => promotions.has(relation.operation) && relation.target.type === "document" && relation.target.generation.documentId === entry.expected.id);
      const graph = parents.length === 1 ? resolved.get(parents[0]!.sources[0]?.documentId ?? "") : null;
      editable = graph?.format === "math3d.graph2d-document" && parents.length === 1 && parents[0]!.sources.length === 1 && parents[0]!.sources[0]!.documentId === graph.identity.id &&
        matchesScientificSourceGeneration(parents[0]!.sources[0]!, viewerSourceFromDocument(graph)) && parents[0]!.target.type === "document" &&
        matchesScientificSourceGeneration(parents[0]!.target.generation, viewerSourceFromDocument({ identity: entry.expected })) &&
        typeof (parents[0]!.parameters as Record<string, unknown>).sourceObjectId === "string" &&
        graph.source.objects.some((object) => object.id === (parents[0]!.parameters as Record<string, unknown>).sourceObjectId);
    }
    const document = resolved.get(entry.expected.id)!;
    if (document.format === "math3d.curve-document" && sceneGenerations.has(document.identity.id)) editable = true;
    if ((document.format === "math3d.curve-document" || document.format === "math3d.surface-document") && nativeDocumentEditable(document)) editable = true;
    if (document.format === "math3d.mesh-document" && meshReplayEditable(document, entry.replay?.payload as unknown as MeshReplayBundle | undefined)) editable = true;
    if (document.format === "math3d.geometry-document" && geometryDocumentEditable(document)) editable = true;
    if (document.format === "math3d.volume-document" && volumeDocumentEditable(document)) {
      try { validateNativeVolumeReplay(document, entry.replay?.payload as unknown as VolumeReplayBundle | undefined, options.resources); editable = true; }
      catch { editable = false; }
    }
    if ((document.format === "math3d.topology-document" || document.format === "math3d.complex-analysis-document") && scientificDocumentEditable(document)) editable = true;
    if (!editable && additionalReplayEditable(entry, document, { documents: resolved, resources: options.resources, capturedCurves })) editable = true;
    if (canonical.metadata.documents?.[entry.expected.id]?.archived) editable = false;
    if (!editable && entry.module !== "quantum") reasons.push(`${entry.module}: this document has verified preview support; its editor state cannot be fully restored by this host adapter.`);
    return { id: entry.expected.id, module: entry.module, revision: entry.expected.revision, replayVerified: true, editable,
      readOnly: entry.module === "quantum" };
  });
  if (!projectConstructionsEditable(canonical.workspace)) reasons.push("Saved construction/script state has preview support; the active editor adapters do not restore it.");
  const sidecars = [...resources.values()];
  if (sidecars.some((resource) => resource.requiredForSource && !resource.available)) reasons.push("Required source sidecars are missing or unverified on this computer.");
  const engines = [...new Map(canonical.workspace.results.map((result) => [`${result.provenance.engine.name}@${result.provenance.engine.version}`, result.provenance.engine])).values()];
  const checkpoint = createMixedWorkspaceDocument({ ...canonical.workspace, entries: canonical.workspace.entries.map((entry) => ({ ...entry, checkpoint: resolved.get(entry.expected.id)!, replay: null })) });
  return { project: canonical, checkpoint, resolved, documents, requiredCapabilities: [...requiredCapabilities].sort(), sidecars, engines, reasons, canOpenWorkspace: reasons.length === 0 };
};
export type ProjectCompatibility = ReturnType<typeof inspectProjectCompatibility>;

export type ProjectImportPreview = ProjectCompatibility & {
  resources: VerifiedProjectResources | undefined;
  inputKind: string;
  migration?: ProjectMigrationPlan;
};
export const previewProjectImport = (input: string | Uint8Array, options: ProjectCompatibilityOptions = {}): ProjectImportPreview => {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  if (bytes.byteLength > MAX_PROJECT_PACKAGE_BYTES) throw new TypeError("Project import exceeds its size limit.");
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Unsupported project file.");
  if (value.format === "math3d-project" || value.format === "math3d-bundle")
    throw new TypeError("This is a standalone Workbook session. Import it from the Workbook controls, then use Save active Workbook to Project.");
  if (value.format === "math3d.project-package") {
    const { project, resources } = parseProjectPackage(raw);
    return { ...inspectProjectCompatibility(project, { ...options, resources }), resources, inputKind: "Project with verified source resources" };
  }
  if (bytes.byteLength > MAX_PROJECT_IMPORT_BYTES) throw new TypeError("Project import exceeds its size limit.");
  const migration = planProjectMigration(bytes);
  const project = migration.project;
  const inputKind = migration.source.format === "math3d.project" ? "Named project" :
    migration.source.format === "math3d.mixed-workspace" ? "Legacy mixed workspace (explicit adoption)" :
      "Graph workspace handoff (explicit adoption)";
  // Host caches may belong to another project. Rebuild only this project's
  // descriptors/owners; unrelated source bytes never enter its staged archive.
  const resources = options.resources ? captureProjectResources(project, (item) => options.resources!.bytes(item), true) : undefined;
  return { ...inspectProjectCompatibility(project, { ...options, resources }), resources, inputKind, migration };
};
export const exportProjectFile = (project: Math3DProject): string => {
  const bytes = serializeMath3DProject(project); verifyMixedWorkspaceReplay(project.workspace); return bytes;
};
export const projectCheckpoint = (workspace: MixedWorkspaceDocument): MixedWorkspaceDocument => {
  const resolved = verifyMixedWorkspaceReplay(workspace);
  return createMixedWorkspaceDocument({ ...workspace, entries: workspace.entries.map((entry) => ({ ...entry, checkpoint: resolved.get(entry.expected.id)!, replay: null })) });
};
/** Explicit portable snapshots retain scientific generations; only command replay is resolved. */
export const exportProjectCheckpointFile = (project: Math3DProject): string =>
  exportProjectFile(replaceMath3DProjectWorkspace(project, projectCheckpoint(project.workspace)));
/** Retain imported analysis/companions while live source commands advance their own identities and replay. */
export const mergeProjectLiveWorkspace = (retained: MixedWorkspaceDocument, live: MixedWorkspaceDocument): MixedWorkspaceDocument => {
  const studyFields = live.studies !== undefined ? { studies: live.studies } :
    retained.studies === undefined ? {} : { studies: retained.studies };
  // A Graph or other editor capture does not own the imported Quantum Study layout.
  const quantumStudyFields = live.quantumStudies !== undefined ? { quantumStudies: live.quantumStudies } :
    retained.quantumStudies === undefined ? {} : { quantumStudies: retained.quantumStudies };
  const scientificSelections = retained.scientificSelections === undefined && live.scientificSelections === undefined ?
    undefined : [...new Map([...(retained.scientificSelections ?? []), ...(live.scientificSelections ?? [])]
      .map(selection => [selection.identity.kind === "authored" ? selection.identity.id : "", selection])).values()];
  const selectionFields = scientificSelections === undefined ? {} : { scientificSelections };
  const derivedFields = retained.derivedFields === undefined && live.derivedFields === undefined ?
    undefined : [...new Map([...(retained.derivedFields ?? []), ...(live.derivedFields ?? [])]
      .map(document => [document.identity.id, document])).values()];
  const derivedFieldsField = derivedFields === undefined ? {} : { derivedFields };
  const quantum = retained.entries.filter((entry) => entry.module === "quantum");
  const combined = quantum.length ? createMixedWorkspaceDocument({ ...live, ...studyFields, ...quantumStudyFields,
    entries: [...live.entries.filter((entry) => entry.module !== "quantum"), ...quantum],
    activeDocumentIds: [...new Set([...live.activeDocumentIds.filter((id) => live.entries.some((entry) => entry.module !== "quantum" && entry.expected.id === id)),
      ...retained.activeDocumentIds.filter((id) => quantum.some((entry) => entry.expected.id === id))])] }) :
    createMixedWorkspaceDocument({ ...live, ...studyFields, ...quantumStudyFields });
  const previousGraphs = retained.entries.filter((entry) => entry.module === "graph2d"), liveGraphs = combined.entries.filter((entry) => entry.module === "graph2d");
  const merge = <T>(saved: readonly T[], current: readonly T[], key: (item: T) => string): T[] =>
    [...new Map([...saved, ...current].map((item) => [key(item), item])).values()];
  const retainedEvidence = {
    results: merge(retained.results, combined.results, result => result.resultId),
    artifacts: merge(retained.artifacts, combined.artifacts, artifact => artifact.handle.artifactId),
    relations: merge(retained.relations, combined.relations, relation => relation.relationId),
    constructions: merge(retained.constructions, combined.constructions, canonicalJsonStringify),
  };
  if (previousGraphs.length !== 1 || liveGraphs.length !== 1 || previousGraphs[0]!.expected.id !== liveGraphs[0]!.expected.id) {
    // A Project may be visible while its editor module has not loaded. The live
    // capture is then incomplete, not an instruction to delete saved documents.
    // Explicit Project deletion uses deleteProjectDocument instead.
    const liveIds = new Set(combined.entries.map((entry) => entry.expected.id));
    const missing = retained.entries.filter((entry) => !liveIds.has(entry.expected.id));
    if (!missing.length) return createMixedWorkspaceDocument({ ...combined, ...selectionFields, ...derivedFieldsField, ...retainedEvidence });
    const missingIds = new Set<string>(missing.map((entry) => entry.expected.id));
    return createMixedWorkspaceDocument({ ...combined, ...selectionFields, ...derivedFieldsField,
      entries: [...combined.entries, ...missing],
      activeDocumentIds: [...new Set([...combined.activeDocumentIds, ...retained.activeDocumentIds.filter((id) => missingIds.has(id))])],
      ...retainedEvidence,
    });
  }
  const merged = mergeGraph2DHandoffCheckpoint(projectCheckpoint(retained), projectCheckpoint(combined));
  const entries = new Map([...retained.entries, ...combined.entries].map((entry) => [entry.expected.id, entry]));
  return createMixedWorkspaceDocument({ ...merged, ...selectionFields, ...derivedFieldsField,
    ...(combined.entries.find(entry => entry.expected.id === combined.activeDocumentIds[0])?.module === "vector3d" ? {
      activeDocumentIds: [...new Set([...combined.activeDocumentIds,
        ...retained.activeDocumentIds.filter(id => !combined.entries.some(entry => entry.expected.id === id))])] } : {}),
    constructions: live.constructions, entries: merged.entries.map((entry) => entries.get(entry.expected.id)!) });
};
