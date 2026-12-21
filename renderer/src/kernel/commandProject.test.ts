import { it, expect, vi } from "vitest";
import { createLanguageSession } from "@math3d/core";
import { saveProject, readProject, reopenProject } from "./commandProject";
import { stageProgram, completeProgram } from "./commandProgram";
import type { SceneOwner } from "../geometry/scripting/languageScene";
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
