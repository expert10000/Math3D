import { it, expect } from "vitest";
import { viewerEdit, restoreViewer } from "./viewportEdit";
it("replays datasets as a group without overwriting a moved or newly locked result", () => {
  const a = { id: "a" },
    b = { id: "b" };
  const step = viewerEdit(
    { objects: [], datasets: [a], selectedObjectId: "a", camera: null },
    { objects: [], datasets: [a, b], selectedObjectId: "b" },
    "Create",
    "two",
  );
  const undo = restoreViewer(step, "before", [], [a, b], new Set(), []);
  expect(undo.datasets).toEqual([a]);
  expect(restoreViewer(step, "after", [], undo.datasets, new Set(), []).selectedObjectId).toBe("b");
  expect(() => restoreViewer(step, "before", [], [a, { ...b }], new Set(), [])).toThrow();
  expect(() => restoreViewer(step, "before", [], [a, b], new Set(["b"]), [])).toThrow();
  expect(() => restoreViewer(step, "before", [], [a, b], new Set(), [{ objectId: "b" }])).toThrow();
});
it("removes internal split and mirror links together while protecting surviving consumers", () => {
  const datasets = [{ id: "half" }, { id: "copy" }];
  const objects: import("./scripting/languageTransaction").SceneState["objects"] = [];
  const step = viewerEdit(
    { objects, datasets: [], selectedObjectId: null, camera: null },
    { objects, datasets, selectedObjectId: "copy" },
    "Split and mirror",
    "yz",
  );
  const ref = { objectId: "half", target: "object:copy", relation: "mesh-round-trip" };
  const restore = (d: typeof ref) => restoreViewer(step, "before", objects, datasets, new Set(), [d]);
  expect(restore(ref).datasets).toEqual([]);
  expect(() => restore({ ...ref, target: "object:unrelated" })).toThrow();
  expect(() => restore({ ...ref, relation: "parameter binding" })).toThrow();
});
