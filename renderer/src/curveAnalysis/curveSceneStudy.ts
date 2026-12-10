import { createCurveWorkspaceAttachment, structuralHash } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";
import { curvePlainJson, sceneOriginStatus, type CurveSceneEntry } from "./curveScene";
import { createBrowserCurveReportCoordinator, type CurveReportCoordinator, type CurveReportJobHandle } from "./curveReportCoordinator";
import { DEFAULT_REPORT_SETTINGS } from "./curveReportAnalysis";
import { createCurveReportSnapshot, MAX_CURVE_REPORT_SNAPSHOTS, type CurveReportSnapshot } from "./curveReportSnapshot";

export type CurveSceneStudyOptions = { scope: "selected" | "visible" | "all"; name: string; reliability: boolean };
export type CurveSceneStudyOutcome = { state: "ready"; sourceKey: string; options: CurveSceneStudyOptions; reports: CurveReportSnapshot[]; study: CurveAnalysisWorkspaceDocument["sceneStudies"][number] }
  | { state: "cancelled" | "stale" | "failed" | "timed-out" | "superseded"; message: string };
export type CurveSceneStudyHandle = { promise: Promise<CurveSceneStudyOutcome>; cancel: (reason?: "cancelled" | "stale") => void };
const selected = (workspace: CurveAnalysisWorkspaceDocument, scope: CurveSceneStudyOptions["scope"]) => workspace.scene.entries.filter(e =>
  scope === "all" || scope === "visible" && e.visible || scope === "selected" && workspace.scene.selectedIds.includes(e.id));

/** Includes inventory and upstream generations; unrelated evidence/snapshot edits may safely continue. */
export function curveSceneStudyKey(workspace: CurveAnalysisWorkspaceDocument, options: CurveSceneStudyOptions): string {
  return structuralHash({ options, selection: options.scope === "selected" ? workspace.scene.selectedIds : [], entries: workspace.scene.entries.map(e => ({
    id: e.id, fingerprint: e.definition.fingerprint, revision: e.definition.identity.curveRevision,
    name: e.name, group: e.group, visible: e.visible, locked: e.locked, origin: e.origin ?? null,
  })) });
}
function capacity(workspace: CurveAnalysisWorkspaceDocument, count: number) {
  if (!count) throw new Error("Choose at least one source Curve in the scene.");
  if (count + workspace.reportSnapshots.length > MAX_CURVE_REPORT_SNAPSHOTS)
    throw new Error("A scene study retains one complete snapshot per source. Export or remove older snapshots before exceeding 12 reports.");
  if (workspace.sceneStudies.length >= 12) throw new Error("Export or remove an older scene study before adding more than 12 studies.");
}

/** Sequential workers bound memory. No partial study is published if any stage fails. */
export function startCurveSceneStudy(workspace: CurveAnalysisWorkspaceDocument, options: CurveSceneStudyOptions, environment: {
  currentWorkspace: () => CurveAnalysisWorkspaceDocument;
  onProgress?: (fraction: number, phase: string) => void;
  coordinatorFactory?: (currentFingerprint: () => string) => CurveReportCoordinator;
}): CurveSceneStudyHandle {
  const key = curveSceneStudyKey(workspace, options), entries = structuredClone(selected(workspace, options.scope));
  const inputOptions = { ...options }, scene = structuredClone(workspace.scene);
  const ids = new Set(entries.map(e => e.id));
  const evidence = structuredClone(workspace.sceneEvidence.filter(w => !w.sources.length || w.sources.some(s => ids.has(s.id))));
  const findings = structuredClone(workspace.sceneFindings.filter(f => f.sources.every(s => ids.has(s.id))));
  let stopped: "cancelled" | "stale" | null = null, pending: CurveReportJobHandle | null = null, activeEntry: CurveSceneEntry | null = null;
  let latestScene = workspace.scene, latestKey = key;
  const current = () => {
    const workspace = environment.currentWorkspace();
    if(workspace.scene !== latestScene){ latestScene = workspace.scene; latestKey = curveSceneStudyKey(workspace,inputOptions); }
    return !stopped && latestKey === key;
  };
  const coordinator = (environment.coordinatorFactory ?? createBrowserCurveReportCoordinator)(() => current() ? activeEntry?.definition.fingerprint ?? "" : "stale-scene");
  const aborted = (): CurveSceneStudyOutcome => ({ state: stopped ?? "stale", message: stopped === "cancelled"
    ? "Scene study cancelled. Previous studies are retained; no partial reports were saved."
    : "Scene sources or study settings changed. The old study was discarded; generate it again." });
  const promise = (async (): Promise<CurveSceneStudyOutcome> => {
    try {
      capacity(environment.currentWorkspace(), entries.length);
      const reports: CurveReportSnapshot[] = [], stages = entries.reduce((n, e) => n + 1 + Number(inputOptions.reliability && e.definition.representation !== "polyline"), 0);
      let completed = 0;
      for (const entry of entries) {
        if (!current()) return aborted();
        activeEntry = entry;
        const definition = entry.definition, settings = { ...DEFAULT_REPORT_SETTINGS, tolerance: definition.sampling.tolerance ?? .001 };
        const source = definition.representation === "polyline" ? { kind: "polyline" as const, points: (definition.source.points ?? []).map(p => ({ x: p[0], y: p[1], z: p[2] ?? 0 })) }
          : { kind: "definition" as const, definition };
        const compute = async (operation: "analysis" | "reliability") => {
          pending = coordinator.submit({ operation, definition, fingerprint: definition.fingerprint, source, settings }, {
            onProgress: p => environment.onProgress?.((completed + p.fraction) / stages, `${entry.name}: ${p.phase}`),
          });
          const outcome = await pending.promise; pending = null;
          if (outcome.state === "ready") completed++;
          return outcome;
        };
        const analysis = await compute("analysis");
        if (!current()) return aborted();
        if (analysis.state !== "ready") return { state: analysis.state, message: analysis.message };
        if (analysis.operation !== "analysis") throw new Error("Scene report worker returned the wrong operation.");
        let reliability: CurveReportSnapshot["reliability"] = null;
        if (inputOptions.reliability && definition.representation !== "polyline") {
          const study = await compute("reliability");
          if (!current()) return aborted();
          if (study.state !== "ready") return { state: study.state, message: study.message };
          if (study.operation !== "reliability") throw new Error("Scene report worker returned the wrong operation.");
          reliability = study.reliability;
        }
        const title = inputOptions.name.trim() || "Curve scene study";
        reports.push(createCurveReportSnapshot({ id: crypto.randomUUID(), name: `${title}: ${entry.name}`.slice(0,160), createdAt: Date.now(), definition,
          analysis: analysis.analysis, results: [], workflows: evidence.filter(w => w.sources.some(s => s.id === entry.id)), reliability, viewerImage: null,
          publication: { title: `${title} — ${entry.name}`, author: "", notes: `Group: ${entry.group || "none"}. Visible: ${entry.visible}. Locked: ${entry.locked}. Lineage: ${sceneOriginStatus(entry, scene)}.`, landscape: false } }));
      }
      if (!current()) return aborted();
      const study = { id: crypto.randomUUID(), name: inputOptions.name.trim() || "Curve scene study", createdAt: Date.now(), evidence, findings,
        rows: entries.map((e, i) => ({ id: e.id, name: e.name, group: e.group, visible: e.visible, locked: e.locked, reportId: reports[i].id, origin: e.origin ? JSON.stringify(e.origin) : "source" })) };
      return { state: "ready", sourceKey: key, options: inputOptions, reports, study };
    } catch (error) { return { state: "failed", message: String(error) }; }
    finally { coordinator.dispose(); }
  })();
  return { promise, cancel: (reason = "cancelled") => { stopped = reason; pending?.cancel(); coordinator.cancel(); } };
}

/** Merge only the new evidence into the latest workspace; recheck concurrent capacity changes. */
export function retainCurveSceneStudy(workspace: CurveAnalysisWorkspaceDocument, result: Extract<CurveSceneStudyOutcome, { state: "ready" }>): CurveAnalysisWorkspaceDocument {
  capacity(workspace, result.reports.length);
  if(curveSceneStudyKey(workspace,result.options)!==result.sourceKey)throw new Error("Scene inventory or source generations changed before the study could be saved.");
  if (result.reports.some(report => !workspace.scene.entries.some(e => e.id === report.definition.identity.curveId && e.definition.fingerprint === report.definition.fingerprint)))
    throw new Error("A scene source changed before the study could be saved.");
  const next = { ...workspace, reportSnapshots: [...workspace.reportSnapshots, ...result.reports], sceneStudies: [...workspace.sceneStudies, result.study] };
  createCurveWorkspaceAttachment(curvePlainJson(next));
  return next;
}
