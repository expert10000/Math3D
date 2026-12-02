import type { SurfaceChartPayload, SurfaceCurvatureClass, SurfaceCurveResultLayer } from "../surfaceAnalysis/contracts";
import { surfaceReportLocalValues, surfaceReportPrincipalDirections, type SurfaceReportModel } from "../surfaceAnalysis/surfaceReport";
import { surfaceReportDomainSummary, surfaceReportSourceFormula } from "../surfaceAnalysis/surfaceReportSource";
import type { SurfaceCurvatureScalar } from "./SurfaceAnalysisWorkspacePanels";
import { SurfaceIntegralSummary } from "./SurfaceIntegralSummary";
import "./surfaceAnalysisReport.css";

const FIELDS: readonly { key: SurfaceCurvatureScalar; name: string }[] = [
  { key: "K", name: "Gaussian" }, { key: "H", name: "Mean" },
  { key: "k1", name: "Principal 1" }, { key: "k2", name: "Principal 2" },
  { key: "shapeIndex", name: "Shape index" }, { key: "curvedness", name: "Curvedness" },
];
const fieldSymbol = (field: SurfaceCurvatureScalar) => field === "shapeIndex" ? "S" : field === "curvedness" ? "C" : field;
const format = (value: number | readonly number[] | null | undefined) => value == null ? "Unavailable"
  : Array.isArray(value) ? `(${value.map((entry) => Number.isFinite(entry) ? entry.toPrecision(5) : "—").join(", ")})`
    : Number.isFinite(value as number) ? (value as number).toPrecision(5) : "Unavailable";
const sectionName: Record<string, string> = {
  "curvature-field": "Curvature fields", "differential-geometry": "Local derivatives",
  "surface-probe": "Local probe", "surface-curves": "Surface curves",
  "surface-features": "Features", "chart-diagnostics": "Chart diagnostics",
  "surface-integrals": "Surface integrals",
  "derived-surface-mesh": "Derived Mesh",
};

const chartPoint = (chart: SurfaceChartPayload, u: number, v: number): readonly [number, number] => [
  12 + 216 * (u - chart.domain.u.min) / Math.max(1e-12, chart.domain.u.max - chart.domain.u.min),
  118 - 106 * (v - chart.domain.v.min) / Math.max(1e-12, chart.domain.v.max - chart.domain.v.min),
];

function SurfaceReportChartMap({ chart, selectedSampleIndex }: { chart: SurfaceChartPayload; selectedSampleIndex: number | null }) {
  const stride = Math.max(1, Math.ceil(chart.sampleCount / 240));
  const samples = Array.from({ length: Math.ceil(chart.sampleCount / stride) }, (_, index) => index * stride)
    .filter((index) => index < chart.sampleCount && Number.isFinite(chart.parameterCoordinates[index * 2]) && Number.isFinite(chart.parameterCoordinates[index * 2 + 1]));
  const overlays = chart.overlays.filter((overlay) => overlay.visible).flatMap((overlay) =>
    overlay.parameterPolylines.slice(0, 24).map((line, index) => ({ key: `${overlay.kind}-${index}`, kind: overlay.kind,
      points: line.map(([u, v]) => chartPoint(chart, u, v).join(",")).join(" ") })));
  const selected = selectedSampleIndex != null && selectedSampleIndex < chart.sampleCount && selectedSampleIndex >= 0
    ? chartPoint(chart, chart.parameterCoordinates[selectedSampleIndex * 2], chart.parameterCoordinates[selectedSampleIndex * 2 + 1]) : null;
  return <div className="surface-report-chart-map"><svg viewBox="0 0 240 130" role="img" aria-label="Parameter chart sample map">
    <rect x="12" y="12" width="216" height="106" rx="5" fill="#f4f9fa" stroke="#bfd2d9" />
    {samples.map((index) => { const [x, y] = chartPoint(chart, chart.parameterCoordinates[index * 2], chart.parameterCoordinates[index * 2 + 1]);
      return <circle key={index} cx={x} cy={y} r={chart.degeneracyMask[index] ? 2 : 1.15}
        fill={chart.degeneracyMask[index] ? "#d86745" : chart.orientationFlipMask[index] ? "#b67a23" : chart.validityMask[index] ? "#25899a" : "#a7b6bd"} opacity=".8" />; })}
    {overlays.map((overlay) => <polyline key={overlay.key} points={overlay.points} fill="none"
      stroke={overlay.kind === "seam" ? "#825bbb" : overlay.kind === "degenerate" ? "#c65346" : "#256f9a"} strokeWidth="1.6" />)}
    {selected && <circle cx={selected[0]} cy={selected[1]} r="4" fill="#f4a54b" stroke="#fff" strokeWidth="1.5" />}
  </svg><div className="surface-report-chart-axis"><span>u {format(chart.domain.u.min)} → {format(chart.domain.u.max)}</span><span>v {format(chart.domain.v.min)} → {format(chart.domain.v.max)}</span></div></div>;
}

function SurfaceReportRoute({ layer }: { layer: SurfaceCurveResultLayer }) {
  const lines = layer.polylines.slice(0, 16).map((line) => line.filter((point) => point.every(Number.isFinite)))
    .filter((line) => line.length > 1);
  if (!lines.length) return <p className="surface-report-footnote">No computed path geometry for this layer.</p>;
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  lines.forEach((line) => line.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y); }));
  const spanX = Math.max(1e-9, maxX - minX); const spanY = Math.max(1e-9, maxY - minY);
  return <svg className="surface-report-route" viewBox="0 0 240 92" role="img" aria-label={`${layer.label} projected route`}>
    <rect x="1" y="1" width="238" height="90" rx="6" fill="#f4f9fa" stroke="#d5e5e9" />
    {lines.map((line, index) => <polyline key={index} fill="none" stroke="#ce774a" strokeWidth="2"
      points={line.map(([x, y]) => `${10 + 220 * (x - minX) / spanX},${82 - 72 * (y - minY) / spanY}`).join(" ")} />)}
  </svg>;
}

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
        title={`${name} field`}>{fieldSymbol(key)}<small>{name}</small></button>)}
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
  onSelectLayer?: (layerId: string, kind: "surface-curves" | "surface-features") => void;
  directionsVisible?: boolean;
  onToggleDirections?: () => void;
  onToggleChartOverlay?: (kind: SurfaceChartPayload["overlays"][number]["kind"]) => void;
  derivedMeshActions?: {
    selectedId: string | null; geometryAvailable: boolean; status: string;
    onSelect: (id: string) => void; onRegenerate: () => void; onShowLive: () => void;
    onBake: () => void; onOpenAnalysis: () => void;
  };
  onProbe: () => void;
  onComputeCurvature: () => void;
  onComputeChart: () => void;
  onComputeIntegrals?: () => void;
  onCollectCurves?: () => void;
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
  const directions = surfaceReportPrincipalDirections(report);
  const hasLocal = Object.values(local).some((value) => value !== null);
  const coordinate = report.probe?.domainCoordinate;
  const unit = curvature?.units[selectedField] ?? (selectedField === "shapeIndex" ? "dimensionless"
    : `${definition.units.length}${selectedField === "K" ? "^-2" : "^-1"}`);
  const histogram = statistics?.histogram ?? [];
  const peak = Math.max(1, ...histogram.map((bin) => bin.count));
  const localMethod = report.sections.find((section) => section.kind === "differential-geometry")?.method ??
    report.sections.find((section) => section.kind === "surface-probe")?.method ?? "unavailable";
  const selectedMesh = report.derivedMeshes.find((record) => record.identity.meshId === props.derivedMeshActions?.selectedId)
    ?? report.derivedMeshes.find((record) => record.identity.state === "live-current") ?? report.derivedMeshes.at(-1);
  const meshCurrent = report.sourceStatus === "current" && !!selectedMesh &&
    selectedMesh.identity.source.surfaceRevision === definition.identity.surfaceRevision && selectedMesh.identity.state !== "stale";
  const derivativeUnit = definition.units.parameter ? `${definition.units.length} / ${definition.units.parameter}` : "source coordinate units";
  const sourceFormula = surfaceReportSourceFormula(definition);
  const curvatureSection = report.sections.find((section) => section.kind === "curvature-field");
  const formulaProperty = (name: string, value: string) => <div><span>{name}</span><strong>{value}</strong></div>;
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

    <div className="surface-report-card" data-testid="surface-report-curvature-overview">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">CURVATURE PROPERTIES</span><h3>All curvature fields</h3></div>
        <span className="surface-report-method">{curvatureSection?.status ?? "unavailable"} · {curvatureSection?.method ?? "not computed"}</span></div>
      <p className="surface-report-footnote">Sample mean and range across valid field samples. Choose a property to link its map to the viewer.</p>
      <div className="surface-report-curvature-grid">{FIELDS.map(({ key, name }) => {
        const stats = curvature?.statistics[key]; const fieldUnit = curvature?.units[key] ?? "";
        return <button key={key} type="button" data-testid={`surface-report-overview-${key}`} disabled={!stats}
          aria-pressed={selectedField === key} onClick={() => props.onSelectField(key)}>
          <span><b>{fieldSymbol(key)}</b>{name}</span><strong>{format(stats?.mean)}</strong>
          <small>{stats ? `${format(stats.min)} to ${format(stats.max)} · ${fieldUnit} · ${stats.count} samples` : curvatureSection?.status === "historical" ? "Historical values withheld" : "Not computed or unavailable"}</small>
        </button>;
      })}</div>
      {!curvature && <div className="surface-report-empty">{curvatureSection?.status === "historical" ? "The curvature field is historical for this source." : "No current curvature field is available."} <button type="button" onClick={props.onComputeCurvature}>Compute curvature</button></div>}
      <div className="surface-report-formula-key"><span>K = k₁k₂</span><span>H = (k₁ + k₂) / 2</span><span>C = √((k₁² + k₂²) / 2)</span><span>S = (2/π) atan((k₁ + k₂) / (k₁ − k₂)) where defined</span></div>
      <p className="surface-report-footnote">These identities define the quantities; displayed numbers are sampled statistics, not exact whole-surface values. Shape index is undefined on flat samples. Principal directions are shown at valid non-umbilic probes below.</p>
    </div>

    <div className="surface-report-card" data-testid="surface-report-source-properties">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">REPRESENTED SOURCE</span><h3>Formula & properties</h3></div>
        <span className="surface-report-method">{sourceFormula.qualification}</span></div>
      {sourceFormula.lines.length ? <div className="surface-report-source-formulas">{sourceFormula.lines.map((line) =>
        <div key={line.label}><span>{line.label}</span><code>{line.expression}</code></div>)}</div>
        : <div className="surface-report-empty">{sourceFormula.note}</div>}
      {sourceFormula.lines.length > 0 && <p className="surface-report-footnote">{sourceFormula.note}</p>}
      <div className="surface-report-source-properties">
        {formulaProperty("Family", definition.source.familyId)}
        {formulaProperty("Representation", definition.representation)}
        {formulaProperty("Domain", surfaceReportDomainSummary(definition))}
        {formulaProperty("Units", `${definition.units.length}; angle ${definition.units.angle}`)}
        {formulaProperty("Orientation", `${definition.orientation.description} (${definition.orientation.sign > 0 ? "+" : "−"})`)}
        {formulaProperty("Sampling", Object.entries(definition.sampling).map(([name, value]) => `${name} ${value}`).join(" · ") || "source mesh")}
      </div>
      <div className="surface-report-formula-key"><span>E = ⟨Sᵤ,Sᵤ⟩</span><span>F = ⟨Sᵤ,Sᵥ⟩</span><span>G = ⟨Sᵥ,Sᵥ⟩</span><span>dA = √(EG − F²) du dv</span></div>
      <p className="surface-report-footnote">Metric and area formulas describe the smooth chart where derivatives exist. Computed metric values and integral coverage appear in the Chart and Integrals sections.</p>
    </div>

    <div className="surface-report-card" data-testid="surface-report-field-card">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">FIELD MAP</span><h3>{FIELDS.find((field) => field.key === selectedField)?.name}{selectedField === "shapeIndex" || selectedField === "curvedness" ? "" : " curvature"} <em>{fieldSymbol(selectedField)}</em></h3></div>
        <span className="surface-report-method">{report.sections.find((section) => section.kind === "curvature-field")?.method ?? "unavailable"}</span></div>
      <div className="surface-report-field-switch surface-report-inline-switch" role="group" aria-label="Select report field">
        {FIELDS.map(({ key, name }) => <button key={key} type="button" aria-label={`${name} field`} aria-pressed={selectedField === key} disabled={!curvature} onClick={() => props.onSelectField(key)}>{fieldSymbol(key)}</button>)}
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
    </div>

    <div className="surface-report-card" data-testid="surface-report-local-card">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">LOCAL FRAME</span><h3>Probe & derivatives</h3></div><span className="surface-report-method">{localMethod === "analytic" ? "Exact at probe · analytic" : localMethod}</span></div>
      {report.probe && <div className="surface-report-probe-location">{coordinate?.kind === "uv" ? `u ${format(coordinate.u)} · v ${format(coordinate.v)}` : coordinate?.kind === "xy" ? `x ${format(coordinate.x)} · y ${format(coordinate.y)}` : coordinate?.kind === "mesh" ? `Mesh vertex ${coordinate.vertexIndex ?? "—"}` : "World coordinate"}
        {props.selectedSampleIndex !== null && ` · sample #${props.selectedSampleIndex}`}</div>}
      {hasLocal ? <><div className="surface-report-local-grid">{Object.entries(local).map(([name, value]) => <div key={name}><span>{name}</span><strong>{format(value)}</strong></div>)}</div>
        <p className="surface-report-footnote">First derivatives: {derivativeUnit}; second derivatives and forms use the recorded parameter coordinates. Undefined directions at umbilics are omitted.</p></>
        : <div className="surface-report-empty">Pick a valid point in the viewer or <button type="button" onClick={props.onProbe}>probe current sample</button>. Derivatives appear only when its source evaluator is available and matches the represented point.</div>}
      {report.differential && <div className="surface-report-statline">Local validity {report.differential.validityMask[0] ? "valid" : "invalid"} · uncertainty {report.differential.uncertaintyMask[0] ? "flagged" : "not flagged"} · {report.differential.umbilicMask[0] ? "umbilic: directions undefined" : "non-umbilic"}</div>}
      <div className="surface-report-directions"><div><strong>Principal directions</strong><span>{directions?.method ?? "Unavailable at this probe"}</span></div>
        {props.onToggleDirections && <button type="button" disabled={!report.directionCount}
          aria-pressed={props.directionsVisible ?? false} onClick={props.onToggleDirections}>{props.directionsVisible ? "Hide field directions" : "Show field directions"}</button>}</div>
      {directions ? <div className="surface-report-local-grid" data-testid="surface-report-direction-vectors">
        <div><span>d₁</span><strong>{format(directions.d1)}</strong></div><div><span>d₂</span><strong>{format(directions.d2)}</strong></div></div>
        : <p className="surface-report-footnote">Direction vectors are undefined at umbilics, invalid or uncertain points, and where the source has no qualified direction sample.</p>}
    </div>

    <div className="surface-report-card" data-testid="surface-report-layers-card"><div className="surface-report-card-title"><div><span className="surface-report-kicker">FEATURE LAYERS</span><h3>Lines & landmarks</h3></div><span className="surface-report-method">{report.curveLayers.length + report.featureLayers.length} layers</span></div>
      {[...report.curveLayers.map((layer) => ({ layer, kind: "surface-curves" as const })), ...report.featureLayers.map((layer) => ({ layer, kind: "surface-features" as const }))].map(({ layer, kind }) =>
        <details className="surface-report-layer-detail" key={layer.layerId}>
          <summary><span><strong>{layer.label}</strong><small>{layer.state} · {layer.method} · r{layer.identity.surfaceRevision}</small></span><span>{layer.visible ? "Visible" : "Hidden"}</span></summary>
          <div className="surface-report-layer-actions"><button type="button" disabled={layer.state !== "ready"} onClick={() => props.onToggleLayer(layer.layerId, kind)}>{layer.visible ? "Hide" : "Show"}</button>
            {props.onSelectLayer && <button type="button" disabled={layer.state !== "ready"} onClick={() => props.onSelectLayer!(layer.layerId, kind)}>Locate in viewer</button>}</div>
          {kind === "surface-curves" && <><div className="surface-report-chart-stats"><div><span>Curves</span><strong>{layer.statistics.curveCount}</strong></div>
            <div><span>Length</span><strong>{format(layer.statistics.totalLength)} {definition.units.length}</strong></div>
            <div><span>Points</span><strong>{layer.statistics.pointCount}</strong></div>
            <div><span>Range</span><strong>{format(layer.statistics.minimumLength)}–{format(layer.statistics.maximumLength)}</strong></div></div>
            {layer.layerKind === "geodesic" && <SurfaceReportRoute layer={layer} />}</>}
          {kind === "surface-features" && <div className="surface-report-statline">{layer.statistics.pointCount} points · {layer.statistics.curveCount} curves · mean confidence {format(layer.statistics.meanConfidence)}</div>}
          <p className="surface-report-footnote">Seed: {layer.selectionSource.kind} {layer.selectionSource.references.join(", ") || "automatic"} · stop: {layer.policy.stopping} · boundary: {layer.policy.boundaryBehavior}</p>
          {layer.warnings.map((warning, index) => <p className="surface-report-footnote" key={index}>{warning}</p>)}
        </details>)}
      {!report.curveLayers.length && !report.featureLayers.length && <div className="surface-report-empty">No current curve or feature layers.
        {props.onCollectCurves && <button type="button" onClick={props.onCollectCurves}>Collect curves</button>}
        <button type="button" onClick={props.onCollectFeatures}>Collect features</button></div>}
    </div>

    <div className="surface-report-card" data-testid="surface-report-chart-card"><div className="surface-report-card-title"><div><span className="surface-report-kicker">PARAMETER CHART</span><h3>Metric & validity</h3></div><span className="surface-report-method">{report.sections.find((section) => section.kind === "chart-diagnostics")?.method ?? "unavailable"}</span></div>
      {chart ? <><SurfaceReportChartMap chart={chart} selectedSampleIndex={props.selectedSampleIndex} />
        <div className="surface-report-chart-stats">{(["metricDeterminant", "areaScale", "areaDistortion", "angleDistortion"] as const).map((key) =>
        <div key={key}><span>{key === "metricDeterminant" ? "det(g)" : key === "areaScale" ? "√det(g)" : key === "areaDistortion" ? "Area distortion" : "Angle distortion"}</span>
          <strong>{format(chart.statistics[key]?.mean)}</strong><small>{format(chart.statistics[key]?.min)} to {format(chart.statistics[key]?.max)}</small></div>)}</div>
        <div className="surface-report-regions">{(["degenerate", "nearDegenerate", "orientationFlip"] as const).map((kind) => <button key={kind} type="button" disabled={!props.chartLinked || !chart.regions[kind].length}
          onClick={() => props.onSelectChartRegion(kind)}>{kind.replace(/([A-Z])/g, " $1")}<strong>{chart.regions[kind].length}</strong></button>)}</div>
        <div className="surface-report-chart-overlays">{chart.overlays.map((overlay) => <button key={overlay.kind} type="button"
          disabled={!props.onToggleChartOverlay} aria-pressed={overlay.visible} onClick={() => props.onToggleChartOverlay?.(overlay.kind)}>
          {overlay.label} · {overlay.sampleIndices.length} {overlay.visible ? "on" : "off"}</button>)}</div>
        <p className="surface-report-statline">Jacobian rank 2: {chart.jacobianRank.reduce((count, rank) => count + Number(rank === 2), 0).toLocaleString()} / {chart.sampleCount.toLocaleString()}
          {` · atlas ${chart.atlas.charts.length} chart${chart.atlas.charts.length === 1 ? "" : "s"} · ${chart.atlas.overlaps.length} transitions`}</p>
        <p className="surface-report-footnote">{chart.sampleCount.toLocaleString()} parameter samples · seams {chart.domain.periodicSeams.join(", ") || "none"} · metric determinant is sampled. {props.chartLinked ? "Regions link to viewer samples." : "Region selection is unavailable because chart and viewer sample indices differ."}</p></>
        : <div className="surface-report-empty">Chart diagnostics unavailable for this source or not yet computed. <button type="button" onClick={props.onComputeChart}>Compute chart</button></div>}
    </div>

    <div className="surface-report-card" data-testid="surface-report-integrals"><div className="surface-report-card-title"><div><span className="surface-report-kicker">INTEGRAL EVIDENCE</span><h3>Surface integrals</h3></div><span className="surface-report-method">{report.sections.find((section) => section.kind === "surface-integrals")?.method ?? "unavailable"}</span></div>
      <SurfaceIntegralSummary result={report.integrals} lengthUnit={definition.units.length} onCompute={() => props.onComputeIntegrals?.()}
        status={report.sections.find((section) => section.kind === "surface-integrals")?.status} />
    </div>

    <div className="surface-report-card" data-testid="surface-report-derived-mesh"><div className="surface-report-card-title"><div><span className="surface-report-kicker">DERIVED REPRESENTATION</span><h3>Surface → Mesh</h3></div>
      <span className="surface-report-method">{selectedMesh?.identity.state ?? "unavailable"}</span></div>
      {selectedMesh ? <><label className="surface-report-mesh-select">Record <select value={selectedMesh.identity.meshId}
        onChange={(event) => props.derivedMeshActions?.onSelect(event.target.value)}>{report.derivedMeshes.map((record) =>
          <option value={record.identity.meshId} key={record.identity.meshId}>{record.label} · {record.identity.state}</option>)}</select></label>
        {meshCurrent ? <div className="surface-report-chart-stats"><div><span>Geometry</span><strong>{selectedMesh.vertexCount.toLocaleString()} V / {selectedMesh.faceCount.toLocaleString()} F</strong></div>
          <div><span>Mapping</span><strong>{selectedMesh.correspondence.state}</strong><small>{selectedMesh.correspondence.mappedVertexCount.toLocaleString()} vertices</small></div>
          <div><span>Source</span><strong>r{selectedMesh.identity.source.surfaceRevision}</strong></div>
          <div><span>Mesh</span><strong>r{selectedMesh.identity.meshRevision}</strong></div></div>
          : <div className="surface-report-empty">Historical Mesh record from source revision {selectedMesh.identity.source.surfaceRevision}. Geometry values are withheld until regeneration against this Surface.</div>}
        <p className="surface-report-footnote">{selectedMesh.identity.tessellation.method} · {selectedMesh.identity.backend.id} · {selectedMesh.correspondence.kind} correspondence
          {selectedMesh.identity.staleReason ? ` · ${selectedMesh.identity.staleReason}` : ""}</p>
        <div className="surface-report-layer-actions"><button type="button" disabled={!props.derivedMeshActions || !report.derivedMeshes.some((record) => record.identity.state === "live-current" && record.identity.source.surfaceRevision === definition.identity.surfaceRevision)}
          onClick={props.derivedMeshActions?.onShowLive}>Show live Mesh</button>
          <button type="button" disabled={!props.derivedMeshActions} onClick={props.derivedMeshActions?.onRegenerate}>Regenerate</button>
          <button type="button" disabled={!props.derivedMeshActions?.geometryAvailable || !meshCurrent}
            onClick={props.derivedMeshActions?.onBake}>Bake snapshot</button>
          <button type="button" disabled={!props.derivedMeshActions?.geometryAvailable || !meshCurrent}
            onClick={props.derivedMeshActions?.onOpenAnalysis}>Open Mesh Analysis</button></div>
        {selectedMesh.warnings.map((warning, index) => <p className="surface-report-footnote" key={index}>{warning}</p>)}
        <p className="surface-report-footnote">{selectedMesh.history.length} lifecycle events · {props.derivedMeshActions?.status || "Source and Mesh revisions remain distinct."}</p></>
        : <div className="surface-report-empty">No derived Mesh record for this Surface. Create a live tessellation in the Surface Analysis workspace to use Mesh workflows.</div>}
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
