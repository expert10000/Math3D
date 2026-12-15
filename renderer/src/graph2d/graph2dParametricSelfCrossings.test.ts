import { expect, it } from "vitest";
import { applyGraph2DAuthoring, computeGraphReport, createEmptyGraph2DDocument,
  createGraph2DDocument, type GraphReportSettings } from "@math3d/core";

const settings: GraphReportSettings = { min: -2, max: 2, tolerance: 1e-6, maxEvaluations: 12000,
  secondObjectId: "", parameter: "", parameterMin: -1, parameterMax: 1, fixedX: 0, samples: 8 };
const curve = (xExpression: string, yExpression: string, min = -2, max = 2) => {
  const scene = applyGraph2DAuthoring(createEmptyGraph2DDocument("self-crossings"), {
    type: "create-parametric", draft: { label: "Path", xExpression, yExpression,
      domain: { min, max, includeMin: true, includeMax: true },
      style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true } },
  });
  return createGraph2DDocument({ ...scene, stableKey: "self-crossings" });
};
const run = (document: ReturnType<typeof curve>, changes: Partial<GraphReportSettings> = {}) =>
  computeGraphReport(document, document.source.objects[0]!.id, "parametric-self-crossings", { ...settings, ...changes });
const diagnosticCodes = (result: ReturnType<typeof run>) => result.publication?.publication.diagnostics.map(d => d.code);

it.each([0, .137])("refines each distinct parameter pair once, including a crossing offset from the seed grid by %s", offset => {
  const u = `(t-${offset})`;
  const document = curve(`${u}^2-1`, `${u}*(${u}^2-1)`);
  const result = run(document);
  expect(result.status).toBe("complete");
  expect(result.rows).toHaveLength(1);
  const [first, second, x, y, residual] = result.rows[0] as number[];
  expect(first).toBeCloseTo(offset - 1, 7);
  expect(second).toBeCloseTo(offset + 1, 7);
  expect(x).toBeCloseTo(0, 7);
  expect(y).toBeCloseTo(0, 7);
  expect(residual).toBeLessThan(1e-6);
  expect(result.targets[0]?.point).toEqual({ x, y });
  expect(result.publication?.publication.provenance.source.structuralHash).toBe(document.identity.structuralHash);
  expect(result.publication?.publication.summary.crossings).toEqual([{ firstParameter: first, secondParameter: second, x, y, residual }]);
  const changedView = { ...document, display: { ...document.display, viewport: {
    ...document.display.viewport, xMin: 10, xMax: 100, yMin: -20, yMax: -10, xScale: "log10" as const,
  } } };
  expect(run(changedView).rows).toEqual(result.rows);
  expect(run(changedView).id).toBe(result.id);
  expect(run(document, { min: offset }).rows).toEqual([]);
});

it("excludes the closure seam of a circle and marks a limited scan as incomplete", () => {
  const max = 2 * Math.PI, document = curve("cos(t)", "sin(t)", 0, max);
  expect(run(document, { min: 0, max })).toMatchObject({ status: "complete", rows: [] });
  const limited = run(document, { min: 0, max, maxEvaluations: 40 });
  expect(limited).toMatchObject({ status: "incomplete", rows: [] });
  expect(limited.publication?.publication.summary.evaluations).toBeLessThanOrEqual(40);
  expect(diagnosticCodes(limited)).toContain("scan-unavailable");
  expect(diagnosticCodes(run(document, { min: 0, max, maxEvaluations: 96 }))).toContain("sampling-incomplete");
});

it("does not promote a tangential meeting at a cell endpoint to a transverse crossing", () => {
  const result = run(curve("t^2-1", "t*(t^2-1)^2"));
  expect(result).toMatchObject({ status: "incomplete", rows: [] });
  expect(diagnosticCodes(result)).toContain("unresolved-candidate");
});

it("marks ambiguous retracing and excludes a known off-grid domain hole from crossing evidence", () => {
  const retraced = run(curve("t^2", "0"));
  expect(retraced).toMatchObject({ status: "incomplete", rows: [] });
  expect(diagnosticCodes(retraced)).toContain("possible-retracing");

  const shifted = "(t-.137)", x = `${shifted}^2-1`;
  // The missing right branch value is otherwise visually indistinguishable from the crossing.
  const holed = run(curve(x, `${shifted}*(${x})+0/(t-1.137)`));
  expect(holed).toMatchObject({ status: "incomplete", rows: [] });
  expect(diagnosticCodes(holed)).toContain("possible-domain-boundary");
});
