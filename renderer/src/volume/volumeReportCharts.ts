import type { VolumeScientificReport } from "./volumeScientificReport";

type ChartValue = { label: string; value: number; color?: string };
type ChartBase = { id: string; title: string; unit: string; note: string };
export type VolumeReportChart = ChartBase & (
  | { kind: "bars"; values: ChartValue[] }
  | { kind: "composition"; values: ChartValue[] }
  | { kind: "ranges"; values: { label: string; min: number; mean: number; max: number }[] }
  | { kind: "tiles"; values: { label: string; value: number | boolean | null; unit?: string; tone?: "good" | "warning" }[] }
);
const palette = ["#159a95", "#457cab", "#c78c42", "#8770b2", "#b85c76", "#4e8d6b", "#578a99", "#a58264"];
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const object = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === "object" && !Array.isArray(value)
  ? value as Record<string, unknown> : null;
const hexColor = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

/** Visuals consume only qualified summary measurements, never live buffers or hidden stale payloads. */
export function volumeReportCharts(report: VolumeScientificReport): VolumeReportChart[] {
  if (report.publication.assessment.status !== "recorded" || !["current", "snapshot", "detached"].includes(report.qualification.status)) return [];
  const charts: VolumeReportChart[] = [];
  const row = (name: string) => report.measurements.find(item => item.quantity === name);
  const number = (name: string) => { const value = row(name)?.value; return finite(value) ? value : null; };
  const count = (name: string) => { const value = number(name); return value !== null && value >= 0 && Number.isSafeInteger(value) ? value : null; };
  const bars = (id: string, title: string, unit: string, values: { label: string; value: unknown; color?: string }[], note: string) => {
    const valid = values.filter((value): value is ChartValue => finite(value.value));
    if (valid.length) charts.push({ kind: "bars", id, title, unit, values: valid, note });
  };
  const composition = (id: string, title: string, values: ChartValue[], note: string) => {
    if (values.length && values.every(value => finite(value.value) && value.value >= 0 && Number.isSafeInteger(value.value)) &&
      Number.isSafeInteger(values.reduce((sum, value) => sum + value.value, 0)))
      charts.push({ kind: "composition", id, title, unit: "count", values, note });
  };
  const ranges = (id: string, title: string, names: { label: string; min: string; mean: string; max: string }[], note: string) => {
    const groups = new Map<string, { label: string; min: number; mean: number; max: number }[]>();
    for (const name of names) {
      const min = number(name.min), mean = number(name.mean), max = number(name.max);
      const unit = row(name.mean)?.unit;
      if (min === null || mean === null || max === null || unit === undefined || row(name.min)?.unit !== unit || row(name.max)?.unit !== unit || min > mean || mean > max) continue;
      const entries = groups.get(unit) ?? []; entries.push({ label: name.label, min, mean, max }); groups.set(unit, entries);
    }
    let index = 0;
    for (const [unit, values] of groups) charts.push({ kind: "ranges", id: index++ === 0 ? id : `${id}-${index}`, title, unit, values, note });
  };
  const kind = report.result.kind;
  if (kind === "comparison") {
    const finitePairs = count("Finite pairs"), missing = count("Missing pairs"), changed = count("Changed voxels");
    const threshold = report.result.parameters.threshold;
    const thresholdNote = finite(threshold) ? ` Recorded threshold: ${threshold} ${row("Mean signed difference")?.unit ?? ""}.` : "";
    if (finitePairs !== null && finitePairs > 0 && changed !== null && changed <= finitePairs) composition("comparison-change", "Changed vs unchanged", [
      { label: "Changed", value: changed, color: "#c78c42" }, { label: "Unchanged", value: finitePairs - changed, color: "#159a95" },
    ], `Shares use finite A/B pairs only. Changed means |B − A| exceeds the recorded threshold.${thresholdNote}`);
    if (finitePairs !== null && missing !== null) composition("comparison-coverage", "Pair coverage", [
      { label: "Finite pairs", value: finitePairs, color: "#457cab" }, { label: "Missing pairs", value: missing, color: "#b7c5cf" },
    ], "Missing pairs are excluded from difference metrics.");
    const unit = row("Mean signed difference")?.unit;
    if (finitePairs !== null && finitePairs > 0 && unit !== undefined) bars("comparison-errors", "Difference magnitudes", unit, [
      ["Signed mean Δ", "Mean signed difference"], ["Mean |Δ|", "Mean absolute difference"], ["RMSE", "rmse"], ["Maximum |Δ|", "linfinity"],
    ].filter(([, key]) => row(key)?.unit === unit).map(([label, key]) => ({ label, value: number(key) })), "Δ = B − A. Bars share one value-unit scale and a zero reference; L1 and L2 sums are kept in the table.");
    const correlation = number("Correlation");
    if (correlation !== null) charts.push({ kind: "tiles", id: "comparison-correlation", title: "Relationship", unit: "", note: "Producer-recorded correlation across finite pairs; it does not establish agreement.",
      values: [{ label: "Correlation", value: correlation, unit: "dimensionless" }] });
  }
  if (kind === "segmentation" || kind === "threshold-region") {
    const segmentation = kind === "segmentation";
    const raw = segmentation ? report.measurements.filter(item => /^Label \d+$/.test(item.quantity)).map(item => item.value)
      : row("Connected regions (first 64)")?.value;
    const total = count(segmentation ? "Labeled voxels" : "Selected voxels");
    if (Array.isArray(raw) && total !== null) {
      const labels = raw.map(object).filter((value): value is Record<string, unknown> => !!value &&
        finite(value.voxelCount) && value.voxelCount >= 0 && Number.isSafeInteger(value.voxelCount) && finite(value.label));
      const sorted = labels.slice().sort((a, b) => (b.voxelCount as number) - (a.voxelCount as number));
      const values = sorted.slice(0, 8).map((value, index) => ({
        label: typeof value.name === "string" ? value.name : `${segmentation ? "Label" : "Region"} ${value.label}`,
        value: value.voxelCount as number, color: hexColor(value.color, palette[index % palette.length]),
      }));
      const remainder = total - values.reduce((sum, value) => sum + value.value, 0);
      if (remainder >= 0) {
        if (remainder > 0) values.push({ label: "Other", value: remainder, color: "#9baebc" });
        if (!values.length && total === 0) values.push({ label: "Selected voxels", value: 0, color: "#159a95" });
        composition(segmentation ? "segmentation-labels" : "threshold-components", segmentation ? "Label occupancy" : "Connected-region occupancy", values,
          "Shares use all labeled/selected voxels. Up to eight largest retained details are shown; Other includes all remaining voxels. These are voxel counts, not exact continuum volumes.");
      }
    }
  }
  if (kind === "derivative-fields") {
    const names = (labels: string[]) => labels.map(label => ({ label, min: `${label} minimum`, mean: `${label} mean`, max: `${label} maximum` }));
    ranges("derivative-gradient", "Gradient ranges", names(["Gradient magnitude", "Gradient x", "Gradient y", "Gradient z"]),
      "Line: minimum to maximum. Dot: mean. Finite samples passing the derivative validity mask; all rows share the displayed unit.");
    ranges("derivative-hessian", "Hessian and Laplacian ranges", names(["Laplacian", "Hessian xx", "Hessian yy", "Hessian zz", "Hessian xy", "Hessian xz", "Hessian yz"]),
      "Line: minimum to maximum. Dot: mean. Second derivatives use their own scale and units; zero is shown explicitly.");
    const valid = count("Valid derivative samples"), excluded = count("Excluded derivative samples");
    if (valid !== null && excluded !== null) composition("derivative-coverage", "Derivative coverage", [
      { label: "Valid", value: valid, color: "#159a95" }, { label: "Excluded", value: excluded, color: "#b7c5cf" },
    ], "Validity applies jointly to recorded gradient and Hessian samples. Excluded samples do not enter field statistics.");
  }
  if (kind.startsWith("derived:")) {
    const area = number("surfaceArea"), volume = number("enclosedVolume");
    if (area !== null || volume !== null) charts.push({ kind: "tiles", id: "derived-geometry", title: "Geometry measurements", unit: "", values: [
      { label: "Surface area", value: area, unit: row("surfaceArea")?.unit }, { label: "Enclosed volume", value: volume, unit: row("enclosedVolume")?.unit },
    ], note: "Area and volume retain their own units. Missing enclosed volume is unavailable, not zero; these are extracted-mesh estimates." });
    const tiles: Extract<VolumeReportChart, { kind: "tiles" }>["values"] = [];
    for (const [label, key] of [["Boundary edges", "boundaryEdgeCount"], ["Non-manifold edges", "nonManifoldEdgeCount"]]) {
      const value = count(key); if (value !== null) tiles.push({ label, value, unit: "count", tone: value === 0 ? "good" : "warning" });
    }
    const watertight = row("watertight")?.value;
    if (typeof watertight === "boolean") tiles.push({ label: "Watertight", value: watertight, tone: watertight ? "good" : "warning" });
    const components = count("connectedComponents"); if (components !== null) tiles.push({ label: "Connected components", value: components, unit: "count" });
    if (tiles.length) charts.push({ kind: "tiles", id: "derived-topology", title: "Topology checks", unit: "", values: tiles,
      note: "Producer-recorded mesh checks. Zero boundary/non-manifold edges alone do not prove a valid solid." });
    bars("derived-size", "Mesh structure", "count", [{ label: "Vertices", value: count("vertexCount") }, { label: "Faces", value: count("faceCount") }],
      "Counts describe the retained extracted mesh. Area and volume have separate units in the summary.");
  }
  if (kind === "derived") {
    const states = new Map<string, number>();
    for (const item of report.measurements) { const value = object(item.value); if (value && typeof value.state === "string") states.set(value.state, (states.get(value.state) ?? 0) + 1); }
    composition("derived-inventory", "Retained extraction states", [...states].map(([label, value], i) => ({ label, value,
      color: label === "current" ? "#159a95" : ["snapshot", "detached"].includes(label) ? "#457cab" : label === "stale" ? "#c78c42" : palette[(i + 4) % palette.length] })),
      "Inventory states describe retained records. Only each extraction's qualified report carries geometry measurements.");
  }
  if (kind === "iso-statistics") composition("iso-sides", "Samples around the iso value", [
    { label: "Below", value: count("Below") ?? NaN, color: "#457cab" }, { label: "Equal", value: count("Equal") ?? NaN, color: "#c78c42" }, { label: "Above", value: count("Above") ?? NaN, color: "#159a95" },
  ], "Finite samples only. Equality uses the recorded sampled values; this is not an enclosed-volume estimate.");
  if (kind === "critical-points") composition("critical-types", "Critical candidate classes", ["minimum-candidate", "maximum-candidate", "saddle-candidate", "degenerate"].map((label, i) => ({ label, value: count(label) ?? NaN, color: palette[i] })),
    "Counts of sampled candidates for the classification method recorded in this report.");
  if (kind === "slices") ranges("slice-ranges", "Orthogonal slice ranges", ["x", "y", "z"].map(axis => ({ label: `${axis.toUpperCase()} slice`, min: `${axis} min`, mean: `${axis} mean`, max: `${axis} max` })),
    "Line: minimum to maximum. Dot: mean. Each row summarizes its own recorded pane index, not the whole volume.");
  if (kind === "sampling") {
    const dimensions = row("dimensions")?.value;
    if (Array.isArray(dimensions)) bars("sampling-dimensions", "Grid dimensions", "samples", ["X", "Y", "Z"].map((label, i) => ({ label,
      value: finite(dimensions[i]) && Number.isSafeInteger(dimensions[i]) && dimensions[i] > 0 ? dimensions[i] : null })), "Recorded samples along each grid axis.");
  }
  if (kind === "probes") {
    const current = count("Current pinned probes"), historical = count("Historical probes withheld");
    if (current !== null && historical !== null) composition("probe-evidence", "Pinned probe evidence", [
      { label: "Current probes", value: current, color: "#159a95" }, { label: "Historical readings withheld", value: historical, color: "#c78c42" },
    ], "Counts describe retained probe records; historical readings remain withheld.");
  }
  if (kind === "sdf") {
    const sign = object(row("sign")?.value);
    if (sign) {
      const values: Extract<VolumeReportChart, { kind: "tiles" }>["values"] = [];
      for (const [label, key] of [["Watertight source", "watertight"], ["Producer sign reliability", "reliable"]]) {
        const value = sign[key]; if (typeof value === "boolean") values.push({ label, value, tone: value ? "good" : "warning" });
      }
      for (const [label, key] of [["Boundary edges", "boundaryEdgeCount"], ["Non-manifold edges", "nonManifoldEdgeCount"]]) {
        const value = sign[key]; if (finite(value) && value >= 0 && Number.isSafeInteger(value)) values.push({ label, value, unit: "count", tone: value === 0 ? "good" : "warning" });
      }
      if (values.length) charts.push({ kind: "tiles", id: "sdf-sign", title: "Source-bound sign checks", unit: "", values,
        note: "Qualified producer sign evidence. These source-mesh checks do not prove distance-field accuracy." });
    }
  }
  if (kind === "diagnostics") {
    const memory = object(row("Memory plan")?.value);
    if (memory) bars("diagnostic-memory", "Memory estimates", "MiB", [["Input", "inputBytes"], ["Output", "outputBytes"], ["Transfer", "transferBytes"], ["Peak working set", "peakWorkingSetBytes"]]
      .map(([label, key]) => ({ label, value: finite(memory[key]) && memory[key] >= 0 ? memory[key] / 1048576 : null })), "Independent runtime-plan estimates, not additive parts or measured process memory. 1 MiB = 1,048,576 bytes.");
  }
  if (kind === "history") bars("history-counts", "Retained workspace counts", "count", [["Undo depth", "undoDepth"], ["Redo depth", "redoDepth"], ["Analysis records", "analysisRecords"], ["Comparison records", "comparisonRecords"]]
    .map(([label, key]) => ({ label, value: count(key) })), "Snapshot counts only; these bars do not show a time series or historical trends.");
  return charts;
}

export const VOLUME_REPORT_CHART_STYLES = `
.volume-report-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px;min-width:0}
.volume-report-data-chart{margin:0;min-width:0;padding:18px;border:1px solid #dce8ed;border-radius:10px;background:linear-gradient(180deg,#f9fcfd,#eff7f7);color:#24495d;align-content:start;break-inside:avoid;font-family:inherit}
.volume-report-data-chart figcaption{margin-bottom:16px}.volume-report-data-chart figcaption>span{display:block;font-size:9px;line-height:1.5;font-weight:750;letter-spacing:.1em;color:#21828b;text-transform:uppercase}.volume-report-data-chart h4{margin:4px 0 0;font-family:inherit;font-size:15px;font-weight:700;line-height:1.3;letter-spacing:-.02em;color:#21495d}
.vr-chart-row{margin:13px 0}.vr-chart-row-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:11px;line-height:1.6}.vr-chart-row-head>span{font-weight:550}.vr-chart-row-head>strong{font-size:10px;font-weight:650;font-variant-numeric:tabular-nums}.vr-chart-row-head small{font-weight:400;color:#607989}
.vr-chart-track{height:13px;position:relative;background:#e2ecf0;border-radius:4px;margin-top:5px;overflow:hidden}.vr-chart-track>i{position:absolute;height:100%;border-radius:3px;background:#159a95}.vr-chart-track>.vr-chart-zero{position:absolute;width:1px;top:0;bottom:0;background:#57788d;z-index:2}.vr-chart-track>.vr-chart-dot{position:absolute;top:3px;width:7px;height:7px;margin-left:-3.5px;border:1.5px solid white;border-radius:50%;background:#143c52;z-index:3}.vr-chart-range{height:17px;overflow:visible}.vr-chart-range>i{height:5px;top:6px;min-width:1px}.vr-chart-range>.vr-chart-dot{top:5px}
.vr-chart-axis{display:flex;justify-content:space-between;gap:12px;color:#627c8d;font-size:9px;font-variant-numeric:tabular-nums;margin-top:9px}.vr-chart-note{font-size:10px!important;line-height:1.7;color:#627c8d;margin:13px 0 0!important}
.vr-chart-stack{display:flex;height:23px;border-radius:5px;overflow:hidden;background:#e2ecf0;margin:8px 0 13px}.vr-chart-stack>i{display:block;min-width:0;height:100%;border-right:1px solid #ffffff99}.vr-chart-stack>i:last-child{border:0}.vr-chart-total{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:12px;font-size:10px;color:#607989}.vr-chart-total strong{font-size:24px;font-weight:650;letter-spacing:-.04em;color:#163f53;font-variant-numeric:tabular-nums}
.vr-chart-legend{list-style:none;padding:0!important;margin:0!important;display:grid;gap:8px}.vr-chart-legend li{display:flex;align-items:baseline;gap:7px;font-size:11px;margin:0!important;line-height:1.5;color:#36566b}.vr-chart-legend i{width:7px;height:7px;flex:none;border-radius:2px}.vr-chart-legend span{flex:1;min-width:0;overflow-wrap:anywhere}.vr-chart-legend strong{font-weight:650;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap}.vr-chart-legend small{display:inline-block;min-width:45px;text-align:right;font-size:9px;font-weight:400;color:#607989}
.vr-chart-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.vr-chart-tile{padding:12px;background:white;border:1px solid #dce7ed;border-top:3px solid #8da7b7;border-radius:6px;min-width:0}.vr-chart-tile[data-tone=good]{border-top-color:#159a95}.vr-chart-tile[data-tone=warning]{border-top-color:#c78c42}.vr-chart-tile span{display:block;font-size:10px;color:#607989}.vr-chart-tile strong{display:block;font-size:23px;line-height:1.3;letter-spacing:-.03em;color:#1b4459;margin:6px 0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.vr-chart-tile small{font-size:9px;color:#607989}
@media(max-width:500px){.volume-report-data-chart{padding:14px}.volume-report-data-chart h4{font-size:14px}.vr-chart-row-head{gap:4px}.vr-chart-row-head>strong{font-size:10px}}
@media print{.volume-report-charts{grid-template-columns:1fr}.volume-report-data-chart{break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
`;

const escape = (value: unknown) => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const format = (value: number) => value !== 0 && (Math.abs(value) < .0001 || Math.abs(value) >= 1e9) ? value.toExponential(4)
  : value.toLocaleString("en-US", Number.isSafeInteger(value) ? {} : { maximumSignificantDigits: 6 });
const share = (value: number, total: number) => !total ? "—" : value > 0 && value / total * 100 < .1 ? "&lt;0.1%" : `${(value / total * 100).toFixed(1)}%`;
const percent = (value: number) => Math.max(0, Math.min(100, value)).toFixed(5);

/** All text is escaped; only validated finite values and hex colors become style attributes. Shared by UI and standalone HTML. */
export function volumeReportChartsHtml(charts: readonly VolumeReportChart[]): string {
  return `<div class="volume-report-charts">${charts.map(chart => {
    let body = "";
    if (chart.kind === "tiles") body = `<div class="vr-chart-tiles">${chart.values.map(value => `<div class="vr-chart-tile" data-tone="${value.tone === "good" ? "good" : value.tone === "warning" ? "warning" : "neutral"}"><span>${escape(value.label)}</span><strong>${value.value === null ? "Unavailable" : typeof value.value === "boolean" ? value.value ? "Yes" : "No" : escape(format(value.value))}</strong><small>${escape(value.unit ?? "recorded check")}</small></div>`).join("")}</div>`;
    else if (chart.kind === "composition") {
      const total = chart.values.reduce((sum, value) => sum + value.value, 0);
      body = `<div class="vr-chart-total"><span>Total counted</span><strong>${escape(format(total))}</strong></div><div class="vr-chart-stack" aria-hidden="true">${chart.values.map((value, i) => value.value > 0 ? `<i style="width:${percent(total ? value.value / total * 100 : 0)}%;background:${hexColor(value.color, palette[i % palette.length])}"></i>` : "").join("")}</div>
        <ul class="vr-chart-legend">${chart.values.map((value, i) => `<li><i aria-hidden="true" style="background:${hexColor(value.color, palette[i % palette.length])}"></i><span>${escape(value.label)}</span><strong>${escape(format(value.value))}<small>${share(value.value, total)}</small></strong></li>`).join("")}</ul>${total === 0 ? '<p class="vr-chart-note">No counted samples in this result.</p>' : ""}`;
    } else {
      const minima = chart.values.map(value => "value" in value ? value.value : value.min);
      const maxima = chart.values.map(value => "value" in value ? value.value : value.max);
      let low = Math.min(0, ...minima), high = Math.max(0, ...maxima);
      const padded = low === high;
      if (padded) { low = chart.kind === "ranges" || !["count", "samples", "MiB"].includes(chart.unit) ? -1 : 0; high = 1; }
      // Scaling first also keeps a finite domain when valid endpoints span opposite extremes.
      const magnitude = Math.max(Math.abs(low), Math.abs(high), Number.MIN_VALUE);
      const span = high / magnitude - low / magnitude;
      const position = (value: number) => (value / magnitude - low / magnitude) / span * 100;
      const zero = position(0);
      body = chart.values.map(value => {
        const range = "min" in value;
        const start = range ? position(value.min) : Math.min(zero, position(value.value));
        const end = range ? position(value.max) : Math.max(zero, position(value.value));
        const label = range ? `${format(value.min)} … ${format(value.max)} · mean ${format(value.mean)}` : format(value.value);
        return `<div class="vr-chart-row"><div class="vr-chart-row-head"><span>${escape(value.label)}</span><strong>${escape(label)} <small>${escape(chart.unit)}</small></strong></div>
          <div class="vr-chart-track${range ? " vr-chart-range" : ""}" aria-hidden="true"><span class="vr-chart-zero" style="left:${percent(zero)}%"></span><i style="left:${percent(start)}%;width:${percent(end - start)}%;background:${hexColor("color" in value ? value.color : undefined, "#159a95")}"></i>${range ? `<span class="vr-chart-dot" style="left:${percent(position(value.mean))}%"></span>` : ""}</div></div>`;
      }).join("") + `<div class="vr-chart-axis"><span>${escape(format(low))}</span><span>${padded ? "Zero values · padded scale" : "Zero reference"} · ${escape(chart.unit || "recorded unit")}</span><span>${escape(format(high))}</span></div>`;
    }
    return `<figure class="volume-report-data-chart" data-testid="volume-report-chart-${escape(chart.id)}"><figcaption><span>RECORDED VISUAL SUMMARY</span><h4>${escape(chart.title)}</h4></figcaption>${body}<p class="vr-chart-note">${escape(chart.note)}</p></figure>`;
  }).join("")}</div>`;
}
