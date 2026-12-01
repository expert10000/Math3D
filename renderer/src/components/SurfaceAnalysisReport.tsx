import type { SurfaceCurvatureClass } from "../surfaceAnalysis/contracts";
import { surfaceReportLocalValues, type SurfaceReportModel } from "../surfaceAnalysis/surfaceReport";
import type { SurfaceCurvatureScalar } from "./SurfaceAnalysisWorkspacePanels";
import { SurfaceFormulaReference } from "./SurfaceFormulaReference";
import "./surfaceAnalysisReport.css";

const FIELDS: readonly { key: SurfaceCurvatureScalar; name: string }[] = [
  { key: "K", name: "Gaussian" }, { key: "H", name: "Mean" },
  { key: "k1", name: "Principal 1" }, { key: "k2", name: "Principal 2" },
];
const format = (value: number | readonly number[] | null | undefined) => value == null ? "Unavailable"
  : Array.isArray(value) ? `(${value.map((entry) => Number.isFinite(entry) ? entry.toPrecision(5) : "—").join(", ")})`
    : Number.isFinite(value as number) ? (value as number).toPrecision(5) : "Unavailable";
const sectionName: Record<string, string> = {
  "curvature-field": "Curvature fields", "differential-geometry": "Local derivatives",
  "surface-probe": "Local probe", "surface-curves": "Surface curves",
  "surface-features": "Features", "chart-diagnostics": "Chart diagnostics",
};

export function SurfaceReportViewerBar({ report, selectedField, onSelectField, onClose }: {
  report: SurfaceReportModel;
  selectedField: SurfaceCurvatureScalar;
  onSelectField: (field: SurfaceCurvatureScalar) => void;
  onClose: () => void;
}) {
  return <div className="surface-report-viewer-bar" data-testid="surface-report-viewer-bar">
    <div className="surface-report-viewer-heading"><span className="surface-report-kicker">SURFACE ANALYSIS / REPORT</span>
      <strong>{report.definition.identity.label}</strong><span>Revision {report.definition.identity.surfaceRevision} · {report.definition.representation}</span></div>
    <div className="surface-report-field-switch" role="group" aria-label="Report field map">
      {FIELDS.map(({ key, name }) => <button key={key} type="button" data-testid={`surface-report-map-${key}`}
        aria-pressed={selectedField === key} disabled={!report.curvature} onClick={() => onSelectField(key)}
        title={`${name} curvature field`}>{key}<small>{name}</small></button>)}
    </div>
    <button className="surface-report-close" type="button" onClick={onClose}>Close report</button>
  </div>;
}

type Props = {
  report: SurfaceReportModel;
  selectedField: SurfaceCurvatureScalar;
  selectedSampleIndex: number | null;
  viewerImage: string | null;
  chartLinked: boolean;
  onSelectField: (field: SurfaceCurvatureScalar) => void;
  onSelectRegion: (classification: SurfaceCurvatureClass) => void;
  onSelectChartRegion: (region: "degenerate" | "nearDegenerate" | "orientationFlip") => void;
  onToggleLayer: (layerId: string, kind: "surface-curves" | "surface-features") => void;
  onProbe: () => void;
  onComputeCurvature: () => void;
  onComputeChart: () => void;
  onCollectFeatures: () => void;
  onSave: () => void;
  onExport: (format: "json" | "csv") => void;
  onPrint: () => void;
};

export function SurfaceAnalysisReportPanel(props: Props) {
  const { report, selectedField } = props;
  const { definition, curvature, chart } = report;
  const statistics = curvature?.statistics[selectedField];
  const local = surfaceReportLocalValues(report);
  const hasLocal = Object.values(local).some((value) => value !== null);
  const coordinate = report.probe?.domainCoordinate;
  const unit = curvature?.units[selectedField] ?? `${definition.units.length}${selectedField === "K" ? "^-2" : "^-1"}`;
  const histogram = statistics?.histogram ?? [];
  const peak = Math.max(1, ...histogram.map((bin) => bin.count));
  const localMethod = report.sections.find((section) => section.kind === "differential-geometry")?.method ??
    report.sections.find((section) => section.kind === "surface-probe")?.method ?? "unavailable";
  const derivativeUnit = definition.units.parameter ? `${definition.units.length} / ${definition.units.parameter}` : "source coordinate units";
  return <section className="surface-report" data-testid="surface-analysis-report" aria-label="Surface Analysis Report">
    <div className="surface-report-screen-head"><div><span className="surface-report-kicker">EVIDENCE WORKSPACE</span>
      <h2>Surface report</h2><p>{definition.identity.label} · revision {definition.identity.surfaceRevision}</p></div>
      <div className="surface-report-actions"><button type="button" disabled={report.sourceStatus !== "current"} onClick={props.onSave}>Save</button>
        <button type="button" onClick={() => props.onExport("json")}>JSON</button>
        <button type="button" onClick={() => props.onExport("csv")}>CSV</button>
        <button type="button" className="surface-report-primary" onClick={props.onPrint}>Print</button></div></div>
    <div className="surface-report-print-head"><span>SURFACE ANALYSIS REPORT</span><h1>{definition.identity.label}</h1>
      <p>Source {definition.identity.surfaceId} · revision {definition.identity.surfaceRevision} · {definition.representation}</p>
      {props.viewerImage ? <img src={props.viewerImage} alt="Captured Surface viewer" /> : <p>Viewer image unavailable in this session.</p>}</div>

    <div className="surface-report-metrics">
      <div><span>Valid samples</span><strong>{curvature ? `${report.validCount.toLocaleString()} / ${curvature.sampleCount.toLocaleString()}` : "Unavailable"}</strong></div>
      <div><span>Uncertain</span><strong>{curvature ? report.uncertainCount.toLocaleString() : "—"}</strong></div>
      <div><span>Directions</span><strong>{curvature ? report.directionCount.toLocaleString() : "—"}</strong></div>
    </div>

    <div className="surface-report-card" data-testid="surface-report-field-card">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">FIELD MAP</span><h3>{FIELDS.find((field) => field.key === selectedField)?.name} curvature <em>{selectedField}</em></h3></div>
        <span className="surface-report-method">{report.sections.find((section) => section.kind === "curvature-field")?.method ?? "unavailable"}</span></div>
      <div className="surface-report-field-switch surface-report-inline-switch" role="group" aria-label="Select report field">
        {FIELDS.map(({ key }) => <button key={key} type="button" aria-pressed={selectedField === key} disabled={!curvature} onClick={() => props.onSelectField(key)}>{key}</button>)}
      </div>
      {statistics ? <><div className="surface-report-range"><strong>{format(statistics.min)}</strong><span>to</span><strong>{format(statistics.max)}</strong><small>{unit}</small></div>
        <div className="surface-report-histogram" role="img" aria-label={`${selectedField} sampled distribution`}>
          {histogram.map((bin, index) => <span key={index} title={`${format(bin.min)} to ${format(bin.max)}: ${bin.count} samples`} style={{ height: `${Math.max(3, 100 * bin.count / peak)}%` }} />)}
        </div><div className="surface-report-statline">Sampled distribution · mean {format(statistics.mean)} · p05 {format(statistics.p05)} · p95 {format(statistics.p95)}</div></>
        : <div className="surface-report-empty">No qualified field values. <button type="button" onClick={props.onComputeCurvature}>Compute curvature</button></div>}
      <div className="surface-report-regions" aria-label="Curvature regions">
        {curvature?.regions.filter((region) => region.classification !== "invalid").map((region) =>
          <button key={region.classification} type="button" disabled={!region.indices.length} onClick={() => props.onSelectRegion(region.classification)}>
            <span className={`surface-report-region-dot ${region.classification}`} />{region.classification}<strong>{region.indices.length}</strong></button>)}
      </div><p className="surface-report-footnote">Regions and extrema cover evaluated samples. Selection links to the viewer when the sample mapping is available.</p>
      <SurfaceFormulaReference field={selectedField} representation={definition.representation} />
    </div>

    <div className="surface-report-card" data-testid="surface-report-local-card">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">LOCAL FRAME</span><h3>Probe & derivatives</h3></div><span className="surface-report-method">{localMethod === "analytic" ? "Exact at probe · analytic" : localMethod}</span></div>
      {report.probe && <div className="surface-report-probe-location">{coordinate?.kind === "uv" ? `u ${format(coordinate.u)} · v ${format(coordinate.v)}` : coordinate?.kind === "xy" ? `x ${format(coordinate.x)} · y ${format(coordinate.y)}` : coordinate?.kind === "mesh" ? `Mesh vertex ${coordinate.vertexIndex ?? "—"}` : "World coordinate"}
        {props.selectedSampleIndex !== null && ` · sample #${props.selectedSampleIndex}`}</div>}
      {hasLocal ? <><div className="surface-report-local-grid">{Object.entries(local).map(([name, value]) => <div key={name}><span>{name}</span><strong>{format(value)}</strong></div>)}</div>
        <p className="surface-report-footnote">First derivatives: {derivativeUnit}; second derivatives and forms use the recorded parameter coordinates. Undefined directions at umbilics are omitted.</p></>
        : <div className="surface-report-empty">Pick a valid point in the viewer or <button type="button" onClick={props.onProbe}>probe current sample</button>. Derivatives appear only when its source evaluator is available and matches the represented point.</div>}
      {report.differential && <div className="surface-report-statline">Local validity {report.differential.validityMask[0] ? "valid" : "invalid"} · uncertainty {report.differential.uncertaintyMask[0] ? "flagged" : "not flagged"} · {report.differential.umbilicMask[0] ? "umbilic: directions undefined" : "non-umbilic"}</div>}
    </div>

    <div className="surface-report-card" data-testid="surface-report-layers-card"><div className="surface-report-card-title"><div><span className="surface-report-kicker">FEATURE LAYERS</span><h3>Lines & landmarks</h3></div><span className="surface-report-method">{report.curveLayers.length + report.featureLayers.length} layers</span></div>
      {[...report.curveLayers.map((layer) => ({ layer, kind: "surface-curves" as const })), ...report.featureLayers.map((layer) => ({ layer, kind: "surface-features" as const }))].map(({ layer, kind }) =>
        <div className="surface-report-layer" key={layer.layerId}><div><strong>{layer.label}</strong><small>{layer.state} · {layer.method} · r{layer.identity.surfaceRevision}</small></div>
          <button type="button" onClick={() => props.onToggleLayer(layer.layerId, kind)}>{layer.visible ? "Hide" : "Show"}</button></div>)}
      {!report.curveLayers.length && !report.featureLayers.length && <div className="surface-report-empty">No current feature layers. <button type="button" onClick={props.onCollectFeatures}>Collect features</button></div>}
    </div>

    <div className="surface-report-card" data-testid="surface-report-chart-card"><div className="surface-report-card-title"><div><span className="surface-report-kicker">PARAMETER CHART</span><h3>Metric & validity</h3></div><span className="surface-report-method">{report.sections.find((section) => section.kind === "chart-diagnostics")?.method ?? "unavailable"}</span></div>
      {chart ? <><div className="surface-report-chart-stats">{(["metricDeterminant", "areaScale", "areaDistortion", "angleDistortion"] as const).map((key) =>
        <div key={key}><span>{key === "metricDeterminant" ? "det(g)" : key === "areaScale" ? "√det(g)" : key === "areaDistortion" ? "Area distortion" : "Angle distortion"}</span><strong>{format(chart.statistics[key]?.mean)}</strong></div>)}</div>
        <div className="surface-report-regions">{(["degenerate", "nearDegenerate", "orientationFlip"] as const).map((kind) => <button key={kind} type="button" disabled={!props.chartLinked || !chart.regions[kind].length}
          onClick={() => props.onSelectChartRegion(kind)}>{kind.replace(/([A-Z])/g, " $1")}<strong>{chart.regions[kind].length}</strong></button>)}</div>
        <p className="surface-report-footnote">{chart.sampleCount.toLocaleString()} parameter samples · seams {chart.domain.periodicSeams.join(", ") || "none"} · metric determinant is sampled. {props.chartLinked ? "Regions link to viewer samples." : "Region selection is unavailable because chart and viewer sample indices differ."}</p></>
        : <div className="surface-report-empty">Chart diagnostics unavailable for this source or not yet computed. <button type="button" onClick={props.onComputeChart}>Compute chart</button></div>}
    </div>

    <div className="surface-report-card surface-report-evidence" data-testid="surface-report-provenance"><span className="surface-report-kicker">SOURCE & EVIDENCE</span><h3>Provenance ledger</h3>
      <dl><div><dt>Source</dt><dd>{definition.identity.surfaceId}@{definition.identity.surfaceRevision} · {report.sourceStatus}</dd></div>
        <div><dt>Representation</dt><dd>{definition.representation}</dd></div>
        <div><dt>Units</dt><dd>{definition.units.length}; angles {definition.units.angle}</dd></div>
        <div><dt>Orientation</dt><dd>{definition.orientation.description} ({definition.orientation.sign > 0 ? "+" : "−"})</dd></div>
        <div><dt>Sampling</dt><dd>{JSON.stringify(definition.sampling)}</dd></div></dl>
      <div className="surface-report-status-list">{report.sections.map((section) => <div key={section.kind} data-status={section.status}><span>{sectionName[section.kind]}</span><strong>{section.status}</strong><small>{section.method ?? "—"}{section.sourceRevision !== null ? ` · r${section.sourceRevision}` : ""}</small>
        {section.status !== "current" && <p>{section.reason}</p>}{section.warnings.map((warning, index) => <p key={index}>{warning}</p>)}</div>)}</div>
      <p className="surface-report-footnote">{report.sourceStatus !== "current" ? `${report.sourceReason} ` : ""}Source freshness is checked per result. Mathematical correctness is not independently verified by this report. Historical values are withheld from this view and exports.</p>
    </div>
  </section>;
}
