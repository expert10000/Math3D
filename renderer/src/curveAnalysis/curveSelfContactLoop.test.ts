import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { analyzeRecordedEdgeDistance } from "./curveRecordedEdgeDistance";
import { addSceneCurve, editSceneCurve, emptyCurveScene } from "./curveScene";
import { extractRecordedSelfContactLoop, recordedSelfContactLoopCandidate } from "./curveSelfContactLoop";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const bow = [[-1, -1], [1, 1], [-1, 1], [1, -1]];

function studyPolyline(points = bow) {
    const definition = adaptCurveDefinition({
        id: "input", label: "Recorded trace", revision: 1, representation: "polyline", dimension: 2, points,
        domain: { parameter: "u", min: 0, max: 1, closed: false, periodic: false },
        units: { position: "m", parameter: "unitless", angle: "rad" },
    });
    const scene = addSceneCurve(emptyCurveScene(), definition, null, { id: "trace" });
    const original = scene.entries[0];
    const result = executeCurveNumericalStudy({
        kind: "contacts", contactMode: "self", refine: true, tolerance: 1e-5, budget: 65,
        sources: [{ name: original.name, definition: original.definition }],
    });
    if (result.kind !== "contacts") throw new Error("Expected recorded contacts.");
    const workspace = createCurveAnalysisWorkspaceDocument({ scene, sceneEvidence: [result.evidence] });
    return { workspace, original, result };
}

describe("extracting a recorded loop at a self-crossing", () => {
    it("keeps the original and reopens the editable triangle with both cut parameters", () => {
        const { workspace, original, result } = studyPolyline();
        const next = extractRecordedSelfContactLoop(workspace, result, "refined", 0);
        const reopened = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(next));
        expect(workspace.scene.entries).toEqual([original]);
        expect(reopened.scene.entries[0]).toEqual(original);
        const loop = reopened.scene.entries[1];
        expect(reopened.scene.activeId).toBe(loop.id);
        expect(loop.definition).toMatchObject({ representation: "polyline", domain: { closed: true } });
        const corner = [expect.closeTo(0, 12), expect.closeTo(0, 12)];
        expect(loop.definition.source.points).toEqual([corner, [1, 1], [-1, 1], corner]);
        expect(loop.definition.source.points!.at(-1)).toEqual(loop.definition.source.points![0]);
        const distance = analyzeRecordedEdgeDistance(loop.definition, 5);
        expect(distance.segments).toBe(3);
        expect(distance.length).toBeCloseTo(2 + 2 * Math.SQRT2, 12);
        const [, evidence] = reopened.sceneEvidence;
        const parameters = { startParameter: expect.closeTo(1 / 6, 12), endParameter: expect.closeTo(5 / 6, 12) };
        expect(evidence.settings).toMatchObject({
            ...parameters, sourceEvidenceId: result.evidence.id, outputId: loop.id, run: "refined",
        });
        expect(evidence.sources[0]).toMatchObject({ id: original.id, revision: 1, fingerprint: original.definition.fingerprint });
        expect(loop.definition.source.settings).toMatchObject({ ...parameters, inputCurveId: original.id, inputCurveRevision: 1 });
    });

    it("refuses stale, hidden and removed contact evidence", () => {
        const { workspace, original, result } = studyPolyline();
        const edited = editSceneCurve(workspace.scene, original.id, { definition: {
            ...original.definition, source: { ...original.definition.source, points: [[-2, -1], ...bow.slice(1)] },
        } });
        const hidden = editSceneCurve(workspace.scene, original.id, { visible: false });
        for (const invalid of [{ ...workspace, scene: edited }, { ...workspace, scene: hidden }, { ...workspace, sceneEvidence: [] }]) {
            expect(recordedSelfContactLoopCandidate(invalid, result, "requested", 0)).toBeNull();
            expect(() => extractRecordedSelfContactLoop(invalid, result, "requested", 0)).toThrow(/current open recorded planar Curve/);
        }
    });

    it("refuses near contacts and residuals above roundoff even within the study tolerance", () => {
        const near = studyPolyline([[-1, 0], [1, 0], [0, 1], [0, 1e-6]]);
        expect(near.result.study.contacts[0]?.kind).toBe("near-contact");
        expect(recordedSelfContactLoopCandidate(near.workspace, near.result, "refined", 0)).toBeNull();

        const { workspace, result } = studyPolyline();
        const crossing = result.study.contacts[0];
        const displaced = { ...result, study: { ...result.study, contacts: [
            { ...crossing, b: { ...crossing.b, x: crossing.b.x + 1e-10 }, residual: 1e-10 },
        ] } };
        expect(recordedSelfContactLoopCandidate(workspace, displaced, "refined", 0)).toBeNull();
        expect(() => extractRecordedSelfContactLoop(workspace, displaced, "refined", 0)).toThrow(/roundoff/);
    });
});
