import { it, expect } from "vitest";
import { meshSplit, meshExtract, meshMirror, exampleBox } from "@math3d/core";
import {
  runMeshStudy,
  selectedPart,
  saveMeshStudy,
  replayMeshStudy,
  meshStudyObj,
  meshStudyCsv,
  seriesFor,
} from "../graph2d/meshStudy";
const square = { positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] };
it("B20 shares crossings, preserves winding and reconstructs source area", () => {
  const r = meshSplit(square, [0, 2, 0.4]);
  expect(r.error).toBeLessThan(1e-10);
  expect(r.parts[0].area + r.parts[1].area).toBeCloseTo(1, 12);
  for (const p of r.parts) {
    const v = p.positions;
    expect(
      new Set(Array.from({ length: v.length / 3 }, (_, i) => v.slice(i * 3, i * 3 + 3).join(","))).size,
    ).toBe(v.length / 3);
    for (let i = 0; i < p.indices.length; i += 3) {
      const [a, b, c] = p.indices.slice(i, i + 3).map((x) => 3 * x);
      expect((v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a])).toBeGreaterThan(
        0,
      );
    }
  }
  expect(() => meshSplit(square, [0, 2, 2])).toThrow(/positive area/);
});
it("B21 extracts each one-based equal-area band", () => {
  for (let k = 1; k <= 4; k++) expect(meshExtract(square, [0, 2, 4, k]).parts[0].area).toBeCloseTo(0.25, 10);
  expect(() => meshExtract(square, [0, 2, 4, 0])).toThrow(/band number/);
});
it("B22 normalizes a plane and reverses winding twice", () => {
  const box = exampleBox(),
    a = meshMirror(box, [2, 0, 0, 3]);
  expect(a.parts[0].positions[0]).toBe(6);
  expect(a.parts[0].indices.slice(0, 3)).toEqual([0, 1, 2]);
  expect(meshMirror(a.parts[0], [1, 0, 0, 3]).parts[0]).toMatchObject(box);
  expect(() => meshMirror(box, [0, 0, 0, 0])).toThrow(/nonzero/);
});
for (const recipe of [
  { mode: "Split" as const, source: 0, target: 1, level: 0.5 },
  { mode: "Extract" as const, source: 0, target: 1, count: 4, band: 2 },
  { mode: "Mirror" as const, plane: [1, 0, 0, 3] },
]) {
  it(recipe.mode + " replays the selected output and preserves face attribution", () => {
    const s = runMeshStudy(exampleBox(), recipe);
    s.selection.series = seriesFor(s.result).length - 1;
    const part = selectedPart(s)!;
    expect(meshStudyCsv(s)).toContain("source_face");
    expect(meshStudyObj(s)).toContain("# source_face " + part.sourceFaces[0]);
    expect(replayMeshStudy(saveMeshStudy(s))).toEqual(s);
    part.sourceFaces[0] = 999;
    expect(() => replayMeshStudy(saveMeshStudy(s))).toThrow();
  });
}
