import { it, expect, vi } from "vitest";
import { createGeometryObject } from "../proceduralObjects";
import { boxProgram } from "./boxProgram";
import { createLanguageSession } from "@math3d/core";
import { previewLanguageScene, type SceneOwner } from "./languageScene";
it("round trips a GUI box with stable UUID without editing the original", () => {
  const box = createGeometryObject("box", "2aa2a19d-3696-40ce-bbbd-885aff3801cc");
  box.visible = false;
  box.params.depth = 2.75;
  box.transform.position.x = -3;
  box.material.color = 0x001af0;
  const original = structuredClone(box),
    owner: SceneOwner = {
      objects: [],
      datasets: [],
      selectedObjectId: null,
      locked: new Set(),
      apply: vi.fn(),
    };
  const { add, edit } = boxProgram(box, true);
  function plan(source: string, origin: "typed" | "inspector") {
    const { effects } = createLanguageSession().run(source, { expectedRevision: "a", currentRevision: "a" });
    return previewLanguageScene(source, effects, owner, origin);
  }
  const p = plan(add, "inspector");
  expect(p.mutationHash).toBe(plan("  " + add, "typed").mutationHash);
  expect(box).toEqual(original);
  expect(owner.apply).not.toHaveBeenCalled();
  p.apply(owner);
  expect(owner.apply).toHaveBeenCalledWith(
    expect.objectContaining({ objects: [original], selectedObjectId: box.id }),
  );
  owner.objects = [box];
  expect(plan(edit.replace('"Width"->1.6', '"Width"->9'), "inspector").diff.join()).toContain(
    "width 1.6 → 9",
  );
  expect(() => plan(add.replaceAll(box.id, "constructor"), "typed")).toThrow();
});
