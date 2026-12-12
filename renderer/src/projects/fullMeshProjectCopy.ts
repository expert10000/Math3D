import {
  createDocumentRelation, createMeshDocument, createMixedWorkspaceDocument, createStableDocumentId,
  viewerSourceFromDocument, type MeshDocument, type MixedWorkspaceDocument,
} from "@math3d/core";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { MAX_PROJECT_RESOURCE_BYTES } from "./projectResources";

function publishProjectMeshCopy(source: SurfaceMeshData) {
  const byteLength = source.positions.byteLength + (source.indices?.byteLength ?? 0) +
    (source.normals?.byteLength ?? 0) + (source.uvs?.byteLength ?? 0);
  if (byteLength >= MAX_PROJECT_RESOURCE_BYTES) throw new Error("Project source resources exceed 64 MiB.");
  return MeshDocumentAdapter.fromMesh(source);
}

export function stageFullMeshProjectCopy(workspace: MixedWorkspaceDocument, source: SurfaceMeshData) {
  const publisher = publishProjectMeshCopy(source);
  const original = publisher.document();
  const document = createMeshDocument({
    source: original.source,
    stableKey: { original: original.identity.id, role: "project-full-source" },
    label: `${source.label} (full source)`,
    importedFrom: original.metadata.importedFrom,
  });
  const adapter = new MeshDocumentAdapter(document, publisher.resources);
  const id = document.identity.id;
  if (workspace.entries.some(entry => entry.expected.id === id)) {
    return { workspace, adapter, added: false };
  }
  return {
    workspace: createMixedWorkspaceDocument({
      ...workspace,
      entries: [...workspace.entries, { module: "mesh", checkpoint: document, expected: document.identity, replay: null }],
      activeDocumentIds: [...workspace.activeDocumentIds, id],
    }),
    adapter,
    added: true,
  };
}

export function stageMeshComponentProjectCopy(
  workspace: MixedWorkspaceDocument,
  component: SurfaceMeshData,
  parent: MeshDocument,
  firstFace: number,
) {
  const publisher = publishProjectMeshCopy(component);
  const published = publisher.document();
  const source = viewerSourceFromDocument(parent);
  const stableKey = { source, firstFace, role: "edge-connected-component" };
  const document = createMeshDocument({
    source: { ...published.source, objectId: createStableDocumentId("mesh-component", stableKey) },
    stableKey,
    label: component.label,
    importedFrom: parent.metadata.importedFrom,
  });
  const adapter = new MeshDocumentAdapter(document, publisher.resources);
  const id = document.identity.id;
  if (workspace.entries.some(entry => entry.expected.id === id)) return { workspace, adapter, added: false };

  const relation = createDocumentRelation({
    kind: "derived-from", sources: [source], sourceOrder: "ordered",
    target: { type: "document", generation: viewerSourceFromDocument(document) },
    operation: "mesh.extract-component",
    parameters: { firstFace, faceCount: (component.indices?.length ?? 0) / 3, sourceChecksum: parent.source.resource.checksum },
  });
  return {
    workspace: createMixedWorkspaceDocument({
      ...workspace,
      entries: [...workspace.entries, { module: "mesh", checkpoint: document, expected: document.identity, replay: null }],
      activeDocumentIds: [...workspace.activeDocumentIds, id],
      relations: [...workspace.relations, relation],
    }),
    adapter,
    added: true,
  };
}
