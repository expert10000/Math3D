import type { CanonicalJsonValue, DerivedCurveOperation } from "@math3d/core";
import { buildSceneRecipeEntry, editSceneCurve, parseCurveScene, scenePreview, sceneOriginStatus, type CurveSceneState } from "./curveScene";
function refreshRecipes(scene: CurveSceneState, targets: {
    id: string;
    force: boolean;
    parameters?: Record<string, unknown>;
}[]): CurveSceneState {
    let next = parseCurveScene(scene);
    const prepared = new Set<string>(), path = new Set<string>();
    const visit = (id: string, force: boolean, parameters?: Record<string, unknown>) => {
        if (prepared.has(id) && !force)
            return;
        const entry = next.entries.find(e => e.id === id);
        if (!entry)
            throw new Error(`Missing recipe source ${id}.`);
        if (!entry.origin || entry.origin.state === "detached" || entry.origin.state === "frozen") {
            if (force)
                throw new Error(entry.origin?.state === "frozen" ? "Unlock and resume the Curve before regeneration." : "Select a Curve with a retained live dependency recipe.");
            prepared.add(id);
            return;
        }
        if (path.has(id))
            throw new Error("Cyclic Curve dependency; no changes were committed.");
        path.add(id);
        for (const source of entry.origin.sources)
            visit(source.id, false);
        path.delete(id);
        // Preparing all ancestors first also catches indirect staleness when a direct parent
        // still has its old revision. Source-list order never determines evaluation order.
        const current = next.entries.find(e => e.id === id)!;
        if (force || sceneOriginStatus(current, next) === "stale") {
            if (current.locked)
                throw new Error("Unlock the Curve before regeneration.");
            const origin = current.origin!, settings = parameters ?? origin.parameters as Record<string, unknown>;
            const preview = scenePreview({ ...next, selectedIds: origin.sources.map(s => s.id) }, origin.operation as DerivedCurveOperation, settings);
            if (preview.status === "error" && preview.warnings.length)
                throw new Error(preview.warnings.map(w => w.message).join(" "));
            if (!preview.branches[origin.branch])
                throw new Error("The requested recipe branch no longer exists; retain the historical Curve and create a new branch.");
            const generated = buildSceneRecipeEntry(next, preview, origin.branch, { id: current.id, name: current.name, revision: current.definition.identity.curveRevision + 1 });
            next = editSceneCurve(next, id, { definition: generated.definition });
            const target = next.entries.find(e => e.id === id)!;
            target.previewPoints = generated.previewPoints;
            target.origin = { ...generated.origin!, branch: origin.branch, history: [...(origin.history ?? []), { action: "regenerated", at: Date.now(), revision: target.definition.identity.curveRevision, detail: `Inputs ${generated.origin!.sources.map(s => `${s.id} r${s.revision}`).join(" + ")}; parameters ${JSON.stringify(settings)}` }].slice(-32) };
        }
        prepared.add(id);
    };
    for (const target of targets)
        visit(target.id, target.force, target.parameters);
    return parseCurveScene(next);
}
export function regenerateSceneCurve(scene: CurveSceneState, id: string, parameters?: Record<string, unknown>): CurveSceneState {
    return refreshRecipes(scene, [{ id, force: true, parameters }]);
}
export function setSceneRecipeState(scene: CurveSceneState, id: string, state: "live" | "frozen" | "detached"): CurveSceneState {
    const entry = scene.entries.find(e => e.id === id);
    if (!entry?.origin)
        throw new Error("Select a derived Curve.");
    if (entry.locked)
        throw new Error("Unlock the Curve before changing its recipe state.");
    if (entry.origin.state === "detached" && state !== "detached")
        throw new Error("A detached Curve has no live dependency. Create a new derivative to relink it.");
    let next = state === "detached" ? editSceneCurve(scene, id, { definition: { ...entry.definition, dependencies: [] } }) : parseCurveScene(scene);
    const target = next.entries.find(e => e.id === id)!;
    target.origin = { ...entry.origin, state, history: [...(entry.origin.history ?? []), { action: state, at: Date.now(), revision: target.definition.identity.curveRevision, detail: state === "detached" ? "Independent retained evaluator; original inputs remain archived inside the definition." : "Explicit recipe lifecycle change; retained geometry unchanged." }].slice(-32) };
    return parseCurveScene(next);
}
export function regenerateSceneDependents(scene: CurveSceneState): CurveSceneState {
    return refreshRecipes(scene, scene.entries.filter(e => e.origin && e.origin.state !== "frozen" && e.origin.state !== "detached").map(e => ({ id: e.id, force: false })));
}
