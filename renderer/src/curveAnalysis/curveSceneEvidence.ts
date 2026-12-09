import type { CanonicalJsonValue } from "@math3d/core";
import { curveFromSceneDefinition, type CurveSceneState } from "./curveScene";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";
import { analyzeCurveReport } from "./curveReportAnalysis";
import { makeWorkflowEvidence, workflowSource, type CurveWorkflowEvidence } from "./curveWorkflowEvidence";
export function appendWorkflowEvidence(workspace: CurveAnalysisWorkspaceDocument, evidence: CurveWorkflowEvidence): CurveAnalysisWorkspaceDocument {
    if (workspace.sceneEvidence.length >= 64)
        throw new Error("The project already retains 64 workflow studies. Export and remove an older study before retaining more evidence.");
    return { ...workspace, sceneEvidence: [...workspace.sceneEvidence, evidence] };
}
export function recordSceneChange(workspace: CurveAnalysisWorkspaceDocument, scene: CurveSceneState, label: string, kind: "source-edit" | "recipe" | "spline-edit" | "continuity", settings: CanonicalJsonValue): CurveAnalysisWorkspaceDocument {
    const changes = scene.entries.filter(e => { const before = workspace.scene.entries.find(old => old.id === e.id); return !before || before.definition.fingerprint !== e.definition.fingerprint || before.origin?.state !== e.origin?.state; });
    if (!changes.length)
        return { ...workspace, scene };
    const sources: CurveWorkflowEvidence["sources"] = [], rows: CurveWorkflowEvidence["rows"] = [];
    for (const after of changes) {
        const before = workspace.scene.entries.find(e => e.id === after.id), measure = (entry: typeof after | undefined) => {
            if (!entry)
                return null;
            const d = entry.definition;
            sources.push(workflowSource(d));
            return analyzeCurveReport(d, curveFromSceneDefinition(d), { samples: 65, tolerance: d.sampling.tolerance ?? .001 }, (d.source.points ?? []).map(p => ({ x: p[0], y: p[1], z: p[2] ?? 0 })));
        };
        const a = measure(before), b = measure(after)!;
        rows.push([after.name, before?.definition.identity.curveRevision ?? null, after.definition.identity.curveRevision, a?.length ?? null, b.length, a?.length !== null && a?.length !== undefined && b.length !== null ? b.length - a.length : null, after.definition.units.position, b.lengthCoverage, after.origin?.state ?? "source"]);
    }
    const recipes = changes.filter(e => e.origin).map(e => ({ id: e.id, operation: e.origin!.operation, branch: e.origin!.branch, parameters: e.origin!.parameters ?? {}, state: e.origin!.state ?? "live", sources: e.origin!.sources }));
    const evidence = makeWorkflowEvidence({ kind, label: `${label}: ${changes.map(e => e.name).join(", ")}`, sources, settings: recipes.length ? { request: settings, retainedRecipes: JSON.parse(JSON.stringify(recipes)) } : settings, method: "Before/after source generations retained with 65-point comprehensive numerical reports. Length differences are numerical estimates; source definitions, recipes and operation settings are archived.", warnings: ["A source edit can change the curve rather than preserve its geometry. Review the recorded before/after measurements and source revisions."], summary: { "Changed curves": changes.length, "Sample budget per curve": 65 }, columns: ["Curve", "Before revision", "After revision", "Before length", "After length", "Difference", "Unit", "Valid coverage", "Recipe state"], rows, series: [] });
    return appendWorkflowEvidence({ ...workspace, scene }, evidence);
}
