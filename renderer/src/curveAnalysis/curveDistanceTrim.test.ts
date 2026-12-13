import { describe, expect, it } from "vitest";
import { distanceTrimProblem, trimSceneCurveByDistance } from "./curveDistanceTrim";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { readCurveRecipe } from "./curveRecipe";
import { addSceneCurve, curveFromSceneDefinition, editSceneCurve, emptyCurveScene } from "./curveScene";
import { adaptCurveDefinition } from "./infrastructure";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const helixExpressions = { x: "3*cos(t*t)", y: "3*sin(t*t)", z: "4*t*t" };

function setup(budget = 4096, expressions = helixExpressions, closed = false) {
    const definition = adaptCurveDefinition({
        id: "helix", revision: 1, label: "Nonuniform helix", representation: "parametric", dimension: 3, expressions,
        domain: { parameter: "t", min: 0, max: 2, closed, periodic: false },
        units: { position: "m", parameter: "unitless", angle: "rad" },
    });
    const scene = addSceneCurve(emptyCurveScene(), definition, null, { id: "helix" });
    const result = executeCurveNumericalStudy({ kind: "distance", source: scene.entries[0], budget, tolerance: 1e-4, count: 17 });
    if (result.kind !== "distance" || result.study.kind !== "adaptive-chords") throw new Error("Expected an adaptive distance study.");
    return { result: { ...result, study: result.study }, workspace: createCurveAnalysisWorkspaceDocument({ scene, sceneEvidence: [result.evidence] }) };
}

describe("trim a Scene curve using a retained distance study", () => {
    it("cuts a 10 m segment of a nonuniform helix and retains the original evaluator and evidence", () => {
        const { result, workspace } = setup();
        const cut = trimSceneCurveByDistance(workspace, result, 5, 15);
        const restored = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(cut));
        expect(restored).toEqual(cut);
        const [original, branch] = restored.scene.entries;
        expect(original).toEqual(workspace.scene.entries[0]);
        expect(restored.scene.activeId).toBe(branch.id);
        expect(restored.scene.selectedIds).toEqual([branch.id]);
        const { min, max } = branch.definition.domain;
        expect(Math.abs(min - 1)).toBeLessThan(2e-6);
        expect(Math.abs(max - Math.sqrt(3))).toBeLessThan(2e-6);
        expect(Math.abs(5 * (max ** 2 - min ** 2) - 10)).toBeLessThan(5e-5);
        const recipe = readCurveRecipe(branch.definition);
        expect(recipe).toMatchObject({ operation: "trim", parameters: { interval: [min, max] }, inputs: [original.definition] });
        const sample = 1.314159;
        expect(curveFromSceneDefinition(branch.definition).eval(sample)).toEqual(curveFromSceneDefinition(original.definition).eval(sample));
        expect(restored.sceneEvidence[0]).toEqual(result.evidence);
        expect(restored.sceneEvidence[1]).toMatchObject({
            settings: { operation: "trim-by-distance", sourceEvidenceId: result.evidence.id, startDistance: 5, endDistance: 15,
                input: { id: "helix", revision: 1, fingerprint: original.definition.fingerprint }, interval: [min, max] },
            summary: { "Requested span": 10, "Position unit": "m" },
        });
        const whole = trimSceneCurveByDistance(workspace, result, 0, result.study.length);
        expect(whole.scene.entries[1].definition.domain).toMatchObject({ min: 0, max: 2 });
    });

    it("withholds a cut from a complete but budget-limited helix study", () => {
        const { result, workspace } = setup(128);
        expect(result.study.complete).toBe(true);
        expect(result.study.sampleBudgetLimited).toBe(true);
        expect(distanceTrimProblem(workspace, result)).toMatch(/Increase the sample budget/);
        expect(() => trimSceneCurveByDistance(workspace, result, 5, 15)).toThrow(/Increase the sample budget/);
        expect(workspace.scene.entries).toHaveLength(1);
        expect(workspace.sceneEvidence).toHaveLength(1);
    });

    it("rejects stale, hidden, incomplete and closed sources and invalid ranges", () => {
        const { result, workspace } = setup();
        const { scene } = workspace;
        const original = scene.entries[0];
        const changed = editSceneCurve(scene, original.id, { definition: { ...original.definition,
            source: { ...original.definition.source, expressions: { ...helixExpressions, z: "6*t*t" } } } });
        expect(() => trimSceneCurveByDistance({ ...workspace, scene: changed }, result, 5, 15)).toThrow(/active Curve revision/);
        expect(() => trimSceneCurveByDistance({ ...workspace, scene: editSceneCurve(scene, original.id, { visible: false }) }, result, 5, 15))
            .toThrow(/Show the active Curve/);
        expect(() => trimSceneCurveByDistance({ ...workspace, sceneEvidence: [] }, result, 5, 15)).toThrow(/retain a distance study/);
        for (const [start, end] of [[-1, 5], [5, 5], [15, 5], [5, 20], [NaN, 15]])
            expect(() => trimSceneCurveByDistance(workspace, result, start, end)).toThrow(/increasing distances/);
        const gapped = setup(128, { x: "t", y: "sqrt((t-.6)*(t-1.2))", z: "0" });
        expect(distanceTrimProblem(gapped.workspace, gapped.result)).toMatch(/complete valid path/);
        const closed = setup(128, { x: "cos(pi*t)", y: "sin(pi*t)", z: "0" }, true);
        expect(distanceTrimProblem(closed.workspace, closed.result)).toMatch(/open, nonperiodic/);
    });
});
