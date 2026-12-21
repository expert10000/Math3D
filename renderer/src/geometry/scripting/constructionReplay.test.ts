import { expect, it } from "vitest";
import { createLanguageSession, structuralHash } from "@math3d/core";
import { exportHistory, exportSnapshot, replayConstruction } from "./constructionReplay";
import { executeSceneScript } from "./sceneScriptExecutor";
import { restoreTransaction, sceneHash, transaction, type CommandTransaction } from "./languageTransaction";
import type { SceneOwner } from "./languageScene";
import { stageProgram } from "../../kernel/commandProgram";

function example() {
  const steps: CommandTransaction[] = [];
  const owner: SceneOwner = {
    objects: [],
    datasets: [],
    locked: new Set(),
    selectedObjectId: null,
    apply: (r) => {
      steps.push(r.transaction);
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  function script(source: string) {
    const r = executeSceneScript({ ...owner, script: source });
    if (!r.ok) throw Error(r.error.message);
    owner.apply({
      ...r,
      transaction: transaction(owner, r, [], "scene-script", { source, commands: r.commands }),
    });
  }
  script('add box as a x=2 width=4 "name=Box A"\nhide a\nshow a');
  const session = createLanguageSession();
  stageProgram(session, 'w=3^2; M3DSceneSet["a","Width"->w]', owner).commit(session, owner);
  script("set a width=6");
  return { owner, steps, script };
}
it("replays frozen edits, separates end state and recorded order and undoes 6 → 9 → 4", () => {
  const { owner, steps } = example();
  const snapshot = exportSnapshot(owner),
    history = exportHistory(owner, steps);
  expect(snapshot.raw).not.toContain("hide a");
  expect(history.frames[0].script).toContain("hide a\nshow a");
  expect(history.frames[1].source).toContain("w=3^2");
  expect(history.frames[1].script).toContain("width=9");
  expect(history.sceneHash).toBe(snapshot.sceneHash);
  expect(exportSnapshot(snapshot.state).raw).toBe(snapshot.raw);
  expect(history.state.objects).toEqual(owner.objects);
  expect(history.state.selectedObjectId).toBe("a");
  for (const [step, width] of [
    [steps[2], 9],
    [steps[1], 4],
  ] as const) {
    Object.assign(owner, restoreTransaction(owner, step, "before"));
    expect(owner.objects[0].params.width).toBe(width);
    expect(owner.objects[0].id).toBe("a");
  }
  Object.assign(owner, restoreTransaction(owner, steps[1], "after"));
  expect(sceneHash(owner)).toBe(steps[1].afterHash);
});
it("fails closed on missing edits, changed replay data or an unrepresentable snapshot", () => {
  const { owner, steps } = example();
  expect(() => exportHistory(owner, [steps[0], steps[2]])).toThrow(/Unrecorded/);
  const { hash, ...payload } = JSON.parse(exportHistory(owner, steps).raw);
  payload.frames[2].script = "clear";
  expect(() => replayConstruction(JSON.stringify({ ...payload, hash }))).toThrow(/digest/);
  expect(() => replayConstruction(JSON.stringify({ ...payload, hash: structuralHash(payload) }))).toThrow(
    /differs/,
  );
  owner.dependencies = [{ objectId: "a", target: "edge", relation: "depends-on" }];
  expect(exportSnapshot(owner).losses[0]).toContain("edge");
  owner.objects[0].params.notRepresentable = true;
  expect(() => exportSnapshot(owner)).toThrow();
});
it("pins implicit IDs in order, even after deleting an earlier object", () => {
  const { owner, steps, script } = example();
  script("add box\ndelete obj_2\nadd sphere");
  const replay = exportHistory(owner, steps);
  expect(replay.frames[3].script).toContain("as obj_3");
  expect(replay.state.objects.map((o) => o.id)).toEqual(["a", "obj_3"]);
});

it("enforces the same UTF-8 byte limit on export as the file picker", () => {
  const { owner, steps } = example();
  steps[1].recording!.source = "角".repeat(670000);
  expect(() => exportHistory(owner, steps)).toThrow(/exceeds 2 MB/);
});
