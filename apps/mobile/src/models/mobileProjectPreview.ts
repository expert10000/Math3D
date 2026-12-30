import { adoptMixedWorkspaceProject, parseMath3DProject, parseMixedWorkspaceDocument, parseWorkspaceProjectHandoff, requirePlatformFacilities,
  FIELD_REGION, structuralHash, serializeMath3DProject, parseProjectPackage, type Math3DProject, type ProjectResourceSidecar } from "@math3d/core";
import type { PlatformCapabilitySnapshot } from "@math3d/core";
import type { MobileStoredSceneProject } from "./mobileScene";
import { mobileProjectResourceContext, readMobileProjectResources } from "./mobileProjectResources";
import { resolveMobileProjectWorkspace } from "./mobileProjectReplay";
import { mobileSurfaceUnavailableReason } from "./mobileProjectSurface";
import { mobileCurveUnavailableReason } from "./mobileProjectCurve";

const regionCopyId = (id: string, revision: string) => id + ":copy:" + revision.slice(7);

function retainsRegionCopyIdentity(stored: MobileStoredSceneProject, project: Math3DProject) {
  const origin = stored.source;
  return stored.projectResources !== undefined && !!origin?.handoffRevision && /^sha256:[0-9a-f]{64}$/.test(origin.handoffRevision) &&
    origin.sourceProjectId === project.identity.id &&
    stored.id === regionCopyId(project.identity.id, origin.handoffRevision);
}

/** Validate every checkpoint, retaining unsupported editors, lineage and unavailable resource references. */
export const readMobilePreviewProject = (stored: MobileStoredSceneProject): Math3DProject => {
  if (stored.projectType !== "project-preview") throw new TypeError("Not a saved project preview.");
  const project = parseMath3DProject(stored.serializedProject);
  if (project.workspace.entries.some(entry => !["graph2d", "curve", "surface"].includes(entry.module) && entry.replay !== null)) throw new TypeError("Export checkpoint JSON for documents other than Graphs, Curves and Surfaces on desktop before mobile preview import.");
  const documents = resolveMobileProjectWorkspace(project.workspace);
  if ((project.identity.id !== stored.id && !retainsRegionCopyIdentity(stored, project)) ||
      project.metadata.title !== stored.title) throw new TypeError("Project preview identity is inconsistent.");
  if (stored.projectResources !== undefined) readMobileProjectResources(stored);
  if (stored.activeGraphDocumentId !== undefined && !project.workspace.entries.some(entry => entry.module === "graph2d" &&
    entry.expected.id === stored.activeGraphDocumentId && !project.metadata.documents?.[entry.expected.id]?.archived))
    throw new TypeError("Selected mobile Graph is unavailable or archived.");
  if ([stored.activeGraphDocumentId, stored.activeCurveDocumentId, stored.activeSurfaceDocumentId].filter(id => id !== undefined).length > 1)
    throw new TypeError("Only one mobile project document may be active.");
  if (stored.activeCurveDocumentId !== undefined) {
    const curve = documents.get(stored.activeCurveDocumentId);
    const replay = project.workspace.entries.find(entry => entry.expected.id === stored.activeCurveDocumentId)?.replay;
    if (curve?.format !== "math3d.curve-document" || project.metadata.documents?.[curve.identity.id]?.archived ||
        mobileCurveUnavailableReason(curve, replay?.payload as import("@math3d/kernel").CurveReplayBundle | undefined))
      throw new TypeError("Selected mobile Curve is unavailable, unsupported or archived.");
  }
  if (stored.activeSurfaceDocumentId !== undefined) {
    const surface = documents.get(stored.activeSurfaceDocumentId);
    const replay = project.workspace.entries.find(entry => entry.expected.id === stored.activeSurfaceDocumentId)?.replay;
    if (surface?.format !== "math3d.surface-document" || project.metadata.documents?.[surface.identity.id]?.archived ||
        mobileSurfaceUnavailableReason(surface, replay?.payload as import("@math3d/kernel").SurfaceReplayBundle | undefined))
      throw new TypeError("Selected mobile Surface is unavailable, unsupported or archived.");
  }
  return project;
};

export const importMobileProjectPreview = (raw: string, projects: readonly MobileStoredSceneProject[], sourceName: string,
  sourceKind: "imported" | "desktop" | "shared" = "imported", now = Date.now(),
  host?: PlatformCapabilitySnapshot): MobileStoredSceneProject => {
  if (host) requirePlatformFacilities(host, ["persistentStorage"]);
  if (new TextEncoder().encode(raw).length > 25 * 1024 * 1024) throw new TypeError("Project exceeds the mobile import limit.");
  const format = JSON.parse(raw)?.format;
  let project: Math3DProject;
  let resources: ProjectResourceSidecar[] | undefined;
  if (format === "math3d.project") project = parseMath3DProject(raw);
  else if (format === "math3d.mixed-workspace") project = adoptMixedWorkspaceProject(parseMixedWorkspaceDocument(raw), sourceName);
  else if (format === "math3d.project-handoff") project = adoptMixedWorkspaceProject(parseWorkspaceProjectHandoff(raw).project, sourceName);
  else if (format === "math3d.project-package") { const parsed = parseProjectPackage(raw, mobileProjectResourceContext); project = parsed.project; resources = parsed.resources.sidecars(); }
  else throw new TypeError("Unsupported project preview file.");
  const versions = projects.filter(item => {
    if (item.id === project.identity.id || item.source?.sourceProjectId === project.identity.id) return true;
    try { return JSON.parse(item.serializedProject)?.identity?.id === project.identity.id; }
    catch { return false; }
  });
  const canKeepBoth = format === "math3d.project-package" &&
    project.workspace.results.some(result => result.provenance.operation.type === FIELD_REGION);
  const revision = structuralHash(project);
  if (versions.length && !canKeepBoth)
    throw new TypeError("This project identity already exists. Existing work was kept; resolve the version conflict on desktop.");
  if (versions.some(item => {
    try { return structuralHash(parseMath3DProject(item.serializedProject)) === revision; }
    catch { return false; }
  })) throw new TypeError("This project version already exists. Existing work was kept.");
  // Keep the original internal Project ID for Workbook citations and resource ownership.
  const id = versions.length ? regionCopyId(project.identity.id, revision) : project.identity.id;
  if (projects.some(item => item.id === id)) throw new TypeError("This imported snapshot already exists.");
  const stored: MobileStoredSceneProject = { projectType: "project-preview", id, title: project.metadata.title,
    updatedAt: now, lastOpenedAt: now, serializedProject: format === "math3d.project" ? raw : serializeMath3DProject(project),
    ...(resources !== undefined ? { projectResources: resources } : {}),
    source: { kind: sourceKind, name: sourceName.trim().slice(0, 240) || "Project file", sourceProjectId: project.identity.id, importedAt: now,
      ...(versions.length ? { handoffRevision: revision } : {}) } };
  readMobilePreviewProject(stored);
  return stored;
};
