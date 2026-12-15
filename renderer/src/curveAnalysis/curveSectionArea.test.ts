import { Triangle, Vector2, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { MeshSectionResult, SectionPlane, SectionPolyline } from "../geometry/meshSection";
import { editSceneCurve, emptyCurveScene, type CurveSceneState } from "./curveScene";
import { measureCurveSectionArea, visibleCurveSectionArea } from "./curveSectionArea";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { appendSectionToCurveScene } from "./geometrySectionHandoff";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const tilt = Math.sqrt(3) / 2;
const point = (x: number, y: number) => ({ x: 8 + x / 2, y: -3 + y, z: 5 + tilt * x });
const plane: SectionPlane & { preset: "custom"; offset: number } = {
    origin: point(0, 0), normal: { x: -tilt, y: 0, z: .5 }, preset: "custom", offset: 0,
};
const rectangle = (x0: number, x1: number, y0 = x0, y1 = x1) =>
    [point(x0, y0), point(x1, y0), point(x1, y1), point(x0, y1)];
const vector = ({ x, y, z }: ReturnType<typeof point>) => new Vector3(x, y, z);

function transferred(scene = emptyCurveScene()) {
    const outer = rectangle(0, 4), hole = rectangle(1, 3);
    const polylines: SectionPolyline[] = [
        { points: outer, closed: true, length: 16, area: 16 },
        { points: hole, closed: true, length: 8, area: 4 },
    ];
    const section: MeshSectionResult = {
        polylines, closedPolygons: [outer, hole], segmentCount: 8, curveLength: 24,
        closed: true, area: 12, areaUnavailableReason: null, equivalentRadius: null, faceAligned: false,
        regions: [{
            outer: { points: outer, projected: outer.map(p => new Vector2(p.x, p.y)), area: 16 },
            holes: [{ points: hole, projected: hole.map(p => new Vector2(p.x, p.y)), area: 4 }],
        }],
    };
    return appendSectionToCurveScene(scene, section, { id: "sample-part", name: "Sample part", revision: 3 }, plane);
}

function editHole(scene: CurveSceneState, vertices: ReturnType<typeof point>[], closed = true) {
    const { id, definition } = scene.entries[1];
    return editSceneCurve(scene, id, { definition: {
        ...definition, domain: { ...definition.domain, closed },
        source: { ...definition.source, points: vertices.map(({ x, y, z }) => [x, y, z]), pointCount: vertices.length },
    } });
}

describe("measuring transferred Geometry boundaries in Curves", () => {
    it("uses the recorded tilted plane, cuts out a hole, and retains exact edited generations", () => {
        const scene = transferred();
        const original = measureCurveSectionArea(scene.entries);
        expect(original.area).toBeCloseTo(12, 11);
        expect(original.holeCount).toBe(1);
        const centered = point(2, 2);
        expect(original.properties).toEqual({
            centroid: { x: expect.closeTo(centered.x, 11), y: expect.closeTo(centered.y, 11), z: expect.closeTo(centered.z, 11) },
            principalMoments: [expect.closeTo(20, 11), expect.closeTo(20, 11)],
        });
        const hole = rectangle(.5, 1.5, 1.5, 2.5).reverse();
        const edited = editHole(scene, [...hole, hole[0]]);
        const result = executeCurveNumericalStudy({ kind: "section-area", sources: edited.entries });
        if (result.kind !== "section-area") throw new Error("Expected a section area study.");
        expect(result.area).toBeCloseTo(15, 11);
        expect(result.holeCount).toBe(1);
        expect(result.regionCount).toBe(1);
        const shifted = point(31 / 15, 2);
        expect(result.properties).toEqual({
            centroid: { x: expect.closeTo(shifted.x, 11), y: expect.closeTo(shifted.y, 11), z: expect.closeTo(shifted.z, 11) },
            principalMoments: [expect.closeTo(1211 / 60, 11), expect.closeTo(21.25, 11)],
        });
        const { indices, positions } = result.fill;
        const vertex = (i: number) => new Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
        const triangles: Triangle[] = [];
        for (let i = 0; i < indices.length; i += 3)
            triangles.push(new Triangle(vertex(indices[i]), vertex(indices[i + 1]), vertex(indices[i + 2])));
        expect(triangles.reduce((area, triangle) => area + triangle.getArea(), 0)).toBeCloseTo(15, 11);
        expect(triangles.some(triangle => triangle.containsPoint(vector(point(1, 2))))).toBe(false);
        expect(triangles.some(triangle => triangle.containsPoint(vector(point(.25, .8))))).toBe(true);

        const workspace = createCurveAnalysisWorkspaceDocument({ scene: edited, sceneEvidence: [result.evidence] });
        const reopened = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(workspace));
        expect(reopened.sceneEvidence[0]).toEqual(result.evidence);
        expect(result.evidence.settings).toMatchObject({
            geometryId: "sample-part", geometryRevision: "3", origin: plane.origin,
            normal: { x: expect.closeTo(plane.normal.x, 11), y: 0, z: expect.closeTo(plane.normal.z, 11) },
        });
        expect(result.evidence.summary).toMatchObject({
            "Centroid x": expect.closeTo(shifted.x, 11), "Centroid y": expect.closeTo(shifted.y, 11),
            "Centroid z": expect.closeTo(shifted.z, 11), "Centroid unit": result.unit,
            "Minimum principal second moment": expect.closeTo(1211 / 60, 11),
            "Maximum principal second moment": expect.closeTo(21.25, 11), "Second moment unit": result.unit + "⁴",
        });
        expect(result.evidence.sources.map(({ id, revision, fingerprint }) => [id, revision, fingerprint]))
            .toEqual(edited.entries.map(({ id, definition }) => [id, definition.identity.curveRevision, definition.fingerprint]));
        expect(result.evidence.sources.map(({ revision }) => revision)).toEqual([1, 2]);
        expect(visibleCurveSectionArea(result, edited)).toBe(result);
        expect(visibleCurveSectionArea(original, edited)).toBeNull();
        expect(visibleCurveSectionArea(result, editSceneCurve(edited, edited.entries[1].id, { visible: false }))).toBeNull();
        expect(visibleCurveSectionArea(result, { ...edited, selectedIds: [edited.entries[0].id] })).toBeNull();
    });

    it("keeps the area and fill of an ill-conditioned thin section", () => {
        const thin = editHole(transferred(), rectangle(0, 100000, 0, .001));
        const result = measureCurveSectionArea([thin.entries[1]]);
        expect(result.area).toBeCloseTo(100, 8);
        expect(result.fill.indices).toHaveLength(6);
        expect(result.properties).toBeNull();
        expect(result.evidence.summary).toMatchObject({
            "Centroid x": null, "Minimum principal second moment": null, "Maximum principal second moment": null,
        });
        expect(result.evidence.warnings).toEqual([expect.stringContaining("could not be measured reliably")]);
    });

    it("withholds measurement for open, off-plane, touching or crossing boundaries", () => {
        const scene = transferred();
        expect(() => measureCurveSectionArea(editHole(scene, rectangle(1, 3), false).entries)).toThrow(/open/);
        const offPlane = rectangle(1, 3);
        offPlane[0].z += .01;
        expect(() => measureCurveSectionArea(editHole(scene, offPlane).entries)).toThrow(/off the recorded section plane/);
        expect(() => measureCurveSectionArea(editHole(scene, rectangle(0, 1, 1, 2)).entries)).toThrow(/touch, cross or overlap/);
        expect(() => measureCurveSectionArea(editHole(scene, rectangle(3, 5, 1, 3)).entries)).toThrow(/touch, cross or overlap/);
    });

    it("keeps repeated transfers distinct and reads older grouped boundaries", () => {
        const scene = transferred(transferred());
        expect(() => measureCurveSectionArea([scene.entries[0], scene.entries[3]]))
            .toThrow(/one Geometry section transfer/);
        const legacy = scene.entries.slice(0, 2).map(entry => ({ ...entry, definition: {
            ...entry.definition, source: {
                ...entry.definition.source,
                settings: Object.fromEntries(Object.entries(entry.definition.source.settings!).filter(([key]) => key !== "sectionTransferId")),
            },
        } }));
        expect(measureCurveSectionArea(legacy).area).toBeCloseTo(12, 11);
    });
});
