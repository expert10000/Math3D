import { it, expect } from "vitest";
import { sliceContours, ringSliceAt, ringSliceStudy } from "@math3d/core";
import { runLanguageCommand } from "../../../packages/core/src/nativeCommands";
it("N131 projects identical axes after a proper rotation and rejects corrupt indices", () => {
  const indices = [0, 1, 2],
    a = sliceContours({ positions: [0, 0, -1, 2, 0, 1, 0, 2, 1], indices }, 0);
  expect(a.paths[0].closed).toBe(false);
  expect(a.paths[0].length).toBeCloseTo(Math.SQRT2);
  expect(
    sliceContours(
      { positions: [0, -1, 0, 2, 1, 0, 0, 1, -2], indices },
      0,
      "y",
    ),
  ).toEqual(a);
  expect(() => sliceContours({ positions: [0, 0, 0], indices }, 0)).toThrow();
});
it("N132 separates coplanar faces, isolated points and branching stars", () => {
  expect(
    sliceContours(
      { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] },
      0,
    ).coplanar,
  ).toBe(1);
  expect(
    sliceContours(
      { positions: [0, 0, 0, 1, 0, 1, 0, 1, 1], indices: [0, 1, 2] },
      0,
    ).isolated,
  ).toBe(1);
  expect(
    sliceContours(
      {
        positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 1],
        indices: [0, 1, 4, 0, 2, 4, 0, 3, 4],
      },
      0,
    ).branched,
  ).toBe(1);
});
it("N133 keeps actual cross-section measurements separate from analytic limits", () => {
  for (const h of [0, 0.6, -0.6, 1, -1, 1.2]) {
    const a = ringSliceAt(3, 1, h, 32);
    expect(a.matched).toBe(true);
    expect(a.loops).toHaveLength(
      Math.abs(h) > 1 ? 0 : Math.abs(h) === 1 ? 1 : 2,
    );
  }
  const rows = ringSliceStudy(3, 1, 0.6).rows;
  expect(rows[0].referenceArea).toBeCloseTo(9.6 * Math.PI);
  expect(rows[3].areaError!).toBeLessThan(rows[0].areaError!);
  expect(rows[3].loops.map((l) => l.rho)).toEqual([2.2, 3.8]);
  expect(() => ringSliceStudy(3, 1, 0, AbortSignal.abort())).toThrow();
});
it("N134 replays through the shared native language", () => {
  expect(runLanguageCommand("M3DMeshSection[3,1,0.6]")).toMatchObject({
    precision: "binary64",
    data: ringSliceStudy(3, 1, 0.6),
  });
});
