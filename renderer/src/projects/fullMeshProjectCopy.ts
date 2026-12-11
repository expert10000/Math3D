import { createMeshDocument, createMixedWorkspaceDocument, type MixedWorkspaceDocument } from "@math3d/core";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { MAX_PROJECT_RESOURCE_BYTES } from "./projectResources";

export function stageFullMeshProjectCopy(workspace: MixedWorkspaceDocument, source: SurfaceMeshData) {
  const byteLength = source.positions.byteLength + (source.indices?.byteLength ?? 0) +
    (source.normals?.byteLength ?? 0) + (source.uvs?.byteLength ?? 0);
  if (byteLength >= MAX_PROJECT_RESOURCE_BYTES) throw new Error("Project source resources exceed 64 MiB.");

  const publisher = MeshDocumentAdapter.fromMesh(source);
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
