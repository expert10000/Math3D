import { describe, expect, it } from "vitest";
import { archivedArcLengthStudy } from "./curveArcLengthBudgetComparison";
import { distanceTrimProblem, extractClosedSceneArc, retainedDistanceProbe, trimSceneCurveByDistance } from "./curveDistanceTrim";
import { CURVE_NUMERICAL_LIMITS, executeCurveNumericalStudy } from "./curveNumericalStudy";
import { addSceneCurve, curveFromSceneDefinition, editSceneCurve, emptyCurveScene } from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { adaptCurveDefinition } from "./infrastructure";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const polyline = (points: number[][], closed = false) => adaptCurveDefinition({
    id: "polyline", label: "Recorded Curve", revision: 3, representation: "polyline", dimension: 3, points,
    domain: { parameter: "u", min: 0, max: 1, closed, periodic: false },
    units: { position: "m", parameter: "unitless", angle: "rad" },
});
const measure = (definition: ReturnType<typeof polyline>, budget = 128, count = 5) => {
    const output = executeCurveNumericalStudy({ kind: "distance", source: { definition, name: definition.identity.label },
        count, budget, tolerance: 1e-4 });
    if (output.kind !== "distance" || output.study.kind !== "recorded-edges") throw new Error("Expected recorded-edge distance.");
    return output;
};
const triangle = [[0, 0, 0], [3, 0, 0], [3, 4, 0]];
function measuredLoop(points: number[][]) {
    const scene = addSceneCurve(emptyCurveScene(), polyline(points, true), null, { id: "loop" });
    const source = scene.entries[0];
    const result = measure(source.definition);
    return { source, result, workspace: createCurveAnalysisWorkspaceDocument({ scene, sceneEvidence: [result.evidence] }) };
}

describe("Recorded-edge distance", () => {
    it("uses every zigzag edge and resolves the original parameters for probing and trimming", () => {
        const definition = polyline(Array.from({ length: 1025 }, (_, i) => [i, 0, i % 2]));
        const scene = addSceneCurve(emptyCurveScene(), definition, null, { id: "zigzag" });
        const baseline = createCurveAnalysisWorkspaceDocument({ scene });
        const source = scene.entries[0];
        const result = measure(source.definition);
        const total = 1024 * Math.SQRT2;
        expect(result.study).toEqual(measure(source.definition, 4096).study);
        expect(result.study.length).toBeCloseTo(total, 8);
        expect(result.study.equalSamples[2].position.x).toBeCloseTo(512, 8);
        expect(retainedDistanceProbe(result)(total / 2).t).toBeCloseTo(.5, 12);
        expect(result.evidence.summary).toMatchObject({ "Recorded segments": 1024, "Global distance axis available": true });
        expect(result.evidence.sources[0]).toMatchObject({ id: source.id, revision: source.definition.identity.curveRevision });
        expect(archivedArcLengthStudy(result.evidence)).toBeNull();

        const workspace = appendWorkflowEvidence(baseline, result.evidence);
        expect(distanceTrimProblem(workspace, result)).toBeNull();
        const trimmed = trimSceneCurveByDistance(workspace, result, total / 4, total * 3 / 4);
        expect(trimmed.scene.entries[0]).toEqual(source);
        const trim = trimmed.scene.entries[1].definition;
        expect(trim.domain.min).toBeCloseTo(.25, 12);
        expect(trim.domain.max).toBeCloseTo(.75, 12);
        const curve = curveFromSceneDefinition(trim);
        expect(curve.eval(trim.domain.min).x).toBeCloseTo(256, 8);
        expect(curve.eval(trim.domain.max).x).toBeCloseTo(768, 8);
        expect(trimmed.sceneEvidence[1].settings).toMatchObject({ distanceMethod: "recorded-edges", recordedSegments: 1024 });
        const reopened = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(trimmed));
        expect(reopened.sceneEvidence).toEqual(trimmed.sceneEvidence);
        expect(reopened.scene.entries).toEqual(trimmed.scene.entries);
    });

    it("measures closure once and handles repeated vertices at the ends and in the middle", () => {
        const vertices = [[0, 0, 0], [0, 0, 0], [3, 0, 0], [3, 0, 0], [3, 4, 0]];
        for (const points of [vertices, [...vertices, [0, 0, 0], [0, 0, 0]]]) {
            const result = measure(polyline(points, true));
            const probe = retainedDistanceProbe(result);
            expect(result.study.length).toBe(12);
            expect(result.evidence.summary["Recorded segments"]).toBe(points.length - (points === vertices ? 0 : 1));
            expect(probe(0)).toEqual({ t: 0, position: { x: 0, y: 0, z: 0 } });
            expect(probe(3).position).toEqual({ x: 3, y: 0, z: 0 });
            expect(probe(6).position).toEqual({ x: 3, y: 3, z: 0 });
            expect(probe(12)).toEqual({ t: 1, position: { x: 0, y: 0, z: 0 } });
        }
    });

    it("extracts a 4 m open arc through either form of the triangle's seam", () => {
        for (const points of [triangle, [...triangle, [0, 0, 0], [0, 0, 0]]]) {
            const { source, result, workspace } = measuredLoop(points);
            expect(result.study.length).toBe(12);
            const next = extractClosedSceneArc(workspace, result, 10, 4);
            const [original, arc] = next.scene.entries;
            expect(original).toEqual(source);
            expect(workspace.scene.entries).toEqual([source]);
            expect(arc.definition).toMatchObject({ representation: "polyline", domain: { closed: false, periodic: false } });
            expect(arc.definition.source.points).toEqual([[expect.closeTo(1.2, 12), 1.6, 0], [0, 0, 0], [2, 0, 0]]);
            expect(measure(arc.definition).study.length).toBeCloseTo(4, 12);
            const evidence = next.sceneEvidence[1];
            expect(evidence.settings).toMatchObject({ sourceEvidenceId: result.evidence.id, startDistance: 10,
                forwardLength: 4, endDistance: 2, wrapped: true, outputId: arc.id });
            expect(evidence.sources[0]).toMatchObject({ id: source.id, revision: source.definition.identity.curveRevision });
            expect(parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(next))).toEqual(next);
            const exactSeam = extractClosedSceneArc(workspace, result, 10, 2);
            expect(exactSeam.scene.entries[1].definition.source.points).toEqual([[expect.closeTo(1.2, 12), 1.6, 0], [0, 0, 0]]);
            expect(exactSeam.sceneEvidence[1].settings).toMatchObject({ endDistance: 12, wrapped: false });
        }
    });

    it("refuses invalid spans, stale studies and an unmeasured gap at the seam", () => {
        const { source, result, workspace } = measuredLoop(triangle);
        for (const [start, span] of [[10, 12], [0, 0], [-1, 4], [12, 4], [0, Infinity]]) {
            expect(() => extractClosedSceneArc(workspace, result, start, span)).toThrow(/positive forward length shorter than one lap/);
        }
        const changed = editSceneCurve(workspace.scene, source.id, { definition: source.definition });
        expect(() => extractClosedSceneArc({ ...workspace, scene: changed }, result, 10, 4)).toThrow(/active Curve revision/);
        expect(workspace.scene.entries).toEqual([source]);
        const almostClosed = measuredLoop([...triangle, [0, 5e-13, 0]]);
        expect(() => extractClosedSceneArc(almostClosed.workspace, almostClosed.result, 10, 4)).toThrow(/endpoints differ/);
    });

    it("withholds the axis when all recorded segments have zero length", () => {
        const result = measure(polyline([[1, 2, 3], [1, 2, 3], [1, 2, 3]]));
        expect(result.study).toMatchObject({ length: 0, complete: false, equalSamples: [] });
        expect(result.evidence.summary["Global distance axis available"]).toBe(false);
        expect(() => retainedDistanceProbe(result)(0)).toThrow(/nonzero recorded path/);
    });

    it("keeps a maximum-size recorded path within the worker output limit", () => {
        const points = Array.from({ length: 8192 }, (_, i) =>
            [Math.sin(i * .731 + 2) * 1e-50, Math.sin(i * .293 + 5) * 1e50, Math.sin(i * .413 + 8) * 1e-50]);
        const scene = addSceneCurve(emptyCurveScene(), polyline(points, true), null, { id: "long-path" });
        const result = measure(scene.entries[0].definition, 128, 512);
        expect(result.study).toMatchObject({ segments: 8192, complete: true });
        expect(result.study.equalSamples).toHaveLength(512);
        expect(JSON.stringify(result).length * 2).toBeLessThanOrEqual(CURVE_NUMERICAL_LIMITS.outputBytes);
    });
});
