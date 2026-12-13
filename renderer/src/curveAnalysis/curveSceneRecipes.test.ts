import { describe, it, expect } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { addSceneCurve, emptyCurveScene, scenePreview, commitScenePreview, curveFromSceneDefinition, editSceneCurve, sceneOriginStatus, curveSceneDocument, type CurveSceneState } from "./curveScene";
import { regenerateSceneCurve, setSceneRecipeState, regenerateSceneDependents } from "./curveSceneRecipes";
import { readCurveRecipe } from "./curveRecipe";
import { runtimeCurveFromDocument } from "./curveConstructionGeometry";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { archivedArcLengthStudy } from "./curveArcLengthBudgetComparison";

const source = () => addSceneCurve(emptyCurveScene(), adaptCurveDefinition({ id: "draft", label: "Parabola", revision: 1, representation: "parametric", dimension: 2, expressions: { x: "t", y: "t*t" }, domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false } }), null, { id: "A" });
const line = (id: string, x: string) => adaptCurveDefinition({
    id, label: id, revision: 1, representation: "parametric", dimension: 2, expressions: { x, y: "0" },
    domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false },
    units: { position: "m", parameter: "unitless", angle: "rad" },
});
const lines = (x: string) => ({
    ...addSceneCurve(addSceneCurve(emptyCurveScene(), line("A", "t"), null, { id: "A" }), line("B", x), null, { id: "B" }),
    selectedIds: ["A", "B"],
});
const measure = (definition: ReturnType<typeof line>) =>
    executeCurveNumericalStudy({ kind: "distance", source: { definition, name: "Joined lines" }, tolerance: 1e-4, budget: 512, count: 5 });

function legacyJoin() {
    const scene = lines("3+t");
    const joined = commitScenePreview(scene, scenePreview(scene, "join", { tolerance: 2 }));
    const entry = joined.entries[2];
    const historical = { ...readCurveRecipe(entry.definition)!, parameters: { tolerance: 1e-5 } };
    // Model a join saved before the authoring tolerance was enforced.
    const definition = { ...entry.definition, source: { ...entry.definition.source, settings: { recipe: JSON.stringify(historical) } } };
    const legacy = editSceneCurve(joined, entry.id, { definition });
    legacy.entries[2].origin!.parameters = historical.parameters;
    return legacy;
}

describe("persistent evaluator recipes", () => {
    it("blocks separated endpoint pairs and measures two mating 1 m lines as a 2 m path", () => {
        const separated = lines("3+t");
        const rejected = scenePreview(separated, "join");
        expect(rejected).toMatchObject({ status: "error", branches: [] });
        expect(rejected.warnings[0].message).toContain("A end (1, 0) → B start (3, 0). Endpoint gap 2 m · Tolerance 0.00001 m.");
        expect(() => commitScenePreview(separated, rejected)).toThrow();

        const mated = lines("2-t");
        const preview = scenePreview(mated, "join");
        expect(preview.joinDescription).toContain("A end (1, 0) → B end (1, 0). Endpoint gap 0 m");
        expect(scenePreview(mated, "join", { branch: 1 }).status).toBe("error");
        const joined = commitScenePreview(mated, preview);
        const output = measure(joined.entries[2].definition);
        expect(output).toMatchObject({ kind: "distance", study: { complete: true, length: 2 } });

        const changed = editSceneCurve(joined, "B", { definition: line("B", "3+t") });
        expect(() => regenerateSceneCurve(changed, joined.activeId!)).toThrow(/Endpoint gap 2 m/);
        expect(changed.entries[2]).toEqual(joined.entries[2]);
    });

    it("reopens a historical disconnected join without measuring its jump as arc length", () => {
        const joined = legacyJoin();
        const entry = joined.entries[2];
        const serialized = serializeCurveAnalysisWorkspace(createCurveAnalysisWorkspaceDocument({ scene: joined }));
        const reopened = parseCurveAnalysisWorkspace(serialized).scene.entries[2];
        const curve = curveFromSceneDefinition(reopened.definition);
        expect(curve.eval(1)).toEqual({ x: 1, y: 0 });
        expect(curve.eval(1.25)).toEqual({ x: 3.25, y: 0 });
        expect(reopened.previewPoints).toEqual(entry.previewPoints);

        const output = measure(reopened.definition);
        expect(output).toMatchObject({ kind: "distance-unavailable", evidence: { rows: [], series: [],
            summary: { "Global distance axis available": false, "Join endpoint gap": 2, "Join tolerance": 1e-5 } } });
        expect(output.evidence.summary).not.toHaveProperty("Fine length estimate");
        expect(archivedArcLengthStudy(output.evidence)).toBeNull();
        expect(() => executeCurveNumericalStudy({
            kind: "distance-budget-comparison", source: { name: reopened.name, definition: reopened.definition },
            sourceEvidenceId: "older-arc-length", tolerance: 1e-4, count: 5, budget: 512, higherBudget: 1024,
        })).toThrow(/Endpoint gap 2 m/);
    });

    it("traces archived join gaps through reversed, trimmed and split intervals", () => {
        const legacy = legacyJoin();
        const joined = legacy.entries[2];
        const derive = (scene: CurveSceneState, operation: "reverse" | "trim" | "split", parameters = {}) =>
            commitScenePreview(scene, scenePreview(scene, operation, parameters));
        const reversed = derive(legacy, "reverse");
        const crossing = derive(legacy, "trim", { interval: [.5, 1.5] });
        const interior = derive(legacy, "trim", { interval: [1.25, 2] });
        const split = derive(legacy, "split", { parameter: 1 });
        const firstReversedHalf = derive(reversed, "trim", { interval: [0, 1] });
        const secondReversedHalf = derive(reversed, "trim", { interval: [1, 2] });
        const reversedShortLeft = derive(derive(legacy, "trim", { interval: [.75, 1] }), "reverse");

        for (const scene of [reversed, crossing, split, firstReversedHalf]) {
            // Editing the live input to mate now must not repair the archived jump.
            const changed = editSceneCurve(scene, "B", { definition: line("B", "1+t") });
            expect(sceneOriginStatus(changed.entries[2], changed)).toBe("stale");
            const entry = changed.entries.at(-1)!;
            const output = measure(entry.definition);
            expect(output).toMatchObject({ kind: "distance-unavailable", evidence: { rows: [],
                summary: { "Global distance axis available": false, "Join endpoint gap": 2, "Join tolerance": 1e-5 } } });
            expect(output.notice).toContain(`Saved join ${joined.name} r${joined.definition.identity.curveRevision}.`);
            expect(archivedArcLengthStudy(output.evidence)).toBeNull();
        }

        const reversedSource = reversed.entries.at(-1)!;
        expect(() => executeCurveNumericalStudy({
            kind: "distance-budget-comparison", source: reversedSource, sourceEvidenceId: "older-reversed-study",
            tolerance: 1e-4, count: 5, budget: 512, higherBudget: 1024,
        })).toThrow(/Endpoint gap 2 m/);

        const continuousPaths = [[split.entries.at(-2)!, 1], [interior.entries.at(-1)!, .75],
            [secondReversedHalf.entries.at(-1)!, 1], [reversedShortLeft.entries.at(-1)!, .25]] as const;
        for (const [entry, length] of continuousPaths) {
            const output = measure(entry.definition);
            expect(output).toMatchObject({ kind: "distance", study: { complete: true, length } });
            expect(archivedArcLengthStudy(output.evidence)).not.toBeNull();
        }
    });

    it("retains trim evaluation at unsampled parameters and round-trips its native source", () => {
        const scene = source(), next = commitScenePreview(scene, scenePreview(scene, "trim", { interval: [.1, .9] })), entry = next.entries.at(-1)!;
        expect(entry.definition.representation).toBe("derived");
        expect(curveFromSceneDefinition(entry.definition).eval(.314159).y).toBeCloseTo(.314159 ** 2, 12);
        expect(readCurveRecipe(entry.definition)?.inputs[0].identity.curveId).toBe("A");
        expect(curveSceneDocument(entry).source.definition.settings?.recipe).toBeTruthy();
        expect(runtimeCurveFromDocument(curveSceneDocument(entry)).eval(.314159).y).toBeCloseTo(.314159 ** 2, 12);
        const restored = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(createCurveAnalysisWorkspaceDocument({ scene: next })));
        expect(curveFromSceneDefinition(restored.scene.entries.at(-1)!.definition).eval(.314159).y).toBeCloseTo(.314159 ** 2, 12);
    });
    it("regenerates in place and retains explicit history without changing archived results", () => {
        const scene = source(), next = commitScenePreview(scene, scenePreview(scene, "reverse")), entry = next.entries.at(-1)!;
        const changed = editSceneCurve(next, "A", { definition: { ...next.entries[0].definition, source: { familyId: "parametric", expressions: { x: "t", y: "2*t" } } } });
        expect(sceneOriginStatus(entry, changed)).toBe("stale");
        expect(curveFromSceneDefinition(entry.definition).eval(.5).y).toBe(.25);
        const regenerated = regenerateSceneCurve(changed, entry.id), result = regenerated.entries.at(-1)!;
        expect(result.id).toBe(entry.id);
        expect(result.definition.identity.curveRevision).toBe(2);
        expect(curveFromSceneDefinition(result.definition).eval(.5).y).toBe(1);
        expect(result.origin?.history?.at(-1)?.action).toBe("regenerated");
        expect(sceneOriginStatus(result, regenerated)).toBe("recorded");
    });
    it("freezes, resumes, detaches and rejects locked edits", () => {
        const scene = source(), derived = commitScenePreview(scene, scenePreview(scene, "reverse")), id = derived.activeId!;
        const frozen = setSceneRecipeState(derived, id, "frozen");
        expect(() => regenerateSceneCurve(frozen, id)).toThrow(/resume/);
        const resumed = setSceneRecipeState(frozen, id, "live");
        expect(regenerateSceneCurve(resumed, id).entries.at(-1)!.id).toBe(id);
        const detached = setSceneRecipeState(resumed, id, "detached");
        expect(sceneOriginStatus(detached.entries.at(-1)!, detached)).toBe("detached");
        expect(() => setSceneRecipeState(detached, id, "live")).toThrow(/no live dependency/);
        expect(curveFromSceneDefinition(detached.entries.at(-1)!.definition).eval(.5).y).toBe(.25);
        expect(() => regenerateSceneCurve(editSceneCurve(derived, id, { locked: true }), id)).toThrow(/Unlock/);
    });
    it("updates transitive dependents in order and preserves both split branches", () => {
        let scene = source();
        scene = commitScenePreview(scene, scenePreview(scene, "split", { parameter: .4 }));
        const splitIds = scene.entries.slice(1).map(e => e.id);
        scene = commitScenePreview({ ...scene, selectedIds: [splitIds[1]] }, scenePreview({ ...scene, selectedIds: [splitIds[1]] }, "reverse"));
        scene = editSceneCurve(scene, "A", { definition: { ...scene.entries[0].definition, source: { familyId: "parametric", expressions: { x: "t", y: "3*t" } } } });
        const next = regenerateSceneDependents(scene);
        expect(next.entries).toHaveLength(4);
        expect(next.entries[2].id).toBe(splitIds[1]);
        expect(curveFromSceneDefinition(next.entries[3].definition).eval(.5).y).toBeCloseTo(2.7, 8);
        const reordered = regenerateSceneDependents({ ...scene, entries: [...scene.entries].reverse() });
        expect(reordered.entries.filter(e => e.origin).every(e => e.definition.identity.curveRevision === 2)).toBe(true);
    });
    it("regenerates a split branch at full scene capacity and rejects cyclic live lineage", () => {
        let scene = source();
        scene = commitScenePreview(scene, scenePreview(scene, "split", { parameter: .4 }));
        const id = scene.activeId!;
        while (scene.entries.length < 64)
            scene = addSceneCurve(scene, scene.entries[0].definition, null, { id: `extra-${scene.entries.length}` });
        const regenerated = regenerateSceneCurve(scene, id);
        expect(regenerated.entries).toHaveLength(64);
        expect(regenerated.entries.find(e => e.id === id)!.definition.identity.curveRevision).toBe(2);
        const malformed = JSON.parse(JSON.stringify(scene));
        const derived = malformed.entries.find((e: any) => e.id === id);
        derived.origin.sources = [{ id, revision: 1 }];
        expect(() => regenerateSceneCurve(malformed, id)).toThrow(/Cyclic/);
    });
    it("keeps chained recipe archives compact while retaining arbitrary-parameter evaluation",()=>{
      let scene=source();for(let i=0;i<6;i++)scene=commitScenePreview(scene,scenePreview({...scene,selectedIds:[scene.activeId!]},"reverse"));
      expect(new TextEncoder().encode(JSON.stringify(scene)).length).toBeLessThan(500000);
      expect(curveFromSceneDefinition(scene.entries.at(-1)!.definition).eval(.314159).y).toBeCloseTo(.314159**2,11);
    });
});
