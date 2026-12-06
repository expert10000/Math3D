import { describe, expect, it } from "vitest";
import { createResultPublication } from "../results/resultPublication";
import type { VolumeReportMeasurement, VolumeScientificReport } from "./volumeScientificReport";
import { volumeScientificReportHtml, volumeWorkspaceReportHtml } from "./volumeScientificReport";
import { volumeReportCharts, volumeReportChartsHtml } from "./volumeReportCharts";

const row = (quantity: string, value: unknown, unit = ""): VolumeReportMeasurement => ({ quantity, value, unit });
const report = (kind: string, measurements: VolumeReportMeasurement[]): VolumeScientificReport => ({
  schema: "math3d.volume-scientific-report/v1", title: kind,
  source: { key: "field@1", revision: "1:1", volumeId: "field", volumeRevision: 1, sampledGridRevision: 1, label: "Field", sourceLabel: "fixture" },
  qualification: { status: "current", reason: "Current" },
  result: { key: kind, kind, version: 1, state: "ready", backend: "fixture", updatedAt: 1, computeTimeMs: null, parameters: {}, dependencies: [], error: null },
  measurements, method: "Recorded fixture", warnings: [], independentCheck: "Identity only",
  publication: createResultPublication({ module: "volume", resultId: kind, source: { id: "field", revision: 1, generation: 1, hash: null },
    sourceStatus: "current", status: "recorded", reason: "Current", recordedClaim: "Fixture", independentCheck: "Identity", summary: measurements }),
});

describe("Volume report chart evidence", () => {
  it("uses finite-pair denominators and preserves signed comparison differences on a common zero scale", () => {
    const source = report("comparison", [row("Finite pairs", 100), row("Missing pairs", 20), row("Changed voxels", 25),
      row("Mean signed difference", -2, "K"), row("Mean absolute difference", 3, "K"), row("rmse", 4, "K"), row("linfinity", 10, "K"), row("Correlation", -.5)]);
    const charts = volumeReportCharts(source);
    expect(charts.find(chart => chart.id === "comparison-change")).toMatchObject({ kind: "composition", values: [{ value: 25 }, { value: 75 }] });
    expect(charts.find(chart => chart.id === "comparison-coverage")).toMatchObject({ values: [{ value: 100 }, { value: 20 }] });
    expect(charts.find(chart => chart.id === "comparison-errors")).toMatchObject({ unit: "K", values: [{ value: -2 }, { value: 3 }, { value: 4 }, { value: 10 }] });
    const html = volumeReportChartsHtml(charts);
    expect(html).toContain("25.0%");
    expect(html).toContain("left:16.66667%"); // zero in the [-2, 10] domain
    expect(html).toContain("-2");
    source.measurements = source.measurements.map(item => item.quantity === "rmse" ? { ...item, unit: "m" } : item);
    expect(volumeReportCharts(source).find(chart => chart.id === "comparison-errors")).toMatchObject({ values: [{ value: -2 }, { value: 3 }, { value: 10 }] });
  });
  it("groups omitted labels into Other using all labeled voxels, preserving safe label colors", () => {
    const source = report("segmentation", [row("Labeled voxels", 1000), ...Array.from({ length: 11 }, (_, i) => row(`Label ${i + 1}`, {
      label: i + 1, name: i === 10 ? '<img src=x onerror="bad">' : `Region ${i + 1}`, voxelCount: (i + 1) * 10, color: i === 10 ? "#1234ab" : '#000000";bad',
    }))]);
    const charts = volumeReportCharts(source);
    const chart = charts[0];
    expect(chart.id).toBe("segmentation-labels");
    if (chart.kind !== "composition") throw new Error("Expected label composition");
    expect(chart.values[0]).toMatchObject({ value: 110, color: "#1234ab" });
    expect(chart.values.at(-1)).toMatchObject({ label: "Other", value: 400 });
    expect(chart.values.reduce((sum, item) => sum + item.value, 0)).toBe(1000);
    const html = volumeReportChartsHtml(charts);
    expect(html).toContain("#1234ab"); expect(html).toContain("&lt;img"); expect(html).not.toContain("<img"); expect(html).not.toContain('";bad');
  });
  it("separates first and second derivative units and suppresses absent or invalid ranges", () => {
    const source = report("derivative-fields", [row("Valid derivative samples", 80), row("Excluded derivative samples", 20),
      row("Gradient x minimum", -4, "K/m"), row("Gradient x mean", -1, "K/m"), row("Gradient x maximum", 2, "K/m"),
      row("Hessian xx minimum", -3, "K/m²"), row("Hessian xx mean", 0, "K/m²"), row("Hessian xx maximum", 3, "K/m²"),
      row("Gradient y minimum", NaN, "K/m"), row("Gradient y mean", 1, "K/m"), row("Gradient y maximum", Infinity, "K/m")]);
    const charts = volumeReportCharts(source);
    expect(charts.find(chart => chart.id === "derivative-gradient")).toMatchObject({ unit: "K/m", values: [{ label: "Gradient x", min: -4, mean: -1, max: 2 }] });
    expect(charts.find(chart => chart.id === "derivative-hessian")).toMatchObject({ unit: "K/m²", values: [{ min: -3, mean: 0, max: 3 }] });
    expect(charts.find(chart => chart.id === "derivative-coverage")).toMatchObject({ values: [{ value: 80 }, { value: 20 }] });
    expect(volumeReportCharts(report("derivative-fields", [row("Gradient components", 3)]))).toEqual([]);
    expect(volumeReportChartsHtml(charts)).not.toMatch(/NaN|Infinity/);
    const nearZero = report("slices", [row("x min", -1e-20, "K"), row("x mean", 1e-25, "K"), row("x max", 1e-20, "K")]);
    expect(volumeReportChartsHtml(volumeReportCharts(nearZero))).toContain("1.0000e-25");
  });
  it("shows open-mesh warnings and unavailable enclosed volume without mixing area and volume units", () => {
    const source = report("derived:iso", [row("surfaceArea", 12, "m²"), row("enclosedVolume", null, "m³"), row("vertexCount", 100), row("faceCount", 160),
      row("boundaryEdgeCount", 3), row("nonManifoldEdgeCount", 0), row("connectedComponents", 2), row("watertight", false)]);
    const charts = volumeReportCharts(source);
    expect(charts.find(chart => chart.id === "derived-geometry")).toMatchObject({ kind: "tiles", values: [{ value: 12, unit: "m²" }, { value: null, unit: "m³" }] });
    expect(charts.find(chart => chart.id === "derived-topology")).toMatchObject({ values: [
      { label: "Boundary edges", value: 3, tone: "warning" }, { value: 0, tone: "good" }, { value: false, tone: "warning" }, { value: 2 },
    ] });
    expect(volumeReportChartsHtml(charts)).toContain("Unavailable");
    const snapshot = { ...source, qualification: { ...source.qualification, status: "snapshot" } };
    expect(volumeReportCharts(snapshot)).toHaveLength(3);
  });
  it("withholds charts for stale, preview, error and unavailable evidence in individual and combined HTML", () => {
    const source = report("iso-statistics", [row("Below", 98765), row("Equal", 0), row("Above", 2)]);
    for (const status of ["stale", "historical", "preview", "unavailable", "error"]) {
      expect(volumeReportCharts({ ...source, qualification: { status, reason: "Changed" } })).toEqual([]);
    }
    const withheld = { ...source, measurements: [], qualification: { status: "stale", reason: "Changed" },
      publication: { ...source.publication, assessment: { ...source.publication.assessment, status: "withheld" as const }, summary: null } };
    expect(volumeScientificReportHtml(withheld)).not.toContain('data-testid="volume-report-chart-iso-sides"');
    expect(volumeWorkspaceReportHtml([withheld])).not.toContain("98765");
    expect(volumeScientificReportHtml(source)).toContain('data-testid="volume-report-chart-iso-sides"');
  });
  it("handles zero totals, tiny shares and extreme finite values without invalid geometry or rounded counts", () => {
    const empty = report("comparison", [row("Finite pairs", 0), row("Missing pairs", 0), row("Changed voxels", 0), row("rmse", 0)]);
    const charts = volumeReportCharts(empty);
    expect(charts.some(chart => chart.id === "comparison-errors")).toBe(false);
    expect(volumeReportChartsHtml(charts)).not.toMatch(/NaN|Infinity/);
    expect(volumeReportChartsHtml(charts)).toContain("No counted samples");
    const tiny = report("iso-statistics", [row("Below", 1), row("Equal", 0), row("Above", 12345678)]);
    const html = volumeReportChartsHtml(volumeReportCharts(tiny));
    expect(html).toContain("&lt;0.1%"); expect(html).toContain("12,345,678");
    const extremes = report("slices", [row("x min", -Number.MAX_VALUE, "K"), row("x mean", 0, "K"), row("x max", Number.MAX_VALUE, "K")]);
    expect(volumeReportChartsHtml(volumeReportCharts(extremes))).not.toMatch(/NaN|Infinity/);
  });
  it("adds honest summaries for slices, regions, inventory, critical candidates, sampling, memory and history", () => {
    const cases: Array<[string, VolumeReportMeasurement[], string]> = [
      ["slices", [row("z min", -1, "K"), row("z mean", 0, "K"), row("z max", 2, "K")], "slice-ranges"],
      ["threshold-region", [row("Selected voxels", 10), row("Connected regions (first 64)", [{ label: 1, voxelCount: 6 }])], "threshold-components"],
      ["derived", [row("Retained results", 2), row("Iso 1", { state: "current" }), row("Iso 2", { state: "snapshot" })], "derived-inventory"],
      ["critical-points", [row("minimum-candidate", 1), row("maximum-candidate", 2), row("saddle-candidate", 3), row("degenerate", 4)], "critical-types"],
      ["sampling", [row("dimensions", [4, 5, 6])], "sampling-dimensions"],
      ["diagnostics", [row("Memory plan", { inputBytes: 1048576, outputBytes: 2097152, transferBytes: 3145728, peakWorkingSetBytes: 4194304 })], "diagnostic-memory"],
      ["history", [row("undoDepth", 1), row("redoDepth", 0), row("analysisRecords", 20), row("comparisonRecords", 4)], "history-counts"],
      ["probes", [row("Current pinned probes", 2), row("Historical probes withheld", 1)], "probe-evidence"],
      ["sdf", [row("sign", { reliable: true, watertight: true, boundaryEdgeCount: 0, nonManifoldEdgeCount: 0 })], "sdf-sign"],
    ];
    for (const [kind, measurements, id] of cases) expect(volumeReportCharts(report(kind, measurements))[0]?.id).toBe(id);
    expect(volumeReportCharts(report("diagnostics", cases[5][1]))[0]).toMatchObject({ unit: "MiB", values: [{ value: 1 }, { value: 2 }, { value: 3 }, { value: 4 }] });
  });
});
