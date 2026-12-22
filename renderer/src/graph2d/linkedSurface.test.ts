import { it, expect, vi } from "vitest";
import { makeSurface, plots, camera, horizontalSection } from "./linkedSurface";
import { planarStudy } from "./planarStudy";
import { readLab } from "./graphLabStorage";
import {
  createEmptyGraph2DDocument,
  applyGraph2DAuthoring,
} from "@math3d/core";
it("GUX-07 preserves radius and supports a Graph phase portrait", () => {
  const a = planarStudy("-y", "x", [1, 0]);
  expect(a.samples.length).toBe(161);
  expect(a.samples.every((p) => Math.abs(p.speed - 1) < 1e-6)).toBe(true);
  expect(
    applyGraph2DAuthoring(createEmptyGraph2DDocument("sample"), a.action).source
      .objects[0].kind,
  ).toBe("phase-portrait");
  expect(() => planarStudy("1/x", "x", [0, 0])).toThrow();
  expect(() => planarStudy("z", "x", [1, 0])).toThrow();
  expect(planarStudy("0", "0", [0, 0]).samples).toHaveLength(1);
});
it("GUX-09–10 rotates one sample grid without evaluating another surface", () => {
  const s = makeSurface(plots[0]);
  expect(s.grid.points[220].K).toBeCloseTo(-4);
  const spy = vi.spyOn(s.evaluator, "probe");
  expect(camera(s.grid, 42).faces).toHaveLength(400);
  expect(camera(s.grid, 75).faces[0].points).not.toBe(
    camera(s.grid, 42).faces[0].points,
  );
  expect(spy).not.toHaveBeenCalled();
  expect(makeSurface(plots[2]).grid.missing).toBe(0);
  expect(() => makeSurface("Unsupported[x]")).toThrow();
  expect(horizontalSection(s, 0)).toBeNull();
});
it("GUX-11 distinguishes empty, singleton and inscribed circle with consistent coordinates", () => {
  const s = makeSurface(plots[1]);
  expect(horizontalSection(s, -1)?.points).toHaveLength(0);
  expect(horizontalSection(s, 0)?.points).toEqual([[0, 0, 0]]);
  const a = horizontalSection(s, 2)!;
  expect(a.radius).toBeCloseTo(Math.SQRT2);
  for (const [x, y, z] of a.points) expect(x * x + y * y).toBeCloseTo(z, 10);
  expect(() => horizontalSection(s, 5)).toThrow();
});
it("GUX-12 refuses unknown, mismatched and out-of-range preferences", () => {
  let data = {
    key: "a.field",
    version: 1,
    kind: "field",
    seed: [1, 0],
    p: "-y",
    q: "x",
    index: 3,
  };
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(data) });
  try {
    expect(readLab("a.field")).toEqual(data);
    expect(readLab("b")).toBeUndefined();
    data.index = 999;
    expect(readLab("a.field")).toBeUndefined();
    data.index = 0;
    data.version = 2;
    expect(readLab("a.field")).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});
