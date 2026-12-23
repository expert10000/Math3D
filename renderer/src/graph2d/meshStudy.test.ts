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
it("GC-157–162 GUX-103–108 retains samples, units and unavailable boundary values", () => {
  const box = exampleBox(),
    tube = { ...box, indices: box.indices.slice(12) };
  const v = runMeshStudy(tube, { mode: "Curvature" });
  v.selection = { trace: 2, series: 2, point: 4 };
  const series = seriesFor(v.result);
  expect(() => graphRows(series[2])).toThrow(/Incomplete/);
  expect(graphRows(series[1])).toHaveLength(8);
  expect(meshStudyCsv(v)).toContain("1/u²,4,,unavailable");
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw, tube)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.result.report.vertices[4].area = 0;
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-163–168 GUX-109–114 links heat density, modes, time and archived source", () => {
  const v = runMeshStudy(exampleBox(), { mode: "Heat", source: 3, time: 0.5 });
  const series = seriesFor(v.result);
  expect(series[0].vertex).toBe(true);
  expect(graphRows(series[2]).at(-1)?.x).toBe(0.5);
  expect(series[5].label).toMatch(/Eigenmode 1/);
  v.selection = { series: 5, trace: 0, point: 3 };
  expect(meshStudyCsv(v)).toContain("impulse_vertex,time,max_relative_residual");
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.recipe.time = 0.25;
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-169–174 GUX-115–120 links original route vertices and verifies distances on reopen", () => {
  const study = runMeshStudy(exampleBox(), { mode: "Path", source: 1, target: 3 });
  const path = tracesFor(study.result)[1].path;
  study.selection = { trace: 1, series: 3, point: 1 };
  expect(graphRows(seriesFor(study.result)[3]).map((p) => p.x)).toEqual(path);
  expect(meshStudyCsv(study)).toContain("source_vertex,target_vertex,route_length");
  const raw = saveMeshStudy(study);
  expect(replayMeshStudy(raw)).toEqual(study);
  const p = JSON.parse(raw).payload;
  p.result.report.path.reverse();
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-175–180 GUX-121–126 validates pinned fields and the convergence history", () => {
  const v = runMeshStudy(exampleBox(), { mode: "Harmonic", source: 1, target: 7 });
  v.selection = { series: 2, trace: 0, point: 1 };
  expect(graphRows(seriesFor(v.result)[2]).at(-1)?.y).toBeLessThan(1e-9);
  expect(meshStudyCsv(v)).toContain("zero_pin,unit_pin,conductance,relative_residual");
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.recipe.source = 0;
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-181–186 GUX-127–132 preserves signed discrepancies and verifies the time factor", () => {
  const v = runMeshStudy(exampleBox(), { mode: "Distance", source: 1, target: 3, factor: 1 });
  v.selection = { series: 3, trace: 1, point: 3 };
  expect(graphRows(seriesFor(v.result)[3])[3].y).toBeLessThan(0);
  expect(meshStudyCsv(v)).toContain(
    "time_factor,time,heat_residual,poisson_residual,flat_faces,outside_bounds",
  );
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.recipe.factor = 2;
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-187–192 GUX-133–138 exports segment lengths and verifies contour provenance", () => {
  const v = runMeshStudy(exampleBox(), { mode: "Contour", source: 0, target: 1, level: 0.5 });
  v.selection = { trace: 0, series: 1, point: 1 };
  expect(graphRows(seriesFor(v.result)[1])).toHaveLength(8);
  expect(meshStudyCsv(v)).toContain("level,plateau_faces,total_length");
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.result.report.segments[0].faces = [100];
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-193–198 GUX-139–144 restores a profile sample and rejects a changed interval count", () => {
  const v = runMeshStudy(exampleBox(), { mode: "AreaProfile", source: 0, target: 1, intervals: 8 });
  v.selection = { series: 2, trace: 0, point: 5 };
  expect(graphRows(seriesFor(v.result)[2]).at(-1)?.y).toBe(1);
  expect(meshStudyCsv(v)).toContain("intervals,component_area,constant_area");
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.recipe.intervals = 12;
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
it("GC-199–204 GUX-145–150 verifies saved band thresholds and exports areas", () => {
  const v = runMeshStudy(exampleBox(), { mode: "Bands", source: 0, target: 1, count: 4 });
  v.selection = { series: 1, trace: 0, point: 2 };
  expect(graphRows(seriesFor(v.result)[1])[2].y).toBeCloseTo(13, 9);
  expect(meshStudyCsv(v)).toContain("lower_V,upper_V,band_area,area_error,bisections");
  const raw = saveMeshStudy(v);
  expect(replayMeshStudy(raw)).toEqual(v);
  const p = JSON.parse(raw).payload;
  p.result.report.bands[1].upper = 0.8;
  expect(() => replayMeshStudy(packStudy(p))).toThrow(/differs/);
});
