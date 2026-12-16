import { isAnalysisResultCurrent } from "../analysis/resultStore";
import { createResultPublication, resultEvidenceRowsCsv } from "../results/resultPublication";
import type { VolumeAnalysisResult, VolumeAnalysisResultKind, VolumeAnalysisResultStore,
  VolumeAnalysisSummary } from "./analysis";
import { createVolumeAnalysisIdentity } from "./analysis";
import type { VolumeObject, VolumeStorageRef } from "./contracts";
import type { AnalysisParameters, AnalysisResultDependency } from "../analysis/contracts";
import type { ResultPublication } from "../results/resultPublication";
import type { VolumeAnalysisIdentity } from "./analysis";
import { volumeReportHighlights, volumeReportHistogram, volumeReportTransferPoints } from "./volumeReportPresentation";
import { volumeReportCharts, volumeReportChartsHtml, VOLUME_REPORT_CHART_STYLES } from "./volumeReportCharts";
import { volumeFieldMaps, volumeReportMapsHtml, VOLUME_REPORT_MAP_STYLES, type VolumeReportMap } from "./volumeVisualReport";
import { volumeViewEvidenceHtml, VOLUME_VIEW_EVIDENCE_STYLES, type VolumeViewEvidence } from "./volumeViewEvidence";

export const volumeReportLabels: Record<VolumeAnalysisResultKind, string> = {
  "volume-statistics": "Volume statistics", "derivative-fields": "Derivative fields",
  "threshold-region": "Threshold region", "critical-points": "Critical-point candidates",
  "iso-statistics": "Iso statistics",
};
export const volumeReportValue = (value: unknown): string => value == null ? "—"
  : typeof value === "number" ? Number.isFinite(value) ? Number(value.toPrecision(7)).toString() : String(value)
  : typeof value === "object" ? JSON.stringify(value) : String(value);
export type VolumeReportMeasurement = { quantity: string; value: unknown; unit: string };
export type VolumeReportArrayResolver = (ref: VolumeStorageRef) => ArrayLike<number> | null;
export type VolumeScientificReport = {
  schema: string; title: string; source: VolumeAnalysisIdentity;
  qualification: { status: string; reason: string };
  result: { key: string; kind: string; version: number; state: string; backend: string;
    updatedAt: number; computeTimeMs: number | null; parameters: AnalysisParameters;
    dependencies: AnalysisResultDependency<string>[]; error: string | null };
  measurements: VolumeReportMeasurement[]; method: string; warnings: string[]; independentCheck: string;
  publication: ResultPublication<unknown>;
  maps?: VolumeReportMap[];
  visualEvidence?: VolumeViewEvidence;
};

export function volumeReportStatus(store: VolumeAnalysisResultStore, volume: VolumeObject,
  result: VolumeAnalysisResult<unknown>, settings: { threshold: number; isoValue: number }) {
  const sameSource = result.identity.key === createVolumeAnalysisIdentity(volume).key && volume.state === "current" &&
    (result.parameters.sourceFingerprint == null || result.parameters.sourceFingerprint === volume.provenance.sampledGridFingerprint);
  const sameSettings = result.parameters.threshold === settings.threshold && result.parameters.isoValue === settings.isoValue;
  return !sameSource || !sameSettings ? "historical"
    : result.state !== "ready" ? result.state : !result.payload ? "unavailable"
    : !isAnalysisResultCurrent(store, result) ? "stale" : "current";
}

export function createVolumeScientificReport(store: VolumeAnalysisResultStore, volume: VolumeObject,
  result: VolumeAnalysisResult<unknown>, key: string, settings: { threshold: number; isoValue: number }, resolveArray?: VolumeReportArrayResolver) {
  const status = volumeReportStatus(store, volume, result, settings);
  const current = status === "current";
  const reason = current ? "Source revision, sampled grid, analysis settings and dependencies match."
    : "Values are withheld. Open Analysis and recompute for the current Volume and settings.";
  const measurements: VolumeReportMeasurement[] = [];
  const warnings: string[] = [];
  const maps: VolumeReportMap[] = [];
  const add = (quantity: string, value: unknown, unit = "count") => measurements.push({ quantity,
    value: typeof value === "number" && !Number.isFinite(value) ? String(value) : value, unit });
  const positionUnit = volume.spatial.positionUnits;
  let method = "No current method evidence available.";
  if (current) switch (result.kind) {
    case "volume-statistics": {
      const p = result.payload as VolumeAnalysisSummary["statistics"];
      method = "Finite scalar samples; population standard deviation; linearly interpolated sample percentiles.";
      add("Samples", p.sampleCount); add("Finite samples", p.finiteCount); add("Missing samples", p.missingCount);
      for (const [label, value] of [["Minimum", p.minimum], ["Maximum", p.maximum], ["Mean", p.mean],
        ["Standard deviation", p.standardDeviation], ...Object.entries(p.percentiles)] as const) add(label, value, p.valueUnits);
      if (p.missingCount) warnings.push("Non-finite samples are excluded from scalar statistics.");
      add("Histogram bins", p.histogram, `${p.valueUnits}; count`);
      add("Component correlations", p.componentCorrelations, "dimensionless");
      break;
    }
    case "derivative-fields": {
      const p = result.payload as VolumeAnalysisSummary["derivatives"];
      method = `${p.method.source}; order ${p.method.stencilOrder}; ${p.method.boundaryStencil} boundary stencil.`;
      add("Gradient components", 3); add("Hessian components", 6);
      const mask = resolveArray?.(p.validMask);
      if (mask && mask.length === volume.spatial.sampleCount) {
        const gradient = resolveArray?.(p.gradientMagnitude); const laplacian = resolveArray?.(p.laplacian);
        if (gradient) maps.push(...volumeFieldMaps("gradient", "Gradient magnitude", gradient, volume.spatial.dimensions,
          `${p.method.valueUnits}/${p.method.positionUnits}`, mask));
        if (laplacian) maps.push(...volumeFieldMaps("laplacian", "Laplacian", laplacian, volume.spatial.dimensions,
          `${p.method.valueUnits}/${p.method.positionUnits}²`, mask, true));
      }
      if (mask && mask.length === volume.spatial.sampleCount) {
        let valid = 0;
        for (let i = 0; i < mask.length; i++) if (mask[i]) valid++;
        add("Valid derivative samples", valid); add("Excluded derivative samples", mask.length - valid);
        const gradientUnit = `${p.method.valueUnits}/${p.method.positionUnits}`;
        const hessianUnit = `${p.method.valueUnits}/${p.method.positionUnits}²`;
        const fields: Array<[string, VolumeStorageRef, string, number, number]> = [
          ["Gradient magnitude", p.gradientMagnitude, gradientUnit, 1, 0], ["Laplacian", p.laplacian, hessianUnit, 1, 0],
          ...["x", "y", "z"].map((axis, i): [string, VolumeStorageRef, string, number, number] => [`Gradient ${axis}`, p.gradient, gradientUnit, 3, i]),
          ...["xx", "yy", "zz", "xy", "xz", "yz"].map((axis, i): [string, VolumeStorageRef, string, number, number] => [`Hessian ${axis}`, p.hessian, hessianUnit, 6, i]),
        ];
        for (const [label, ref, unit, stride, component] of fields) {
          const field = resolveArray?.(ref);
          if (!field || field.length !== mask.length * stride) { warnings.push(`${label} field is unavailable.`); continue; }
          let min = Infinity; let max = -Infinity; let mean = 0; let count = 0;
          for (let i = 0; i < mask.length; i++) if (mask[i] && Number.isFinite(field[i * stride + component])) {
            const value = field[i * stride + component];
            count++; min = Math.min(min, value); max = Math.max(max, value); mean += (value - mean) / count;
          }
          add(`${label} finite samples`, count); add(`${label} minimum`, count ? min : null, unit);
          add(`${label} maximum`, count ? max : null, unit); add(`${label} mean`, count ? mean : null, unit);
        }
      } else warnings.push("Managed derivative fields are unavailable; numerical field statistics are omitted.");
      warnings.push("Managed field buffers are not embedded or independently checked.",
        "Boundary and invalid-sample masks govern usable derivative values.");
      break;
    }
    case "threshold-region": {
      const p = result.payload as VolumeAnalysisSummary["region"];
      method = `Inclusive threshold on grid samples; ${p.neighborhood}-neighbor connected components; voxel-count volume estimate.`;
      add("Threshold low", p.threshold.low, volume.spatial.valueUnits);
      add("Threshold high", p.threshold.high, volume.spatial.valueUnits);
      add("Selected voxels", p.voxelCount); add("Physical volume", p.physicalVolume, `${positionUnit}³`);
      add("Surface contact area", p.surfaceContactArea, `${positionUnit}²`); add("Components", p.components.length);
      if (p.boundaryAreas) {
        method += " Exposed grid faces are classified by finite unselected neighbors, non-finite neighbors, or the grid exterior.";
        add("Against known unselected cells", p.boundaryAreas.known, `${positionUnit}²`);
        add("Against missing samples", p.boundaryAreas.missing, `${positionUnit}²`);
        add("At loaded grid exterior", p.boundaryAreas.exterior, `${positionUnit}²`);
        warnings.push("Exterior includes the boundary of a loaded crop.");
      }
      add("Centroid", p.centroid, positionUnit); add("Bounds", p.bounds, positionUnit);
      add("Connected regions (first 64)", p.components.slice(0, 64), `${positionUnit}; ${positionUnit}²; ${positionUnit}³`);
      if (p.components.length > 64) warnings.push(`${p.components.length - 64} component details omitted; totals cover all components.`);
      warnings.push("Volume and contact area are grid estimates, including for point-centered data; they are not exact continuum integrals.");
      break;
    }
    case "critical-points": {
      const p = result.payload as Pick<VolumeAnalysisSummary, "criticalPoints" | "criticalClassification">;
      if (p.criticalClassification?.method === "world-hessian-eigenvalue-signs") {
        method = "Interior samples with small gradient magnitude, classified by eigenvalue signs of the full world-space Hessian.";
        add("Relative eigenvalue tolerance", p.criticalClassification.relativeEigenvalueTolerance, "dimensionless");
        warnings.push("Near-zero eigenvalue signs are unresolved at the recorded fraction of the largest absolute Hessian eigenvalue.");
      } else {
        method = "Interior samples with small gradient magnitude; classification uses Hessian diagonal signs.";
        warnings.push("Recompute to classify with the full Hessian. Diagonal signs alone do not establish definiteness.");
      }
      add("Candidates", p.criticalPoints.length);
      for (const kind of ["minimum-candidate", "maximum-candidate", "saddle-candidate", "degenerate"] as const)
        add(kind, p.criticalPoints.filter(point => point.classification === kind).length);
      add("Candidate details (first 64)", p.criticalPoints.slice(0, 64), `${positionUnit}; ${volume.spatial.valueUnits}`);
      if (p.criticalPoints.length > 64) warnings.push(`${p.criticalPoints.length - 64} candidate details omitted; counts cover all candidates.`);
      if (typeof result.parameters.criticalTolerance === "number") add("Gradient tolerance", result.parameters.criticalTolerance,
        `${volume.spatial.valueUnits}/${positionUnit}`);
      else warnings.push("Search tolerance was not retained in this result.");
      warnings.push("Candidates are not certified stationary points.");
      break;
    }
    case "iso-statistics": {
      const p = result.payload as VolumeAnalysisSummary["iso"];
      method = "Finite grid samples classified against the iso value; strict sign changes counted on positive-axis edges.";
      add("Iso value", p.isoValue, volume.spatial.valueUnits); add("Finite samples", p.finiteCount);
      add("Below", p.belowCount); add("Equal", p.equalCount); add("Above", p.aboveCount); add("Crossing edges", p.crossingEdgeCount);
      warnings.push("Crossing edges exclude endpoint equalities and do not measure isosurface area or enclosed volume.");
      break;
    }
  }
  const independentCheck = "Identity, settings, result state and dependencies are checked. No independent numerical certification or proven error bound is supplied.";
  const publication = createResultPublication({ module: "volume", resultId: `${key}:v${result.resultVersion}`,
    source: { id: result.identity.volumeId, revision: result.identity.volumeRevision,
      generation: result.identity.sampledGridRevision,
      hash: typeof result.parameters.sourceFingerprint === "string" ? result.parameters.sourceFingerprint : null },
    sourceStatus: status, status: current ? "recorded" : "withheld", reason,
    recordedClaim: `${volumeReportLabels[result.kind]} was recorded by ${result.backend}.`, independentCheck,
    summary: current ? { measurements, method, warnings } : null });
  return { schema: "math3d.volume-scientific-report/v1", title: volumeReportLabels[result.kind],
    source: result.identity, qualification: { status, reason },
    result: { key, kind: result.kind, version: result.resultVersion, state: result.state,
      backend: result.backend, updatedAt: result.updatedAt, computeTimeMs: result.computeTimeMs,
      parameters: result.parameters, dependencies: result.dependencies, error: result.error },
    measurements, method, warnings, independentCheck, publication, ...(maps.length ? { maps } : {}) };
}

export function volumeScientificReportCsv(report: VolumeScientificReport) {
  return resultEvidenceRowsCsv([
    ["title", report.title], ["sourceId", report.source.volumeId], ["sourceRevision", report.source.volumeRevision],
    ["sampledGridRevision", report.source.sampledGridRevision], ["status", report.qualification.status],
    ["reason", report.qualification.reason], ["backend", report.result.backend], ["parameters", report.result.parameters],
    ["resultKey", report.result.key], ["resultVersion", report.result.version], ["recordedAt", report.result.updatedAt],
    ["computeTimeMs", report.result.computeTimeMs], ["dependencies", report.result.dependencies], ["error", report.result.error],
    ["method", report.method], ["independentCheck", report.independentCheck], ["warnings", report.warnings],
    ...report.measurements.map(row => [`${row.quantity} (${row.unit})`, row.value] as const),
  ]);
}
export function volumeScientificReportHtml(report: VolumeScientificReport) {
  const escape = (value: unknown) => volumeReportValue(value).replace(/[&<>"']/g,
    char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
  const highlights = volumeReportHighlights(report);
  const histogram = volumeReportHistogram(report);
  const colors = volumeReportTransferPoints(report);
  const charts = volumeReportCharts(report);
  const peak = Math.max(1, ...histogram.map(bin => bin.count));
  const figure = histogram.length ? `<figure><figcaption><small>SCALAR DISTRIBUTION</small><h2>Where the values fall</h2></figcaption>
    <svg viewBox="0 0 480 128" preserveAspectRatio="none" role="img" aria-label="Recorded scalar sample distribution">${[0, 1, 2, 3].map(i => `<line x1="0" x2="480" y1="${8 + i * 36}" y2="${8 + i * 36}" stroke="#dbe8ec" stroke-dasharray="3 4"/>`).join("")}
    ${histogram.map((bin, i) => `<rect x="${i * 480 / histogram.length + .5}" y="${116 - bin.count / peak * 108}" width="${Math.max(.5, 480 / histogram.length - 1)}" height="${bin.count / peak * 108}" rx="1" fill="#159a95"><title>${escape(bin.min)} to ${escape(bin.max)}: ${bin.count} samples</title></rect>`).join("")}</svg>
    <div class="chart-axis"><span>${escape(histogram[0].min)}</span><span>${histogram.length} bins · ${peak.toLocaleString()} peak count</span><span>${escape(histogram.at(-1)!.max)}</span></div></figure>`
    : colors.length ? `<figure><figcaption><small>COLOR TRANSFER</small><h2>Scalar to color</h2></figcaption><div class="transfer-strip" role="img" aria-label="Recorded normalized scalar color transfer" style="background:linear-gradient(to right,${colors.map(point => `rgb(${point.color.map(value => Math.round(value * 255)).join(" ")}) ${point.value * 100}%`).join(",")})"></div><div class="chart-axis"><span>0 · low</span><span>${colors.length} color stops</span><span>1 · high</span></div></figure>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escape(report.title)}</title><style>
    *{box-sizing:border-box}body{--accent:#23a7a4;--status:#0b7479;font:15px/1.5 system-ui;max-width:900px;margin:auto;padding:24px;color:#20354c;overflow-wrap:anywhere;background:#f4f8fb}
    header{padding:30px;border-radius:12px;background:linear-gradient(120deg,#122941,#154d59);color:#f7fcff}header small{color:#69dfd7;letter-spacing:.14em;font-size:10px;font-weight:800}h1{font-size:36px;font-weight:700;letter-spacing:-.04em;line-height:1.15;margin:12px 0}header p{margin:0;color:#c7dce5}h2{font-size:17px;letter-spacing:-.02em;color:#164b60;border-bottom:1px solid #cadbe3;padding-bottom:8px;margin-top:28px}
    .assessment{border-left:4px solid var(--accent);padding:12px;background:#edf5f7;margin:14px 0}.assessment strong{color:var(--status);text-transform:capitalize}
    [data-status=historical],[data-status=stale],[data-status=preview],[data-status=snapshot],[data-status=detached]{--accent:#e9984d;--status:#a35a1d}
    [data-status=unavailable],[data-status=error],[data-status=cancelled]{--accent:#d77878;--status:#9d3e32}
    .highlights{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:22px 0}.highlights>div{background:white;border:1px solid #dce5eb;padding:16px;border-radius:8px;min-width:0}.highlights span{display:block;color:#637c8e;font-size:11px}.highlights strong{display:block;font-size:28px;line-height:1.2;font-weight:650;letter-spacing:-.04em;color:#123e52;font-variant-numeric:tabular-nums;margin:8px 0;overflow-wrap:anywhere}.highlights small{font-size:10px;color:#879aa6}
    figure{margin:24px 0;padding:20px;border:1px solid #dce8ed;border-radius:10px;background:linear-gradient(180deg,#f9fcfd,#eff7f7);break-inside:avoid}figcaption small{font-size:9px;letter-spacing:.12em;font-weight:700;color:#21828b}figcaption h2{border:0;margin:4px 0 16px;padding:0;font-size:17px}figure svg{width:100%;max-height:180px}.chart-axis{display:flex;justify-content:space-between;gap:8px;font-size:10px;color:#6b8593}.transfer-strip{height:45px;border-radius:6px;border:1px solid #c1d1dc;margin-bottom:12px}
    table{border-collapse:collapse;table-layout:fixed;width:100%;background:white;font-size:13px}caption{text-align:left;font-weight:700;color:#164b60;padding:14px 0}td,th{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid #e2eaf0}thead th{background:#edf5f7;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#637b8c}thead th:first-child{width:34%}thead th:last-child{width:17%}tbody th{font-weight:500;color:#526e80}tbody td:nth-child(2){font-variant-numeric:tabular-nums;font-weight:600;color:#1b4459}tbody td:last-child{font-size:11px;color:#7f93a1}tbody tr:nth-child(even){background:#f8fafc}pre{white-space:pre-wrap;font-size:11px;line-height:1.7;background:#eef3f6;padding:14px;border-radius:6px}p.warning{color:#946332;border-left:2px solid #e5af69;padding:8px 12px;background:#fff8ee;font-size:12px}
    @media(max-width:600px){body{padding:12px;font-size:13px}header{padding:20px}td,th{padding:7px}h1{font-size:28px}.highlights{grid-template-columns:repeat(2,minmax(0,1fr))}.highlights strong{font-size:25px}figure{padding:14px}.chart-axis{font-size:9px}}@media print{body{padding:0;font-size:11pt;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}tr{break-inside:avoid}header{break-after:avoid}.highlights{break-inside:avoid}}
    ${VOLUME_REPORT_CHART_STYLES}${VOLUME_REPORT_MAP_STYLES}${VOLUME_VIEW_EVIDENCE_STYLES}</style></head><body data-status="${escape(report.qualification.status)}"><header><small>VOLUME / SCIENTIFIC REPORTS</small>
    <h1>${escape(report.title)}</h1><p>${escape(report.source.label)}</p></header>
    <div class="assessment"><strong>${escape(report.qualification.status)}</strong><p>${escape(report.qualification.reason)}</p></div>
    ${highlights.length ? `<div class="highlights">${highlights.map(row => `<div><span>${escape(row.quantity)}</span><strong>${escape(row.value)}</strong><small>${escape(row.unit)}</small></div>`).join("")}</div>` : ""}${figure}
    ${charts.length ? volumeReportChartsHtml(charts) : ""}
    ${["current", "snapshot", "detached"].includes(report.qualification.status) && report.maps?.length ? `<section class="volume-report-maps">${volumeReportMapsHtml(report.maps)}</section>` : ""}
    ${volumeViewEvidenceHtml(report.visualEvidence, report.source, report.qualification.status)}
    ${report.measurements.length ? `<table><caption>Measurements</caption><thead><tr><th>Quantity</th><th>Value</th><th>Unit</th></tr></thead><tbody>${report.measurements.map(row => `<tr><th scope="row">${escape(row.quantity)}</th><td>${escape(row.value)}</td><td>${escape(row.unit)}</td></tr>`).join("")}</tbody></table>` : ""}
    <h2>Methods and limitations</h2><p>${escape(report.method)}</p><p>${escape(report.independentCheck)}</p>
    ${report.warnings.map(warning => `<p class="warning">${escape(warning)}</p>`).join("")}
    <h2>Source and reproducibility</h2><p>${escape(report.source.volumeId)} · revision ${escape(report.source.volumeRevision)} · grid revision ${escape(report.source.sampledGridRevision)}</p>
    <p>${escape(report.result.backend)} · result version ${escape(report.result.version)} · ${escape(new Date(report.result.updatedAt).toISOString())}</p>
    <p>Result key: ${escape(report.result.key)} · compute time: ${escape(report.result.computeTimeMs)} ms</p><pre>${escape(report.result.parameters)}</pre>
    <h2>Dependencies</h2><pre>${escape(report.result.dependencies)}</pre>${report.result.error ? `<p>${escape(report.result.error)}</p>` : ""}</body></html>`;
}

export function volumeWorkspaceReportJson(reports: readonly VolumeScientificReport[]) {
  return JSON.stringify({ schema: "math3d.volume-workspace-report/v1", reports }, (_key, value) =>
    typeof value === "number" && !Number.isFinite(value) ? String(value) : value, 2) + "\n";
}
export function volumeWorkspaceReportCsv(reports: readonly VolumeScientificReport[]) {
  return resultEvidenceRowsCsv(reports.flatMap((report, index): Array<readonly [string, unknown]> => {
    const prefix = `report.${index + 1}`;
    return [
      [`${prefix}.title`, report.title], [`${prefix}.source`, report.source], [`${prefix}.status`, report.qualification.status],
      [`${prefix}.reason`, report.qualification.reason], [`${prefix}.method`, report.method],
      [`${prefix}.parameters`, report.result.parameters], [`${prefix}.warnings`, report.warnings],
      [`${prefix}.independentCheck`, report.independentCheck],
      ...report.measurements.map(measurement => [`${prefix}.${measurement.quantity} (${measurement.unit})`, measurement.value] as const),
    ];
  }));
}
export function volumeWorkspaceReportHtml(reports: readonly VolumeScientificReport[]) {
  const documents = reports.map(volumeScientificReportHtml);
  const style = documents[0]?.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Volume workspace reports</title><style>${style}\n.workspace-report-section{margin:28px 0;border-top:1px solid #b9d1da;padding-top:20px}@media print{.workspace-report-section{break-before:page}}</style></head>
    <body><h1>Volume workspace reports</h1><p>${reports.length} reports. Each section carries its source, status, methods and limitations.</p>
    ${documents.map((document, index) => `<section class="workspace-report-section" data-status="${reports[index].qualification.status.replace(/[^a-z-]/g, "")}">${document.match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] ?? ""}</section>`).join("\n")}</body></html>`;
}
