import { it, expect } from "vitest";
import { dimensions, measureBody } from "./viewerMeasurements";
import { exampleBox } from "@math3d/core";
it("measures closed solids, emits three dimensions and refuses volume for an open face", () => {
  const box = exampleBox(),
    m = {
      positions: Float32Array.from(box.positions),
      indices: Uint32Array.from(box.indices),
      label: "Box",
      source: { kind: "detachedMesh" as const, fromLabel: "Box" },
    };
  const metrics = measureBody(m);
  expect(metrics.volume).toBeCloseTo(24);
  expect(metrics.area).toBeCloseTo(52);
  expect(dimensions(metrics).labels.map((x) => x.text)).toEqual(["X 2 u", "Y 3 u", "Z 4 u"]);
  expect(measureBody({ ...m, indices: m.indices.slice(3) }).volume).toBeNull();
});
