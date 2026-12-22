import { it, expect } from "vitest";
import {
  createEmptyGraph2DDocument,
  applyGraph2DAuthoring,
  structuralHash,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { sectionDraft, predictLink, type CutSource } from "./linkedSections";
import type { History } from "./sectionHistory";
import { ringPackageBytes, inspectRingPackage } from "./ringPackage";
function fixture() {
  const a = new Graph2DCommandAdapter(createEmptyGraph2DDocument("combined"));
  function add(h: number) {
    const source: CutSource = {
      kind: "ring",
      cut: { R: 3, r: 1, h, angle: 32, branch: 1 },
    };
    const action = sectionDraft(source),
      doc = a.document(),
      link = predictLink(doc, source, action);
    a.commitScene(applyGraph2DAuthoring(doc, action), action.type);
    return { ...link, family: "ring" };
  }
  const first = add(0),
    second = add(0.6);
  const history: History = {
    v: 1,
    steps: [first.source, second.source],
    index: 1,
    links: [first],
    link: second,
  };
  return { doc: a.document(), history };
}
it("GC91–96 packages both cuts and reads the curvature and measured area offline", () => {
  const { doc, history } = fixture();
  const before = structuralHash(doc);
  const raw = ringPackageBytes(doc, history, "ring-both");
  const data = inspectRingPackage(raw);
  expect(
    data.project.notes?.find((n) => n.title === "Mesh section measurements")
      ?.body,
  ).toContain("M3DMeshSection[3,1,0.6]");
  const corrupted = JSON.parse(raw);
  corrupted.resources = [];
  expect(() => inspectRingPackage(JSON.stringify(corrupted))).toThrow();
  expect(data.meshBytes).toBeGreaterThan(0);
  expect(data.history).toEqual(history);
  expect(structuralHash(doc)).toEqual(before);
  expect(data.project.workspace.entries.map((e) => e.module).sort()).toEqual([
    "curve",
    "curve",
    "curve",
    "graph2d",
    "mesh",
    "surface",
  ]);
  expect(data.project.workspace.results[0].provenance.operation.type).toBe(
    "mesh.saved.curvature",
  );
  expect(data.rows.map((row) => row.matched)).toEqual([true, true]);
  expect(data.rows[1].referenceArea).toBeCloseTo(9.6 * Math.PI);
  expect(data.rows[1].areaError!).toBeLessThan(1);
});
it("GC96 refuses an incompatible family, stale formula, duplicate link or a removed contour", () => {
  const { doc, history } = fixture(),
    first = history.links![0];
  for (const extra of [
    { ...first, family: "other" },
    { ...first, hash: "edited" },
    history.link!,
    { ...first, id: "missing" },
  ]) {
    expect(() =>
      ringPackageBytes(doc, { ...history, links: [extra] }, "bad"),
    ).toThrow();
  }
  expect(() =>
    ringPackageBytes(doc, { ...history, index: 0 }, "stale"),
  ).toThrow();
});
