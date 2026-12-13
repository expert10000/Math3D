import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { analyzeArcLengthWorkflow, analyzeCurveContacts } from "./curveNumericalWorkflows";
import { curveFromSceneDefinition } from "./curveScene";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { parseWorkflowEvidence, workflowEvidenceCsv } from "./curveWorkflowEvidence";
import { archivedArcLengthStudy } from "./curveArcLengthBudgetComparison";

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
        if (output.kind !== "contacts") throw new Error("Expected contact study.");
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
        if (output.kind !== "distance" || output.study.kind !== "adaptive-chords") throw new Error("Expected adaptive distance study.");
        expect(output.study).toEqual(analyzeArcLengthWorkflow(curveFromSceneDefinition(input.definition), settings));
        const evidence = parseWorkflowEvidence(output.evidence);
        expect(evidence.rows).toHaveLength(17);
        expect(evidence.summary).toMatchObject({
            "Requested samples": output.study.coarseSamples,
            "Refined samples": output.study.nodes.length,
            "Same sample grid": output.study.sameGrid,
            "Refined observed chord excess": output.study.fineChordExcess,
        });
    });

    it("retains a budget warning when both length runs stop on the same grid", () => {
        const output = executeCurveNumericalStudy({
            kind: "distance", source: source("Parabola", "t*t"), tolerance: 1e-9, budget: 128, count: 3,
        });
        if (output.kind !== "distance" || output.study.kind !== "adaptive-chords") throw new Error("Expected adaptive distance study.");
        expect(output.study).toMatchObject({ complete: true, sameGrid: true, difference: 0, sampleBudgetLimited: true });
        expect(output.study.fineChordExcess).toBeGreaterThan(1e-9 / 4);
        const evidence = parseWorkflowEvidence(output.evidence);
        expect(evidence.summary).toMatchObject({ "Sample budget limited refinement": true, "Refined samples": 128 });
        expect(evidence.warnings).toContain("The sample budget limited arc-length refinement. The estimate may still change with more samples.");
    });

    it("compares two fresh helix runs using the saved source and settings", () => {
        const definition = adaptCurveDefinition({
            id: "helix", label: "Helix", revision: 4, dimension: 3, representation: "parametric",
            domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false },
            units: { position: "m", parameter: "s", angle: "rad" },
            expressions: { x: "2*cos(2*pi*t)", y: "2*sin(2*pi*t)", z: "3*t" },
        });
        const original = executeCurveNumericalStudy({
            kind: "distance", source: { name: "Helix", definition }, tolerance: .002, budget: 128, count: 3,
        }).evidence;
        const archive = archivedArcLengthStudy(parseWorkflowEvidence(structuredClone(original)));
        if (!archive) throw new Error("Expected a replayable saved study.");
        const phases: string[] = [];
        const request = { ...archive, kind: "distance-budget-comparison", higherBudget: 1024 } as const;
        const output = executeCurveNumericalStudy(structuredClone(request), phase => phases.push(phase));
        const comparison = parseWorkflowEvidence(output.evidence);
        const [originalBudget, higherBudget] = comparison.rows;
        expect(originalBudget).toEqual(["Original budget", 128, 128, original.summary["Fine length estimate"],
            original.summary["Refined observed chord excess"], 100, true, true]);
        expect(originalBudget[4]).toBeGreaterThan(.0005);
        expect(higherBudget[4]).toBeLessThanOrEqual(.0005);
        expect(Math.abs(Number(higherBudget[3]) - Math.hypot(4 * Math.PI, 3))).toBeLessThan(.00055);
        expect(higherBudget.slice(5)).toEqual([100, false, true]);
        expect(comparison.sources).toEqual(original.sources);
        expect(comparison.settings).toMatchObject({ sourceEvidenceId: original.id, tolerance: .002, budget: 128, higherBudget: 1024, count: 3 });
        expect(comparison.summary["Change in estimated length"]).toBe(Number(higherBudget[3]) - Number(originalBudget[3]));
        expect(phases).toEqual(expect.arrayContaining([expect.stringContaining("128"), expect.stringContaining("1024")]));
        expect(workflowEvidenceCsv(comparison)).toContain(original.id);
        expect(archivedArcLengthStudy(comparison)).toBeNull();
        expect(archivedArcLengthStudy({ ...original, settings: { tolerance: .002, budget: 128, count: -1 } })).toBeNull();
        expect(archivedArcLengthStudy({ ...original, settings: { tolerance: .002, budget: 64, count: 3 } })?.budget).toBe(128);
        for (const higherBudget of [128, 128.5, 8193]) {
            expect(() => executeCurveNumericalStudy({ ...request, higherBudget })).toThrow(/whole-number sample budget/);
        }
    });

    it("retains partial coverage without claiming a comparable length change", () => {
        const original = executeCurveNumericalStudy({
            kind: "distance", source: source("Gapped curve", "sqrt((t-0.3)*(t-0.6))"), tolerance: .002, budget: 128, count: 3,
        }).evidence;
        const archive = archivedArcLengthStudy(original);
        if (!archive) throw new Error("Expected a replayable saved study.");
        const { evidence } = executeCurveNumericalStudy({ ...archive, kind: "distance-budget-comparison", higherBudget: 8192 });
        expect(evidence.summary["Change in estimated length"]).toBeNull();
        for (const row of evidence.rows) {
            expect(row[4]).toBeNull();
            expect(row[5]).toBeGreaterThan(0);
            expect(row[5]).toBeLessThan(100);
            expect(row[7]).toBe(false);
        }
        expect(evidence.warnings).toContain("Length change is unavailable because a complete distance axis could not be measured at both budgets.");
        expect(evidence.warnings.some(warning => warning.includes("further sampling diagnostics from the report"))).toBe(true);
    });

    it("reports a near miss that qualifies only at the requested tolerance", () => {
        const gap = .00005;
        const output = executeCurveNumericalStudy({
            kind: "contacts", contactMode: "pair", refine: true, tolerance: .0001, budget: 1024,
            sources: [source("Line", "0"), source("Offset parabola", `(t - 0.375)^2 + ${gap}`)],
        });
        expect(output.kind).toBe("contacts");
        if (output.kind !== "contacts") throw new Error("Expected contact study.");
        const requested = output.requested?.contacts ?? [];
        expect(requested.length).toBeGreaterThan(0);
        expect(requested.every(candidate => candidate.kind === "near-contact")).toBe(true);
        expect(output.requested?.closestDistance).toBeCloseTo(gap, 10);
        expect(output.study.contacts).toHaveLength(0);
        expect(output.study.closest?.residual).toBeCloseTo(gap, 10);
        const evidence = parseWorkflowEvidence(output.evidence);
        expect(evidence.rows.every(row => row[0] === "requested" && row[1] === "near-contact")).toBe(true);
        expect(evidence.rows.map(row => row.slice(4, 10))).toEqual(requested.map(({ a, b }) => [a.x, a.y, a.z, b.x, b.y, b.z]));
        expect(evidence.summary).toMatchObject({
            "Refined candidates": 0, "Requested samples A": output.requested?.samplesA,
            "Refined samples B": output.study.samplesB, "Refined closest distance": output.study.closest?.residual,
        });
    });

    it("reduces reference error with refinement on a long quadratic scene spline", () => {
        const spanCount = 80;
        const definition = adaptCurveDefinition({
            id: "arches", label: "Arches", revision: 1, representation: "b-spline", dimension: 2, degree: 2,
            domain: { parameter: "t", min: 0, max: spanCount, closed: false, periodic: false },
            units: { position: "m", parameter: "s", angle: "rad" },
            knots: [0, ...Array.from({ length: spanCount + 1 }, (_, x) => [x, x]).flat(), spanCount],
            controlPoints: Array.from({ length: 2 * spanCount + 1 }, (_, i) => [i / 2, (i % 2) / 2]),
        });
        const output = executeCurveNumericalStudy({
            kind: "distance", source: { name: "Arches", definition }, budget: 8192, tolerance: .02, count: 17,
        });
        if (output.kind !== "distance" || output.study.kind !== "adaptive-chords") throw new Error("Expected adaptive distance study.");
        const { study } = output;
        // Each span is x = u, y = u(1 - u), translated along x.
        const expected = spanCount * (Math.SQRT2 + Math.asinh(1)) / 2;
        expect(study).toMatchObject({ sameGrid: false, samplingLimited: false, complete: true });
        expect(study.length).toBeGreaterThan(study.coarseLength);
        expect(expected - study.length).toBeGreaterThanOrEqual(0);
        expect((expected - study.length) / expected).toBeLessThan(.0002);
        expect(study.equalSamples[8].position.x).toBeCloseTo(spanCount / 2, 4);
        expect(study.spacing.max).toBeLessThan(.002);
        expect(output.evidence.summary["Successive difference"]).toBe(study.length - study.coarseLength);
    });

    it("rejects mismatched units and missing contact sources before analysis", () => {
        const request = { kind: "contacts", contactMode: "pair", refine: false, tolerance: .0001, budget: 128 } as const;
        const a = source("A", "t");
        expect(() => executeCurveNumericalStudy({ ...request, sources: [a] })).toThrow(/exactly two/);
        expect(() => executeCurveNumericalStudy({ ...request, sources: [a, source("B", "t", "cm")] })).toThrow(/units/);
    });
});
