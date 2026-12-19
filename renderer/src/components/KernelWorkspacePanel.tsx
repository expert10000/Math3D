import type { ProjectResourceReader, VerifiedProjectResources } from "../projects/projectResources";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  createDocumentRelationIndex, inspectMixedWorkspaceAvailability, parseMixedWorkspaceDocument,
  serializeMixedWorkspaceDocument, traceViewerLineage, viewerSourceFromDocument,
  type KernelWorkspaceModule, type MixedWorkspaceDocument, type ViewerProvenanceEvidence,
  type Math3DProject,
  type AlgebraObjectRef,
  type ProjectAlgebraLocusReturn,
  type ProjectQuantumSceneReference,
  type ProjectScientificSceneReference,
  type QuantumSceneDocument,
  PLATFORM_FACILITIES,
  createMixedWorkspaceDocument, createWorkspaceProjectHandoff, serializeWorkspaceProjectHandoff, parseWorkspaceProjectHandoff,
  graph2DCompanionCheckpoint, mergeGraph2DHandoffCheckpoint, assertWorkspaceHandoffCanReplace,
} from "@math3d/core";
import { checkpointMixedWorkspace, verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import { probeRendererPlatformCapabilities } from "../kernel/rendererPlatformCapabilities";
import { nativeDocumentEditable } from "../projects/nativeProjectRestore";
import { kernelGeometrySceneEditable } from "../projects/nativeGeometryRestore";
import { kernelComplexCircleEditable } from "../projects/nativeScientificRestore";
import { openKernelVolumeArchive, serializeKernelVolumeArchiveBinding, type KernelVolumeArchiveBinding, type KernelVolumeArchiveOpen } from "../projects/kernelVolumeArchive";
import { openKernelMeshArchive, serializeKernelMeshArchiveBinding, type KernelMeshArchiveBinding, type KernelMeshArchiveOpen } from "../projects/kernelMeshArchive";
import { ProjectWorkspacePanel } from "./ProjectWorkspacePanel";
import { parseArchitectureAtlasRequest, atlasArchitectureSelection } from "./architectureTheory";
import type { AtlasSurfaceReference } from "@math3d/core";
import { ArchitectureExplorerPanel } from "./ArchitectureExplorerPanel";
import { readArchitectureLink } from "./architectureNavigation";
import type { Workbook } from "@math3d/workbook";
import type { NoteSelectionDescriptor } from "../projects/projectNoteTargets";
import type { ProjectAnalysisRoute } from "../projects/projectAnalysisAvailability";
import type { SavedRegionSourceStatus } from "../vectorfield3d/checkSavedRegionResultSources";
import type { QuantumStudySelectionTarget } from "../projects/quantumStudyWorkbook";

const STORAGE_KEY = "math3d.mixed-workspace.v1";
const VOLUME_ARCHIVE_KEY = `${STORAGE_KEY}.volume-archive.v1`;
const MESH_ARCHIVE_KEY = `${STORAGE_KEY}.mesh-archive.v1`;
const HANDOFF_KEY = "math3d.graph2d-handoff.v2";

export type KernelWorkspacePanelProps = {
  dock?: { host: HTMLElement | null; selection?: { name: string; definition: string; revision: number } | null };
  projectNavigation?: { canBack: boolean; canForward: boolean; back: () => void; forward: () => void; recent: readonly { id: string; module: KernelWorkspaceModule }[] };
  projectsOpen: boolean;
  onProjectsOpenChange: (open: boolean) => void;
  onOpenKernelHome?:(target:"architecture"|"kernel-lab")=>void;
  onOpenScientificComputation: () => void;
  onCurrentProjectChange?: (project: Math3DProject, resources?: VerifiedProjectResources) => void;
  verifiedQuantumScene?: ProjectQuantumSceneReference | null;
  onImportQuantumScene?: () => void;
  onImportScientificScene?: () => void;
  onOpenQuantumScene?: (reference: ProjectQuantumSceneReference) => Promise<void>;
  onVerifyQuantumSceneDocument?: (reference: ProjectQuantumSceneReference) => Promise<QuantumSceneDocument>;
  onRelinkQuantumScene?: (reference: ProjectQuantumSceneReference) => Promise<string | null>;
  verifiedScientificScene?: ProjectScientificSceneReference | null;
  onOpenScientificScene?: (reference: ProjectScientificSceneReference) => Promise<void>;
  onRelinkScientificScene?: (reference: ProjectScientificSceneReference) => Promise<string | null>;
  captureActiveWorkbook?: () => Workbook | null;
  onOpenWorkbook?: (workbook: Workbook, stageId?: import("@math3d/workbook").WorkbookStageId, blockId?: string) => void;
  onViewProjectWorkbook?: (workbook: Workbook, stageId?: import("@math3d/workbook").WorkbookStageId, blockId?: string) => void;
  onViewProjectDetail?: () => void;
  noteRequest?: { id: string; token: number; openTarget?: boolean } | null;
  studyRequest?: QuantumStudySelectionTarget & { token: number } | null;
  resultRequest?: { id: string; token: number } | null;
  pairRequest?: { id: string; token: number } | null;
  regionResultStatuses?: Readonly<Record<string, SavedRegionSourceStatus>>;
  captureNoteSelection?: () => NoteSelectionDescriptor | null;
  captureProjectThumbnail?: () => Promise<string>;
  capture: () => MixedWorkspaceDocument;
  captureForSave: () => MixedWorkspaceDocument;
  bindVolumeArchive: (workspace: MixedWorkspaceDocument, resolved: ReturnType<typeof verifyMixedWorkspaceReplay>) => KernelVolumeArchiveBinding | null;
  bindMeshArchive: (workspace: MixedWorkspaceDocument) => KernelMeshArchiveBinding | null;
  activeModule: KernelWorkspaceModule | null;
  activeProjectDocumentId?: string | null;
  activeEvidence: ViewerProvenanceEvidence | null;
  artifactAvailable?: (artifactId: string, hash?: string | null) => boolean;
  onNavigateModule?: (module: KernelWorkspaceModule) => void;
  onOpenCasGallery?: () => void;
  onNavigateDocument?: (id: string, module: KernelWorkspaceModule,
    options?: { catenoidSurfaceStep?: import("./CatenoidJourneyWorkflow").CatenoidSurfaceStep }) => void;
  onOpenAlgebra?: (projectId: string, target: AlgebraObjectRef, contentHash: string,
    evidence?: ProjectAlgebraLocusReturn) => void;
  onOpenAnalysis?: (id: string, module: KernelWorkspaceModule, route: ProjectAnalysisRoute, workspace: MixedWorkspaceDocument, resources?: VerifiedProjectResources) => void;
  canNavigateDocument?: (id: string, module: KernelWorkspaceModule) => boolean;
  onReopen?: (workspace: MixedWorkspaceDocument) => void;
  onReopenMixedWorkspace: (workspace: MixedWorkspaceDocument, resolved: ReturnType<typeof verifyMixedWorkspaceReplay>,
    archives: { volume: KernelVolumeArchiveOpen | null; mesh: KernelMeshArchiveOpen | null }) => ReadonlyMap<string, string>;
  resourceReader?: ProjectResourceReader;
  onRestoreProject?: (workspace: MixedWorkspaceDocument, resources?: VerifiedProjectResources, owner?: Math3DProject) => void;
  graphDocumentId?: string;
};

export const KernelWorkspacePanel: React.FC<KernelWorkspacePanelProps> = ({ dock, projectNavigation, projectsOpen, onProjectsOpenChange, onOpenKernelHome, onOpenScientificComputation, onCurrentProjectChange, verifiedQuantumScene, onImportQuantumScene, onOpenCasGallery, onOpenScientificScene, onImportScientificScene, onOpenQuantumScene, onVerifyQuantumSceneDocument, onRelinkQuantumScene, verifiedScientificScene, onRelinkScientificScene, captureActiveWorkbook, onOpenWorkbook, onViewProjectWorkbook, onViewProjectDetail, noteRequest, studyRequest, resultRequest, pairRequest, regionResultStatuses, captureNoteSelection, captureProjectThumbnail, capture, captureForSave, bindVolumeArchive, bindMeshArchive, activeModule, activeProjectDocumentId, activeEvidence, artifactAvailable, onNavigateModule, onNavigateDocument, onOpenAlgebra, onOpenAnalysis, canNavigateDocument, onReopen, onReopenMixedWorkspace, onRestoreProject, graphDocumentId, resourceReader }) => {
  const [open, setOpen] = useState(false);
  const [startLab,setStartLab]=useState(false);
  const [architectureOpen, setArchitectureOpen] = useState(() => typeof window !== "undefined" && readArchitectureLink(window.location.href).present);
  const [architectureRequest,setArchitectureRequest]=useState<{atlas:AtlasSurfaceReference;serial:number}|null>(null);
  useEffect(() => {
    const openArchitecture = (event:Event) => {
      setStartLab(false);
      const atlas=parseArchitectureAtlasRequest((event as CustomEvent<{atlas?:unknown}>).detail?.atlas);
      setArchitectureRequest(previous=>atlas?{atlas,serial:(previous?.serial??0)+1}:null);
      setArchitectureOpen(true);
    };
    window.addEventListener("math3d:open-architecture", openArchitecture);
    return () => window.removeEventListener("math3d:open-architecture", openArchitecture);
  }, []);
  const [reopened, setReopened] = useState<MixedWorkspaceDocument | null>(null);
  const [message, setMessage] = useState("No mixed workspace opened.");
  const [restoreIssues, setRestoreIssues] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [reopening, setReopening] = useState(false);
  const [platform] = useState(probeRendererPlatformCapabilities);
  const [handoffSession, setHandoffSession] = useState<{ project: MixedWorkspaceDocument; baseRevision: string | null } | null>(() => {
    try { const raw = localStorage.getItem(HANDOFF_KEY); if (!raw) return null;
      const manifest = parseWorkspaceProjectHandoff(raw); return { project: manifest.project, baseRevision: manifest.baseRevision };
    } catch { return null; }
  });
  useEffect(() => {
    if (!graphDocumentId) return;
    try { const raw = localStorage.getItem(HANDOFF_KEY), manifest = raw ? parseWorkspaceProjectHandoff(raw) : null;
      setHandoffSession(manifest?.projectId === graphDocumentId ? { project: manifest.project, baseRevision: manifest.baseRevision } : null);
    } catch { setHandoffSession(null); }
  }, [graphDocumentId]);
  const captureGraph = () => mergeGraph2DHandoffCheckpoint(handoffSession?.project ?? null, graph2DCompanionCheckpoint(checkpointMixedWorkspace(capture())));
  const exportGraph = () => {
    try {
      const project = captureGraph(), manifest = createWorkspaceProjectHandoff(project, {
        producer: { platform: platform.runtime === "browser" ? "browser" : "desktop", name: "Math3D", version: "1.5.0" },
        baseRevision: handoffSession?.baseRevision ?? null });
      const url = URL.createObjectURL(new Blob([serializeWorkspaceProjectHandoff(manifest)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = "Graph.math3d.handoff.json"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setHandoffSession({ project, baseRevision: handoffSession?.baseRevision ?? null });
      localStorage.setItem(HANDOFF_KEY, serializeWorkspaceProjectHandoff(manifest));
      setMessage("Exported Graph handoff with revision ancestry. Data sidecars transfer separately.");
    } catch (error) { setMessage(`Graph export failed: ${(error as Error).message}`); }
  };
  const importGraph = async (file: File) => {
    try {
      if (file.size > 17 * 1024 * 1024) throw new TypeError("Workspace handoff exceeds its size limit.");
      const incoming = parseWorkspaceProjectHandoff(await file.text()), current = captureGraph();
      // Recompute after asynchronous file I/O; a viewport edit also counts as local divergence.
      const currentId = current.entries.find((entry) => entry.module === "graph2d")!.expected.id;
      if (incoming.projectId === currentId) assertWorkspaceHandoffCanReplace(incoming, current);
      verifyMixedWorkspaceReplay(incoming.project);
      localStorage.setItem(`${STORAGE_KEY}.before-handoff`, serializeMixedWorkspaceDocument(capture()));
      localStorage.setItem(STORAGE_KEY, serializeMixedWorkspaceDocument(incoming.project));
      localStorage.setItem(HANDOFF_KEY, serializeWorkspaceProjectHandoff({ ...incoming, baseRevision: incoming.projectRevision }));
      onReopen?.(incoming.project);
      setHandoffSession({ project: incoming.project, baseRevision: incoming.projectRevision });
      setRestoreIssues(new Map());
      setReopened(incoming.project);
      setMessage("Opened Graph handoff. Previous workspace saved locally; compatible result inputs and companions retained. Domain artifacts remain external.");
    } catch (error) { setMessage(`Graph import failed: ${(error as Error).message}`); }
  };
  const save = () => {
    try {
      let workspace = captureForSave();
      const resolved = verifyMixedWorkspaceReplay(workspace);
      if (handoffSession && workspace.entries.filter((entry) => entry.module === "graph2d").length === 1) {
        const live = checkpointMixedWorkspace(workspace, resolved);
        const merged = mergeGraph2DHandoffCheckpoint(handoffSession.project, live);
        const replayEntries = new Map(workspace.entries.filter((entry) => {
          const document = resolved.get(entry.expected.id);
          return entry.module === "volume" || entry.module === "mesh" || entry.module === "graph2d" || entry.module === "curve" ||
            entry.checkpoint.format === "math3d.surface-document" && nativeDocumentEditable(entry.checkpoint) ||
            entry.checkpoint.format === "math3d.geometry-document" && kernelGeometrySceneEditable(entry.checkpoint) ||
            document?.format === "math3d.complex-analysis-document" && kernelComplexCircleEditable(document);
        })
          .map((entry) => [entry.expected.id, entry]));
        workspace = createMixedWorkspaceDocument({ ...merged, constructions: live.constructions,
          entries: merged.entries.map((entry) => replayEntries.get(entry.expected.id) ?? entry) });
      }
      const volume = bindVolumeArchive(workspace, resolved), mesh = bindMeshArchive(workspace);
      const bindings = [
        [VOLUME_ARCHIVE_KEY, volume && serializeKernelVolumeArchiveBinding(workspace, volume)],
        [MESH_ARCHIVE_KEY, mesh && serializeKernelMeshArchiveBinding(workspace, mesh)],
      ] as const;
      const text = serializeMixedWorkspaceDocument(workspace);
      const previous = new Map<string, string | null>();
      try {
        for (const [key, value] of bindings) {
          if (value === null) continue;
          const old = localStorage.getItem(key);
          localStorage.setItem(key, value);
          previous.set(key, old);
        }
        localStorage.setItem(STORAGE_KEY, text);
      } catch (error) {
        for (const [key, value] of [...previous].reverse()) {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        }
        throw error;
      }
      for (const [key, value] of bindings) if (value === null) localStorage.removeItem(key);
      setRestoreIssues(new Map());
      setReopened(workspace);
      setMessage(`Saved ${workspace.entries.length} canonical document(s) and ${workspace.relations.length} relation(s).`);
    } catch (error) { setMessage(`Save failed: ${error instanceof Error ? error.message : String(error)}`); }
  };
  const reopen = async () => {
    try {
      const text = localStorage.getItem(STORAGE_KEY);
      if (!text) { setMessage("No mixed workspace has been saved in this runtime."); return; }
      const workspace = parseMixedWorkspaceDocument(text);
      const resolved = verifyMixedWorkspaceReplay(workspace);
      const volumeBinding = localStorage.getItem(VOLUME_ARCHIVE_KEY), meshBinding = localStorage.getItem(MESH_ARCHIVE_KEY);
      let volume = null, mesh = null;
      if (volumeBinding || meshBinding) {
        setReopening(true);
        [volume, mesh] = await Promise.all([
          volumeBinding ? openKernelVolumeArchive(volumeBinding, workspace, resolved) : null,
          meshBinding ? openKernelMeshArchive(meshBinding, workspace, resolved) : null,
        ]);
        if (localStorage.getItem(STORAGE_KEY) !== text || localStorage.getItem(VOLUME_ARCHIVE_KEY) !== volumeBinding ||
          localStorage.getItem(MESH_ARCHIVE_KEY) !== meshBinding)
          throw new Error("The saved workspace changed while checking its resource archives. Reopen it again.");
      }
      setRestoreIssues(onReopenMixedWorkspace(workspace, resolved, { volume, mesh }));
      setReopened(workspace);
      setMessage(`Reopened and replay-verified ${workspace.entries.length} canonical document(s). Domain artifacts remain external.`);
    } catch (error) { setMessage(`Reopen failed: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setReopening(false); }
  };
  const availability = reopened ? inspectMixedWorkspaceAvailability(reopened, (artifact) => artifactAvailable?.(artifact.handle.artifactId, artifact.contentHash) ?? false) : null;
  const sourceById = new Map(reopened?.entries.map((entry) => [entry.expected.id, viewerSourceFromDocument({ identity: entry.expected })]) ?? []);
  const moduleById = new Map(reopened?.entries.map((entry) => [entry.expected.id, entry.module]) ?? []);
  const index = reopened?.relations.length ? createDocumentRelationIndex(reopened.relations) : null;
  const placePanel = (panel: React.ReactNode) => dock?.host ? createPortal(panel, dock.host) : panel;
  return (
    <div data-testid="kernel-workspace-shell" style={{ position: "fixed", right: 14, bottom: 14, zIndex: 2500, fontSize: 11 }}>
      {architectureOpen && typeof document !== "undefined" && createPortal(
        <ArchitectureExplorerPanel startLab={startLab} expand={onOpenKernelHome?target=>{setOpen(false);onOpenKernelHome(target);}:undefined} onGraph={onNavigateModule?()=>{setOpen(false);onNavigateModule("graph2d");}:undefined}
          onSurface={onNavigateModule?()=>{setOpen(false);onNavigateModule("surface");}:undefined}
          onAlgebra={onOpenCasGallery?()=>{setOpen(false);onOpenCasGallery();}:undefined}
          key={architectureRequest?.serial??(startLab?"lab":"default")} initialSelection={architectureRequest?atlasArchitectureSelection():undefined} initialAtlas={architectureRequest?.atlas} onClose={() => {setArchitectureOpen(false);setArchitectureRequest(null);}} onOpenWorkbook={onOpenWorkbook?workbook=>onOpenWorkbook(workbook,"compute"):undefined} />, document.body)}
      <ProjectWorkspacePanel projectNavigation={projectNavigation} activeProjectDocumentId={activeProjectDocumentId} activeModule={activeModule} activeEvidence={activeEvidence} captureProjectThumbnail={captureProjectThumbnail} resourceReader={resourceReader} open={projectsOpen} onOpenChange={onProjectsOpenChange} onOpenScientificComputation={onOpenScientificComputation} onCurrentProjectChange={onCurrentProjectChange} verifiedQuantumScene={verifiedQuantumScene} onImportQuantumScene={onImportQuantumScene} onOpenCasGallery={onOpenCasGallery} onImportScientificScene={onImportScientificScene} onOpenQuantumScene={onOpenQuantumScene} onVerifyQuantumSceneDocument={onVerifyQuantumSceneDocument} onRelinkQuantumScene={onRelinkQuantumScene} verifiedScientificScene={verifiedScientificScene} onOpenScientificScene={onOpenScientificScene} onRelinkScientificScene={onRelinkScientificScene} captureActiveWorkbook={captureActiveWorkbook} onOpenWorkbook={onOpenWorkbook} onViewProjectWorkbook={onViewProjectWorkbook} onViewProjectDetail={onViewProjectDetail} noteRequest={noteRequest} studyRequest={studyRequest} resultRequest={resultRequest} pairRequest={pairRequest} regionResultStatuses={regionResultStatuses} captureNoteSelection={captureNoteSelection} capture={capture} onNavigateDocument={onNavigateDocument} onOpenAlgebra={onOpenAlgebra} onOpenAnalysis={onOpenAnalysis} canNavigateDocument={canNavigateDocument} artifactAvailable={artifactAvailable} onRestoreWorkspace={onRestoreProject ?? onReopen} />
      {!dock && <button type="button" data-testid="kernel-workspace-toggle" onClick={() => setOpen((value) => !value)}
        style={{ border: "1px solid #64748b", borderRadius: 8, background: "#f8fafc", color: "#0f172a", padding: "7px 10px", fontWeight: 700 }}>
        Kernel workspace
      </button>}
      {(dock ? !!dock.host : open) && placePanel(<div data-testid="kernel-workspace-panel" style={dock ? { display: "grid", gap: 8 } : {
        width: 360, maxWidth: "calc(100vw - 28px)", maxHeight: "min(70vh, 620px)", overflow: "auto", marginBottom: 7,
        border: "1px solid #94a3b8", borderRadius: 10, background: "#fff", boxShadow: "0 10px 30px #0f172a30", padding: 12, display: "grid", gap: 8 }}>
        <strong>Shared Viewer / Inspector provenance</strong>
        <button type="button" data-testid="kernel-open-architecture" onClick={() => {setStartLab(false);setArchitectureOpen(true);}}>Architecture &amp; capabilities</button>
        <button type="button" data-testid="kernel-open-lab" onClick={()=>{setArchitectureRequest(null);setStartLab(true);setArchitectureOpen(true);}}>Kernel Lab</button>
        {dock?.selection && <div data-testid="geometry-kernel-inspector-input" style={{ display: "grid", gap: 3 }}>
          <strong>{dock.selection.name}</strong>
          <code style={{ overflowWrap: "anywhere" }}>{dock.selection.definition}</code>
          <span>Geometry source revision {dock.selection.revision}</span>
        </div>}
        <div data-testid="kernel-platform-capabilities" style={{ border: "1px solid #dbeafe", borderRadius: 7, padding: 7 }}>
          Platform: {platform.runtime} · adapter {platform.adapterVersion} · {PLATFORM_FACILITIES.filter((facility) => platform.facilities[facility].available).length}/{PLATFORM_FACILITIES.length} facilities
          <div>{PLATFORM_FACILITIES.filter((facility) => !platform.facilities[facility].available)
            .map((facility) => `${facility}: ${platform.facilities[facility].reason}`).join(" · ") || "All declared facilities available."}</div>
        </div>
        {activeEvidence ? <div data-testid="kernel-active-evidence" style={{ display: "grid", gap: 3 }}>
          <div>{activeModule} · {activeEvidence.status} · revision {activeEvidence.source.revision}</div>
          <div style={{ wordBreak: "break-all" }}>{activeEvidence.source.documentId}</div>
          <div>Authority: {activeEvidence.authority ?? "none"} · Operation: {activeEvidence.operation ?? "none"}</div>
          <div>Method: {activeEvidence.method ?? "none"} · Engine: {activeEvidence.engine ?? "none"}</div>
          <div>Tolerance: {activeEvidence.absoluteTolerance ?? "none"} · Precision: {activeEvidence.precision ?? "none"}</div>
          <div>Artifacts: {activeEvidence.artifacts.length ? activeEvidence.artifacts.map((artifact) => `${artifact.artifactId} ${artifact.available ? "available" : "unavailable"}`).join(", ") : "none"}</div>
          <div>Committed selection: {activeEvidence.selectedEntityIds.length ? activeEvidence.selectedEntityIds.join(", ") : "none"}</div>
          <div>Relations: {activeEvidence.relationIds.length ? activeEvidence.relationIds.length : "none"}</div>
        </div> : <div data-testid="kernel-active-evidence">No canonical document is active in this view.</div>}
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" data-testid="kernel-workspace-save" disabled={reopening} onClick={save}>Save mixed workspace</button>
          <button type="button" data-testid="kernel-workspace-reopen" disabled={reopening} onClick={reopen}>Reopen and replay</button>
        </div>
        <div data-testid="kernel-workspace-message">{reopening ? "Checking saved Project resources…" : message}</div>
        <div style={{ display: "grid", gap: 5 }}>
          <button type="button" data-testid="graph2d-handoff-export" onClick={exportGraph}>Export Graph handoff</button>
          <label>Open Graph handoff <input type="file" accept="application/json,.json" data-testid="graph2d-handoff-import" disabled={reopening}
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importGraph(file); }} /></label>
        </div>
        {reopened && <div data-testid="kernel-workspace-reopened" style={{ display: "grid", gap: 5 }}>
          <div>{reopened.entries.length} documents · {reopened.results.length} results · {reopened.relations.length} relations</div>
          <div>{availability?.missingArtifactIds.length ?? 0} missing artifacts · {availability?.unavailableResultIds.length ?? 0} unavailable results</div>
          {reopened.entries.map((entry) => {
            const restoreIssue = restoreIssues.get(entry.expected.id);
            return <div key={entry.expected.id} data-testid={`kernel-workspace-entry-${entry.module}`}>
              <button type="button" onClick={() => onNavigateDocument ? onNavigateDocument(entry.expected.id, entry.module) : onNavigateModule?.(entry.module)}
                disabled={reopening || !!restoreIssue || (!onNavigateModule && !onNavigateDocument)}>
                {entry.module} r{entry.expected.revision}
              </button> <span style={{ wordBreak: "break-all" }}>{entry.expected.id}</span>
              {restoreIssue && <div>{entry.module[0]!.toUpperCase() + entry.module.slice(1)} editor unavailable. {restoreIssue}</div>}
            </div>;
          })}
          {index && reopened.relations.map((relation) => {
            const paths = traceViewerLineage(index, relation.target, (id) => sourceById.get(id) ?? null);
            const root = paths[0]?.root;
            const targetModule = root ? moduleById.get(root.documentId) : null;
            return <div key={relation.relationId} data-testid="kernel-workspace-lineage">
              {relation.kind} · {relation.operation} · {paths[0]?.steps[0]?.status ?? relation.status}
              {root && targetModule && <button type="button"
                onClick={() => targetModule === "volume" && onNavigateDocument ? onNavigateDocument(root.documentId, targetModule) : onNavigateModule?.(targetModule)}
                disabled={restoreIssues.has(root.documentId) || !onNavigateModule}>Go to {targetModule} source</button>}
            </div>;
          })}
        </div>}
      </div>)}
    </div>
  );
};
