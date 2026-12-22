import { it, expect } from "vitest";
import {
  sectionSurface,
  measurePlane,
  createEmptyGraph2DDocument,
  applyGraph2DAuthoring,
  Graph2DPointTableStore,
  parseMath3DProject,
  serializeMath3DProject,
  replayMixedWorkspaceDocument,
} from "@math3d/core";
import { planeGraphAction, planeRows, planeCurve } from "./planePaths";
import { planeProject } from "./planeProject";
const recipe = {
  source: "Torus[3,1]",
  side: 32,
  normal: [1, 0, 0] as [number, number, number],
  distance: 0,
};
it("GC97–100 keeps disconnected loops separate in Graph and in 3D", () => {
  const cut = measurePlane(sectionSurface(recipe.source), recipe.normal, 0);
  const rows = planeRows(cut, 1);
  expect(rows[0].x).toEqual(rows.at(-1)!.x);
  const store = new Graph2DPointTableStore();
  const a = planeGraphAction(cut, 1, store);
  const doc = applyGraph2DAuthoring(createEmptyGraph2DDocument("plane"), a);
  expect(doc.source.objects.at(-1)?.kind).toEqual("point-series");
  const p = planeCurve(cut, 1, recipe.source);
  expect(p.source.definition.points!.every(([x]) => Math.abs(x) < 1e-10)).toBe(
    true,
  );
  expect(() => planeRows(cut, 2)).toThrow();
});
it("GC102 reopens the Surface, both 3D Curves and selected path", () => {
  const p = planeProject(recipe, 1, "plane-test");
  const q = parseMath3DProject(serializeMath3DProject(p));
  expect(q.workspace.relations).toHaveLength(2);
  expect(q.workspace.activeDocumentIds[0]).toEqual(
    q.workspace.entries[2].expected.id,
  );
  expect(replayMixedWorkspaceDocument(q.workspace).size).toBe(3);
  expect(() => planeProject({ ...recipe, distance: 5 }, 0, "empty")).toThrow();
});
it("GC102 exports open paths without closing them across the boundary", () => {
  const p = planeProject({ ...recipe, source: "Cylinder[2]" }, 0, "open");
  expect(p.workspace.entries[1].checkpoint).toMatchObject({
    source: { domain: { closed: false } },
  });
});
import { archivePlanes, restorePlanes } from "./planeArchive";
it("GUX47 restores pinned planes and rejects changed derivation recipes", () => {
  const current = { recipe, active: 1 };
  const visits = [{ recipe: { ...recipe, distance: 0.5 }, active: 0 }];
  const saved = archivePlanes(current, visits, "history");
  const raw = serializeMath3DProject(saved);
  expect(restorePlanes(raw)).toEqual({ current, visits });
  const bad = JSON.parse(raw);
  bad.notes[0].body = JSON.stringify({
    current: { ...current, recipe: { ...recipe, distance: 0.75 } },
    visits,
  });
  expect(() => restorePlanes(JSON.stringify(bad))).toThrow();
  expect(() =>
    archivePlanes(current, Array(9).fill(current), "too-many"),
  ).toThrow();
});
it("GUX48 reproduces sphere, chart and torus meshes at different resolutions", () => {
  for (const [source, side] of [
    ["Sphere[3]", 16],
    ["Torus[3,1]", 64],
    ["ParametricPlot3D[{u,v,u*v},{u,-1,1},{v,-1,1}]", 16],
  ] as const) {
    const current = { recipe: { ...recipe, source, side }, active: 0 };
    const raw = serializeMath3DProject(archivePlanes(current, [], "roundtrip"));
    expect(restorePlanes(raw).current).toEqual(current);
  }
});
