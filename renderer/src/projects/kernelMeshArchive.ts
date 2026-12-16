import { structuralHash, type MixedWorkspaceDocument } from "@math3d/core";
import type { verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import type { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import type { MeshReplayBundle } from "../mesh/meshReplay";
import { meshReplayEditable, restoreNativeMeshAdapter } from "./nativeMeshRestore";
import { loadLibraryProject } from "./projectLibrary";
import { loadProjectResources } from "./projectResourceArchive";
import { projectResourceInventory } from "./projectResources";

export type KernelMeshArchiveBinding = Readonly<{ projectId: string; documentId: string }>;
export type KernelMeshArchiveOpen = KernelMeshArchiveBinding & ({ adapter: MeshDocumentAdapter } | { error: string });

export function serializeKernelMeshArchiveBinding(workspace: MixedWorkspaceDocument, binding: KernelMeshArchiveBinding): string {
  return JSON.stringify({ workspaceHash: structuralHash(workspace), ...binding });
}

export async function openKernelMeshArchive(raw: string, workspace: MixedWorkspaceDocument,
  resolved: ReturnType<typeof verifyMixedWorkspaceReplay>): Promise<KernelMeshArchiveOpen | null> {
  let binding: KernelMeshArchiveBinding & { workspaceHash: string };
  try { binding = JSON.parse(raw); } catch { return null; }
  if (!binding || typeof binding.projectId !== "string" ||
    typeof binding.documentId !== "string" || binding.workspaceHash !== structuralHash(workspace)) return null;
  const { projectId, documentId } = binding;
  const entry = workspace.entries.find(candidate => candidate.module === "mesh" && candidate.expected.id === documentId);
  const document = resolved.get(documentId);
  if (!entry || document?.format !== "math3d.mesh-document") return null;
  try {
    const replay = entry.replay?.payload as unknown as MeshReplayBundle | undefined;
    if (!meshReplayEditable(document, replay)) throw new TypeError("This Mesh history needs a different editor.");
    const project = loadLibraryProject(localStorage, projectId);
    const resources = await loadProjectResources(project, { primaryOnly: true });
    const owned = new Map(projectResourceInventory(project).filter(item =>
      item.kind === "mesh-buffers" && item.owners.includes(documentId)).map(item => [item.id, item]));
    // The verified replay already carries the expected checksum for each buffer.
    const adapter = restoreNativeMeshAdapter(document, replay, reference => {
      const item = owned.get(reference.id);
      return item?.checksum === reference.checksum ? resources.bytes(item) : null;
    });
    return { projectId, documentId, adapter };
  } catch (error) {
    return { projectId, documentId, error: error instanceof Error ? error.message : String(error) };
  }
}
