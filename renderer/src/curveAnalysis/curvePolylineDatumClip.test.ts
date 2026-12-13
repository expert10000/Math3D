import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { addSceneCurve, CURVE_SCENE_SOURCE_LIMIT, emptyCurveScene, identifySceneDefinition, parseCurveScene } from "./curveScene";
import { clipActiveScenePolyline, clipRecordedPolyline } from "./curvePolylineDatumClip";
import type { CurveDatumPlane } from "./curvePlaneCrossings";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const xy: CurveDatumPlane = { normal: [0, 0, 1], offset: 0 };
const polyline = (points: number[][], closed = false) => adaptCurveDefinition({
    id: "original", label: "Recorded path", revision: 1, dimension: 3, representation: "polyline", points,
    domain: { parameter: "u", min: 0, max: 1, closed, periodic: false },
    units: { position: "m", parameter: "unitless", angle: "rad" },
});
const zigzag = [[-2, 0, -1], [-1, 0, 1], [0, 0, -1], [1, 0, 1], [2, 0, -1]];

describe("Recorded polyline datum clipping", () => {
    it("keeps a narrow excursion using the recorded segments", () => {
        const points = Array.from({ length: 1025 }, (_, i) => [i, 0, i === 511 ? 1 : -1]);
        const result = clipRecordedPolyline(polyline(points), xy, "positive");
        expect(result).toEqual([[[510.5, 0, 0], [511, 0, 1], [511.5, 0, 0]]]);
    });

    it("preserves input order and separates the retained portions of either side", () => {
        const source = polyline(zigzag);
        expect(clipRecordedPolyline(source, xy, "positive")).toEqual([
            [[-1.5, 0, 0], [-1, 0, 1], [-.5, 0, 0]],
            [[.5, 0, 0], [1, 0, 1], [1.5, 0, 0]],
        ]);
        expect(clipRecordedPolyline(source, xy, "negative")).toEqual([
            [[-2, 0, -1], [-1.5, 0, 0]],
            [[-.5, 0, 0], [0, 0, -1], [.5, 0, 0]],
            [[1.5, 0, 0], [2, 0, -1]],
        ]);
        expect(clipRecordedPolyline(polyline([[0, 0, 0], [2, 2, 0]]), { normal: [3, 0, 3], offset: 3 }, "positive"))
            .toEqual([[[1, 1, 0], [2, 2, 0]]]);
    });

    it("keeps a coplanar edge once and drops isolated touches and zero-length edges", () => {
        const points = [[-2, 0, -1], [-1, 0, 0], [0, 0, -1], [1, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, -1]];
        expect(clipRecordedPolyline(polyline(points), xy, "positive")).toEqual([[[1, 0, 0], [2, 0, 0]]]);
        expect(clipRecordedPolyline(polyline(points.slice(0, 3)), xy, "positive")).toEqual([]);
        expect(() => clipRecordedPolyline(polyline(points, true), xy, "positive")).toThrow(/open recorded 3D polyline/);
        expect(() => clipRecordedPolyline(polyline(points), { normal: [0, 0, 0], offset: 0 }, "positive")).toThrow(/nonzero finite/);
    });

    it("retains the input revision and editable output vertices in the reopened workspace", () => {
        const scene = addSceneCurve(emptyCurveScene(), polyline(zigzag), null, { id: "source" });
        const before = createCurveAnalysisWorkspaceDocument({ scene });
        const source = before.scene.entries[0];
        const result = clipActiveScenePolyline(before, xy, "positive");
        expect(result?.created).toBe(2);
        expect(before.scene.entries).toEqual([source]);
        expect(before.sceneEvidence).toEqual([]);
        const reopened = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(result!.workspace));
        expect(reopened.scene.entries[0]).toEqual(source);
        expect(reopened.scene.entries.slice(1).map(entry => entry.definition.source.points)).toEqual([
            [[-1.5, 0, 0], [-1, 0, 1], [-.5, 0, 0]], [[.5, 0, 0], [1, 0, 1], [1.5, 0, 0]],
        ]);
        for (const entry of reopened.scene.entries.slice(1)) {
            expect(entry.definition.representation).toBe("polyline");
            expect(entry.definition.source.settings).toMatchObject({
                inputCurveId: source.id, inputCurveRevision: 1, inputFingerprint: source.definition.fingerprint,
                normalX: 0, normalY: 0, normalZ: 1, offset: 0, side: "positive",
            });
        }
        const evidence = reopened.sceneEvidence[0];
        expect(evidence.settings).toMatchObject({ operation: "clip-recorded-polyline", plane: xy, side: "positive" });
        expect(evidence.sources[0]).toMatchObject({ id: source.id, revision: 1, fingerprint: source.definition.fingerprint });
        expect(evidence.rows.map(row => row[1])).toEqual(reopened.scene.entries.slice(1).map(entry => entry.id));
    });

    it("leaves the scene intact when all output portions cannot fit", () => {
        const scene = addSceneCurve(emptyCurveScene(), polyline(zigzag), null);
        const original = scene.entries[0];
        const extras = Array.from({ length: CURVE_SCENE_SOURCE_LIMIT - 2 }, (_, index) => {
            const id = `extra-${index}`;
            return { ...original, id, name: id, definition: identifySceneDefinition(original.definition, id, id, 1) };
        });
        const crowded = createCurveAnalysisWorkspaceDocument({ scene: parseCurveScene({ ...scene, entries: [original, ...extras] }) });
        expect(() => clipActiveScenePolyline(crowded, xy, "positive")).toThrow(/needs 2 free Curve scene slots/);
        expect(crowded.scene.entries).toHaveLength(CURVE_SCENE_SOURCE_LIMIT - 1);
        expect(crowded.sceneEvidence).toEqual([]);
    });
});
