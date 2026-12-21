import { it, expect, vi } from "vitest";
import { createLanguageSession } from "@math3d/core";
import { saveProject, readProject, reopenProject } from "./commandProject";
import { stageProgram, completeProgram, commitProjectProgram } from "./commandProgram";
import { sceneRevision } from "../geometry/scripting/languageScene";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import { executeSceneScript } from "../geometry/scripting/sceneScriptExecutor";
import { restoreTransaction } from "../geometry/scripting/languageTransaction";
import { makePanel, attach, moveControl, restoredTools } from "./parameterTools";

it("L56 carries a scripted box through a derivative, linked width, undo, redo and cold reopen", () => {
  const scriptDraft = "add box as box1 width=2 height=3 depth=4";
  const scene = executeSceneScript({ script: scriptDraft, objects: [] });
  if (!scene.ok) throw Error(scene.error.message);
  const owner: SceneOwner = {
    objects: scene.objects,
    selectedObjectId: "box1",
    scriptDraft,
    datasets: [],
    locked: new Set(),
    apply: (r) => {
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  const session = createLanguageSession();
  const source = 'd=D[x^3-3*x+1,x]; w=d/.x->2; M3DSceneSet["box1","Width"->w]';
  const { record } = stageProgram(session, source, owner).commit(session, owner);
  expect(owner.objects[0].params.width).toBe(9);
  const panel = makePanel("Manipulate[3*a^2-3,{{a,2},1,5,1}]", { a: 2 });
  const active = attach(panel, "box1", "effective width");
  const next = { ...active, pinned: true, values: { a: 3 } };
  const { state, edit } = moveControl(active, next, [], owner);
  Object.assign(owner, state);
  expect(owner.objects[0].params.width).toBe(9);
  expect(Number(owner.objects[0].params.width) * owner.objects[0].transform.scale.x).toBeCloseTo(24);
  const before = restoreTransaction(owner, edit, "before");
  const tools = restoredTools([next], edit, "before", owner.objects, before.objects);
  expect(before.objects[0].params.width).toBe(9);
  expect(before.objects[0].transform.scale.x).toBe(1);
  expect(tools[0].values.a).toBe(2);
  const after = restoreTransaction({ ...owner, ...before }, edit, "after");
  const panels = restoredTools(tools, edit, "after", before.objects, after.objects);
  Object.assign(owner, after);
  owner.tools = { shelf: { panels, recordings: [] }, save: vi.fn(), restore: vi.fn() };
  const fresh: SceneOwner = {
    objects: [],
    datasets: [],
    selectedObjectId: null,
    locked: new Set(),
    apply: vi.fn(),
  };
  const { project, preview } = reopenProject(saveProject(source, [record], owner), fresh);
  expect(fresh.apply).not.toHaveBeenCalled();
  expect(project.boxes).toMatchObject([{ id: "box1", params: { width: 9 } }]);
  expect(Number(project.boxes[0].params.width) * project.boxes[0].transform.scale.x).toBeCloseTo(24);
  expect(project.shelf.panels).toEqual([next]);
  expect(project.records).toEqual([record]);
  expect([project.source, project.scriptDraft]).toEqual([source, scriptDraft]);
  preview.apply(fresh);
  expect(fresh.apply).toHaveBeenCalledOnce();
});
it("L45/L48 checks capability and revision then reopens a mixed study without replaying jobs", () => {
  const owner: SceneOwner = {
    objects: [],
    datasets: [],
    selectedObjectId: null,
    locked: new Set(),
    apply: (r) => {
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  const s = createLanguageSession(),
    p = stageProgram(s, completeProgram, owner, "cli");
  const expectedRevision = sceneRevision(owner);
  expect(() => commitProjectProgram(p, s, owner, { allowCommit: false, expectedRevision })).toThrow(
    /LANG009/,
  );
  expect(() => commitProjectProgram(p, s, owner, { allowCommit: true, expectedRevision: "stale" })).toThrow(
    /LANG008/,
  );
  expect(owner.objects).toHaveLength(0);
  const { record, session } = commitProjectProgram(p, s, owner, { allowCommit: true, expectedRevision });
  const q = stageProgram(session, "M3DDensityMatrix[{1,0}]", owner).commit(session, owner);
  const raw = saveProject(completeProgram, [q.record, record], owner);
  const fresh: SceneOwner = { ...owner, objects: [], selectedObjectId: null, apply: vi.fn() };
  const { project, preview } = reopenProject(raw, fresh);
  expect(project.records).toEqual([q.record, record]);
  expect(project.boxes[0].params.width).toBe(9);
  expect(fresh.apply).not.toHaveBeenCalled();
  preview.apply(fresh);
  expect(fresh.apply).toHaveBeenCalledOnce();
});
it("reopens the saved width, selection and immutable receipt without evaluating a changed draft", () => {
  const owner: SceneOwner = {
    objects: [],
    datasets: [],
    locked: new Set(),
    selectedObjectId: null,
    apply: (r) => {
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  const session = createLanguageSession(),
    { record } = stageProgram(session, completeProgram, owner).commit(session, owner);
  const raw = saveProject("Unfinished[", [record], owner);
  const fresh: SceneOwner = { ...owner, objects: [], selectedObjectId: null, apply: vi.fn() };
  const { project, preview } = reopenProject(raw, fresh);
  expect(project.source).toBe("Unfinished[");
  expect(project.records[0]).toEqual(record);
  expect(project.boxes[0].params.width).toBe(9);
  expect(preview.afterHash).toBe(record.scene?.afterHash);
  expect(fresh.apply).not.toHaveBeenCalled();
  preview.apply(fresh);
  expect(fresh.apply).toHaveBeenCalledWith(expect.objectContaining({ selectedObjectId: "box1" }));
  expect(() => readProject(raw.replace("Unfinished", "changed"))).toThrow();
  expect(() => reopenProject(raw, { ...fresh, locked: new Set(["box1"]) })).toThrow();
});
it("preserves both inert sources and updates a matching box once across repeated restores", () => {
  const owner: SceneOwner = {
    objects: [],
    datasets: [],
    selectedObjectId: null,
    locked: new Set(),
    scriptDraft: "clear\nadd sphere as unrelated",
    apply: (r) => {
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  const session = createLanguageSession();
  const { record } = stageProgram(session, completeProgram, owner).commit(session, owner);
  const raw = saveProject("M3DSceneClear[]", [record], owner);
  for (let i = 0; i < 2; i++) {
    const { preview, project } = reopenProject(raw, owner);
    expect(project.scriptDraft).toBe(owner.scriptDraft);
    expect(project.source).toBe("M3DSceneClear[]");
    preview.apply(owner);
    expect(owner.objects.map((o) => o.id)).toEqual(["box1"]);
    expect(owner.objects[0].params.width).toBe(9);
  }
});
