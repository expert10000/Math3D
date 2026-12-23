import { expect, it } from "vitest";
import { exampleBox } from "@math3d/core";
import { periodicTorus } from "./meshFixtures";
import {
  graphRows,
  meshStudyCsv,
  replayMeshStudy,
  runMeshStudy,
  saveMeshStudy,
  seriesFor,
  tracesFor,
} from "./meshStudy";
import { packStudy } from "./solidStudy";
it("GC-151–156 selects a generator and exports exact component and dimension values", () => {
  const v = runMeshStudy(periodicTorus(), { mode: "Topology" });
  expect(graphRows(seriesFor(v.result)[0]).map((p) => p.y)).toEqual([1, 2, 1]);
  expect(tracesFor(v.result)[2].name).toBe("H1 cycle 2");
  expect(meshStudyCsv(v)).toContain("count,1,2,measured");
});
it("GUX-97–102 restores a selected loop and rejects forgery or a different live source", () => {
  const v = runMeshStudy(periodicTorus(), { mode: "Topology" });
  v.selection = { trace: 2, series: 1, point: 0 };
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  expect(() => replayMeshStudy(raw, exampleBox())).toThrow(/live/);
  const p = JSON.parse(raw).payload;
  for (const change of [
    { method: "x" },
    { selection: { ...v.selection, trace: 99 } },
    { result: { ...v.result, report: { ...v.result.report, chi: 42 } } },
  ]) {
    expect(() => replayMeshStudy(packStudy({ ...p, ...change }))).toThrow();
  }
});
