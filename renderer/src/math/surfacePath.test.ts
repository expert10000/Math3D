import { expect, it } from "vitest";
import { surfaceMeshStudy, surfacePathStudy } from "@math3d/core";
const get = (s: string) =>
  surfaceMeshStudy("M3DSurfaceMeshStudy[" + s + ",9]").document;
const r = {
  point: [0, 0] as const,
  angle: 0,
  length: 0.75,
  steps: 16 as const,
};
it("N114 transports a unit vector on the sphere and resolves the great circle", () => {
  const a = surfacePathStudy(get("Sphere[2]"), r);
  expect(a.fine.status, a.fine.reason).toBe("completed");
  expect(a.fine.trajectory.at(-1)?.position[0]).toBeCloseTo(
    2 * Math.cos(0.375),
    8,
  );
  expect(a.drift!).toBeLessThan(1e-10);
  expect(a.gap!).toBeLessThan(1e-10);
});
it("N114 preserves transported orthogonality on a curved chart and refines the endpoint", () => {
  const d = get("M3DSaddle[1/2]");
  const run = (steps: 8 | 32) =>
    surfacePathStudy(d, { ...r, angle: 0.25, steps });
  const a = run(8),
    b = run(32);
  expect(b.fine.status, b.fine.reason).toBe("completed");
  expect(b.gap).not.toBeNull();
  expect(b.gap!).toBeLessThan(a.gap!);
  expect(b.drift!).toBeLessThan(1e-6);
});
it("N114 withholds comparisons at a boundary, cancellation and singular initial chart", () => {
  const d = get("Plot3D[0,{x,-1,1},{y,-1,1}]");
  const a = surfacePathStudy(d, { ...r, length: 2 });
  expect(a.fine.status).toBe("unconverged");
  expect(a.gap).toBeNull();
  expect(surfacePathStudy(d, r, AbortSignal.abort()).fine.status).toBe(
    "cancelled",
  );
  expect(() =>
    surfacePathStudy(get("Sphere[1]"), { ...r, point: [0, Math.PI / 2] }),
  ).toThrow();
  expect(() => surfacePathStudy(d, { ...r, length: NaN })).toThrow();
});
import { pathRecipe, replayPath } from "@math3d/core";
it("N114 replays only the initial data on a matching surface", () => {
  const d = get("Sphere[2]"),
    raw = pathRecipe(d, r);
  expect(replayPath(d, raw).fine.status).toBe("completed");
  expect(() => replayPath(get("Sphere[3]"), raw)).toThrow(/stale/);
  expect(() =>
    replayPath(d, raw.replace('"steps":16', '"steps":9000')),
  ).toThrow();
});
