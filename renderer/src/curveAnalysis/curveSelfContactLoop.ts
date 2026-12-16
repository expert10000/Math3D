import { createCurveWorkspaceAttachment } from "@math3d/core";
import type { ContactResult, ContactRun } from "./curveContactSplit";
import { distance, finitePoint } from "./curveNumericalWorkflows";
import {
    addSceneCurve, curvePlainJson, CURVE_SCENE_VERTEX_EDIT_LIMIT, isDirectRecordedPolyline, scenePolylinePath,
} from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import { adaptCurveDefinition } from "./infrastructure";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";

export function recordedSelfContactLoopCandidate(workspace: CurveAnalysisWorkspaceDocument, result: ContactResult, run: ContactRun, index: number) {
    if (result.study.mode !== "self" || !result.study.recordedEdges || (run === "refined" && !result.requested)
        || !workspace.sceneEvidence.some(evidence => evidence.id === result.evidence.id && evidence.kind === "contacts"))
        return null;

    const [saved] = result.evidence.sources;
    const { scene } = workspace;
    const source = scene.entries.find(entry => entry.id === scene.activeId);
    if (!saved || !source?.visible || source.id !== saved.id || source.definition.identity.curveRevision !== saved.revision
        || source.definition.fingerprint !== saved.fingerprint)
        return null;

    const input = source.definition, { min, max, closed, periodic } = input.domain;
    if (!isDirectRecordedPolyline(input) || input.dimension !== 2 || closed || periodic) return null;

    const study = run === "requested" ? result.requested ?? result.study : result.study;
    const cut = study.contacts[index];
    if (cut?.kind !== "crossing" || !(min < cut.tA && cut.tA < cut.tB && cut.tB < max)
        || !finitePoint(cut.a) || !finitePoint(cut.b))
        return null;

    const path = scenePolylinePath(input), edgeCount = path.length - 1, span = max - min;
    const vertexParameter = (i: number) => i === edgeCount ? max : min + (i / edgeCount) * span;
    const start = path.findIndex((_, i) => vertexParameter(i) > cut.tA);
    const end = path.findIndex((_, i) => vertexParameter(i) >= cut.tB);
    if (start < 1 || end <= start) return null;

    // Scale the roundoff check to the coordinates used to interpolate the two cut edges.
    const scale = Math.max(...[path[start - 1], path[start], path[end - 1], path[end]].flat().map(Math.abs));
    const roundoff = 32 * Number.EPSILON * scale, gap = distance(cut.a, cut.b);
    if (!(gap <= Math.min(roundoff, study.tolerance))) return null;

    const first = [cut.a.x, cut.a.y];
    const points = [first, ...path.slice(start, end).map(([x, y]) => [x, y])].filter((point, i, vertices) =>
        i === 0 || point[0] !== vertices[i - 1][0] || point[1] !== vertices[i - 1][1]);
    if (new Set(points.map(([x, y]) => JSON.stringify([x, y]))).size < 3) return null;
    const last = points.at(-1)!;
    if (last[0] !== first[0] || last[1] !== first[1]) points.push(first);
    return { source, cut, points, gap, roundoff };
}

export function extractRecordedSelfContactLoop(workspace: CurveAnalysisWorkspaceDocument, result: ContactResult, run: ContactRun, index: number) {
    const candidate = recordedSelfContactLoopCandidate(workspace, result, run, index);
    if (!candidate)
        throw new Error("Inspect a retained interior crossing of the current open recorded planar Curve whose cut points agree to roundoff.");
    const { source, cut, points, gap, roundoff } = candidate;
    if (points.length > CURVE_SCENE_VERTEX_EDIT_LIMIT)
        throw new Error(`The loop exceeds the Curve editor’s ${CURVE_SCENE_VERTEX_EDIT_LIMIT}-vertex limit.`);

    const input = source.definition, revision = input.identity.curveRevision;
    const suffix = " · extracted loop", name = source.name.slice(0, 160 - suffix.length) + suffix;
    const settings = { sourceEvidenceId: result.evidence.id, run, candidate: index + 1,
        startParameter: cut.tA, endParameter: cut.tB };
    const definition = adaptCurveDefinition({
        id: "self-contact-loop", label: name, revision: 1, representation: "polyline", dimension: 2, points,
        domain: { parameter: "u", min: 0, max: 1, closed: true, periodic: false },
        units: { ...input.units, parameter: "normalized segment index" }, coordinateSystem: input.coordinateSystem,
        sourceLabel: "self-contact-loop",
        dependencies: [{ module: "curves", objectId: source.id, revision: String(revision),
            relation: "loop from self-crossing", correspondence: "Recorded vertex order between the two visits" }],
    });
    definition.source.settings = { ...settings, inputCurveId: source.id, inputCurveRevision: revision, inputFingerprint: input.fingerprint };
    const scene = addSceneCurve(workspace.scene, definition, null);
    const evidence = makeWorkflowEvidence({
        kind: "recipe", label: "Extract loop at self-crossing", sources: [workflowSource(input)],
        settings: { ...settings, operation: "extract-self-contact-loop", outputId: scene.activeId },
        method: "Copied the recorded vertices between the two visits and used the first cut point to close the loop within numerical roundoff.",
        warnings: [],
        summary: { "Cut gap": gap, "Roundoff threshold": roundoff, "Position unit": input.units.position, "Output vertices": points.length },
        columns: ["Visit", "Source parameter", "x", "y"],
        rows: [["First", cut.tA, cut.a.x, cut.a.y], ["Second", cut.tB, cut.b.x, cut.b.y]],
        series: [],
    });
    const next = appendWorkflowEvidence({ ...workspace, scene }, evidence);
    createCurveWorkspaceAttachment(curvePlainJson(next));
    return next;
}
