import { expect, it } from "vitest";
import { checkSolid, combineIndexedMeshes, exampleBox } from "@math3d/core";
import { replaySolidStudy, saveSolidStudy, shellCsv, shellRows, packStudy } from "./solidStudy";
const a = exampleBox(),
  mesh = combineIndexedMeshes(
    a,
    { positions: a.positions.map((x) => x / 2), indices: [...a.indices].reverse() },
    [0.5, 0.75, 1],
  );
const report = checkSolid(mesh),
  study = { mesh, report, selected: 1 };
it("GC-139–144 retains source IDs, signs and provenance and refuses partial publication", () => {
  expect(shellRows(report)).toEqual([
    { id: "row_1", x: 0, y: 24 },
    { id: "row_2", x: 1, y: -3 },
  ]);
  expect(shellCsv(report)).toContain("0,1,cavity,0,-3,21");
  expect(shellCsv(report)).toContain(report.meshChecksum);
  expect(() => shellRows(checkSolid(mesh, 1))).toThrow();
});
it("GUX-85–90 round trips the selected cavity and checks locked meshes", () => {
  const raw = saveSolidStudy(study);
  expect(replaySolidStudy(raw, mesh)).toEqual(study);
  expect(() => replaySolidStudy(raw, a)).toThrow(/live/);
  expect(() => saveSolidStudy({ ...study, selected: -1 })).toThrow();
  for (const change of [{ selected: 99 }, { method: "wrong" }, { report: { ...report, volume: 22 } }]) {
    expect(() => replaySolidStudy(packStudy({ ...JSON.parse(raw).payload, ...change }))).toThrow();
  }
});
