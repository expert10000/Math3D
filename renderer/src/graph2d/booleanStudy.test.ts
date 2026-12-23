import { expect, it } from "vitest";
import { exampleBox } from "@math3d/core";
import { displayRatio } from "../../../packages/core/src/solidArithmetic";
import {
  booleanCsv,
  booleanRows,
  cutterMesh,
  runBooleanStudy,
  saveBooleanStudy,
  replayBooleanStudy,
  outputChecksum,
} from "./booleanStudy";
import { packStudy } from "./solidStudy";
const a = exampleBox(),
  b = cutterMesh("Offset box", a);
it("MK-N170 rounds rational cuts once at normal and subnormal midpoints", () => {
  expect(displayRatio((1n << 53n) + 1n, 1n, -53)).toBe(1);
  expect(displayRatio((1n << 53n) + 3n, 1n, -53)).toBe(1 + 2 ** -51);
  expect(displayRatio(1n, 2n, -1074)).toBe(0);
  expect(displayRatio(-3n, 2n, -1074)).toBe(-2 * Number.MIN_VALUE);
  expect(displayRatio(1n, 3n, 0)).toBe(1 / 3);
});
it("GC-145–150 exports operand checksums, values, and source faces", () => {
  const { report: r } = runBooleanStudy(a, b, "intersection", 100000);
  expect(booleanRows(r).map((x) => x.y)).toEqual([24, 24, 7.5]);
  const csv = booleanCsv(r);
  expect(csv).toContain(outputChecksum(r));
  expect(csv).toContain("24,24,7.5,0," + r.sources[0].operand + "," + r.sources[0].face);
  expect(csv.trim().split("\r\n")).toHaveLength(r.sources.length + 1);
});
it("GC-150 distinguishes empty interiors from withheld operations", () => {
  const empty = runBooleanStudy(a, a, "difference", 100000);
  expect(booleanRows(empty.report)[2].y).toBe(0);
  expect(replayBooleanStudy(saveBooleanStudy(empty))).toEqual(empty);
  const bad = runBooleanStudy(a, b, "union", 1);
  expect(() => booleanRows(bad.report)).toThrow(/withheld/);
  expect(replayBooleanStudy(saveBooleanStudy(bad))).toEqual(bad);
});
it("GUX-91–96 verifies both operands, recipe, face selection, output and provenance", () => {
  const v = { ...runBooleanStudy(a, b, "difference", 100000), face: 2 };
  const raw = saveBooleanStudy(v);
  expect(replayBooleanStudy(raw, a)).toEqual(v);
  expect(() => replayBooleanStudy(raw, b)).toThrow(/live/);
  const p = JSON.parse(raw).payload;
  for (const change of [
    { method: "other" },
    { face: -1 },
    { b: p.a },
    { output: "bad" },
    { summary: { ...p.summary, volume: 0 } },
    { summary: { ...p.summary, operation: "union" } },
    { summary: { ...p.summary, sources: [] } },
  ]) {
    expect(() => replayBooleanStudy(packStudy({ ...p, ...change }))).toThrow();
  }
  expect(() => saveBooleanStudy({ ...v, b: a })).toThrow(/Stale/);
});
