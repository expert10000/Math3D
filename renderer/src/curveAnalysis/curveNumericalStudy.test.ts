import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { analyzeArcLengthWorkflow, analyzeCurveContacts } from "./curveNumericalWorkflows";
import { curveFromSceneDefinition } from "./curveScene";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { parseWorkflowEvidence } from "./curveWorkflowEvidence";

const source = (id: string, y: string, unit = "m") => ({
    name: id,
    definition: adaptCurveDefinition({ id, label: id, revision: 2, dimension: 2, representation: "parametric",
        domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false },
        units: { position: unit, parameter: "s", angle: "rad" }, expressions: { x: "t", y } }),
});

describe("Curve laboratory worker", () => {
    it("preserves ordered source generations and numerical results at both contact tolerances", () => {
        const sources = [source("Ascending", "t"), source("Descending", "1-t")];
        const curves = sources.map(s => curveFromSceneDefinition(s.definition));
        const settings = { tolerance: .0001, budget: 128 };
        const phases: string[] = [];
        const output = executeCurveNumericalStudy(structuredClone({ kind: "contacts", contactMode: "pair",
            refine: true, sources, ...settings }), phase => phases.push(phase));
        const fine = analyzeCurveContacts(curves[0], curves[1], { ...settings, tolerance: settings.tolerance / 4 });
        expect(output.study).toEqual(fine);
        const evidence = parseWorkflowEvidence(output.evidence);
        expect(evidence.sources.map(s => [s.id, s.revision])).toEqual([["Ascending", 2], ["Descending", 2]]);
        expect(evidence.rows.map(row => row.slice(0, 4))).toEqual([
            ["requested", "crossing", .5, .5], ["refined", "crossing", .5, .5],
        ]);
        expect(phases).toHaveLength(2);
    });

    it("retains equal-distance samples and the table used for the linked probe", () => {
        const input = source("Parabola", "t*t");
        const settings = { tolerance: .0001, budget: 256, count: 17 };
        const output = executeCurveNumericalStudy({ kind: "distance", source: input, ...settings });
        expect(output.study).toEqual(analyzeArcLengthWorkflow(curveFromSceneDefinition(input.definition), settings));
        expect(parseWorkflowEvidence(output.evidence).rows).toHaveLength(17);
    });

    it("rejects mismatched units and missing contact sources before analysis", () => {
        const request = { kind: "contacts", contactMode: "pair", refine: false, tolerance: .0001, budget: 128 } as const;
        const a = source("A", "t");
        expect(() => executeCurveNumericalStudy({ ...request, sources: [a] })).toThrow(/exactly two/);
        expect(() => executeCurveNumericalStudy({ ...request, sources: [a, source("B", "t", "cm")] })).toThrow(/units/);
    });
});
