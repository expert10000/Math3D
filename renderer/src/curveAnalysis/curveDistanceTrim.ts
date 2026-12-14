import { createCurveWorkspaceAttachment } from "@math3d/core";
import type { CurveNumericalResult } from "./curveNumericalStudy";
import { invertWorkflowDistance } from "./curveNumericalWorkflows";
import { extractClosedRecordedArc, isRecordedPolylineDistance, recordedEdgeProbe } from "./curveRecordedEdgeDistance";
import { addSceneCurve, buildSceneRecipeEntry, CURVE_SCENE_SOURCE_LIMIT, CURVE_SCENE_VERTEX_EDIT_LIMIT, curveFromSceneDefinition, curvePlainJson, parseCurveScene, scenePreview } from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";
import { adaptCurveDefinition } from "./infrastructure";

export type DistanceResult = Extract<CurveNumericalResult, { kind: "distance" }>;

export function retainedDistanceProbe({ definition, study }: DistanceResult) {
    if (study.kind === "recorded-edges") return recordedEdgeProbe(definition, study);
    const curve = curveFromSceneDefinition(definition);
    return (s: number) => invertWorkflowDistance(curve, study.nodes, s);
}

export function distanceTrimProblem(workspace: CurveAnalysisWorkspaceDocument, result: DistanceResult, operation: "trim" | "closed-arc" = "trim") {
    const active = workspace.scene.entries.find(entry => entry.id === workspace.scene.activeId);
    const { identity, fingerprint } = result.definition;
    if (!active || active.id !== identity.curveId || active.definition.identity.curveRevision !== identity.curveRevision
        || active.definition.fingerprint !== fingerprint
        || !workspace.sceneEvidence.some(evidence => evidence.id === result.evidence.id && evidence.kind === "arc-length"))
        return "Run and retain a distance study for the active Curve revision.";
    if (!active.visible) return "Show the active Curve before trimming.";
    if (operation === "closed-arc") {
        if (!active.definition.domain.closed || !isRecordedPolylineDistance(active.definition) || result.study.kind !== "recorded-edges")
            return "An open arc requires a closed recorded polyline with a retained distance study.";
    } else if (active.definition.domain.closed || active.definition.domain.periodic) {
        return "Trimming by distance requires an open, nonperiodic Curve.";
    }
    if (!result.study.complete) return "Trimming by distance requires a complete valid path.";
    if (result.study.kind === "adaptive-chords") {
        if (result.study.sampleBudgetLimited) return "Increase the sample budget and rerun the study before trimming.";
        if (result.study.samplingLimited) return "Resolve the refinement limit in the distance study before trimming.";
    }
    if (workspace.scene.entries.length >= CURVE_SCENE_SOURCE_LIMIT) return "Free one slot in the Curve scene before trimming.";
    return null;
}

export function extractClosedSceneArc(workspace: CurveAnalysisWorkspaceDocument, result: DistanceResult, start: number, span: number) {
    const problem = distanceTrimProblem(workspace, result, "closed-arc");
    if (problem) throw new Error(problem);
    const { scene } = workspace, { study } = result;
    if (study.kind !== "recorded-edges") throw new Error("An open arc requires a recorded-edge distance study.");
    const source = scene.entries.find(entry => entry.id === scene.activeId)!;
    const input = source.definition, revision = input.identity.curveRevision;
    const arc = extractClosedRecordedArc(input, study, start, span);
    if (arc.vertices.length > CURVE_SCENE_VERTEX_EDIT_LIMIT)
        throw new Error(`Shorten the arc to fit the Curve editor’s ${CURVE_SCENE_VERTEX_EDIT_LIMIT}-vertex limit.`);
    const suffix = " · open arc";
    const name = source.name.slice(0, 160 - suffix.length) + suffix;
    const points = arc.vertices.map(({ x, y, z }) => input.dimension === 2 ? [x, y] : [x, y, z]);
    const definition = adaptCurveDefinition({
        id: "open-arc", label: name, revision: 1, representation: "polyline", dimension: input.dimension, points,
        domain: { parameter: "u", min: 0, max: 1, closed: false, periodic: false },
        units: { ...input.units, parameter: "normalized segment index" }, coordinateSystem: input.coordinateSystem,
        sourceLabel: "recorded-distance-arc",
        dependencies: [{ module: "curves", objectId: source.id, revision: String(revision),
            relation: "open arc from closed path", correspondence: "Recorded vertex order and interpolated cut endpoints" }],
    });
    const settings = { sourceEvidenceId: result.evidence.id, startDistance: start, forwardLength: span,
        endDistance: arc.endDistance, wrapped: arc.wrapped };
    definition.source.settings = { ...settings, inputCurveId: source.id, inputCurveRevision: revision, inputFingerprint: input.fingerprint };
    const nextScene = addSceneCurve(scene, definition, null);
    const evidence = makeWorkflowEvidence({
        kind: "recipe", label: "Open arc by distance", sources: [workflowSource(input)],
        settings: { ...settings, operation: "extract-closed-distance-arc", outputId: nextScene.activeId },
        method: "Interpolated cut endpoints on the retained distance axis and copied the intervening stored vertices in order.",
        warnings: [],
        summary: { "Requested span": span, "Loop length": study.length, "Wrapped at stored start": arc.wrapped,
            "Output vertices": points.length, "Position unit": input.units.position },
        columns: ["Endpoint", "Distance on loop", "Source parameter", "x", "y", "z"],
        rows: [
            ["Start", start, arc.first.t, arc.first.position.x, arc.first.position.y, arc.first.position.z],
            ["End", arc.endDistance, arc.last.t, arc.last.position.x, arc.last.position.y, arc.last.position.z],
        ],
        series: [],
    });
    const next = appendWorkflowEvidence({ ...workspace, scene: nextScene }, evidence);
    createCurveWorkspaceAttachment(curvePlainJson(next));
    return next;
}

export function validDistanceTrimRange(start: number, end: number, length: number) {
    return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start && end <= length;
}

export function trimSceneCurveByDistance(workspace: CurveAnalysisWorkspaceDocument, result: DistanceResult, start: number, end: number) {
    const problem = distanceTrimProblem(workspace, result);
    if (problem) throw new Error(problem);
    const { scene } = workspace;
    const { study } = result;
    if (!validDistanceTrimRange(start, end, study.length))
        throw new Error("Enter increasing distances inside the retained length.");

    const source = scene.entries.find(entry => entry.id === scene.activeId)!;
    const probe = retainedDistanceProbe(result);
    const first = probe(start);
    const last = probe(end);
    const interval = [first.t, last.t];
    const preview = scenePreview({ ...scene, selectedIds: [source.id] }, "trim", { interval });
    const suffix = " · distance trim";
    const branch = buildSceneRecipeEntry(scene, preview, 0, { name: source.name.slice(0, 160 - suffix.length) + suffix });
    const nextScene = parseCurveScene({ ...scene, entries: [...scene.entries, branch], activeId: branch.id, selectedIds: [branch.id] });
    const evidence = makeWorkflowEvidence({
        kind: "recipe", label: "Trim by distance",
        sources: [workflowSource(branch.definition)],
        settings: {
            operation: "trim-by-distance", sourceEvidenceId: result.evidence.id,
            input: { id: source.id, revision: source.definition.identity.curveRevision, fingerprint: source.definition.fingerprint },
            startDistance: start, endDistance: end, interval,
            ...(study.kind === "recorded-edges" ? { distanceMethod: study.kind, recordedSegments: study.segments }
                : { tolerance: study.tolerance, refinedSamples: study.nodes.length, observedChordExcess: study.fineChordExcess }),
        },
        method: study.kind === "recorded-edges"
            ? "Inverted cumulative recorded segment lengths, then restricted the original evaluator to the resulting parameters."
            : "Inverted the retained refined distance axis, then restricted the original evaluator to the resulting parameters.",
        warnings: [study.kind === "recorded-edges" ? "Measure the current source again to trim by distance after an edit."
            : "Distances are numerical estimates. Measure the current source again to trim by distance after an edit."],
        summary: { "Requested span": end - start, "Position unit": source.definition.units.position, "Retained curve length": study.length },
        columns: ["Endpoint", "Requested distance", "Resolved parameter", "x", "y", "z"],
        rows: [
            ["Start", start, first.t, first.position.x, first.position.y, first.position.z],
            ["End", end, last.t, last.position.x, last.position.y, last.position.z],
        ],
        series: [],
    });
    const next = appendWorkflowEvidence({ ...workspace, scene: nextScene }, evidence);
    createCurveWorkspaceAttachment(curvePlainJson(next));
    return next;
}
