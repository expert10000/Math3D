import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { VolumeAnalysisResultStore } from "../volume/analysis";
import { createVolumeAnalysisIdentity } from "../volume/analysis";
import type { VolumeObject } from "../volume/contracts";
import { createVolumeScientificReport, volumeReportLabels, volumeReportStatus, volumeReportValue,
  volumeScientificReportCsv, volumeScientificReportHtml, volumeWorkspaceReportJson,
  volumeWorkspaceReportCsv, volumeWorkspaceReportHtml } from "../volume/volumeScientificReport";
import type { VolumeReportArrayResolver, VolumeScientificReport } from "../volume/volumeScientificReport";
import { volumeReportHighlights, volumeReportHistogram, volumeReportTransferPoints } from "../volume/volumeReportPresentation";
import { volumeReportCharts, volumeReportChartsHtml, VOLUME_REPORT_CHART_STYLES } from "../volume/volumeReportCharts";
import { createVolumeFeatureReports, type VolumeReportView, type VolumeReportWorkspace } from "../volume/volumeReportFeatures";
import { ResultPublicationActions } from "../results/ResultPublicationActions";
import "./volumeReports.css";
import { volumeReportMapsHtml, VOLUME_REPORT_MAP_STYLES } from "../volume/volumeVisualReport";
import { captureVolumeViewEvidence } from "../volume/volumeViewEvidence";

type Props = { volume: VolumeObject; store: VolumeAnalysisResultStore; threshold: number; isoValue: number;
  onOpenAnalysis: () => void; workspace?: VolumeReportWorkspace; onOpenFeature?: (view: VolumeReportView) => void;
  resolveArray?: VolumeReportArrayResolver };

function VolumeReportMark() {
  return <svg className="volume-report-mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="m24 3 19 11v22L24 47 5 36V14L24 3Z" fill="currentColor" fillOpacity=".08" />
    <path d="m24 3 19 11v22L24 47 5 36V14L24 3Zm0 22L5 14m19 11 19-11M24 25v22M5 25l19 11 19-11M14 9l19 11v22M34 9 15 20v22" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>;
}

function ReportFigure({ report }: { report: VolumeScientificReport }) {
  const histogram = volumeReportHistogram(report);
  const colors = volumeReportTransferPoints(report);
  const labelId = useId();
  if (histogram.length) {
    const peak = Math.max(1, ...histogram.map(bin => bin.count));
    const width = 480 / histogram.length;
    return <figure className="volume-report-figure" data-testid="volume-report-histogram">
      <figcaption id={labelId}><span>SCALAR DISTRIBUTION</span><strong>Where the values fall</strong></figcaption>
      <svg viewBox="0 0 480 128" preserveAspectRatio="none" role="img" aria-labelledby={labelId}>
        {[0, 1, 2, 3].map(i => <line key={i} x1={0} x2={480} y1={8 + i * 36} y2={8 + i * 36} className="volume-report-chart-grid" />)}
        {histogram.map((bin, i) => <rect key={i} x={i * width + .5} y={116 - bin.count / peak * 108}
          width={Math.max(.5, width - 1)} height={bin.count / peak * 108} rx={1}>
          <title>{volumeReportValue(bin.min)} to {volumeReportValue(bin.max)}: {bin.count.toLocaleString()} samples</title></rect>)}
      </svg>
      <div className="volume-report-chart-axis"><span>{volumeReportValue(histogram[0].min)}</span><span>{histogram.length} bins · {peak.toLocaleString()} peak count</span><span>{volumeReportValue(histogram.at(-1)!.max)}</span></div>
    </figure>;
  }
  if (colors.length) return <figure className="volume-report-figure" data-testid="volume-report-transfer-preview">
    <figcaption><span>COLOR TRANSFER</span><strong>Scalar to color</strong></figcaption>
    <div className="volume-report-transfer-strip" role="img" aria-label="Recorded color transfer function from normalized scalar zero to one"
      style={{ background: `linear-gradient(to right, ${colors.map(point => `rgb(${point.color.map(value => Math.round(value * 255)).join(" ")}) ${point.value * 100}%`).join(", ")})` }} />
    <div className="volume-report-chart-axis"><span>0 · low</span><span>{colors.length} color stops</span><span>1 · high</span></div>
  </figure>;
  return null;
}

export function VolumeReportsPanel({ volume, store, threshold, isoValue, onOpenAnalysis, workspace, onOpenFeature, resolveArray }: Props) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [scope, setScope] = useState("generation");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(true);
  const [includeViews, setIncludeViews] = useState(true);
  const [captureNotice, setCaptureNotice] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const headingId = useId();
  useEffect(() => {
    if (!expanded) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { dialog?.close(); expandButtonRef.current?.focus(); };
  }, [expanded]);
  const identity = createVolumeAnalysisIdentity(volume);
  const entries = Object.entries(store.entries).filter(([, result]) =>
    result.identity.volumeId === volume.identity.volumeId && (scope === "lineage" || result.identity.key === identity.key))
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt);
  const features = useMemo(() => workspace ? createVolumeFeatureReports(volume, workspace, Date.now(), resolveArray) : [], [volume, workspace, resolveArray]);
  const catalog = [
    ...entries.map(([key, result]) => ({ key, label: volumeReportLabels[result.kind], group: "Analysis", view: "analysis" as VolumeReportView,
      status: volumeReportStatus(store, volume, result, { threshold, isoValue }), source: result.identity, result, report: null })),
    ...features.map(feature => ({ key: feature.report.result.key, label: feature.report.title, group: feature.group, view: feature.view,
      status: feature.report.qualification.status, source: feature.report.source, result: null, report: feature.report })),
  ];
  const currentCount = catalog.filter(entry => entry.status === "current").length;
  const reviewCount = catalog.filter(entry => !["current", "snapshot", "detached"].includes(entry.status)).length;
  const groups = [...new Set(catalog.map(entry => entry.group))];
  const visible = catalog.filter(entry => (group === "all" || group === entry.group) &&
    (!query || `${entry.label} ${entry.group} ${entry.status}`.toLowerCase().includes(query.toLowerCase())));
  const selected = visible.find(entry => entry.key === selectedKey) ?? visible[0];
  const report = useMemo(() => selected?.report ?? (selected?.result
    ? createVolumeScientificReport(store, volume, selected.result, selected.key, { threshold, isoValue }, resolveArray) : null),
  [selected?.report, selected?.result, selected?.key, store, volume, threshold, isoValue, resolveArray]);
  const highlights = report ? volumeReportHighlights(report) : [];
  const charts = useMemo(() => report ? volumeReportCharts(report) : [], [report]);
  const chartHtml = useMemo(() => charts.length ? volumeReportChartsHtml(charts) : "", [charts]);
  const mapsHtml = useMemo(() => report && ["current", "snapshot", "detached"].includes(report.qualification.status)
    ? volumeReportMapsHtml(report.maps ?? []) : "", [report]);
  const download = (format: "json" | "csv" | "html", all = false) => {
    if (!report && !all) return;
    const capture = includeViews && format !== "csv" ? captureVolumeViewEvidence(identity) : undefined;
    const withViews = (entry: VolumeScientificReport) => capture && entry.source.key === capture.sourceKey && entry.qualification.status === "current"
      ? { ...entry, visualEvidence: capture } : entry;
    const exportedReport = report ? withViews(report) : null;
    const reports = all ? catalog.map(entry => withViews(entry.report ?? createVolumeScientificReport(store, volume, entry.result!, entry.key, { threshold, isoValue }, resolveArray))) : [];
    if (includeViews && format !== "csv") setCaptureNotice(capture && (all ? reports.some(entry => entry.visualEvidence) : exportedReport?.visualEvidence)
      ? `Included ${capture.views.length} visible workspace view${capture.views.length === 1 ? "" : "s"} with current-source reports.`
      : "No matching current-source views were included. Report status and available evidence were preserved.");
    const body = all ? format === "json" ? volumeWorkspaceReportJson(reports) : format === "csv" ? volumeWorkspaceReportCsv(reports) : volumeWorkspaceReportHtml(reports)
      : format === "json" ? JSON.stringify(exportedReport, null, 2)
      : format === "csv" ? volumeScientificReportCsv(report!) : volumeScientificReportHtml(exportedReport!);
    const url = URL.createObjectURL(new Blob([body], { type: format === "json" ? "application/json;charset=utf-8"
      : format === "csv" ? "text/csv;charset=utf-8" : "text/html;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url;
    const source = all ? volume.identity : report!.source;
    link.download = `volume-${source.volumeId}-r${source.volumeRevision}-${all ? "workspace" : report!.result.kind}`
      .replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 140) + `.report.${format}`;
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const panel = <section className="volume-reports" data-expanded={expanded} data-testid="volume-reports" aria-label="Volume scientific reports">
    <header className="volume-report-header">
      <div className="volume-report-brand"><VolumeReportMark /><div><span className="volume-report-eyebrow">VOLUME / SCIENTIFIC REPORTS</span>
        <h2 id={headingId}>Volume reports</h2><p>{volume.identity.label}</p></div></div>
      <div className="volume-report-header-actions"><button type="button" onClick={onOpenAnalysis}>Open Analysis <span aria-hidden="true">↗</span></button>
        <button type="button" className="volume-report-expand" ref={expandButtonRef} onClick={() => setExpanded(!expanded)}
          aria-label={expanded ? "Close expanded reports" : "Expand reports"}><span aria-hidden="true">{expanded ? "↙" : "↗"}</span> {expanded ? "Close workspace" : "Expand"}</button></div>
      <div className="volume-report-overview" aria-label="Report overview">
        <div><strong>{catalog.length.toString().padStart(2, "0")}</strong><span>Reports in scope</span></div>
        <div><strong>{currentCount.toString().padStart(2, "0")}</strong><span><i data-status="current" />Current</span></div>
        <div><strong>{reviewCount.toString().padStart(2, "0")}</strong><span><i data-status="historical" />To review</span></div>
      </div>
    </header>
    <div className="volume-report-toolbar">
      <label className="volume-report-search"><span>Find reports</span><input type="search" aria-label="Find Volume reports" value={query}
        onChange={event => { setQuery(event.target.value); setBrowserOpen(true); }} placeholder="Search features or status…" /></label>
      <div className="volume-report-filter-row">
        <label>Feature group <select aria-label="Volume report group" value={group} onChange={event => { setGroup(event.target.value); setBrowserOpen(true); }}>
          <option value="all">All features</option>{groups.map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>Report scope <select aria-label="Volume report scope" value={scope} onChange={event => { setScope(event.target.value); setBrowserOpen(true); }}>
          <option value="generation">Current sampled grid</option><option value="lineage">Include earlier revisions</option>
        </select></label>
      </div>
      <details className="volume-report-bulk"><summary>Export all reports in scope <span aria-hidden="true">↓</span></summary><div>
        <button type="button" onClick={() => download("json", true)}>Export all reports JSON</button>
        <button type="button" onClick={() => download("csv", true)}>Export all reports CSV</button>
        <button type="button" onClick={() => download("html", true)}>Download all reports HTML</button>
      </div></details>
      <div className="volume-report-capture-row"><label className="volume-report-capture-option"><input type="checkbox" checked={includeViews} onChange={event => setIncludeViews(event.target.checked)} /> Include visible slice / 3D images in HTML and JSON exports</label>
        {captureNotice && <span role="status">{captureNotice}</span>}</div>
    </div>
    <div className="volume-report-workspace">
      <aside className="volume-report-browser">
        {expanded ? <div className="volume-report-browser-heading"><strong>Report library</strong><span>{visible.length}</span></div>
          : <button type="button" className="volume-report-browser-toggle" aria-expanded={browserOpen} onClick={() => setBrowserOpen(!browserOpen)}>
            <strong>Browse reports</strong><span>{visible.length} <b aria-hidden="true">{browserOpen ? "−" : "+"}</b></span></button>}
        <div className="volume-report-browser-body" hidden={!browserOpen && !expanded}>
          <div className="volume-report-legend" aria-label="Report status colors"><span data-status="current">Current</span>
            <span data-status="historical">History / preview</span><span data-status="unavailable">Unavailable</span></div>
          {!entries.length && <p className="volume-report-empty">No recorded results for this Volume. Open Analysis and run a computation to create reports.</p>}
          {!visible.length && !!catalog.length && <p className="volume-report-empty">No reports match these filters.</p>}
          <nav aria-label="Recorded Volume results">{groups.filter(value => group === "all" || value === group).map(value => {
            const items = visible.filter(entry => entry.group === value);
            return !!items.length && <div className="volume-report-group" key={value}><h3>{value}<span>{items.length}</span></h3>{items.map(entry =>
              <button key={entry.key} type="button" data-testid="volume-report-entry" data-report-group={entry.group} data-status={entry.status}
                aria-pressed={selected?.key === entry.key} onClick={() => {
                  setSelectedKey(entry.key); if (!expanded) setBrowserOpen(false);
                  requestAnimationFrame(() => {
                    if (!expanded || window.innerWidth <= 650) detailRef.current?.scrollIntoView({ block: "start" });
                    else detailRef.current?.scrollTo({ top: 0 });
                  });
                }}>
                <strong>{entry.label}</strong><span><b className="volume-report-entry-status">{entry.status}</b><small>r{entry.source.volumeRevision} · grid {entry.source.sampledGridRevision}</small></span>
              </button>)}</div>;
          })}</nav>
        </div>
      </aside>
      {report ? <article ref={detailRef} className="volume-report-detail" data-testid="volume-report-detail" data-status={report.qualification.status} data-evidence-status={report.qualification.status}>
        <div className="volume-report-title-row"><div><span className="volume-report-section-label">{selected?.group} / REPORT</span><h3>{report.title}</h3></div>
          <span className="volume-report-status-badge">{report.qualification.status}</span></div>
        <p className="volume-report-byline">{report.source.label}<span>r{report.source.volumeRevision} · grid {report.source.sampledGridRevision}</span></p>
        <div className="volume-report-assessment"><span aria-hidden="true">{report.publication.assessment.status === "recorded" ? "✓" : "!"}</span><p>{report.qualification.reason}</p></div>
        {highlights.length > 0 && <div className="volume-report-highlights" data-testid="volume-report-highlights">{highlights.map(row =>
          <div key={row.quantity}><span>{row.quantity}</span><strong>{row.unit === "count" && typeof row.value === "number" ? row.value.toLocaleString() : volumeReportValue(row.value)}</strong><small>{row.unit || "recorded value"}</small></div>)}</div>}
        <ReportFigure report={report} />
        {mapsHtml && <section data-testid="volume-report-spatial-previews">
          <style>{VOLUME_REPORT_MAP_STYLES}</style><div className="volume-report-maps" dangerouslySetInnerHTML={{ __html: mapsHtml }} />
        </section>}
        {chartHtml && <div className="volume-report-visual-summaries" data-testid="volume-report-visual-summaries">
          <style>{VOLUME_REPORT_CHART_STYLES}</style>
          <div dangerouslySetInnerHTML={{ __html: chartHtml }} />
        </div>}
        {!!report.measurements.length && <section className="volume-report-measurement-section"><div className="volume-report-section-head"><h4>Measurements</h4><span>{report.measurements.length} quantities</span></div>
          <div className="volume-report-table-scroll"><table data-testid="volume-report-measurements"><caption className="volume-report-sr-only">Measurements and checks</caption>
            <thead><tr><th>Quantity</th><th>Value</th><th>Unit</th></tr></thead><tbody>{report.measurements.map(row => <tr key={row.quantity}><th scope="row">{row.quantity}</th>
              <td>{typeof row.value === "object" && row.value !== null
                ? <details><summary>{Array.isArray(row.value) ? `${row.value.length} entries` : "View details"}</summary><pre>{JSON.stringify(row.value, null, 2)}</pre></details>
                : volumeReportValue(row.value)}</td><td>{row.unit || "—"}</td></tr>)}</tbody>
          </table></div></section>}
        <details className="volume-report-disclosure"><summary>Source and reproducibility<span>r{report.source.volumeRevision}</span></summary><dl data-testid="volume-report-provenance">
          <dt>Volume</dt><dd>{report.source.label} · {report.source.volumeId}</dd>
          <dt>Source revision</dt><dd>{report.source.volumeRevision} · sampled grid {report.source.sampledGridRevision}</dd>
          <dt>Result</dt><dd>version {report.result.version} · {report.result.state}</dd>
          <dt>Backend</dt><dd>{report.result.backend}</dd>
          <dt>Recorded</dt><dd>{new Date(report.result.updatedAt).toLocaleString()}</dd>
          <dt>Compute time</dt><dd>{volumeReportValue(report.result.computeTimeMs)} ms</dd>
        </dl></details>
        <details className="volume-report-disclosure"><summary>Parameters and dependencies<span>{report.result.dependencies.length}</span></summary>
          <pre>{JSON.stringify(report.result.parameters, null, 2)}</pre><p>Result key: {report.result.key}</p><pre>{JSON.stringify(report.result.dependencies, null, 2)}</pre></details>
        <section className="volume-report-methods"><span className="volume-report-section-label">METHOD & QUALIFICATIONS</span><p>{report.method}</p><p>{report.independentCheck}</p>
          {report.result.error && <p role="alert">{report.result.error}</p>}
          {!!report.warnings.length && <div className="volume-report-warnings"><strong>Limitations to keep in view</strong><ul>{report.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></div>}
        </section>
        <div className="volume-report-selected-actions"><button type="button" className="volume-report-print" onClick={() => download("html")}>Download printable report HTML <span aria-hidden="true">↓</span></button>
          {onOpenFeature && selected && selected.view !== "analysis" && <button type="button" data-testid="volume-report-open-feature" onClick={() => { setExpanded(false); onOpenFeature(selected.view); }}>
            Open {selected.view === "io" ? "Import / Export" : selected.view[0].toUpperCase() + selected.view.slice(1)} <span aria-hidden="true">↗</span></button>}
        </div>
        <p className="volume-report-export-hint">Print the downloaded HTML or save it as PDF.</p>
        <ResultPublicationActions publication={report.publication} onExport={download} jsonLabel="Export report JSON" csvLabel="Export report CSV" />
      </article> : <div className="volume-report-empty-state"><VolumeReportMark /><h3>Select a report</h3><p>Choose a feature from the library to review its measurements and source evidence.</p></div>}
    </div>
  </section>;
  return expanded ? createPortal(<dialog ref={dialogRef} className="volume-report-dialog" aria-labelledby={headingId}
    onCancel={event => { event.preventDefault(); setExpanded(false); }}>{panel}</dialog>, document.body) : panel;
}
