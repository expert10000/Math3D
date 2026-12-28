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

const recorded = (id: string, points: number[][], closed = false, dimension: 2 | 3 = 2) => ({
    name: id,
    definition: adaptCurveDefinition({ id, label: id, revision: 3, dimension, representation: "polyline", points,
        domain: { parameter: "u", min: 0, max: 1, closed, periodic: false },
        units: { position: "m", parameter: "unitless", angle: "rad" } }),
});

const pair = (a: ReturnType<typeof recorded>, b: ReturnType<typeof recorded>, budget = 65) => {
    const result = executeCurveNumericalStudy({
        kind: "contacts", contactMode: "pair", refine: true, tolerance: 1e-5, budget, sources: [a, b],
    });
    if (result.kind !== "contacts") throw new Error("Expected contact study.");
    return result;
};

const self = (input: ReturnType<typeof recorded>) => {
    const result = executeCurveNumericalStudy({
        kind: "contacts", contactMode: "self", refine: true, tolerance: 1e-5, budget: 65, sources: [input],
    });
    if (result.kind !== "contacts") throw new Error("Expected contact study.");
    return result;
};

describe("Curve laboratory worker", () => {
    it("finds the closest points of a narrow 3D recorded feature without sampling away its tip", () => {
        const spike = recorded("Spike", Array.from({ length: 1025 }, (_, i) => [i, i === 1 ? 2 : 0, 0]), false, 3);
        const probe = recorded("Probe", [[.5, 2, .003], [1.5, 2, .003]], false, 3);
        const result = executeCurveNumericalStudy({
            kind: "contacts", contactMode: "closest", refine: true, tolerance: .004, budget: 65, sources: [spike, probe],
        });
        if (result.kind !== "contacts") throw new Error("Expected contact study.");
        expect(result.study).toMatchObject({ mode: "closest", recordedEdges: true, samplingLimited: false,
            contacts: [{ kind: "closest", tA: 1 / 1024, tB: .5, residual: .003, iterations: 0 }] });
        expect(result.requested?.contacts).toEqual(result.study.contacts);
        const evidence = parseWorkflowEvidence(result.evidence);
        expect(evidence.settings).toMatchObject({ geometry: "recorded-edges", mode: "closest" });
        expect(evidence.settings).not.toHaveProperty("budget");
        expect(evidence.summary).toMatchObject({ "Recorded edges A": 1024, "Recorded edges B": 1,
            "Within requested tolerance": true, "Within refined tolerance": false });
    });

    it("keeps smooth and mixed closest studies adaptive, and rejects a missing recorded second path", () => {
        const a = recorded("Base", [[0, 0], [1, 0]]);
        const request = { kind: "contacts", contactMode: "closest", refine: false, tolerance: .01, budget: 128 } as const;
        const result = executeCurveNumericalStudy({ ...request, sources: [a, source("Line", "1")] });
        expect(result.evidence.settings).toMatchObject({ mode: "closest", budget: 128 });
        expect(result.evidence.settings).not.toHaveProperty("geometry");
        const b = recorded("Missing", [[0, 1], [1, 1]]);
        const missing = { ...b, definition: { ...b.definition, source: { ...b.definition.source, points: [] } } };
        for (const contactMode of ["pair", "closest"] as const)
            expect(() => executeCurveNumericalStudy({ ...request, contactMode, sources: [a, missing] }))
                .toThrow(/stored polyline requires at least two points/);
    });

    it("compares distances above the square root of the floating-point limit without dropping closer edges", () => {
        const a = recorded("Path", [[4e160, 0], [3e160, 0], [2e160, 0]]);
        const b = recorded("Baseline", [[0, -1], [0, 1]]);
        expect(pair(a, b).study.closest?.residual).toBeCloseTo(2e160);
    });

    it("finds the narrow recorded self-crossing missed by a 65-sample grid", () => {
        const points = [
            ...Array.from({ length: 1025 }, (_, i) => [i, i === 511 ? 2 : 0, 0]),
            [1024, 3, 0], [510.25, 3, 0], [510.25, .25, 0],
        ];
        const input = recorded("Narrow return", points, false, 3);
        const result = self(input);
        const tA = 510.25 / 1027, tB = (1026 + 10 / 11) / 1027;
        const point = { x: expect.closeTo(510.25, 9), y: expect.closeTo(.5, 9), z: 0 };
        for (const run of [result.requested, result.study]) {
            expect(run?.contacts).toEqual([expect.objectContaining({
                kind: "crossing", tA: expect.closeTo(tA, 12), tB: expect.closeTo(tB, 12),
                a: point, b: point, residual: expect.closeTo(0, 9),
            })]);
        }
        const evidence = parseWorkflowEvidence(result.evidence);
        expect(evidence.settings).toMatchObject({ geometry: "recorded-edges", mode: "self" });
        expect(evidence.settings).not.toHaveProperty("budget");
        expect(evidence.summary["Recorded edges"]).toBe(1027);
        expect(evidence.sources.map(({ id, revision, fingerprint }) => [id, revision, fingerprint]))
            .toEqual([["Narrow return", 3, input.definition.fingerprint]]);
        expect(evidence.rows.map(row => row.slice(0, 2))).toEqual([["requested", "crossing"], ["refined", "crossing"]]);
    });

    it("excludes ordinary joints and the closed seam, including repeated stored vertices", () => {
        const square = [[0, 0], [2, 0], [2, 2], [0, 2]];
        for (const points of [square, [...square, square[0]], [square[0], ...square, square[0], square[0]]]) {
            expect(self(recorded("Square", points, true)).study.contacts).toEqual([]);
        }
    });

    it("retains both parameter branches of a recorded reversal through a repeated vertex", () => {
        const input = recorded("Backtrack", [[0, 0], [3, 0], [3, 0], [1, 0]]);
        const result = self(input);
        for (const run of [result.requested, result.study]) {
            expect(run?.contacts).toEqual([expect.objectContaining({
                kind: "overlap", tA: expect.closeTo(2 / 9, 12), tB: expect.closeTo(5 / 6, 12),
                intervalA: [expect.closeTo(1 / 9, 12), expect.closeTo(1 / 3, 12)],
                intervalB: [1, expect.closeTo(2 / 3, 12)], residual: 0,
            })]);
        }
        expect(result.requested?.closestDistance).toBe(0);
        expect(result.study.closest?.residual).toBe(0);
    });

    it("finds a retraced interval at closure while omitting ordinary seam joints", () => {
        const result = self(recorded("Retraced seam", [[0, 0], [3, 0], [3, 2], [1, 0]], true));
        const retrace = result.study.contacts.find(hit => hit.kind === "overlap");
        expect(retrace).toMatchObject({ intervalA: [0, expect.closeTo(1 / 12, 12)], intervalB: [1, .75] });
        expect(self(recorded("Bent turn", [[0, 0], [3, 0], [1, .02]])).study.contacts).toEqual([]);
    });

    it("uses 3D separation for self-contacts and refuses an oversized recorded study", () => {
        const skew = recorded("Skew return", [[0, 0, 0], [1, 1, 0], [0, 1, 2], [1, 0, 2]], false, 3);
        const result = self(skew);
        expect(result.study.contacts).toEqual([]);
        expect(result.study.closest?.residual).toBe(2);
        const long = recorded("Long path", Array.from({ length: 1417 }, (_, i) => [i, 0]));
        expect(() => self(long)).toThrow(/1,000,000 edge-pair limit/);
    });

    it("finds both spike crossings in the recorded edges at either sample budget", () => {
        const spike = recorded("Spike", Array.from({ length: 1025 }, (_, i) => [i, i === 1 ? 2 : 0]));
        const line = recorded("Gauge", [[0, 1], [2, 1]]);
        const result = pair(spike, line);
        expect(result.study).toEqual(pair(spike, line, 4096).study);
        const expected = [[.5 / 1024, .25, .5], [1.5 / 1024, .75, 1.5]];
        for (const run of [result.requested, result.study]) {
            expect(run?.contacts).toHaveLength(2);
            run!.contacts.forEach((contact, i) => {
                const [tA, tB, x] = expected[i];
                expect(contact).toMatchObject({ kind: "crossing", tA: expect.closeTo(tA, 12), tB: expect.closeTo(tB, 12),
                    a: { x: expect.closeTo(x, 12), y: expect.closeTo(1, 12), z: 0 }, residual: expect.closeTo(0, 12) });
            });
        }
        const evidence = parseWorkflowEvidence(result.evidence);
        expect(evidence.settings).toMatchObject({ geometry: "recorded-edges", tolerance: 1e-5, refinementTolerance: 2.5e-6 });
        expect(evidence.settings).not.toHaveProperty("budget");
        expect(evidence.summary).toMatchObject({ "Recorded edges A": 1024, "Recorded edges B": 1 });
        expect(evidence.method).toContain("recorded polyline edges");
    });

    it.each([false, true])("measures a triangle closing edge with explicit closure %s", explicit => {
        const triangle = [[0, 0], [3, 0], [3, 4], ...(explicit ? [[0, 0]] : [])];
        const result = pair(recorded("Boundary", triangle, true), recorded("Gauge", [[1, 2], [2, 2]]));
        expect(result.study.contacts).toEqual([expect.objectContaining({ kind: "crossing",
            tA: expect.closeTo(5 / 6, 12), tB: expect.closeTo(.5, 12),
            a: { x: expect.closeTo(1.5, 12), y: expect.closeTo(2, 12), z: 0 }, residual: expect.closeTo(0, 12) })]);
        const evidence = parseWorkflowEvidence(result.evidence);
        expect(evidence.sources.map(({ id, revision }) => [id, revision])).toEqual([["Boundary", 3], ["Gauge", 3]]);
        expect(evidence.summary["Recorded edges A"]).toBe(3);
    });

    it("keeps a shared vertex once and uses 3D separation at each tolerance", () => {
        const vertex = pair(recorded("Corner", [[0, 0], [1, 1], [2, 0]]), recorded("Gauge", [[0, 1], [2, 1]]));
        expect(vertex.study.contacts).toEqual([expect.objectContaining({ kind: "vertex-contact", tA: .5, tB: .5 })]);
        const low = recorded("X", [[0, 0, 0], [1, 0, 0]], false, 3);
        const high = recorded("Y", [[.5, -1, 5e-6], [.5, 1, 5e-6]], false, 3);
        const separated = pair(low, high);
        expect(separated.requested?.contacts).toEqual([expect.objectContaining({ kind: "near-contact", residual: 5e-6 })]);
        expect(separated.study.contacts).toEqual([]);
        expect(separated.study.closest?.residual).toBe(5e-6);
    });

    it("keeps one overlap interval on reversed recorded edges", () => {
        const result = pair(recorded("A", [[0, 0], [1, 0], [2, 0]]), recorded("B", [[1.5, 0], [.5, 0]]));
        expect(result.study.contacts).toEqual([expect.objectContaining({
            kind: "overlap", intervalA: [.25, .75], intervalB: [1, 0], residual: 0,
        })]);
    });

    it("refuses an oversized edge-pair study before a result or refinement is produced", () => {
        const one = recorded("One", Array.from({ length: 1025 }, (_, i) => [i, 0]));
        const two = recorded("Two", Array.from({ length: 1001 }, (_, i) => [i, 1]));
        expect(() => pair(one, two)).toThrow(/1,000,000 edge-pair limit/);
    });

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
