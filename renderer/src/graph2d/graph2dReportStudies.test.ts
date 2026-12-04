import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, computeGraphReport, graphReportRevisionChanges,
  parseProjectGraphReport, graphReportPublicationHtml, createMath3DProject, createGraph2DWorkspaceProject,
  upsertMath3DProjectGraphReport, serializeMath3DProject, parseMath3DProject, type GraphReportSettings, type ProjectGraphReport } from "@math3d/core";
const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
const settings: GraphReportSettings = { min: -1, max: 1, fixedX: 0, tolerance: 1e-6, maxEvaluations: 12000,
  secondObjectId: "", parameter: "a", parameterMin: -1, parameterMax: 1, samples: 3,
  parameter2: "b", parameter2Min: -1, parameter2Max: 1, mapSize: 3 };
const create = (expression = "a*x^2+b") => {
  let doc = createEmptyGraph2DDocument("studies");
  for (const name of ["a", "b"]) doc = createGraph2DDocument({ ...applyGraph2DAuthoring(doc, { type: "parameter-create", draft: { name, value: 0, min: -2, max: 2, step: .1, unit: "s" } }), stableKey: "studies" });
  return createGraph2DDocument({ ...applyGraph2DAuthoring(doc, { type: "create", draft: { label: "Response", expression, domain: { min: -1, max: 1, includeMin: true, includeMax: true }, style } }), stableKey: "studies" });
};
it("refines geometric budgets within the total allowance and requires two complete stable steps", () => {
  const doc = create("x^2"), result = computeGraphReport(doc, doc.source.objects[0]!.id, "convergence", settings);
  expect(result.rows).toHaveLength(4);
  expect(result.rows.reduce((sum, row) => sum + Number(row[0]), 0)).toBeLessThanOrEqual(settings.maxEvaluations);
  expect(result.rows.at(-1)?.[1]).toBeCloseTo(2 / 3, 5);
  expect(result.rows.at(-1)?.[4]).toBe("stabilized at sampled budgets");
  const pole = create("1/x"), unresolved = computeGraphReport(pole, pole.source.objects[0]!.id, "convergence", settings);
  expect(unresolved.status).toBe("incomplete"); expect(unresolved.rows.every(row => row[4] !== "stabilized at sampled budgets")).toBe(true);
  expect(computeGraphReport(doc, doc.source.objects[0]!.id, "convergence", { ...settings, maxEvaluations: 32 }).status).toBe("unsupported");
});
it("computes analytic two-parameter checks without mutating source and masks undefined cells", () => {
  const doc = create(), before = JSON.stringify(doc), result = computeGraphReport(doc, doc.source.objects[0]!.id, "study-map", settings);
  expect(result.rows).toHaveLength(9); expect(result.rows[0]?.[2]).toBeCloseTo(-8 / 3, 5); expect(result.rows.at(-1)?.[2]).toBeCloseTo(8 / 3, 5);
  expect(JSON.stringify(doc)).toBe(before); expect(result.source).toEqual(doc.identity);
  const gap = create("sqrt(a)+b*x^2"), masked = computeGraphReport(gap, gap.source.objects[0]!.id, "study-map", settings);
  expect(masked.rows.some(row => row[4] !== "complete" && row[2] === null)).toBe(true);
  expect(computeGraphReport(doc, doc.source.objects[0]!.id, "study-map", { ...settings, parameter2: "a" }).status).toBe("unsupported");
  expect(() => computeGraphReport(doc, doc.source.objects[0]!.id, "study-map", { ...settings, mapSize: 100 })).toThrow();
});
it("round trips source snapshots and validates revision identity while retaining legacy reports", () => {
  const doc = create(), result = computeGraphReport(doc, doc.source.objects[0]!.id, "study-map", settings);
  const report: ProjectGraphReport = { format: "math3d.graph-report.v1", id: "study", name: "Study", createdAt: 1, source: doc.identity, settings,
    plan: { scope: "selected", objectIds: [result.objectId], operations: ["study-map"] }, results: [result], figure: null, units: { x: "s", y: "m" },
    layout: { title: "Study", annotation: "<script>", orientation: "portrait", resultIds: [result.id] },
    recipe: { id: "recipe", revision: 1, parentId: null, sourceDocument: doc, changes: ["Initial"] } };
  expect(parseProjectGraphReport(report)).toEqual(report);
  const project = upsertMath3DProjectGraphReport(createMath3DProject(createGraph2DWorkspaceProject(doc), { stableKey: "recipe-project", title: "Recipe Project" }), report);
  expect(parseMath3DProject(serializeMath3DProject(project)).graphReports?.[0]?.recipe).toEqual(report.recipe);
  expect(() => parseProjectGraphReport({ ...report, recipe: { ...report.recipe, revision: 0 } })).toThrow();
  expect(() => parseProjectGraphReport({ ...report, recipe: { ...report.recipe, sourceDocument: { ...doc, identity: { ...doc.identity, revision: 99 } } } })).toThrow();
  const { recipe, ...legacy } = report; expect(parseProjectGraphReport(legacy).recipe).toBeUndefined();
  const html = graphReportPublicationHtml(report); expect(html).toContain("Two-parameter measurement map"); expect(html).toContain("table-header-group"); expect(html).toContain("&lt;script&gt;");
  expect(graphReportRevisionChanges([result], [{ ...result, rows: [[...result.rows[0]!.slice(0, 2), 99, ...result.rows[0]!.slice(3)]] }]).some(line => line.includes("99"))).toBe(true);
});
