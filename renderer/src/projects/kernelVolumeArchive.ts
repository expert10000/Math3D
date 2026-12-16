import { structuralHash, type Math3DProject, type MixedWorkspaceDocument } from "@math3d/core";
import type { verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import type { VolumeReplayBundle } from "../volume/volumeDocumentAdapter";
import { nativeVolumeReplaySources } from "./nativeVolumeRestore";
import { loadLibraryProject } from "./projectLibrary";
import { loadProjectResources } from "./projectResourceArchive";
import { projectResourceInventory, type VerifiedProjectResources } from "./projectResources";

type ResolvedWorkspace = ReturnType<typeof verifyMixedWorkspaceReplay>;
export type KernelVolumeArchiveOwner = Readonly<{ project: Math3DProject; resources: VerifiedProjectResources }>;
export type KernelVolumeArchiveBinding = Readonly<{
  projectId: string;
  documentId: string;
  payloads: Readonly<Record<string, string>>;
}>;
export type KernelVolumeArchiveOpen = { documentId: string } & (KernelVolumeArchiveOwner | { error: string });

function pinnedPayloads(workspace: MixedWorkspaceDocument, resolved: ResolvedWorkspace, documentId: string, owner: KernelVolumeArchiveOwner) {
  const entry = workspace.entries.find(candidate => candidate.expected.id === documentId);
  const document = resolved.get(documentId);
  if (!entry || document?.format !== "math3d.volume-document" || !owner.resources.verifiedFor(owner.project)) return null;
  const sources = nativeVolumeReplaySources(document, entry.replay?.payload as VolumeReplayBundle | undefined)
    .filter(source => source.representation === "dense-scalar-grid");
  if (!sources.length) return null;
  const owned = new Map(projectResourceInventory(owner.project).filter(item =>
    item.kind === "volume-payload" && item.owners.includes(documentId)).map(item => [item.id, item]));
  const checksums = new Map<string, string>();
  for (const { payload, spatial } of sources) {
    if (!payload) return null;
    const item = owned.get(payload.handle), shape = [...spatial.dimensions, payload.components];
    if (!item || item.encoding !== `math3d.volume-${payload.scalarType}.le.v1` ||
      item.shape.length !== shape.length || item.shape.some((size, axis) => size !== shape[axis])) return null;
    const checksum = owner.resources.checksum(item);
    if (!checksum) return null;
    checksums.set(item.id, checksum);
  }
  return Object.fromEntries(checksums);
}

export function bindKernelVolumeArchive(workspace: MixedWorkspaceDocument, resolved: ResolvedWorkspace,
  owner: KernelVolumeArchiveOwner, documentId: string): KernelVolumeArchiveBinding | null {
  const payloads = pinnedPayloads(workspace, resolved, documentId, owner);
  return payloads ? { projectId: owner.project.identity.id, documentId, payloads } : null;
}

export function serializeKernelVolumeArchiveBinding(workspace: MixedWorkspaceDocument, binding: KernelVolumeArchiveBinding): string {
  return JSON.stringify({ workspaceHash: structuralHash(workspace), ...binding });
}

export async function openKernelVolumeArchive(raw: string, workspace: MixedWorkspaceDocument, resolved: ResolvedWorkspace): Promise<KernelVolumeArchiveOpen | null> {
  let binding: KernelVolumeArchiveBinding & { workspaceHash: string };
  try { binding = JSON.parse(raw); } catch { return null; }
  if (!binding || typeof binding.projectId !== "string" ||
    resolved.get(binding.documentId)?.format !== "math3d.volume-document" || binding.workspaceHash !== structuralHash(workspace)) return null;
  try {
    const project = loadLibraryProject(localStorage, binding.projectId);
    const resources = await loadProjectResources(project, { primaryOnly: true });
    const payloads = pinnedPayloads(workspace, resolved, binding.documentId, { project, resources });
    if (!payloads) throw new Error("Missing or invalid Volume source resource in the saved Project archive.");
    if (!binding.payloads || Object.keys(payloads).length !== Object.keys(binding.payloads).length ||
      Object.entries(payloads).some(([id, checksum]) => binding.payloads[id] !== checksum))
      throw new Error("Volume source checksum differs from the saved mixed workspace.");
    return { documentId: binding.documentId, project, resources };
  } catch (error) {
    return { documentId: binding.documentId, error: error instanceof Error ? error.message : String(error) };
  }
}
