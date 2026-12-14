import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { adaptDenseGridVolume } from "./infrastructure";
import { createVolumeAnalysisResultStore, publishVolumeAnalysis, runVolumeAnalysis } from "./analysis";
import { createVolumeTypedArrayStore } from "./typedArrayStore";
import { createVolumeScientificReport, volumeScientificReportCsv, volumeScientificReportHtml,
  volumeWorkspaceReportJson, volumeWorkspaceReportCsv, volumeWorkspaceReportHtml } from "./volumeScientificReport";
import { VolumeReportsPanel } from "../components/VolumeReportsPanel";

const grid = { dims: [4, 4, 4] as [number, number, number], scalars: Float32Array.from({ length: 64 }, (_, i) => i) };
const volume = adaptDenseGridVolume({ id: "report", label: "<Field>", sourceLabel: "fixture",
  dataset: { kind: "volume", grid }, grid, tracker: new Map(), now: 1 });
const buffers = createVolumeTypedArrayStore();
const summary = runVolumeAnalysis({ volume, grid, store: buffers, threshold: 10, isoValue: 20, now: 2 });
const store = publishVolumeAnalysis(createVolumeAnalysisResultStore(), volume, summary, 3);
const settings = { threshold: 10, isoValue: 20 };
const entries = Object.entries(store.entries);
const report = (index = 0, source = volume, options = settings) =>
  createVolumeScientificReport(store, source, entries[index][1], entries[index][0], options);

describe("Volume scientific reports", () => {
  it("summarizes retained gradient and Hessian components using the validity mask", () => {
    const derivatives = createVolumeScientificReport(store, volume, entries[1][1], entries[1][0], settings, ref => buffers.get(ref));
    expect(derivatives.measurements.find(row => row.quantity === "Gradient x mean")?.value).toBe(1);
    expect(derivatives.measurements.find(row => row.quantity === "Gradient y mean")?.value).toBe(4);
    expect(derivatives.measurements.find(row => row.quantity === "Gradient z mean")?.value).toBe(16);
    expect(derivatives.maps).toHaveLength(6);
    expect(volumeScientificReportHtml(derivatives)).toContain('data-testid="volume-report-map-laplacian-xy"');
    const old = createVolumeScientificReport(store, { ...volume, state: "stale" }, entries[1][1], entries[1][0], settings, ref => buffers.get(ref));
    expect(old.maps).toBeUndefined();
    expect(derivatives.measurements.find(row => row.quantity === "Laplacian mean")?.value).toBe(0);
    expect(derivatives.measurements.find(row => row.quantity === "Hessian xy mean")?.value).toBe(0);
    expect(JSON.stringify(derivatives)).not.toContain('"handle"');
    expect(report(3).measurements.find(row => row.quantity === "Gradient tolerance")?.value).toBe(0.001);
    const unavailable = createVolumeScientificReport(store, volume, entries[1][1], entries[1][0], settings, () => null);
    expect(unavailable.warnings.join()).toContain("numerical field statistics are omitted");
  });
  it("embeds matching current views safely and withholds mismatched or historical visual evidence", () => {
    const current = report();
    const visualEvidence = { sourceKey: current.source.key, capturedAt: 123,
      views: [{ label: "XY <view>", image: "data:image/png;base64,AA==", width: 10, height: 10 }] };
    expect(volumeScientificReportHtml({ ...current, visualEvidence })).toContain('data-testid="volume-report-view-evidence"');
    expect(volumeScientificReportHtml({ ...current, visualEvidence })).toContain("XY &lt;view&gt;");
    for (const changed of [{ ...visualEvidence, sourceKey: "another" },
      { ...visualEvidence, views: [{ ...visualEvidence.views[0], image: '" onerror="alert(1)' }] }]) {
      expect(volumeScientificReportHtml({ ...current, visualEvidence: changed })).not.toContain('data-testid="volume-report-view-evidence"');
    }
    expect(volumeScientificReportHtml({ ...current, qualification: { status: "historical", reason: "old" }, visualEvidence }))
      .not.toContain('data-testid="volume-report-view-evidence"');
  });
  it("reports all five computations with methods and reproducible settings, without managed buffers", () => {
    expect(entries).toHaveLength(5);
    for (let i = 0; i < entries.length; i++) {
      const current = report(i);
      expect(current.qualification.status).toBe("current");
      expect(current.publication.assessment.status).toBe("recorded");
      expect(current.measurements.length).toBeGreaterThan(0);
      expect(current.result.parameters.dimensions).toEqual([4, 4, 4]);
      expect(JSON.stringify(current)).not.toContain('"handle"');
    }
    expect(report().measurements.find(row => row.quantity === "Mean")?.value).toBe(31.5);
    expect(report(2).warnings.join()).toContain("grid estimates");
    expect(report(3).warnings.join()).toContain("not certified");
    expect(report(3).method).toContain("eigenvalue signs of the full world-space Hessian");
    expect(report(3).measurements).toContainEqual({ quantity: "Relative eigenvalue tolerance", value: 1e-6, unit: "dimensionless" });
  });
  it("keeps the recorded method of legacy diagonal-sign results", () => {
    const [key, result] = entries[3];
    const legacy = { ...result, payload: { criticalPoints: summary.criticalPoints } };
    const report = createVolumeScientificReport(store, volume, legacy, key, settings);
    expect(report.method).toContain("Hessian diagonal signs");
    expect(report.measurements.some(row => row.quantity === "Relative eigenvalue tolerance")).toBe(false);
  });
  it("withholds values from changed settings, sources, missing payloads and stale dependencies in every export", () => {
    for (const source of [ { ...volume, state: "stale" as const },
      { ...volume, identity: { ...volume.identity, volumeRevision: 2 } },
      { ...volume, identity: { ...volume.identity, sampledGridRevision: 2 } },
      { ...volume, identity: { ...volume.identity, volumeId: "another" } } ]) {
      const withheld = report(0, source);
      expect(withheld.measurements).toEqual([]);
      expect(withheld.publication.summary).toBeNull();
      expect(volumeScientificReportCsv(withheld)).not.toContain("31.5");
      expect(volumeScientificReportHtml(withheld)).not.toContain("31.5");
    }
    expect(report(0, volume, { ...settings, threshold: 11 }).qualification.status).toBe("historical");
    expect(report(0, volume, { ...settings, isoValue: 21 }).qualification.status).toBe("historical");
    for (const result of [{ ...entries[0][1], payload: null }, { ...entries[0][1], state: "error" as const },
      { ...entries[0][1], dependencies: [{ kind: "derivative-fields" as const, state: "ready" as const, resultVersion: 999 }] }]) {
      expect(createVolumeScientificReport(store, volume, result, entries[0][0], settings).publication.assessment.status).toBe("withheld");
    }
  });
  it("exports escaped printable HTML and spreadsheet-safe CSV", () => {
    const current = report();
    expect(volumeScientificReportHtml(current)).toContain("&lt;Field&gt;");
    expect(volumeScientificReportHtml(current)).toContain("@media print");
    expect(volumeScientificReportCsv(current)).toContain('"Mean (unitless)","31.5"');
    expect(volumeScientificReportCsv({ ...current, title: "=1+1" })).toContain("'=1+1");
  });
  it("exports combined reports without reviving withheld measurements", () => {
    const all = [report(), report(0, { ...volume, state: "stale" })];
    const parsed = JSON.parse(volumeWorkspaceReportJson(all));
    expect(parsed.reports).toHaveLength(2);
    expect(parsed.reports[1].measurements).toEqual([]);
    const csv = volumeWorkspaceReportCsv(all);
    expect(csv).toContain("report.1.Mean (unitless)");
    expect(csv).not.toContain("report.2.Mean (unitless)");
    const html = volumeWorkspaceReportHtml(all);
    expect(html.match(/<!doctype html>/g)).toHaveLength(1);
    expect(html).toContain('data-status="historical"');
    expect(html).toContain("&lt;Field&gt;");
  });
  it("renders measurements, empty states and publication controls", () => {
    const render = (source = volume, results = store) => renderToStaticMarkup(<VolumeReportsPanel
      volume={source} store={results} {...settings} onOpenAnalysis={() => {}} />);
    expect(render()).toContain('data-testid="volume-report-measurements"');
    expect(render()).toContain("Export report JSON");
    expect(render({ ...volume, state: "stale" })).not.toContain('data-testid="volume-report-measurements"');
    expect(render({ ...volume, state: "stale" })).not.toContain('data-testid="volume-report-highlights"');
    expect(render({ ...volume, state: "stale" })).not.toContain('data-testid="volume-report-histogram"');
    expect(render(volume, createVolumeAnalysisResultStore())).toContain("No recorded results");
    expect(render({ ...volume, identity: { ...volume.identity, volumeId: "another" } })).not.toContain('data-testid="volume-report-detail"');
  });
});
