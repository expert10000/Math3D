import { it, expect } from "vitest";
import { createGeometryObject } from "../geometry/proceduralObjects";
import {
  makePanel,
  attach,
  moveControl,
  restoredTools,
  boundValue,
  bindingGraph,
  guardBindings,
  checkWriters,
} from "./parameterTools";
import { restoreTransaction } from "../geometry/scripting/languageTransaction";
import { exportHistory } from "../geometry/scripting/constructionReplay";
const source = "Manipulate[3*a^2-3,{{a,2},1,5,1}]";
const scene = () => ({
  objects: [createGeometryObject("box", "linked")],
  selectedObjectId: "linked",
  datasets: [],
  locked: new Set<string>(),
});
it("restores both a and effective width with one edit across a rename", () => {
  const s = scene(),
    t = makePanel(source, { a: 2 });
  const active = attach(t, "linked", "effective width");
  const a = moveControl(t, active, [], s);
  Object.assign(s, a.state);
  expect(boundValue(active, s.objects).previous).toBeCloseTo(9);
  s.objects[0].name = "New label";
  const next = { ...active, values: { a: 3 } };
  const b = moveControl(active, next, [], s);
  Object.assign(s, b.state);
  expect(boundValue(next, s.objects).previous).toBeCloseTo(24);
  expect(exportHistory(s, [b.edit]).frames).toHaveLength(1);
  const back = restoreTransaction(s, b.edit, "before");
  const prior = restoredTools([next], b.edit, "before", s.objects, back.objects);
  expect(prior[0].values.a).toBe(2);
  expect(boundValue(prior[0], back.objects).previous).toBeCloseTo(9);
  const redo = restoreTransaction({ ...s, ...back }, b.edit, "after");
  expect(restoredTools(prior, b.edit, "after", back.objects, redo.objects)[0]).toEqual(next);
});
it("rejects competing dimensional writers, cycles, bad units and overrides atomically", () => {
  const t = attach(makePanel(source, { a: 2 }), "linked", "effective width");
  const other = attach(makePanel(source, { a: 2 }), "linked", "width");
  const s = scene(),
    initial = structuredClone(s);
  expect(() => bindingGraph([t, other])).toThrow(/writers/);
  expect(() =>
    checkWriters([
      { from: "x", to: "y" },
      { from: "y", to: "x" },
    ]),
  ).toThrow(/cycle/);
  expect(() => bindingGraph([{ ...t, binding: { ...t.binding!, unit: "angle" as "scene" } }])).toThrow();
  expect(() => moveControl(t, { ...t, values: { a: 1 } }, [], s)).toThrow();
  expect(() =>
    moveControl(t, { ...t, values: { a: 3 } }, [], { ...s, locked: new Set(["linked"]) }),
  ).toThrow();
  const unrelated = structuredClone(s);
  unrelated.objects[0].params.height = 4;
  expect(() => guardBindings([t], s.objects, unrelated.objects)).not.toThrow();
  unrelated.objects[0].params.width = 4;
  expect(() => guardBindings([t], s.objects, unrelated.objects)).toThrow(/detach/);
  expect(s).toEqual(initial);
});
