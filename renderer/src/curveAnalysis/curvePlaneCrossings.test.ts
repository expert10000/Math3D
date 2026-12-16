import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { clipRecordedPolyline } from "./curvePolylineDatumClip";
import { parseWorkflowEvidence } from "./curveWorkflowEvidence";
import type { CurvePlaneSettings } from "./curvePlaneCrossings";

const curve = (z: string, min = 0, max = 1) => adaptCurveDefinition({
    id: "reference-curve", label: "Reference Curve", revision: 3, dimension: 3, representation: "parametric",
    units: { position: "m", parameter: "unitless", angle: "rad" },
    domain: { parameter: "t", min, max, closed: false, periodic: false },
    expressions: { x: "t", y: "t*t", z },
});
const xy: CurvePlaneSettings = { normal: [0, 0, 1], offset: 0, tolerance: 1e-8, samples: 128 };
const recorded = (points: number[][], closed = false) => adaptCurveDefinition({
    id: "recorded", label: "Recorded Curve", revision: 3, dimension: 3, representation: "polyline", points,
    units: { position: "m", parameter: "unitless", angle: "rad" },
    domain: { parameter: "u", min: 0, max: 1, closed, periodic: false },
});
const measure = (definition: ReturnType<typeof curve>, settings = xy) => {
    const result = executeCurveNumericalStudy(structuredClone({ kind: "plane-crossings", definition, settings }));
    if (result.kind !== "plane-crossings") throw new Error("Expected plane crossings.");
    return result;
};

describe("Curve plane crossing studies", () => {
    it("finds the narrow recorded excursion at both clip endpoints with either sample setting", () => {
        const definition = recorded(Array.from({ length: 1025 }, (_, i) => [i, 0, i === 511 ? 1 : -1]));
        const result = measure(definition, { ...xy, samples: 65 });
        const [portion] = clipRecordedPolyline(definition, xy, "positive");
        expect(result.crossings).toEqual([
            { t: 510.5 / 1024, point: { x: 510.5, y: 0, z: 0 }, residual: 0, direction: "Negative to positive" },
            { t: 511.5 / 1024, point: { x: 511.5, y: 0, z: 0 }, residual: 0, direction: "Positive to negative" },
        ]);
        expect(result.crossings.map(({ point: { x, y, z } }) => [x, y, z])).toEqual([portion[0], portion.at(-1)]);
        expect(measure(definition, { ...xy, samples: 513 }).crossings).toEqual(result.crossings);
        const evidence = parseWorkflowEvidence(structuredClone(result.evidence));
        expect(evidence.settings).toEqual({ normal: xy.normal, offset: xy.offset, tolerance: xy.tolerance, geometry: "recorded-edges" });
        expect(evidence.sources[0]).toMatchObject({ id: "recorded", revision: 3, fingerprint: definition.fingerprint });
        expect(evidence.summary).toMatchObject({ "Recorded edges": 1024, "Accepted crossings": 2 });
        expect(evidence.method).toContain("recorded polyline edges");
    });

    it("separates a vertex touch and a coplanar span from a crossing at a repeated recorded vertex", () => {
        const points = [
            [-1, 0, -1], [0, 0, 0], [1, 0, -1],
            [2, 0, 0], [3, 0, 0], [4, 0, 1],
            [5, 0, 0], [5, 0, 0], [6, 0, -1],
        ];
        const result = measure(recorded(points));
        expect(result.crossings.map(({ t, direction }) => [t, direction])).toEqual([[.75, "Positive to negative"]]);
        expect(result.evidence.rows).toEqual([
            ["Vertex touch", .125, null, 0, 0, 0, null, 0],
            ["Coplanar or near-plane interval", .375, .5, null, null, null, null, null],
            ["Crossing", .75, null, 5, 0, 0, "Positive to negative", 0],
        ]);
    });

    it("locates a sign change beside a near-plane vertex without snapping the crossing to the vertex", () => {
        const result = measure(recorded([[0, 0, -1], [1, 0, 1e-9], [2, 0, 1], [3, 0, 2e-9], [4, 0, 1]]));
        expect(result.crossings).toHaveLength(1);
        expect(result.crossings[0].point.x).toBeLessThan(1);
        expect(result.crossings[0].residual).toBeLessThan(1e-12);
        expect(result.evidence.rows.map(row => row[0])).toEqual(["Crossing", "Near-plane vertex"]);
    });

    it("limits retained rows explicitly", () => {
        const alternating = Array.from({ length: 301 }, (_, i) => [i, 0, i % 2 ? 1 : -1]);
        const result = measure(recorded(alternating));
        expect(result.evidence.rows).toHaveLength(256);
        expect(result.evidence.summary["Omitted rows"]).toBe(44);
        expect(result.evidence.warnings).toContain("The 256-row limit omitted 44 additional results.");
    });

    it.each([false, true])("counts the seam and the interior crossing once with explicit closure %s", explicit => {
        const points = [[0, 0, 0], [1, 0, 1], [0, 1, -1], ...(explicit ? [[0, 0, 0]] : [])];
        const result = measure(recorded(points, true), { ...xy, samples: 65 });
        expect(result.crossings).toEqual([
            { t: 0, point: { x: 0, y: 0, z: 0 }, direction: "Negative to positive", residual: 0 },
            { t: .5, point: { x: .5, y: .5, z: 0 }, direction: "Positive to negative", residual: 0 },
        ]);
        expect(result.recorded).toMatchObject({ closed: true, edgeCount: 3 });
        const evidence = parseWorkflowEvidence(structuredClone(result.evidence));
        expect(evidence.rows.map(row => row.slice(0, 2))).toEqual([["Seam crossing", 0], ["Crossing", .5]]);
        expect(evidence.summary).toMatchObject({ "Accepted crossings": 2, "Seam crossings": 1 });
        expect(evidence.settings).toEqual({ geometry: "recorded-edges", normal: xy.normal, offset: xy.offset, tolerance: xy.tolerance });
    });

    it("merges the coplanar runs at both ends of a loop into one wrapping interval", () => {
        const result = measure(recorded([[0, 0, 0], [1, 0, 0], [2, 1, 1], [0, 2, 0]], true));
        expect(result.crossings).toEqual([]);
        expect(result.evidence.rows).toEqual([
            ["Coplanar or near-plane interval (wraps at seam)", .75, .25, null, null, null, null, null],
        ]);
        expect(result.evidence.summary["Coplanar or near-plane intervals"]).toBe(1);
        const full = measure(recorded([[0, 0, 0], [1, 0, 0], [0, 1, 0]], true));
        expect(full.evidence.rows.map(row => row.slice(0, 3))).toEqual([["Coplanar or near-plane interval", 0, 1]]);
    });

    it("merges repeated seam vertices once and measures the closing edge against the parameter maximum", () => {
        const repeated = recorded([[0, 0, 0], [0, 0, 0], [1, 0, 1], [0, 1, 1], [0, 0, 0], [0, 0, 0]], true);
        expect(measure(repeated).evidence.rows).toEqual([["Vertex touch", 0, null, 0, 0, 0, null, 0]]);
        const closing = measure(recorded([[0, 0, 1e-9], [1, 0, 1], [0, 1, -1]], true));
        expect(closing.crossings).toHaveLength(2);
        expect(closing.crossings[1]).toMatchObject({ direction: "Negative to positive", residual: expect.closeTo(0, 12) });
        expect(closing.crossings[1].t).toBeGreaterThan(2 / 3);
        expect(closing.crossings[1].t).toBeLessThan(1);
    });

    it("withholds the seam classification when the recorded endpoints do not meet", () => {
        const result = measure(recorded([[0, 0, 0], [1, 0, 1], [0, 1, -1], [0, 0, -1e-13]], true));
        expect(result.crossings).toHaveLength(1);
        expect(result.recorded?.closed).toBe(false);
        expect(result.evidence.warnings).toContain("The recorded endpoints differ. The study scanned the stored edges without joining the seam.");
    });

    it("resolves both oblique crossings off the grid and preserves their source revision", () => {
        const definition = curve("t+t*t", -2, 2);
        const settings: CurvePlaneSettings = { ...xy, normal: [-1, 0, 1], offset: 1 };
        const result = measure(definition, settings);
        expect(result.crossings).toHaveLength(2);
        const expected = [[-1, 1, 0], [1, 1, 2]];
        result.crossings.forEach(({ t, point, residual }, index) => {
            expect(t).toBeCloseTo(expected[index][0], 7);
            expect(point.x).toBeCloseTo(expected[index][0], 7);
            expect(point.y).toBeCloseTo(expected[index][1], 7);
            expect(point.z).toBeCloseTo(expected[index][2], 7);
            expect(residual).toBeLessThan(1e-8);
        });
        expect(result.crossings.map(hit => hit.direction)).toEqual(["Positive to negative", "Negative to positive"]);
        expect(result.domain).toEqual([-2, 2]);
        const evidence = parseWorkflowEvidence(structuredClone(result.evidence));
        expect(evidence.settings).toEqual(settings);
        expect(evidence.sources[0]).toMatchObject({ id: "reference-curve", revision: 3, fingerprint: definition.fingerprint });
        expect(evidence.rows.map(row => row[0])).toEqual(["Crossing", "Crossing"]);
        expect(evidence.summary["Valid grid coverage"]).toBe(1);
    });

    it("reports a pole sign change as unresolved when no sample reaches the plane", () => {
        const result = measure(curve("1/(t-0.37)"));
        expect(result.crossings).toEqual([]);
        const [row] = result.evidence.rows;
        expect(row[0]).toBe("Unresolved sign change");
        expect(row[1]).toBeLessThan(.37);
        expect(row[2]).toBeGreaterThan(.37);
        expect(result.evidence.warnings).toContain("1 sign-changing intervals could not be resolved to a point within plane tolerance.");
    });

    it("groups coplanar samples and withholds tangencies and parameter endpoints", () => {
        const coplanar = measure(curve("t"), { ...xy, normal: [-1, 0, 1] });
        expect(coplanar.crossings).toEqual([]);
        expect(coplanar.evidence.rows).toEqual([["Sampled coplanar or near-plane interval", 0, 1, null, null, null, null, null]]);
        expect(coplanar.evidence.summary["Sampled coplanar or near-plane intervals"]).toBe(1);
        expect(measure(curve("(t-0.5)^2"), { ...xy, samples: 129 }).crossings).toEqual([]);
        expect(measure(curve("t")).crossings).toEqual([]);
    });

    it("does not bridge nonfinite samples and validates the plane and budget", () => {
        const result = measure(curve("(t-0.5)*sqrt((t-0.25)*(t-0.75))"));
        expect(result.crossings).toEqual([]);
        expect(result.evidence.summary["Valid grid coverage"]).toBeLessThan(1);
        expect(result.evidence.warnings).toContain("Nonfinite samples left gaps in the scanned grid.");
        expect(() => measure(curve("t"), { ...xy, normal: [0, 0, 0] })).toThrow(/nonzero finite plane normal/);
        expect(() => measure(curve("t"), { ...xy, samples: 64 })).toThrow(/whole-number sample budget/);
    });
});
