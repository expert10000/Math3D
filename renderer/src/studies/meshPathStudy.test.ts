import { expect, test } from "vitest";
import { runMeshStudy } from "./meshStudyModel";

const source = { label: "unit square", positions: Float32Array.of(0,0,0, 1,0,0, 1,1,0, 0,1,0),
  indices: Uint32Array.of(0,1,2, 0,2,3) };
const request = { source, stage: "path" as const, start: 1, end: 3, factor: 1, levels: 0 };
test("the native shortest edge route and the heat field share actual vertex stations", () => {
  const result = runMeshStudy(request);
  if (result.stage !== "path") throw Error();
  expect(result.rows[0].edge).toBe(2);
  expect(result.rows[0].chord).toBeCloseTo(Math.SQRT2);
  expect(result.rows[0].heatResidual).toBeLessThan(1e-8);
  expect(result.profile.x).toEqual([0,1,2]);
  expect(result.route?.ids).toEqual([1,0,3]);
  expect(result.route?.points[1]).toEqual({ x: 0, y: 0, z: 0 });
  expect(result.profile.series[1].values.at(-1)).toEqual(result.rows[0].heat);
});
test("midpoint refinement fixes the endpoints and preserves directional bias in edge distance", () => {
  const before = structuredClone(source);
  const r = runMeshStudy({ ...request, levels: 2 });
  if (r.stage !== "path") throw Error();
  expect(r.rows.map(row => row.faces)).toEqual([2,8,32]);
  // Joining edge midpoints adds no edge parallel to the opposite diagonal.
  for (const row of r.rows) {
    expect(row.edge).toBeCloseTo(2);
    expect(row.chord).toBeCloseTo(Math.SQRT2);
    expect(row.heat).not.toBeNull();
  }
  expect(r.rows[2].time!).toBeLessThan(r.rows[0].time!);
  expect(r.profile.series[0].values).toEqual(r.rows.map(row => row.edge));
  expect(source).toEqual(before);
});
test("coincident unjoined boundaries stay disconnected, and invalid endpoints are refused", () => {
  const split = { ...source, positions: Float32Array.of(0,0,0, 1,0,0, 1,1,0, 0,0,0, 1,1,0, 0,1,0), indices: null };
  expect(runMeshStudy({ ...request, source: split, levels: 2 })).toMatchObject({
    route: null, reason: expect.stringContaining("disconnected"), rows: [{ edge: null, heat: null }] });
  expect(() => runMeshStudy({ ...request, end: 77 })).toThrow(/vertex/);
});
