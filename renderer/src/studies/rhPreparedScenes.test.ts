import { expect, it } from "vitest";
import { createRHManifest, evaluateRHStudy, readRHManifest } from "@math3d/core";
import { rhPreparedScenes } from "./rhPreparedScenes";

it("reopens every prepared experiment with the same exact parameters", () => {
  for (const scene of rhPreparedScenes) {
    const state = scene.open();
    expect(readRHManifest(createRHManifest(state))?.state, scene.caption).toEqual(state);
  }
});

it("recovers both Euler factors and the Basel tail in the prepared scenes", () => {
  const scene = (id: string) => evaluateRHStudy(rhPreparedScenes.find(entry => entry.id === id)!.open());
  const euler = scene("prime-factors");
  expect(euler.rows.map(row => row.x)).toEqual([2, 3]);
  expect(euler.probe?.sample.status === "ok" && euler.probe.sample.value.re).toBeCloseTo(1.5, 14);
  const partial = scene("absolute-tail").probe!;
  expect(partial.sample.status).toBe("ok");
  if (partial.sample.status === "ok") {
    const error = Math.PI ** 2 / 6 - partial.sample.value.re;
    expect(error).toBeGreaterThan(0);
    expect(error).toBeLessThanOrEqual(partial.bound!);
  }
});
