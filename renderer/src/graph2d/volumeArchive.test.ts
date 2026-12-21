import { it, expect } from "vitest";
import { sectionSurface, sectionVolume } from "@math3d/core";
import { saveVolume, replayVolume } from "./volumeArchive";
import { largestSection } from "./volumeSeries";
const report = sectionVolume(sectionSurface("Sphere[3]", 16), [0, 0, 1], 16);
const view = { report, metric: "cumulative" as const, index: 6 };
it("GUX50–51 remembers the selected metric, slab and grid, and finds a maximum", () => {
  const i = largestSection(report);
  expect([7, 8]).toContain(i);
  expect(report.rows[i].area).toBe(
    Math.max(...report.rows.map((r) => r.area!)),
  );
  expect(replayVolume(saveVolume(view))).toEqual(view);
});
it("GUX52–53 rejects incompatible data and edited measurements", () => {
  const raw = saveVolume(view);
  expect(() => replayVolume(raw, "Sphere[2]")).toThrow();
  for (const edit of [
    { method: "other" },
    { metric: "constructor" },
    { index: 16 },
    { report: { ...report, slabs: 8192 } },
    { report: { ...report, normal: [0, 0, 0] } },
    { report: { ...report, source: "Cylinder[2]" } },
  ]) {
    expect(() =>
      replayVolume(JSON.stringify({ ...JSON.parse(raw), ...edit })),
    ).toThrow();
  }
  const changed = JSON.parse(raw);
  changed.report.rows[0].area = 12;
  expect(() => replayVolume(JSON.stringify(changed))).toThrow(/differ/);
  expect(() => replayVolume(" ".repeat(100001))).toThrow(/Oversized/);
});
