import { describe, expect, it } from "vitest";
import { contactSplitCandidate, splitSceneContact } from "./curveContactSplit";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { distance, point3 } from "./curveNumericalWorkflows";
import { addSceneCurve, curveFromSceneDefinition, editSceneCurve, emptyCurveScene, identifySceneDefinition } from "./curveScene";
import { readCurveRecipe } from "./curveRecipe";
import { adaptCurveDefinition } from "./infrastructure";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";

const crossingX = 0.3141592653589793;
const crossingU = 0.2718281828459045;
const source = (id: string, expressions: { x: string; y: string }, closed = false) => adaptCurveDefinition({
    id, revision: 1, label: id, representation: "parametric", dimension: 2, expressions,
    domain: { parameter: "t", min: 0, max: 1, closed, periodic: false },
});

function setup(b = { x: String(crossingX), y: "t-0.2718281828459045" }, tolerance = 1e-8, closed = false) {
    let scene = addSceneCurve(emptyCurveScene(), source("A", { x: "t", y: "0" }), null, { id: "A" });
    scene = addSceneCurve(scene, source("B", b, closed), null, { id: "B" });
    scene = { ...scene, selectedIds: ["A", "B"] };
    const result = executeCurveNumericalStudy({ kind: "contacts", sources: scene.entries, contactMode: "pair", tolerance, budget: 128, refine: true });
    if (result.kind !== "contacts") throw new Error("Expected contact evidence.");
    const workspace = createCurveAnalysisWorkspaceDocument({ scene, sceneEvidence: [result.evidence] });
    return { workspace, result };
}

describe("splitting a scene pair at a measured crossing", () => {
    it.each(["requested", "refined"] as const)("uses the exact parameters from the %s run and saves live evaluator branches", run => {
        const { workspace, result } = setup();
        const split = splitSceneContact(workspace, result, run, 0);
        const reopened = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(split));
        expect(reopened).toEqual(split);
        expect(reopened.scene.entries.slice(0, 2)).toEqual(workspace.scene.entries);
        const branches = reopened.scene.entries.slice(2);
        const domains = branches.map(branch => [branch.definition.domain.min, branch.definition.domain.max]);
        expect(domains).toEqual([[0, crossingX], [crossingX, 1], [0, crossingU], [crossingU, 1]]);
        expect(new Set(branches.map(branch => branch.id)).size).toBe(4);
        expect(reopened.scene.selectedIds).toEqual([branches[0].id]);
        expect(branches.map(branch => readCurveRecipe(branch.definition)?.inputs[0].identity.curveId)).toEqual(["A", "A", "B", "B"]);
        const evaluators = branches.map(branch => curveFromSceneDefinition(branch.definition));
        expect(evaluators[0].eval(.1)).toEqual({ x: .1, y: 0 });
        expect(evaluators[3].eval(.75)).toEqual({ x: crossingX, y: .75 - crossingU });
        const endpoints = evaluators.map((curve, i) => point3(curve.eval(i % 2 === 0 ? curve.domain.tMax : curve.domain.tMin)));
        for (const point of endpoints.slice(1)) expect(distance(endpoints[0], point)).toBeLessThan(1e-10);

        expect(reopened.sceneEvidence[0]).toEqual(result.evidence);
        expect(reopened.sceneEvidence[1]).toMatchObject({
            kind: "recipe", settings: {
                operation: "split-at-crossing", sourceEvidenceId: result.evidence.id, run, candidate: 1,
                tolerance: run === "refined" ? 2.5e-9 : 1e-8,
                inputs: [{ id: "A", revision: 1, parameter: crossingX }, { id: "B", revision: 1, parameter: crossingU }],
            }, summary: { "Endpoint gap": 0, "Created branches": 4 },
        });
    });

    it.each([
        ["near-contact", { x: String(crossingX), y: "t+0.00005" }, 1e-4],
        ["overlap", { x: "t", y: "0" }, 1e-8],
        ["crossing", { x: String(crossingX), y: "t" }, 1e-8],
    ] as const)("disallows the %s fixture when there is no interior crossing", (kind, expressions, tolerance) => {
        const { workspace, result } = setup(expressions, tolerance);
        const index = result.requested!.contacts.findIndex(contact => contact.kind === kind);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(contactSplitCandidate(workspace.scene, result, "requested", index)).toBeNull();
        expect(() => splitSceneContact(workspace, result, "requested", index)).toThrow(/interior crossing/);
        expect(workspace.scene.entries).toHaveLength(2);
    });

    it("refuses a closed curve, changed source, hidden source, changed order or unretained study", () => {
        const { workspace, result } = setup();
        const closed = setup(undefined, 1e-8, true);
        expect(contactSplitCandidate(closed.workspace.scene, closed.result, "refined", 0)).toBeNull();
        const scene = workspace.scene;
        const a = scene.entries[0].definition;
        const changed = editSceneCurve(scene, "A", { definition: { ...a, source: { ...a.source, expressions: { x: "t", y: "0.1" } } } });
        for (const invalid of [changed, editSceneCurve(scene, "B", { visible: false }), { ...scene, selectedIds: ["B", "A"] }]) {
            expect(contactSplitCandidate(invalid, result, "refined", 0)).toBeNull();
            expect(() => splitSceneContact({ ...workspace, scene: invalid }, result, "refined", 0)).toThrow(/interior crossing/);
        }
        expect(() => splitSceneContact({ ...workspace, sceneEvidence: [] }, result, "refined", 0)).toThrow(/retained/);
    });

    it("leaves all originals and evidence intact when four free slots are unavailable", () => {
        const { workspace, result } = setup();
        const { scene } = workspace;
        const original = scene.entries[0];
        const extra = Array.from({ length: 59 }, (_, i) => {
            const id = "extra-" + i;
            return { ...original, id, name: id, definition: identifySceneDefinition(original.definition, id, id, 1) };
        });
        const full = { ...workspace, scene: { ...scene, entries: [...scene.entries, ...extra] } };
        const before = serializeCurveAnalysisWorkspace(full);
        expect(() => splitSceneContact(full, result, "refined", 0)).toThrow(/four free slots/);
        expect(serializeCurveAnalysisWorkspace(full)).toBe(before);
    });
});
