import { expect, it } from "vitest";
import { defaultPattern, patternPlan, ringPositions } from "./viewerPattern";
import { exampleBox } from "@math3d/core";
it("steps in degrees and leaves the original at the start of the ring", () => {
  const r = ringPositions(4, 2, true);
  expect(r[1].rotation).toBe(90);
  expect(r[2].x).toBeCloseTo(4);
});
it("counts the original in grids and mirrors local winding", () => {
  const b = exampleBox(),
    m = {
      positions: Float32Array.from(b.positions),
      indices: Uint32Array.from(b.indices),
      label: "Box",
      source: { kind: "detachedMesh" as const, fromLabel: "Box" },
    };
  const grid = patternPlan(m, { ...defaultPattern, layout: "grid" });
  expect("bodies" in grid && grid.bodies.length).toBe(5);
  const mirror = patternPlan(m, { ...defaultPattern, layout: "reflection" });
  expect("bodies" in mirror && mirror.bodies[0].mesh.indices?.[1]).toBe(1);
  expect(patternPlan(m, { ...defaultPattern, count: 40 })).toHaveProperty("error");
});
