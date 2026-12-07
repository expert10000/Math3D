import { describe, expect, it } from "vitest";
import { adaptDenseGridVolume } from "./infrastructure";
import { createVolumeAnalysisResultStore, publishVolumeAnalysis, runVolumeAnalysis } from "./analysis";
import { createVolumeTypedArrayStore } from "./typedArrayStore";
import { createVolumeScientificReport } from "./volumeScientificReport";
import { compareVolumeReportSnapshots, readVolumeReportSnapshots, saveVolumeReportSnapshot,
  serializeVolumeReportSnapshots, VOLUME_REPORT_SNAPSHOT_BYTES } from "./volumeReportSnapshots";

const tracker = new Map();
function report(offset = 0) {
  const grid = { dims: [3, 3, 3] as [number, number, number], scalars: Float32Array.from({ length: 27 }, (_, i) => i + offset) };
  const volume = adaptDenseGridVolume({ id: "snapshot-test", label: "Field", sourceLabel: "fixture", dataset: { kind: "volume", grid }, grid, tracker });
  const arrays = createVolumeTypedArrayStore(); const summary = runVolumeAnalysis({ volume, grid, store: arrays, threshold: 0, isoValue: 0 });
  const store = publishVolumeAnalysis(createVolumeAnalysisResultStore(), volume, summary);
  const [key, result] = Object.entries(store.entries).find(([, entry]) => entry.kind === "volume-statistics")!;
  return createVolumeScientificReport(store, volume, result, key, { threshold: 0, isoValue: 0 });
}
describe("Volume report snapshots", () => {
  it("keeps independent immutable captures and restores at most eight snapshots", () => {
    const source = report(); let saved = saveVolumeReportSnapshot([], source, 1);
    source.title = "Changed after saving";
    expect(saved[0].report.title).toBe("Volume statistics");
    for (let i = 2; i < 12; i++) saved = saveVolumeReportSnapshot(saved, source, i);
    expect(saved).toHaveLength(8); expect(saved[0].savedAt).toBe(11);
    expect(readVolumeReportSnapshots(serializeVolumeReportSnapshots(saved))).toEqual(saved);
  });
  it("rejects malformed or oversized local storage and oversized captures", () => {
    expect(readVolumeReportSnapshots("invalid")).toEqual([]);
    expect(readVolumeReportSnapshots(JSON.stringify({ schema: "math3d.volume-report-snapshots/v1", snapshots: [{ id: "bad", savedAt: 1, report: {} }] }))).toEqual([]);
    expect(readVolumeReportSnapshots(" ".repeat(VOLUME_REPORT_SNAPSHOT_BYTES + 1))).toEqual([]);
    const huge = { ...report(), title: "x".repeat(VOLUME_REPORT_SNAPSHOT_BYTES) };
    expect(() => saveVolumeReportSnapshot([], huge)).toThrow(/3 MiB/);
  });
  it("compares actual offset fields across source revisions without treating a changed fingerprint as a changed method", () => {
    const a = report(); const b = report(2);
    const rows = compareVolumeReportSnapshots(a, b);
    expect(a.source.volumeRevision).not.toBe(b.source.volumeRevision);
    expect(rows.find(row => row.quantity === "Mean")).toMatchObject({ a: 13, b: 15, delta: 2 });
    expect(rows.find(row => row.quantity === "Samples")?.delta).toBe(0);
  });
  it("withholds incompatible evidence and avoids undefined percentages", () => {
    const a = report(); const b = report(2);
    for (const changed of [
      { ...b, source: { ...b.source, volumeId: "another" } },
      { ...b, qualification: { status: "stale", reason: "stale" } },
      { ...b, method: "A different method" },
      { ...b, result: { ...b.result, parameters: { ...b.result.parameters, threshold: 5 } } },
    ]) expect(compareVolumeReportSnapshots(a, changed).every(row => row.delta === null)).toBe(true);
    const mismatch = { ...b, measurements: b.measurements.map(row => row.quantity === "Mean" ? { ...row, unit: "different" } : row) };
    expect(compareVolumeReportSnapshots(a, mismatch).find(row => row.quantity === "Mean")?.reason).toBe("Units differ.");
    const zero = { ...a, measurements: a.measurements.map(row => row.quantity === "Mean" ? { ...row, value: 0 } : row) };
    expect(compareVolumeReportSnapshots(zero, b).find(row => row.quantity === "Mean")).toMatchObject({ delta: 15, percent: null });
  });
});
