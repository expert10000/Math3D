import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, computeGraphReport,
  analyzeGraph2DCriticalPoints, graph2DPublicationAnalysisTable, graphReportWorkspaceResults, parseProjectGraphReport,
  Graph2DPointTableStore, graph2DPointDomain, type GraphReportSettings } from "@math3d/core";
const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
const bounds = (min = -2, max = 2) => ({ min, max, includeMin: true, includeMax: true });
const settings: GraphReportSettings = { min: -1, max: 1, fixedX: 1, tolerance: 1e-6, maxEvaluations: 12000,
  secondObjectId: "", parameter: "a", parameterMin: -1, parameterMax: 1, samples: 3 };
const create = (action: Parameters<typeof applyGraph2DAuthoring>[1], base = createEmptyGraph2DDocument("report-analysis")) =>
  createGraph2DDocument({ ...applyGraph2DAuthoring(base, action), stableKey: "report-analysis" });
const explicit = (expression: string) => create({ type: "create", draft: { label: "Function", expression, domain: bounds(), style } });
it("computes first/second derivatives and interval behavior through existing source kernels", () => {
  const document = explicit("x^3"), id = document.source.objects[0]!.id;
  const derivatives = computeGraphReport(document, id, "derivatives", settings);
  expect(derivatives.rows.map(row => row[2])).toEqual([3, 6]);
  expect(derivatives.targets[0]?.point).toEqual({ x: 1, y: 1 });
  const square = explicit("x^2"), intervals = computeGraphReport(square, square.source.objects[0]!.id, "intervals", settings);
  expect(intervals.rows.some(row => row[2] === "decreasing")).toBe(true);
  expect(intervals.rows.some(row => row[2] === "increasing")).toBe(true);
  expect(intervals.rows.every(row => row[3] === "up")).toBe(true);
  expect(computeGraphReport(document, id, "derivatives", { ...settings, fixedX: 10 }).status).toBe("incomplete");
});
it("measures parametric traversal and checks parametric/polar differentials at an authored coordinate", () => {
  const document = create({ type: "create-parametric", draft: { label: "Circle", xExpression: "cos(t)", yExpression: "sin(t)", domain: bounds(0, 2 * Math.PI), style } });
  const id = document.source.objects[0]!.id;
  const differential = computeGraphReport(document, id, "differential", { ...settings, fixedX: 0 });
  expect(differential.rows[0]![3]).toBeCloseTo(1); expect(differential.rows[0]![4]).toBeCloseTo(1);
  const length = computeGraphReport(document, id, "parametric-length", { ...settings, min: 0, max: 2 * Math.PI });
  expect(length.rows[0]![2]).toBeCloseTo(2 * Math.PI, 6);
  const limited = computeGraphReport(document, id, "parametric-length", { ...settings, maxEvaluations: 32 });
  expect(limited.status).toBe("incomplete"); expect(limited.rows[0]![2]).toBeNull();
  const polar = create({ type: "create-polar", draft: { label: "Polar ring", rExpression: "2", domain: bounds(0, 2 * Math.PI), style } });
  const a = computeGraphReport(polar, polar.source.objects[0]!.id, "differential", { ...settings, fixedX: 0 });
  expect(a.rows[0]![4]).toBeCloseTo(.5);
});
it("fits only original checked data and retains coefficients, fit metrics and residual source rows", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ id: `row_${i + 1}`, x: i / 10, y: 1 + 2 * i / 10 }));
  const store = new Graph2DPointTableStore(), table = store.publish(rows);
  const document = create({ type: "create-point-series", draft: { label: "Measurements", table, domain: graph2DPointDomain(rows), mode: "points", style } });
  const id = document.source.objects[0]!.id, result = computeGraphReport(document, id, "regression", settings, rows);
  expect(result.rows).toHaveLength(20); expect(Math.abs(result.rows[5]![4] as number)).toBeLessThan(1e-10);
  expect(result.warnings.some(w => w.includes("R²=1"))).toBe(true);
  expect(result.targets[0]!.point).toEqual({ x: 0, y: 1 });
  expect(computeGraphReport(document, id, "regression", settings).status).toBe("unsupported");
  expect(() => computeGraphReport(document, id, "regression", settings, rows.map(r => ({ ...r, y: 99 })))).toThrow(/checksum/);
});
it("retains integration stops and interpolated event brackets; phase scans retain local equilibrium qualifications", () => {
  const document = create({ type: "create-time-ode", draft: { label: "Ramp", expression: "1", domain: bounds(), stateDomain: bounds(-5, 5), seed: { t: 0, x: 0 }, style } });
  const result = computeGraphReport(document, document.source.objects[0]!.id, "ode", { ...settings, eventLevel: .5 });
  const event = result.rows.find(row => row[0] === "Crossing estimate");
  expect(event?.[2]).toBeCloseTo(.5, 5); expect(event?.[4]).toBe(.5);
  expect(result.warnings.some(w => w.includes("not a certified event-time error"))).toBe(true);
  const phase = create({ type: "create-phase-portrait", draft: { label: "Center", xDerivative: "y", yDerivative: "-x", domain: bounds(), yDomain: bounds(), timeSpan: 7, seeds: [{ x: 1, y: 0 }], style } });
  const scan = computeGraphReport(phase, phase.source.objects[0]!.id, "ode", { ...settings, min: -2, max: 2 });
  expect(scan.rows.some(row => row[0] === "Equilibrium" && Math.abs(row[3] as number) < 1e-5 && Math.abs(row[4] as number) < 1e-5)).toBe(true);
  expect(scan.warnings.some(w => w.includes("do not prove nonlinear stability"))).toBe(true);
});
it("sweeps bounded measurements across saved parameters without plotting incomplete samples as complete", () => {
  const withParameter = create({ type: "parameter-create", draft: { name: "a", value: 0, min: -1, max: 1, step: .1, unit: "s" } });
  const document = create({ type: "create", draft: { label: "Scaled square", expression: "a*x^2", domain: bounds(), style } }, withParameter);
  const r = computeGraphReport(document, document.source.objects[0]!.id, "sweep-metrics", { ...settings, sweepMetric: "integral" });
  expect(r.rows[0]![1]).toBeCloseTo(-2 / 3, 5); expect(r.rows.at(-1)![1]).toBeCloseTo(2 / 3, 5);
  expect(r.rows).toHaveLength(3);
});
it("imports current workspace results for publication, rejects stale sources, and preserves incomplete status", () => {
  const document = explicit("x^2"), id = document.source.objects[0]!.id;
  const a = analyzeGraph2DCriticalPoints({ document, objectId: id, maxEvaluations: 32 });
  const table = graph2DPublicationAnalysisTable(a), cards = graphReportWorkspaceResults(document, [table], settings);
  expect(cards).toHaveLength(1); expect(cards[0]!.status).toBe("incomplete"); expect(cards[0]!.operation).toBe("workspace");
  expect(graphReportWorkspaceResults({ ...document, identity: { ...document.identity, revision: 99 } }, [table], settings)).toHaveLength(0);
  const report = { format: "math3d.graph-report.v1", id: "report", name: "Workspace evidence", createdAt: 1, source: document.identity,
    settings, plan: { scope: "selected", objectIds: [id], operations: ["derivatives", "intervals", "differential", "parametric-length", "regression", "ode", "sweep-metrics"] }, results: cards,
    figure: null, units: { x: "unspecified", y: "unspecified" }, layout: { title: "Evidence", annotation: "", orientation: "portrait", resultIds: [cards[0]!.id] } };
  expect(parseProjectGraphReport(report).results).toHaveLength(1);
});
