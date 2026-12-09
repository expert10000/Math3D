import { describe, it, expect } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { addSceneCurve, emptyCurveScene, scenePreview, commitScenePreview, curveFromSceneDefinition, editSceneCurve, sceneOriginStatus, curveSceneDocument } from "./curveScene";
import { regenerateSceneCurve, setSceneRecipeState, regenerateSceneDependents } from "./curveSceneRecipes";
import { readCurveRecipe } from "./curveRecipe";
import { runtimeCurveFromDocument } from "./curveConstructionGeometry";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";
const source = () => addSceneCurve(emptyCurveScene(), adaptCurveDefinition({ id: "draft", label: "Parabola", revision: 1, representation: "parametric", dimension: 2, expressions: { x: "t", y: "t*t" }, domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false } }), null, { id: "A" });
describe("persistent evaluator recipes", () => {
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
