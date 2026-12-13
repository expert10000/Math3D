import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { parseWorkflowEvidence } from "./curveWorkflowEvidence";
import type { CurvePlaneSettings } from "./curvePlaneCrossings";

const curve = (z: string, min = 0, max = 1) => adaptCurveDefinition({
    id: "reference-curve", label: "Reference Curve", revision: 3, dimension: 3, representation: "parametric",
    units: { position: "m", parameter: "unitless", angle: "rad" },
    domain: { parameter: "t", min, max, closed: false, periodic: false },
    expressions: { x: "t", y: "t*t", z },
});
const xy: CurvePlaneSettings = { normal: [0, 0, 1], offset: 0, tolerance: 1e-8, samples: 128 };
const measure = (definition: ReturnType<typeof curve>, settings = xy) => {
    const result = executeCurveNumericalStudy(structuredClone({ kind: "plane-crossings", definition, settings }));
    if (result.kind !== "plane-crossings") throw new Error("Expected plane crossings.");
    return result;
};

describe("Curve plane crossing studies", () => {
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
