import { expect, test } from "vitest";
import { structuralHash } from "@math3d/core";
import { encodeGuidedStudyPair, encodeGuidedStudyReport, readGuidedStudyPair, readGuidedStudyReport,
  studySnapshotSource, type GuidedStudyEvidence } from "./guidedStudyEvidence";

const source = studySnapshotSource("curve:helix", structuralHash([0, 1, 2]), 4);
const input: GuidedStudyEvidence = {
  source, status: "heuristic", method: "moving frames and sampled contacts", settings: { contactBudget: 257 },
  elapsedMs: 2, coordinateFrame: "Cartesian 3D", units: { position: "mm" },
  coverage: { stations: 97, irregular: 1 }, warnings: ["Sampled contact coverage is incomplete."], tolerance: { absolute: .0001 },
};

test("the offline report retains its existing values and checks the exact source generation", () => {
  const saved = JSON.parse(encodeGuidedStudyReport("Curves", "Frames & contacts", { values: [0, NaN, 2] }, input));
  expect(saved).toMatchObject({ schema: "math3d.study-report/v1", values: [0, null, 2] });
  const offline = readGuidedStudyReport(saved, null);
  expect(offline).toMatchObject({ freshness: "snapshot", result: { status: "heuristic", warnings: input.warnings,
    provenance: { source, elapsedMs: 2, engine: { name: "Math3D native", version: "guided-study/1" },
      operation: { parameters: { contactBudget: 257 } }, numericContext: { tolerance: { absolute: .0001 } } },
    summary: { coverage: input.coverage, units: input.units, coordinateFrame: input.coordinateFrame } } });
  expect(readGuidedStudyReport(saved, source)?.freshness).toBe("current");
  expect(readGuidedStudyReport(saved, { ...source, structuralHash: structuralHash([0, 2, 2]) })?.freshness).toBe("stale");
  expect(readGuidedStudyReport(saved, { ...source, revision: 5, generation: 5 })?.freshness).toBe("stale");
  expect(readGuidedStudyReport({ ...saved, values: [0, 1, 2] }, source)).toBeNull();
  expect(readGuidedStudyReport({ ...saved, evidence: { ...saved.evidence, status: "certified" } }, source)).toBeNull();
});

test("keeps solid findings and the scientific envelope available after an archive read", () => {
  const solidResult = { status: "valid", volume: 24, shells: [{ genus: 0 }] };
  expect(() => encodeGuidedStudyReport("Mesh", "Solid check", { evidence: solidResult }, input)).toThrow(/reserved/);
  const saved = JSON.parse(encodeGuidedStudyReport("Mesh", "Solid check", { solidResult }, input));
  expect(readGuidedStudyReport(saved, null)?.details.solidResult).toEqual(solidResult);
  expect(readGuidedStudyReport({ ...saved, solidResult: { ...solidResult, volume: 25 } }, null)).toBeNull();
});

test("keeps the Mesh study label and worker stage and reopens older Mesh downloads", () => {
  const settings = { stage: "quality" };
  const saved = JSON.parse(encodeGuidedStudyReport("Mesh", "Quality & curvature", { settings }, { ...input, settings }));
  expect(readGuidedStudyReport(saved, null)?.result.provenance.operation.parameters).toEqual({
    stage: "Quality & curvature", kernelStage: "quality",
  });
  const { resultId: _current, ...content } = saved.evidence;
  content.provenance.operation.parameters = { stage: "quality" };
  const evidence = { ...content, resultId: `study.mesh.${structuralHash(content).slice(7)}` };
  expect(readGuidedStudyReport({ ...saved, evidence }, null)?.details.stage).toBe("Quality & curvature");
  expect(readGuidedStudyReport({ ...saved, evidence, settings: { stage: "issues" } }, null)).toBeNull();
});

test("reopens a cross-module pair and rejects changes to either independent report", () => {
  const first = JSON.parse(encodeGuidedStudyReport("Curves", "Differential fields", { values: [0, null, 2] }, input));
  const revised = { ...input, source: studySnapshotSource("mesh:box", "updated-box", 7), units: { volume: "mm³" } };
  const second = JSON.parse(encodeGuidedStudyReport("Mesh", "Solid check", { values: [24] }, revised));
  const raw = encodeGuidedStudyPair(readGuidedStudyReport(first, null)!, readGuidedStudyReport(second, null)!);
  const value = JSON.parse(raw);
  const pair = readGuidedStudyPair(value);
  expect(pair?.map(entry => [entry.details.module, entry.details.values, entry.result.provenance.source.revision])).toEqual([
    ["Curves", [0, null, 2], 4], ["Mesh", [24], 7],
  ]);
  expect(pair?.map(entry => entry.result.summary.units)).toEqual([input.units, revised.units]);
  expect(readGuidedStudyPair({ ...value, reports: [first, { ...second, values: [25] }] })).toBeNull();
  expect(readGuidedStudyPair({ ...value, reports: [first] })).toBeNull();
});
