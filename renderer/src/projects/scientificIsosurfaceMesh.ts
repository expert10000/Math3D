import { analyzeVectorField3DIsosurfaceTopology, canonicalJsonStringify, createDocumentRelation, createMixedWorkspaceDocument,
  createScientificDatasetLink, parseScientificSceneManifest,
  scientificTileLayout, sha256Checksum, viewerSourceFromDocument,
  withDocumentRelationStatus, verifiedVectorFieldSampler, type CanonicalJsonValue,
  type MixedWorkspaceDocument, type VectorField3DDocument,
  type VectorField3DIsosurface, type TemporalFieldSourceDocument } from "@math3d/core";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import type { SurfaceMeshSource } from "../mesh/surfaceMesh";
import { MIXED_REPLAY_FORMATS } from "../kernel/mixedWorkspaceReplay";
import { loadVerifiedVectorFieldTransfer } from "../vectorfield3d/loadVerifiedVectorFieldTransfer";

export const SCIENTIFIC_ISOSURFACE_MESH_OPERATION = "vector3d.speed-isosurface-mesh";
export type IsosurfaceMeshOrigin = Extract<SurfaceMeshSource,
  { kind: "derivedVectorFieldIsosurface" }>;

/** Qualify the indexed buffers actually handed to Mesh, including float32 clip boundaries. */
function meshHandoffQuality(surface: VectorField3DIsosurface) {
  if (surface.triangleCount > surface.triangleBudget || surface.triangleBudget > 100_000 ||
      !surface.positions.every(Number.isFinite) || !surface.normals.every(Number.isFinite))
    throw new TypeError("Isosurface buffers or triangle budget are invalid.");
  const topology = analyzeVectorField3DIsosurfaceTopology(surface.positions, surface.indices,
    surface.clipBounds, surface.complete);
  return { topology, complete: surface.complete, clipped: topology.clipBoundaryEdgeCount > 0 };
}

const temporalOriginMatches = (origin: IsosurfaceMeshOrigin,
  workspace?: MixedWorkspaceDocument) => {
  if (!origin.temporal) return true;
  const temporal = workspace?.timeSources?.find(item => item.identity.id === origin.temporal!.id);
  return !!temporal && temporal.identity.revision === origin.temporal.revision &&
    temporal.identity.structuralHash === origin.temporal.structuralHash &&
    temporal.source.generationHash === origin.temporal.generationHash &&
    canonicalJsonStringify(temporal.source.frames.map(frame => ({ documentId: frame.documentId,
      revision: frame.revision, structuralHash: frame.structuralHash }))) ===
      canonicalJsonStringify(origin.temporal.frames) &&
    temporal.source.frames.some(frame => frame.time === origin.temporal!.time &&
      frame.documentId === origin.source.documentId) &&
    temporal.source.frames.every(frame => workspace?.entries.some(item =>
      item.module === "vector3d" && item.expected.id === frame.documentId &&
      item.expected.revision === frame.revision &&
      item.expected.structuralHash === frame.structuralHash));
};

export function promoteScientificIsosurfaceMesh(workspace: MixedWorkspaceDocument,
  field: VectorField3DDocument, surface: VectorField3DIsosurface,
  temporal?: TemporalFieldSourceDocument, time?: number) {
  if (temporal && (!temporal.source.frames.some(frame => frame.time === time &&
      frame.documentId === field.identity.id && frame.revision === field.identity.revision &&
      frame.structuralHash === field.identity.structuralHash) ||
      !workspace.timeSources?.some(item => item.identity.id === temporal.identity.id &&
        item.identity.structuralHash === temporal.identity.structuralHash)))
    throw new TypeError("The promoted frame does not match the saved temporal source.");
  if (surface.source.documentId !== field.identity.id ||
      surface.source.revision !== field.identity.revision ||
      surface.source.structuralHash !== field.identity.structuralHash ||
      surface.triangleCount < 1 || surface.indices.length !== surface.triangleCount * 3 ||
      surface.positions.length !== surface.vertexCount * 3 ||
      surface.normals.length !== surface.positions.length)
    throw new TypeError("Isosurface does not match the current field and mesh geometry.");
  const quality = meshHandoffQuality(surface);
  const origin: IsosurfaceMeshOrigin = {
    kind: "derivedVectorFieldIsosurface", source: surface.source,
    sourceHash: surface.sourceHash, sourceReferences: surface.sourceReferences,
    recipe: { level: surface.level, unit: surface.unit,
      clipBounds: surface.clipBounds, triangleBudget: surface.triangleBudget,
      gridShape: surface.gridShape },
    ...quality,
    ...(temporal ? { temporal: { id: temporal.identity.id,
      revision: temporal.identity.revision,
      structuralHash: temporal.identity.structuralHash,
      generationHash: temporal.source.generationHash, time: time!,
      timeUnit: temporal.source.timeAxis.unit,
      frames: temporal.source.frames.map(frame => ({ documentId: frame.documentId,
        revision: frame.revision, structuralHash: frame.structuralHash })) } } : {}),
    verifiedTiles: surface.verifiedTiles ?? null,
  };
  const adapter = MeshDocumentAdapter.fromMesh({ label: `|F| = ${surface.level} ${surface.unit}`,
    positions: surface.positions, normals: surface.normals, indices: surface.indices,
    source: origin });
  const mesh = adapter.document();
  const entries = [...workspace.entries];
  const sourceEntry = entries.findIndex(entry => entry.expected.id === field.identity.id);
  const replacement = { module: "vector3d" as const, checkpoint: field,
    expected: field.identity, replay: null };
  if (sourceEntry < 0) entries.push(replacement);
  else entries[sourceEntry] = replacement;
  if (entries.some(entry => entry.expected.id === mesh.identity.id))
    throw new TypeError("This isosurface Mesh is already in the Project.");
  entries.push({ module: "mesh", checkpoint: mesh, expected: mesh.identity, replay: null });
  const relation = createDocumentRelation({ kind: "generated-by",
    sources: [viewerSourceFromDocument(field)], sourceOrder: "ordered",
    target: { type: "document", generation: viewerSourceFromDocument(mesh) },
    operation: SCIENTIFIC_ISOSURFACE_MESH_OPERATION,
    parameters: { level: surface.level, clipBounds: surface.clipBounds,
      triangleBudget: surface.triangleBudget, topology: quality.topology,
      ...(temporal ? { temporalId: temporal.identity.id,
        temporalHash: temporal.identity.structuralHash, time: time!,
        timeUnit: temporal.source.timeAxis.unit } : {}) } });
  const next = createMixedWorkspaceDocument({ ...workspace, entries,
    activeDocumentIds: [...new Set([...workspace.activeDocumentIds,
      field.identity.id, mesh.identity.id])],
    relations: [...workspace.relations, relation] });
  return { workspace: next, adapter };
}

/** Publish a verified rebuild as a new Mesh revision; retain the old resource in replay. */
export function rebuildScientificIsosurfaceMesh(workspace: MixedWorkspaceDocument,
  adapter: MeshDocumentAdapter, field: VectorField3DDocument,
  surface: VectorField3DIsosurface) {
  const previous = adapter.document();
  const origin = previous.source.origin as IsosurfaceMeshOrigin;
  if (origin.kind !== "derivedVectorFieldIsosurface")
    throw new TypeError("This Mesh has no saved Field Explorer extraction recipe.");
  if (!temporalOriginMatches(origin, workspace))
    throw new TypeError("The saved temporal source changed; the Mesh must be recreated from verified frames.");
  if (field.identity.id !== origin.source.documentId ||
      field.identity.revision !== origin.source.revision ||
      field.identity.structuralHash !== origin.source.structuralHash ||
      canonicalJsonStringify(surface.source) !== canonicalJsonStringify(origin.source))
    throw new TypeError("The source field generation changed. Relink a verified field before rebuilding.");
  if (surface.level !== origin.recipe.level || surface.unit !== origin.recipe.unit ||
      surface.triangleBudget !== origin.recipe.triangleBudget ||
      canonicalJsonStringify(surface.clipBounds) !== canonicalJsonStringify(origin.recipe.clipBounds) ||
      canonicalJsonStringify(surface.gridShape) !== canonicalJsonStringify(origin.recipe.gridShape) ||
      surface.triangleCount < 1 || surface.indices.length !== surface.triangleCount * 3 ||
      surface.positions.length !== surface.vertexCount * 3 ||
      surface.normals.length !== surface.positions.length)
    throw new TypeError("The verified extraction does not match the saved Mesh recipe.");
  if (origin.sourceHash !== surface.sourceHash ||
      canonicalJsonStringify(origin.sourceReferences) !== canonicalJsonStringify(surface.sourceReferences) ||
      canonicalJsonStringify(origin.verifiedTiles) !== canonicalJsonStringify(surface.verifiedTiles ?? null))
    throw new TypeError("Verified source tiles changed. Repair or relink the scientific scene before rebuilding.");
  if (!workspace.entries.some(entry => entry.module === "mesh" &&
      entry.expected.id === previous.identity.id))
    throw new TypeError("The source-linked Mesh is unavailable in this Project.");
  // Build on a copy so a failed Project validation cannot mutate the live Mesh.
  const nextAdapter = MeshDocumentAdapter.restoreReplay(adapter.exportReplay());
  const quality = meshHandoffQuality(surface);
  const nextOrigin: IsosurfaceMeshOrigin = { ...origin, ...quality,
    rebuildSequence: (origin.rebuildSequence ?? 0) + 1,
    verifiedTiles: surface.verifiedTiles ?? null };
  const nextDocument = nextAdapter.replaceMesh({ label: previous.metadata.label,
    positions: surface.positions, normals: surface.normals, indices: surface.indices,
    source: nextOrigin }, "generate", { operation: SCIENTIFIC_ISOSURFACE_MESH_OPERATION,
      level: surface.level, triangleBudget: surface.triangleBudget });
  const replay = nextAdapter.replayBundle();
  const entries = workspace.entries.map(entry => entry.expected.id === previous.identity.id &&
      entry.module === "mesh" ? { ...entry, checkpoint: replay.checkpoint.document,
        expected: nextDocument.identity,
        replay: { format: MIXED_REPLAY_FORMATS.mesh,
          payload: replay as unknown as CanonicalJsonValue } } : entry);
  const relation = createDocumentRelation({ kind: "generated-by",
    sources: [viewerSourceFromDocument(field)], sourceOrder: "ordered",
    target: { type: "document", generation: viewerSourceFromDocument(nextDocument) },
    operation: SCIENTIFIC_ISOSURFACE_MESH_OPERATION,
    parameters: { level: surface.level, clipBounds: surface.clipBounds,
      triangleBudget: surface.triangleBudget, topology: quality.topology,
      previousRevision: previous.identity.revision } });
  const relations = workspace.relations.map(item =>
    item.operation === SCIENTIFIC_ISOSURFACE_MESH_OPERATION &&
    item.target.type === "document" &&
    item.target.generation.documentId === previous.identity.id ?
      withDocumentRelationStatus(item, "stale") : item);
  const next = createMixedWorkspaceDocument({ ...workspace, entries,
    relations: [...relations, relation] });
  return { workspace: next, adapter: nextAdapter, previous: previous.identity,
    current: nextDocument.identity };
}

/** Recheck exactly the v3 tiles named by the saved mesh before declaring it current. */
export async function reverifyScientificIsosurfaceMesh(origin: IsosurfaceMeshOrigin,
  field: VectorField3DDocument,
  bridge?: Window["scientificScenes"],
  workspace?: MixedWorkspaceDocument): Promise<"current" | "stale"> {
  if (!temporalOriginMatches(origin, workspace)) return "stale";
  if (origin.temporal) {
    try {
      for (const frame of origin.temporal.frames) {
        const document = workspace?.entries.find(item => item.module === "vector3d" &&
          item.expected.id === frame.documentId)?.checkpoint;
        if (document?.format !== "math3d.vector-field3d-document" ||
            document.source.field.kind !== "scientific-bundle") return "stale";
        verifiedVectorFieldSampler(document,
          await loadVerifiedVectorFieldTransfer(document, bridge));
      }
    } catch { return "stale"; }
  }
  if (field.identity.id !== origin.source.documentId ||
      field.identity.revision !== origin.source.revision ||
      field.identity.structuralHash !== origin.source.structuralHash)
    return "stale";
  if (!origin.sourceReferences) return "current";
  if (field.source.field.kind !== "scientific-bundle" ||
      !bridge?.openGraphDatasetReference) return "stale";
  const refs = origin.sourceReferences;
  if (canonicalJsonStringify(field.source.field.references) !== canonicalJsonStringify(refs) ||
      origin.sourceHash !== createScientificDatasetLink(refs).sourceHash) return "stale";
  try {
    const opened = await bridge.openGraphDatasetReference({ locator: refs[0].locator,
      sceneFingerprint: refs[0].sceneFingerprint });
    if (!opened.ok) return "stale";
    try {
      const manifest = parseScientificSceneManifest(opened.source.manifestJson);
      if (!manifest.ok) return "stale";
      if (origin.verifiedTiles) {
        if (manifest.value.schema !== "scientific-scene/v3" ||
            !bridge.previewVectorTiles || origin.verifiedTiles.length !== 3) return "stale";
        const dataset = manifest.value.datasets.find(item => item.id === refs[0].datasetId);
        if (!dataset || dataset.shape.length !== 3) return "stale";
        const samples = new Map<string, [number, number, number]>();
        for (const saved of origin.verifiedTiles) {
          if (!refs.some(ref => ref.component === saved.name &&
              ref.resourceSha256 === saved.resourceSha256) ||
              saved.tileIndices.length < 1 ||
              saved.verifiedTiles !== saved.tileIndices.length ||
              new Set(saved.tileIndices).size !== saved.tileIndices.length ||
              saved.tileSetSha256 !== sha256Checksum(new TextEncoder().encode(
                saved.tileIndices.map((index, at) =>
                  `${index}:${saved.tileSha256[at]}`).join("|"))).slice(7)) return "stale";
          const resource = manifest.value.resources.find(item => item.sha256 === saved.resourceSha256);
          if (!resource?.tileShape || !resource.tileSha256 ||
              saved.tileIndices.length !== saved.tileSha256.length) return "stale";
          const layout = scientificTileLayout(dataset.shape, resource.tileShape);
          if (saved.totalTiles !== layout.length) return "stale";
          for (const index of saved.tileIndices) {
            const tile = layout[index];
            if (!tile || resource.tileSha256[index] !== saved.tileSha256[saved.tileIndices.indexOf(index)])
              return "stale";
            samples.set(tile.start.join(","), tile.start);
          }
        }
        const expected = new Map(origin.verifiedTiles.map(part => [part.name,
          new Map(part.tileIndices.map((index, at) => [index, part.tileSha256[at]!]))]));
        const seen = new Map(origin.verifiedTiles.map(part => [part.name, new Set<number>()]));
        const points = [...samples.values()];
        for (let at = 0; at < points.length; at += 32) {
          const transfers = await bridge.previewVectorTiles({ fingerprint: opened.source.fingerprint,
            datasetId: refs[0].datasetId, components: refs.map(ref => ref.component) as
              [string, string, string], indicesBatch: points.slice(at, at + 32) });
          for (const transfer of transfers) for (const part of transfer.components) {
            const hash = expected.get(part.name)?.get(part.tileIndex);
            if (hash === undefined) continue;
            if (part.tileSha256 !== hash || sha256Checksum(part.bytes) !== `sha256:${hash}`)
              return "stale";
            seen.get(part.name)!.add(part.tileIndex);
          }
        }
        if (origin.verifiedTiles.some(part =>
          seen.get(part.name)?.size !== part.tileIndices.length)) return "stale";
      } else {
        if (manifest.value.schema === "scientific-scene/v3" ||
            !bridge.previewVectorVolume) return "stale";
        await bridge.previewVectorVolume({ fingerprint: opened.source.fingerprint,
          datasetId: refs[0].datasetId,
          components: refs.map(ref => ref.component) as [string, string, string] });
      }
      return "current";
    } finally { await bridge.closeGraphDataset(opened.source.fingerprint); }
  } catch { return "stale"; }
}
