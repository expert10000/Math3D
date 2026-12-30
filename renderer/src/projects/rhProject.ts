import {
  captureProjectResources, createMath3DProject, createMixedWorkspaceDocument, exportProjectPackage,
  parseProjectPackage, readRHManifest, replaceMath3DProjectWorkspace, RH_STUDIES, type Math3DProject, type RHManifest,
} from "@math3d/core";

export function attachRHProject(manifest: RHManifest, existing?: Math3DProject): Math3DProject {
  const pinned = readRHManifest(manifest);
  if (!pinned) throw Error("The RH study manifest is invalid or its source is unavailable.");
  if (existing) return replaceMath3DProjectWorkspace(existing,
    createMixedWorkspaceDocument({ ...existing.workspace, rhLaboratory: pinned }));
  const workspace = createMixedWorkspaceDocument({
    entries: [], activeDocumentIds: [], results: [], artifacts: [], relations: [], constructions: [],
    committedSelection: null, rhLaboratory: pinned,
  });
  return createMath3DProject(workspace, { title: "RH Laboratory · " + RH_STUDIES[pinned.state.id].title,
    stableKey: { laboratory: "rh", study: pinned.state.id, experiment: pinned.checksum } });
}

export function exportRHProject(manifest: RHManifest) {
  const project = attachRHProject(manifest);
  return exportProjectPackage(project, captureProjectResources(project, () => null));
}

export function readRHProject(raw: string): RHManifest | null {
  return parseProjectPackage(raw).project.workspace.rhLaboratory ?? null;
}
