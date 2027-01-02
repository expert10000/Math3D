import { expect, it } from "vitest";
import { createPointMeasurementWorkbook, createProjectPointMeasurement, type MeasurementPoint } from "./projectPointMeasurement";
import { instantiateMath3DProjectTemplate, replaceMath3DProjectWorkspace,
  viewerSourceFromDocument, type AdapterFrame } from "@math3d/core";
import { appendProjectAnalysisResult } from "./projectAnalysisResult";

const frame: AdapterFrame = { kind: "cartesian", frameId: "laboratory",
  axes: ["x", "y"].map(name => ({ name, dimension: "length", unit: "m" })) };
const point = (id: string, position: readonly number[]): MeasurementPoint => ({
  id, cursor: { source: { documentId: `math3d:geometry:${"a".repeat(32)}`, revision: 1,
    structuralHash: `sha256:${"b".repeat(64)}`, generation: 1 },
  sourceModule: "geometry", frame, position, resourceSha256: null, mode: "locked", originViewId: "test-inspection" },
});

it("computes dimensions, ordered polyline length and a stable distance receipt", () => {
  const a = point("a", [0, 0]), b = point("b", [3, 4]), c = point("c", [3, 0]);
  const distance = createProjectPointMeasurement("distance", "span", [a, b], 2);
  expect(distance.summary).toEqual({ title: "span", value: 5, unit: "m" });
  expect(createProjectPointMeasurement("distance", "span", [a, b], 7).resultId).toBe(distance.resultId);
  expect(createProjectPointMeasurement("path-length", "path", [a, c, b], 1).summary.value).toBe(7);
  expect(createProjectPointMeasurement("bounds", "box", [a, b, c], 1).summary.value).toEqual([3, 4]);
  expect(createProjectPointMeasurement("angle", "corner", [a, c, b], 1).summary.value).toBeCloseTo(90, 12);
});

it("withholds incompatible frames, generations and degenerate angle legs", () => {
  const a = point("a", [0, 0]), b = point("b", [3, 4]), c = point("c", [0, 0]);
  expect(() => createProjectPointMeasurement("distance", "mixed", [a, { ...b,
    cursor: { ...b.cursor, frame: { ...frame, frameId: "different-world" } } }], 1)).toThrow(/current Cartesian source/);
  expect(() => createProjectPointMeasurement("distance", "mixed", [a, { ...b,
    cursor: { ...b.cursor, source: { ...b.cursor.source, generation: 2 } } }], 1)).toThrow(/current Cartesian source/);
  expect(() => createProjectPointMeasurement("angle", "angle", [a, c, b], 1)).toThrow(/nonzero/);
});

it("cites the exact published result and shows its method and coordinates in the Workbook", () => {
  const project = instantiateMath3DProjectTemplate("catenary-study", "measurement-report");
  const source = viewerSourceFromDocument(project.workspace.entries[0]!.checkpoint);
  const points = [point("left", [1, 0]), point("right", [4, 4])].map(anchor => ({
    ...anchor, cursor: { ...anchor.cursor, source, sourceModule: "graph2d" as const },
  }));
  const result = createProjectPointMeasurement("distance", "span", points, 1);
  const published = replaceMath3DProjectWorkspace(project, appendProjectAnalysisResult(project.workspace, result));
  const workbook = createPointMeasurementWorkbook(published, result, "book", "evidence", "formula");
  const compute = workbook.stages.find(stage => stage.id === "compute")!;
  expect(compute.blocks[0]!.notebookReference).toBeDefined();
  expect(compute.blocks[1]!.text).toContain("Result: 5 m");
  expect(() => createPointMeasurementWorkbook(published, { ...result, summary: { ...result.summary, value: 7 } },
    "book", "evidence", "formula")).toThrow(/changed/);
});
