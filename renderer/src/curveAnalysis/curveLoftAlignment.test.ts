import { describe, expect, it } from "vitest";
import type { CanonicalCurveDefinition } from "./contracts";
import { locateCurveConstructionVertex, tessellateCurveConstruction } from "./curveConstructionGeometry";
import { createCurveConstructionRecord } from "./curveConstructionKernel";
import { openEvaluatorCurveInCurves } from "./curveInteroperability";
import { curveFromSceneDefinition } from "./curveScene";
import { adaptCurveDefinition } from "./infrastructure";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const segments = { uSegments: 24, vSegments: 8 };
const index = (i: number, j: number) => j * (segments.uSegments + 1) + i;
const point = (positions: Float32Array, i: number, j: number) => {
    const vertex = index(i, j) * 3;
    return Array.from(positions.subarray(vertex, vertex + 3));
};

function open(definition: CanonicalCurveDefinition) {
    const { curveId, curveRevision, label } = definition.identity;
    return openEvaluatorCurveInCurves({
        source: { module: "curves", kind: "analytic-curve", objectId: curveId, revision: curveRevision, label, units: definition.units },
        curve: curveFromSceneDefinition(definition), canonicalDefinition: definition, exact: definition.representation !== "polyline",
    }).branches[0];
}

function profile(id: string, expressions: { x: string; y: string; z: string }, max = 1) {
    return open(adaptCurveDefinition({
        id, revision: 1, label: id, dimension: 3, representation: "parametric", expressions,
        domain: { parameter: "t", min: 0, max, closed: false, periodic: false },
    }));
}

describe("two-profile loft and ruled-surface alignment", () => {
    it("restores a unit cylinder and retains the shifted seam and its source parameter", () => {
        const lower = profile("Lower", { x: "cos(t)", y: "sin(t)", z: "0" }, 2 * Math.PI);
        const upper = profile("Upper", { x: "-cos(t)", y: "-sin(t)", z: "2" }, 2 * Math.PI);
        const original = tessellateCurveConstruction(createCurveConstructionRecord("loft", [lower, upper], segments));
        expect(Math.hypot(...point(original.mesh.positions, 8, 4).slice(0, 2))).toBeLessThan(1e-6);
        const record = createCurveConstructionRecord("loft", [lower, upper], { ...segments, secondSeamOffset: .5 });
        const result = tessellateCurveConstruction(record);
        for (let i = 0; i <= 24; i++) {
            const [x, y, z] = point(result.mesh.positions, i, 4);
            expect(Math.abs(Math.hypot(x, y) - 1)).toBeLessThan(1e-6);
            expect(z).toBe(1);
        }
        for (const i of [0, 24]) {
            expect(locateCurveConstructionVertex(record, result, index(i, 8))).toMatchObject({
                source: record.sourceGenerations[1], sourceParameter: Math.PI,
            });
        }
        expect(point(result.mesh.positions, 0, 8)).toEqual(point(result.mesh.positions, 24, 8));
        expect(result.mesh.uvs?.[index(24, 8) * 2]).toBe(1);
        const workspace = createCurveAnalysisWorkspaceDocument({ constructions: [record] });
        const reopened = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(workspace)).constructions[0];
        expect(reopened).toEqual(record);
        const replay = tessellateCurveConstruction(reopened);
        expect(replay.mesh.positions).toEqual(result.mesh.positions);
        expect(replay.mesh.indices).toEqual(result.mesh.indices);
        expect(replay.normalizedParameters).toEqual(result.normalizedParameters);
    });

    it("reverses an open second profile and maps its boundary to the reversed parameter", () => {
        const lower = profile("First line", { x: "t", y: "0", z: "0" });
        const upper = profile("Second line", { x: "1-t", y: "0", z: "2" });
        const record = createCurveConstructionRecord("ruled-surface", [lower, upper], { ...segments, reverseSecondCurve: true });
        const result = tessellateCurveConstruction(record);
        for (let j = 0; j <= 8; j++) {
            expect(point(result.mesh.positions, 6, j)).toEqual([.25, 0, j / 4]);
        }
        expect(locateCurveConstructionVertex(record, result, index(6, 8))).toMatchObject({
            source: record.sourceGenerations[1], sourceParameter: .75,
        });
        expect(locateCurveConstructionVertex(record, result, index(6, 0))).toMatchObject({
            source: record.sourceGenerations[0], sourceParameter: .25,
        });
        expect(() => createCurveConstructionRecord("loft", [lower, upper], { secondSeamOffset: .5 })).toThrow(/both curves to close/);
        expect(() => createCurveConstructionRecord("loft", [lower, upper], { secondSeamOffset: 1 })).toThrow(/excluding, 1/);
        expect(() => createCurveConstructionRecord("extrusion", [lower], { reverseSecondCurve: true })).toThrow(/exactly two/);
    });

    it("combines a shift and reversal using the authored polyline's closing edge once", () => {
        const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
        const polyline = (id: string, points: number[][], z: number) => open(adaptCurveDefinition({
            id, revision: 1, label: id, dimension: 3, representation: "polyline",
            points: [...points, points[0]].map(([x, y]) => [x, y, z]),
            domain: { parameter: "t", min: 2, max: 6, closed: true, periodic: false },
        }));
        const lower = polyline("Lower square", square, 0);
        const upper = polyline("Upper square", [square[2], square[1], square[0], square[3]], 2);
        const record = createCurveConstructionRecord("loft", [lower, upper], {
            ...segments, reverseSecondCurve: true, secondSeamOffset: .5,
        });
        const result = tessellateCurveConstruction(record);
        expect(point(result.mesh.positions, 0, 4)).toEqual([0, 0, 1]);
        expect(point(result.mesh.positions, 6, 4)).toEqual([1, 0, 1]);
        expect(point(result.mesh.positions, 18, 8)).toEqual([0, 1, 2]);
        expect(locateCurveConstructionVertex(record, result, index(18, 8))).toMatchObject({
            source: record.sourceGenerations[1], sourceParameter: 5,
        });
    });
});
