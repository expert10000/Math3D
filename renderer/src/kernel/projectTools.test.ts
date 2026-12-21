import { expect, it, vi } from "vitest";
import { createLanguageSession, structuralHash } from "@math3d/core";
import { saveProject, readProject, reopenProject } from "./commandProject";
import { createGeometryObject } from "../geometry/proceduralObjects";
import { attach, makePanel, moveControl } from "./parameterTools";
import { stageProgram } from "./commandProgram";
import {
  actionSource,
  capture,
  fromObject,
  fromEdit,
  previewActions,
  unsupported,
  type ActionTool,
} from "./actionTools";
import { sceneHash } from "../geometry/scripting/languageTransaction";
import type { SceneOwner } from "../geometry/scripting/languageScene";
const initial = (): SceneOwner => ({
  objects: [],
  datasets: [],
  selectedObjectId: null,
  locked: new Set(),
  apply: vi.fn(),
});
it("cold opens only chosen tools and preserves the scientific document on unsupported versions", () => {
  const s = initial();
  s.objects = [createGeometryObject("box", "linked")];
  const base = makePanel("Manipulate[3*a^2-3,{{a,2},1,4,1}]", { a: 2 });
  const t = { ...attach(base, "linked", "effective width"), pinned: true, values: { a: 3 } };
  const next = moveControl(base, t, [], s);
  Object.assign(s, next.state);
  const button = makePanel('x=2;Button["Go",x=x+1]', { x: 2 });
  s.tools = { shelf: { panels: [t, button], recordings: [] }, save: vi.fn(), restore: vi.fn() };
  const raw = saveProject("Unfinished[", [], s),
    fresh = initial();
  const { project } = reopenProject(raw, fresh);
  expect(project.shelf.panels).toEqual([t, button]);
  expect(project.boxes[0].id).toBe("linked");
  expect(fresh.apply).not.toHaveBeenCalled();
  expect(() => stageProgram(createLanguageSession(), 'M3DSceneSet["linked","Width"->3]', s)).toThrow(
    /detach/,
  );
  for (const patch of [
    { version: 2 },
    { workspace: "removed" },
    { values: { a: 4 } },
    { source: 'Button["bad",Run[1]]' },
  ]) {
    const { hash, ...data } = JSON.parse(raw);
    Object.assign(data.tools[0], patch);
    const recovered = readProject(JSON.stringify({ ...data, hash: structuralHash(data) }));
    expect(recovered.issues.length).toBe(1);
    expect(recovered.shelf.panels).toEqual([button]);
    expect(recovered.boxes).toEqual(project.boxes);
  }
});
it("captures semantic IDs and measurements in order and replays against a clone without writing", () => {
  const s = initial();
  const owner: SceneOwner = {
    ...s,
    apply: (r) => {
      edits.push(...fromEdit(r.transaction));
      Object.assign(owner, { objects: r.objects, selectedObjectId: r.selectedObjectId });
    },
  };
  const edits: ReturnType<typeof fromEdit> = [];
  const session = createLanguageSession();
  stageProgram(
    session,
    'M3DSceneAdd["linked",M3DBox[{1,2,3}]];M3DSceneSet["linked","Width"->4];M3DSelect["linked"]',
    owner,
  ).commit(session, owner);
  edits.push(capture("measure", "linked"));
  const tool: ActionTool = {
    id: "saved",
    title: "Rebuild",
    kind: "actions",
    workspace: "geometry",
    version: 1,
    pinned: true,
    actions: edits,
  };
  owner.tools = { shelf: { panels: [], recordings: [tool] }, save: vi.fn(), restore: vi.fn() };
  const stored = readProject(saveProject("", [], owner)).shelf.recordings[0];
  const replay = previewActions(stored.actions, s, []);
  expect(replay.readings).toEqual(["linked · effective width 4"]);
  expect(sceneHash(replay.state)).toBe(sceneHash(owner));
  expect(actionSource(edits).map((a) => a.line)).toEqual([1, 2, 3, 4]);
  expect(s.objects).toEqual([]);
  expect(s.apply).not.toHaveBeenCalled();
  expect(() => previewActions(edits, owner, [])).toThrow();
  expect(() => previewActions([...edits, unsupported("camera")], s, [])).toThrow(/Unsupported/);
  expect(() => previewActions([{ ...edits[0], source: "clear" }], s, [])).toThrow();
  expect(() => previewActions([{ ...edits[0], objectId: "renamed" }], s, [])).toThrow();
  const obj = createGeometryObject("box", "gui");
  obj.name = "A label";
  expect(previewActions([fromObject(obj), capture("select", "gui")], s, []).state.objects[0]).toEqual(obj);
});
