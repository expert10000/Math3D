import { sceneHash, restoreTransaction } from "./languageTransaction";
import { expect, it, vi } from "vitest";
import { commandRegistry, createLanguageSession } from "@math3d/core";
import { createGeometryObject } from "../proceduralObjects";
import { executeSceneScript } from "./sceneScriptExecutor";
import { previewLanguageScene, type SceneOwner } from "./languageScene";
const script =
  "add box as box1 x=1 y=2 z=3 color=#ff0000\nset box1 width=4 opacity=0.5\nhide box1\nshow box1\nselect box1";
const program =
  'M3DSceneAdd["box1",M3DBox[{1,2,3},"Color"->"#ff0000"]];M3DSceneSet["box1","Width"->4,"Opacity"->0.5];M3DSceneHide["box1"];M3DSceneShow["box1"];M3DSelect["box1"]';
const revision = { expectedRevision: "r1", currentRevision: "r1" };
function scene(): SceneOwner {
  return { objects: [], datasets: [], locked: new Set(), selectedObjectId: null, apply: vi.fn() };
}
function stage(source: string, owner: SceneOwner) {
  const { effects } = createLanguageSession().run(source, revision);
  return previewLanguageScene(source, effects, owner);
}
it("L09-A/B · matches the independent Scene Script, including anchor, defaults and history", () => {
  const owner = scene(),
    preview = stage(program, owner),
    legacy = executeSceneScript({ objects: [], script });
  expect(owner.apply).not.toHaveBeenCalled();
  if (!legacy.ok) throw Error(legacy.error.message);
  expect(preview.commands.map((c) => c.kind)).toEqual([
    "add",
    "set",
    "setVisibility",
    "setVisibility",
    "select",
  ]);
  expect(preview.commands.slice(2, 4).map((c) => "visible" in c && c.visible)).toEqual([false, true]);
  expect(executeSceneScript({ script: preview.snapshot, objects: [] })).toMatchObject({
    objects: legacy.objects,
    selectedObjectId: "box1",
  });
  preview.apply(owner);
  expect(owner.apply).toHaveBeenCalledWith(
    expect.objectContaining({ objects: legacy.objects, selectedObjectId: "box1" }),
  );
  expect(() => preview.apply(owner)).toThrow();
});
it("L09-C/D · rejects bad fields, duplicate or absent IDs, locked objects and stale previews", () => {
  const owner = scene();
  for (const bad of [
    '"Width"->-1',
    '"Width"->11',
    '"Opacity"->1.1',
    '"Opacity"->-1',
    '"Color"->"red"',
    '"Typo"->1',
    '"Width"->1,"Width"->2',
  ])
    expect(() => stage(program + ';M3DSceneSet["box1",' + bad + "]", owner)).toThrow();
  expect(() => stage(program + ";" + program, owner)).toThrow();
  expect(() => stage('M3DSelect["absent"]', owner)).toThrow();
  expect(() => stage(program, { ...owner, datasets: [{ id: "box1" }] })).toThrow();
  expect(() => stage(program, { ...owner, locked: new Set(["box1"]) })).toThrow();
  expect(() => stage(program, owner).apply({ ...owner, objects: [] })).toThrow(/changed/);
  expect(owner.apply).not.toHaveBeenCalled();
  const session = createLanguageSession();
  for (let i = 0; i < 2; i++)
    expect(session.run("M3DBox[{1,2,3}]")).toMatchObject({ effects: [], value: { position: [1, 2, 3] } });
});
it("L09-E · selects by ID after a rename and validates a complete math-driven edit", () => {
  const owner = scene();
  owner.objects = [
    createGeometryObject("box", "other"),
    { ...createGeometryObject("box", "box1"), name: "Changed" },
  ];
  const source =
    'f=x^3-3*x+1; d=D[f,x]; w=d /. x->2; M3DSceneSet["box1","Width"->w]; M3DSelect["box1"]; Plot[d,{x,-3,3}]';
  expect(() => stage(source.replace("-3,3", "3,-3"), owner)).toThrow();
  expect(owner.apply).not.toHaveBeenCalled();
  const preview = stage(source, owner);
  preview.apply(owner);
  expect(owner.apply).toHaveBeenCalledWith(
    expect.objectContaining({
      selectedObjectId: "box1",
      objects: expect.arrayContaining([
        expect.objectContaining({
          id: "box1",
          name: "Changed",
          params: expect.objectContaining({ width: 9 }),
        }),
      ]),
    }),
  );
  expect(owner.objects[1].params.width).toBe(1.6);
});

it("plans every session and scene example and applies the registry examples to one document", () => {
  const owner = scene();
  const session = createLanguageSession();
  const entries = commandRegistry.filter((entry) => entry.program);
  expect(entries.filter(entry=>entry.program==="session"||entry.program==="geometry")).toHaveLength(33);
  expect(entries.filter(entry=>entry.program==="controls")).toHaveLength(12);
  expect(entries).toHaveLength(45);
  owner.apply = (result) => {
    owner.objects = result.objects;
    owner.selectedObjectId = result.selectedObjectId;
  };
  for (const { example, head } of entries) {
    if (head === "M3DSceneDelete" || head === "M3DSceneClear") continue;
    const receipt = session.run(example, revision);
    if (receipt.effects.length) previewLanguageScene(example, receipt.effects, owner).apply(owner);
  }
  expect(owner.selectedObjectId).toBe("box1");
  expect(owner.objects).toHaveLength(1);
  expect(owner.objects[0].params.width).toBe(4);
  for (const entry of entries.filter((e) => e.head === "M3DSceneDelete" || e.head === "M3DSceneClear")) {
    const isolated = { ...owner, apply: vi.fn() };
    const p = stage(entry.example, isolated);
    expect(p.apply(isolated).removedIds).toEqual(["box1"]);
    expect(isolated.apply).toHaveBeenCalledWith(
      expect.objectContaining({ objects: [], selectedObjectId: null }),
    );
  }
});

it("L10 · one history item restores geometry, stable IDs and selection in either direction", () => {
  const owner = scene();
  owner.objects = [createGeometryObject("box", "other")];
  owner.selectedObjectId = "other";
  const edit = stage(program + ';M3DSceneSet["box1","Width"->9]', owner);
  const apply = vi.fn();
  owner.apply = apply;
  const result = edit.apply(owner);
  const after = apply.mock.calls[0][0];
  expect(after.transaction.ids).toEqual(["box1"]);
  expect(result.afterHash).toBe(sceneHash(after));
  expect(after.objects[1].params.width).toBe(9);
  const undo = restoreTransaction({ ...owner, objects: after.objects }, after.transaction, "before");
  expect(sceneHash(undo)).toBe(result.beforeHash);
  expect(undo.selectedObjectId).toBe("other");
  const redo = restoreTransaction({ ...owner, ...undo }, after.transaction, "after");
  expect(sceneHash(redo)).toBe(result.afterHash);
  expect(redo.selectedObjectId).toBe("box1");
  expect(() =>
    restoreTransaction({ ...owner, locked: new Set(["box1"]) }, after.transaction, "after"),
  ).toThrow(/LANG008/);
});
it("L10 · stale, cancelled, failed and mixed-owner work cannot publish", () => {
  const owner = scene();
  owner.objects = [createGeometryObject("box", "box1")];
  const set = 'M3DSceneSet["box1","Width"->9]';
  const first = stage(set, owner);
  owner.objects[0].params.width = 3;
  expect(() => first.apply(owner)).toThrow(/LANG008/);
  expect(stage(set, owner).diff).toContain("box1 · width 3 → 9");
  const controller = new AbortController();
  const { effects } = createLanguageSession().run(set, revision);
  const cancelled = previewLanguageScene(set, effects, owner, "typed", controller.signal);
  controller.abort();
  expect(() => cancelled.apply(owner)).toThrow();
  expect(() => stage(set + ";NotebookWrite[1]", owner)).toThrow();
  expect(() => stage(set + ';M3DSceneSet["box1","Width"->-1]', owner)).toThrow();
  expect(owner.apply).not.toHaveBeenCalled();
  owner.apply = () => false;
  expect(() => stage(set, owner).apply(owner)).toThrow(/rejected/);
  expect(owner.objects[0].params.width).toBe(3);
});

it("L13 · clear and delete retain imported IDs, report dependencies and check them again on apply", () => {
  const owner = scene();
  owner.objects = [createGeometryObject("box", "b"), createGeometryObject("sphere", "s")];
  owner.datasets = [{ id: "file" }];
  const clear = stage("M3DSceneClear[]", owner);
  expect(clear.removedIds).toEqual(["b", "s"]);
  expect(() => stage('M3DSceneDelete["file"]', owner)).toThrow();
  expect(() => stage('M3DSceneClear["b"]', owner)).toThrow();
  owner.dependencies = [{ objectId: "b", target: "measurement:m", relation: "measured-from" }];
  expect(() => clear.apply(owner)).toThrow(/LANG008/);
  const removal = stage('M3DSceneDelete["b"]', owner);
  expect(removal.blockers.join()).toContain("measurement:m");
  expect(() => removal.apply(owner)).toThrow(/LANG009/);
  expect(owner.apply).not.toHaveBeenCalled();
  expect(owner.objects).toHaveLength(2);
  expect(owner.datasets).toEqual([{ id: "file" }]);
});
