import { expect, test } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, Graph2DPointTableStore } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import type { RouteInfo } from "./flowAnalysis";
import { bindProfile, profileAction, profileCursor, tubeWallProfile } from "./studyProfile";

const route: RouteInfo = {
  length: 6, stride: 2, area: 2, ideal: 12, fingerprint: "source",
  samples: [0, 2, 4].map((start, i) => ({
    start, end: start + 2, s: start + 1, lines: [], bend: i === 1, kappa: i === 1 ? .25 : 0,
  })),
  station: [0,0, 1,1, 2,2, null,null, 2,2, 1,1, 0,0, null,null],
};
const parents = [0,0,1,2,5,6,8,11,12,14];
const mean = [.5,.75,.1,null,.2,99,.3,.8,.9,110];

test("the peak profile distinguishes the reversed inner wall, gaps, child faces and caps", () => {
  const outer = tubeWallProfile(route, parents, mean, "Outer", "current", 0);
  expect(outer.x).toEqual([1,3,5]);
  expect(outer.locations).toEqual([1,null,4]);
  expect(outer.series[0].values).toEqual([.75,null,.2]);
  expect(outer.series[1].values).toEqual([0,.25,0]);
  expect(tubeWallProfile(route, parents, mean, "Inner", "current", 1).locations).toEqual([8,7,6]);
  expect(() => tubeWallProfile(route, [20], [0], "Inner", "v", null)).toThrow(/outside/);
});

test("a native profile command preserves unrelated plots, supports undo and checks actual row identity", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("profile"));
  const before = adapter.commitMathInput("f(x) = x^2");
  const store = new Graph2DPointTableStore();
  const profile = tubeWallProfile(route, parents, mean, "Outer", "current", 0);
  const action = profileAction(profile, store);
  const after = adapter.commitScene(applyGraph2DAuthoring(before, action), action.type);
  const link = bindProfile(after, profile);
  expect(after.source.objects).toHaveLength(before.source.objects.length + 2);
  expect(after.source.objects[0]).toEqual(before.source.objects[0]);
  expect(after.display.viewport).toEqual(before.display.viewport);
  expect(adapter.undo()?.source).toEqual(before.source);
  expect(adapter.redo()?.source).toEqual(after.source);
  const cursor = profileCursor(after, link, "current", store)!;
  expect(cursor.location).toBe(1);
  expect(cursor.selection!(1)).toBeNull();
  const input = cursor.selection!(2)!;
  const selected = adapter.commitSelection(input);
  expect(profileCursor(selected, link, "current", store)?.location).toBe(4);
  expect(profileCursor(selected, link, "new", store)?.error).toMatch(/changed/);
  expect(profileCursor(selected, link, "current", new Graph2DPointTableStore())?.error).toMatch(/unavailable/);
  const bad = { ...selected, selection: { ...input, probe: { ...input.probe!, x: 4.99 } } };
  expect(profileCursor(bad, link, "current", store)?.location).toBeNull();
  const wall = after.source.objects.at(-2)!;
  expect(wall.kind === "point-series" && store.resolve(wall.table)?.[1].y).toBe(null);
});
