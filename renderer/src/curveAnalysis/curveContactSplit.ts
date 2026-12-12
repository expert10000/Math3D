import { createCurveWorkspaceAttachment } from "@math3d/core";
import type { CurveNumericalResult } from "./curveNumericalStudy";
import { distance, point3 } from "./curveNumericalWorkflows";
import { buildSceneRecipeEntry, CURVE_SCENE_SOURCE_LIMIT, curvePlainJson, parseCurveScene, scenePreview, type CurveSceneState } from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";

export type ContactResult = Extract<CurveNumericalResult, { kind: "contacts" }>;
export type ContactRun = "requested" | "refined";

export function contactSplitCandidate(scene: CurveSceneState, result: ContactResult, run: ContactRun, index: number) {
    if (result.study.mode !== "pair" || (run === "refined" && !result.requested))
        return null;
    const study = run === "requested" ? result.requested ?? result.study : result.study;
    const contact = study.contacts[index];
    if (contact?.kind !== "crossing" || !Number.isFinite(contact.residual) || contact.residual > study.tolerance)
        return null;

    const [a, b] = result.evidence.sources;
    if (!a || !b || a.id === b.id || scene.selectedIds.length !== 2
        || scene.selectedIds[0] !== a.id || scene.selectedIds[1] !== b.id)
        return null;

    const findSource = (saved: typeof a, parameter: number) => scene.entries.find(entry => {
        const { dimension, domain, identity, fingerprint } = entry.definition;
        return entry.id === saved.id && entry.visible && identity.curveRevision === saved.revision
            && fingerprint === saved.fingerprint && dimension === 2 && !domain.closed && !domain.periodic
            && parameter > domain.min && parameter < domain.max;
    });
    const sourceA = findSource(a, contact.tA);
    const sourceB = findSource(b, contact.tB);
    return sourceA && sourceB ? { sourceA, sourceB, contact, tolerance: study.tolerance } : null;
}

export function splitSceneContact(workspace: CurveAnalysisWorkspaceDocument, result: ContactResult, run: ContactRun, index: number) {
    const { scene } = workspace;
    const split = contactSplitCandidate(scene, result, run, index);
    if (!split || !workspace.sceneEvidence.some(evidence => evidence.id === result.evidence.id && evidence.kind === "contacts"))
        throw new Error("Inspect a retained interior crossing of two current, visible open planar curves.");
    if (scene.entries.length + 4 > CURVE_SCENE_SOURCE_LIMIT)
        throw new Error("Splitting both curves requires four free slots in the Curve scene.");

    const { sourceA, sourceB, contact, tolerance } = split;
    const inputs = [
        { source: sourceA, parameter: contact.tA },
        { source: sourceB, parameter: contact.tB },
    ];
    const previews = inputs.map(({ source, parameter }) => {
        const preview = scenePreview({ ...scene, selectedIds: [source.id] }, "split", { parameter, tolerance });
        if (preview.branches.length !== 2 || preview.status === "error" || preview.status === "capability-required")
            throw new Error(`${source.name}: ${preview.warnings.map(warning => warning.message).join(" ") || "Two usable split branches are required."}`);
        return preview;
    });
    const gap = distance(point3(previews[0].branches[0].eval(contact.tA)), point3(previews[1].branches[0].eval(contact.tB)));
    if (!Number.isFinite(gap) || gap > tolerance)
        throw new Error("The evaluated split endpoints exceed the retained contact tolerance.");

    const branches = previews.flatMap((preview, inputIndex) => preview.branches.map((_, branch) => {
        const suffix = branch === 0 ? " · before crossing" : " · after crossing";
        const name = inputs[inputIndex].source.name.slice(0, 160 - suffix.length) + suffix;
        return buildSceneRecipeEntry(scene, preview, branch, { name });
    }));
    const activeId = branches[0].id;
    const nextScene = parseCurveScene({ ...scene, entries: [...scene.entries, ...branches], activeId, selectedIds: [activeId] });
    const evidence = makeWorkflowEvidence({
        kind: "recipe",
        label: "Split both at crossing",
        sources: branches.map(branch => workflowSource(branch.definition)),
        settings: {
            operation: "split-at-crossing", sourceEvidenceId: result.evidence.id, run, candidate: index + 1, tolerance,
            inputs: inputs.map(({ source, parameter }) => ({
                id: source.id, revision: source.definition.identity.curveRevision, fingerprint: source.definition.fingerprint, parameter,
            })),
        },
        method: "Split the original evaluators at the full parameters of the selected contact. Measured the gap between the evaluated cut points.",
        warnings: ["The crossing and endpoint gap are numerical evidence."],
        summary: { "Endpoint gap": gap, "Position unit": sourceA.definition.units.position, "Created branches": 4 },
        columns: ["Branch", "Source", "Parameter start", "Parameter end"],
        rows: branches.map((branch, branchIndex) => [
            branch.name, inputs[Math.floor(branchIndex / 2)].source.name, branch.definition.domain.min, branch.definition.domain.max,
        ]),
        series: [],
    });
    const next = appendWorkflowEvidence({ ...workspace, scene: nextScene }, evidence);
    createCurveWorkspaceAttachment(curvePlainJson(next));
    return next;
}
