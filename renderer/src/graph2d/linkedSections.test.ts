import { it, expect } from "vitest";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import {
  createEmptyGraph2DDocument,
  applyGraph2DAuthoring,
  regenerateGraph2DPromotion,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import {
  linkStatus,
  sectionDraft,
  sectionComponents,
  readCircle,
  liftSection,
  regenerateCut,
  predictLink,
  type CutSource,
} from "./linkedSections";
const source: CutSource = {
  kind: "ring",
  cut: { R: 3, r: 1, h: 0.6, angle: 20, branch: 1 },
};
function graph() {
  const a = new Graph2DCommandAdapter(createEmptyGraph2DDocument("cuts"));
  const doc = () => a.document();
  function commit(action: Graph2DAuthoringAction) {
    return a.commitScene(applyGraph2DAuthoring(doc(), action), action.type);
  }
  function add(s: CutSource) {
    const action = sectionDraft(s),
      link = predictLink(doc(), s, action);
    commit(action);
    return link;
  }
  return { doc, commit, add };
}
it("GC79–84 saves a replayable 3D ring link and refuses independent edits", () => {
  const { doc, add, commit } = graph(),
    link = JSON.parse(JSON.stringify(add(source)));
  expect(linkStatus(doc(), link, source)).toBe("current");
  const curve = liftSection(doc(), link, source);
  expect(curve.document.source.dimension).toBe(3);
  expect(curve.trace.expressionMap.z).toBe("0.6");
  expect(
    regenerateGraph2DPromotion(curve, doc(), "fork").trace.expressionMap.z,
  ).toBe("0.6");
  const next = { ...source, cut: { ...source.cut, R: 4 } };
  expect(linkStatus(doc(), link, next)).toBe("stale");
  expect(() => liftSection(doc(), link, next)).toThrow();
  commit(regenerateCut(doc(), link, next));
  expect(linkStatus(doc(), link, next)).toBe("edited");
  expect(() => regenerateCut(doc(), link, next)).toThrow();
  expect(readCircle(doc(), link).R).toBeCloseTo(4);
  expect(() =>
    sectionDraft({ ...source, cut: { ...source.cut, h: 1.01 } }),
  ).toThrow();
});
it("GC80–82 lifts a selected implicit walk onto both height fields", () => {
  const { doc, add } = graph(),
    s: CutSource = { kind: "fields", f: "x^2+y^2", g: "1+x", bound: 3 };
  const link = add(s),
    keys = sectionComponents(doc(), link);
  expect(keys.length).toBeGreaterThan(0);
  expect(() => liftSection(doc(), link, s)).toThrow();
  const curve = liftSection(doc(), link, s, keys[0]);
  const points = curve.document.source.definition.points!;
  expect(points.length).toBeGreaterThan(2);
  for (const [x, y, z] of points) {
    expect(z).toBeCloseTo(x * x + y * y, 6);
    expect(z).toBeCloseTo(1 + x, 6);
  }
});
