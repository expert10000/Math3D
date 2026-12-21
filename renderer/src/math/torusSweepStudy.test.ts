import { it, expect } from "vitest";
import {
  torusSweep,
  studyTorusSweep,
  archiveTorusSweep,
  replayTorusSweep,
  runSurfaceCommand,
  prepareNativeSurface,
} from "@math3d/core";
const table = torusSweep(1, 4, 1, 7);
it("MK-N95 compares signed curvature, area and volume against a valid reference", () => {
  const { current, delta } = studyTorusSweep(table, 6, 4);
  expect(current).toMatchObject({ R: 4, outerK: 1 / 5, innerK: -1 / 3 });
  expect(current.volume).toBeCloseTo(8 * Math.PI ** 2, 11);
  expect(delta.area).toBeCloseTo(4 * Math.PI ** 2, 11);
  expect(delta.volume).toBeCloseTo(2 * Math.PI ** 2, 11);
  expect(delta.innerK).toBeCloseTo(1 / 6, 12);
  for (const i of [0, -1, 7, 1.2, NaN]) {
    expect(() => studyTorusSweep(table, i, 4)).toThrow();
    expect(() => studyTorusSweep(table, 4, i)).toThrow();
  }
});
it("MK-N96 bounds the smooth measures from below with revolved polygon profiles", () => {
  const { levels, current } = studyTorusSweep(table, 4, 4);
  expect(levels[0].volume).toBeCloseTo(6 * Math.PI * 2 * Math.SQRT2, 10);
  expect(levels).toHaveLength(6);
  for (const [i, row] of levels.entries()) {
    expect(row.volume).toBeLessThan(current.volume);
    expect(row.area).toBeLessThan(current.area);
    if (i)
      for (const key of ["relativeVolumeError", "relativeAreaError"] as const)
        expect(levels[i - 1][key] / row[key]).toBeCloseTo(4, 0);
  }
});
it("MK-N97 prepares the selected chart only inside the Atlas domain", () => {
  const chart = runSurfaceCommand(studyTorusSweep(table, 6, 1).command!);
  if (typeof chart !== "object" || !("document" in chart)) throw Error("Chart missing");
  const surface = prepareNativeSurface(chart.document);
  expect(surface.probe([0, Math.PI]).K).toBeCloseTo(-1 / 3, 10);
  const huge = studyTorusSweep(torusSweep(1001, 1002, 1, 2), 1, 0);
  expect(huge.command).toBeNull();
  expect(huge.limitation).toMatch(/Atlas/);
  expect(huge.current.volume).toBeGreaterThan(0);
});
it("MK-N98 checks complete and interrupted grids, units and selection without executing files", () => {
  const ctrl = new AbortController();
  const partial = torusSweep(1, 4, 1, 7, ctrl.signal, (i) => {
    if (i === 4) ctrl.abort();
  });
  for (const t of [table, partial]) {
    const raw = archiveTorusSweep(t, 3, 1);
    expect(replayTorusSweep(raw)).toEqual({ table: t, index: 3, baseline: 1 });
    for (const bad of [
      raw.replace("u^2", "m^2"),
      raw.replace('"index":3', '"index":2'),
      raw.replace('"valid":false', '"valid":true'),
      raw.replace('"total":7', '"total":500'),
      raw + " ".repeat(131073),
    ])
      expect(() => replayTorusSweep(bad)).toThrow();
  }
});
