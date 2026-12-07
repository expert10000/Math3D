import type { VolumeScientificReport } from "./volumeScientificReport";

export const VOLUME_REPORT_SNAPSHOTS_KEY = "math3d.volume.saved-reports.v1";
export const VOLUME_REPORT_SNAPSHOT_LIMIT = 8;
export const VOLUME_REPORT_SNAPSHOT_BYTES = 3 * 1024 * 1024;
export type VolumeReportSnapshot = { id: string; savedAt: number; report: VolumeScientificReport };
export type VolumeReportDelta = { quantity: string; unit: string; a: number | null; b: number | null;
  delta: number | null; percent: number | null; reason: string };

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
export function readVolumeReportSnapshots(raw: string | null): VolumeReportSnapshot[] {
  if (!raw || new Blob([raw]).size > VOLUME_REPORT_SNAPSHOT_BYTES) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!object(parsed) || parsed.schema !== "math3d.volume-report-snapshots/v1" || !Array.isArray(parsed.snapshots)) return [];
    return parsed.snapshots.filter((entry): entry is VolumeReportSnapshot => {
      if (!object(entry) || typeof entry.id !== "string" || typeof entry.savedAt !== "number" || !Number.isFinite(entry.savedAt)) return false;
      const report = entry.report;
      return object(report) && report.schema === "math3d.volume-scientific-report/v1" && typeof report.title === "string" &&
        object(report.source) && typeof report.source.volumeId === "string" && typeof report.source.key === "string" &&
        object(report.qualification) && typeof report.qualification.status === "string" && object(report.result) &&
        object(report.result.parameters) && Array.isArray(report.result.dependencies) &&
        typeof report.result.kind === "string" && typeof report.method === "string" && Array.isArray(report.measurements) &&
        report.measurements.every(row => object(row) && typeof row.quantity === "string" && typeof row.unit === "string") &&
        Array.isArray(report.warnings) && report.warnings.every(warning => typeof warning === "string") &&
        object(report.publication) && object(report.publication.assessment);
    }).slice(0, VOLUME_REPORT_SNAPSHOT_LIMIT);
  } catch { return []; }
}
export function serializeVolumeReportSnapshots(snapshots: readonly VolumeReportSnapshot[]) {
  return JSON.stringify({ schema: "math3d.volume-report-snapshots/v1", snapshots });
}
export function saveVolumeReportSnapshot(previous: readonly VolumeReportSnapshot[], report: VolumeScientificReport, now = Date.now()) {
  const snapshot: VolumeReportSnapshot = { id: `volume-report:${now}:${globalThis.crypto.randomUUID()}`, savedAt: now,
    report: JSON.parse(JSON.stringify(report)) as VolumeScientificReport };
  const snapshots = [snapshot, ...previous].slice(0, VOLUME_REPORT_SNAPSHOT_LIMIT);
  if (new Blob([serializeVolumeReportSnapshots([snapshot])]).size > VOLUME_REPORT_SNAPSHOT_BYTES)
    throw new Error("This report exceeds the 3 MiB local snapshot limit. Turn off view images or export JSON instead.");
  while (new Blob([serializeVolumeReportSnapshots(snapshots)]).size > VOLUME_REPORT_SNAPSHOT_BYTES) snapshots.pop();
  return snapshots;
}

const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : object(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const parameters = (report: VolumeScientificReport) => JSON.stringify(canonical(Object.fromEntries(
  Object.entries(report.result.parameters).filter(([key]) => key !== "sourceFingerprint"))));
const finite = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;

/** Saved status describes evidence at capture time. Revisions may differ; method/settings/unit must agree. */
export function compareVolumeReportSnapshots(a: VolumeScientificReport, b: VolumeScientificReport): VolumeReportDelta[] {
  const reason = a.source.volumeId !== b.source.volumeId ? "Different source Volumes."
    : a.result.kind !== b.result.kind ? "Different report kinds."
    : a.qualification.status !== "current" || b.qualification.status !== "current" ||
      a.publication.assessment.status !== "recorded" || b.publication.assessment.status !== "recorded" ? "Both reports need current, recorded evidence at capture time."
    : a.method !== b.method ? "Methods differ."
    : parameters(a) !== parameters(b) ? "Analysis settings or grid dimensions differ." : "";
  const names = [...new Set([...a.measurements, ...b.measurements].filter(row => typeof row.value === "number").map(row => row.quantity))];
  return names.map(quantity => {
    const left = a.measurements.find(row => row.quantity === quantity); const right = b.measurements.find(row => row.quantity === quantity);
    const av = finite(left?.value); const bv = finite(right?.value);
    const blocked = reason || (!left || !right ? "Quantity is absent in one report." : left.unit !== right.unit ? "Units differ."
      : av == null || bv == null ? "Finite numeric values are unavailable." : !Number.isFinite(bv - av) ? "Delta exceeds the numeric range." : "");
    const delta = !blocked && av != null && bv != null ? bv - av : null;
    const percent = delta != null && av !== 0 ? delta / Math.abs(av!) * 100 : null;
    return { quantity, unit: left?.unit ?? right?.unit ?? "", a: av, b: bv, delta,
      percent: percent != null && Number.isFinite(percent) ? percent : null,
      reason: blocked || (av === 0 && delta !== 0 ? "Percentage is undefined for a zero baseline." : "Compatible recorded quantities.") };
  });
}
