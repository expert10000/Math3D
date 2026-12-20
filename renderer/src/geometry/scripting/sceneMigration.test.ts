import { expect, it, vi } from "vitest";
import { migrateScene } from "./sceneMigration";
import { createGeometryObject } from "../proceduralObjects";
import { executeSceneScript } from "./sceneScriptExecutor";
import { sceneHash } from "./languageTransaction";
import { sceneRevision, type SceneOwner } from "./languageScene";
function owner(): SceneOwner {
  return {
    objects: [createGeometryObject("sphere", "old")],
    locked: new Set(),
    datasets: [{ id: "imported" }],
    selectedObjectId: "old",
    apply: vi.fn(),
  };
}
it("L13 maps the full scene grammar and checks final scene and selection against the original executor", () => {
  const scene = owner(),
    before = sceneRevision(scene);
  const source =
    "# two objects\r\nclear\r\nadd box as a size=2 visible=false\r\nobject box as b x=-1\r\nupdate a width=4 color=0xff0000\r\nshow a\r\nhide b\r\nselect a\r\nremove b";
  const bytes = new TextEncoder().encode("\ufeff" + source);
  const plan = migrateScene(bytes, scene);
  expect(plan.errors).toEqual([]);
  expect(plan.strict).toBe(true);
  expect(plan.original.originalBytes()).toEqual(bytes);
  expect(plan.rows[0].affected).toEqual(["old"]);
  expect(plan.rows.at(-1)?.affected).toEqual(["b"]);
  for (const r of plan.rows) {
    expect(source.slice(r.range.start, r.range.end)).toBe(r.effect!.raw);
    expect(plan.draft.slice(r.target!.start, r.target!.end)).toBe(r.code);
  }
  expect(plan.draft).toContain('M3DSceneShow["a"]');
  const legacy = executeSceneScript({ script: source, ...scene });
  if (!legacy.ok) throw Error(legacy.error.message);
  expect(plan.afterHash).toBe(sceneHash(legacy));
  expect(sceneRevision(scene)).toBe(before);
  expect(scene.apply).not.toHaveBeenCalled();
});
it("reports each unsupported property, invalid reference, dependency and dataset collision", () => {
  const scene = owner();
  scene.dependencies = [{ objectId: "old", target: "edge:2", relation: "depends-on" }];
  const plan = migrateScene(
    "clear\nadd sphere as s\nadd box as b rx=1 sy=2 name=MyBox\nhide imported\nset b width=-1\nunknown\nselect absent",
    scene,
  );
  expect(plan.strict).toBe(false);
  expect(plan.rows[0].issues.join()).toContain("edge:2");
  expect(plan.rows[1].status).toBe("unsupported");
  expect(plan.rows[2].status).toBe("lossy");
  expect(plan.rows[2].issues).toHaveLength(3);
  expect(plan.rows[3].issues.join()).toContain("Imported dataset");
  expect(plan.rows.slice(-2).every((r) => r.status === "unsupported")).toBe(true);
  expect(scene.apply).not.toHaveBeenCalled();
});
it("keeps implicit IDs and legacy clamping and refuses unsupported profiles", () => {
  const scene = owner();
  const plan = migrateScene("add box width=200\nset obj_2 opacity=-1", scene);
  expect(plan.draft).toContain('"Width"->10');
  expect(plan.strict).toBe(true);
  expect(() => migrateScene("clear", scene, { grammar: "scene-script", version: 2, profiles: [] })).toThrow();
});
