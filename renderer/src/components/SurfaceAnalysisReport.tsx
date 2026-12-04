import { useEffect, useRef, useState } from "react";
import type { SurfaceChartPayload, SurfaceCurvatureClass, SurfaceCurveResultLayer } from "../surfaceAnalysis/contracts";
import { surfaceReportLocalValues, surfaceReportPrincipalDirections, type SurfaceReportModel } from "../surfaceAnalysis/surfaceReport";
import { surfaceReportDomainSummary, surfaceReportSourceFormula } from "../surfaceAnalysis/surfaceReportSource";
import type { SurfaceCurvatureScalar } from "./SurfaceAnalysisWorkspacePanels";
import { SurfaceIntegralSummary } from "./SurfaceIntegralSummary";
import { SurfaceConvergencePanel, type SurfaceConvergenceControls } from "./SurfaceConvergencePanel";
import { SurfaceParameterChart, type SurfaceChartControls } from "./SurfaceParameterChart";
import { getSurfaceAnalysisPreset, SURFACE_ANALYSIS_PRESETS } from "../surfaceAnalysis/presets";
import { reportChartRegionSamples, type ReportRangeMode } from "../surfaceAnalysis/surfaceReportInteraction";
import { SurfaceCurvatureHistogram } from "./SurfaceCurvatureHistogram";
import { paletteCssGradient, type ColorPalette } from "./colorPalette";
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
  "surface-convergence": "Surface convergence",
  "derived-surface-mesh": "Derived Mesh",
};
const reportSections = [
  ["overview", "Overview"], ["probe", "Probe"], ["layers", "Layers"],
  ["chart", "Chart"], ["integrals", "Integrals"], ["convergence", "Convergence"], ["evidence", "Evidence"],
] as const;
type ReportSection = typeof reportSections[number][0];
type FieldScale = { min: number; max: number };

function SurfaceReportLegend({ field, range, units, palette }: {
  field: SurfaceCurvatureScalar; range: FieldScale; units: string; palette: ColorPalette;
}) {
  const { min, max } = range;
  const zero = min < 0 && max > 0 ? 100 * -min / (max - min) : null;
  return <div className="surface-report-legend" data-testid="surface-report-legend">
    <span>{FIELDS.find(({ key }) => key === field)?.name} · {units === "1" ? "dimensionless" : units}</span>
    <div className="surface-report-legend-scale" style={{ backgroundImage: paletteCssGradient(palette, min === max) }}>
      {zero !== null && <i style={{ left: `${zero}%` }} />}
    </div>
    <div className="surface-report-legend-ticks"><span>{format(min)}</span>
      {zero !== null && <span className="surface-report-zero" style={{ left: `${zero}%` }}>0</span>}
      <span>{min === max ? "" : format(max)}</span></div>
  </div>;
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

export function SurfaceReportViewerBar({ report, selectedField, range, palette = "blueRed", onClose }: {
  report: SurfaceReportModel;
  selectedField: SurfaceCurvatureScalar;
  range?: FieldScale | null;
  palette?: ColorPalette;
  onClose: () => void;
}) {
  return <div className="surface-report-viewer-bar" data-testid="surface-report-viewer-bar">
    <div className="surface-report-viewer-heading"><span className="surface-report-kicker">SURFACE ANALYSIS / REPORT</span>
      <strong>{report.definition.identity.label}</strong><span>Revision {report.definition.identity.surfaceRevision} · {report.definition.representation}</span></div>
    {range && report.curvature && <SurfaceReportLegend field={selectedField} range={range}
      units={report.curvature.units[selectedField]} palette={palette} />}
    <button className="surface-report-close" type="button" onClick={onClose}>Close report</button>
  </div>;
}

type Props = {
  report: SurfaceReportModel;
  selectedField: SurfaceCurvatureScalar;
  selectedSampleIndex: number | null;
  viewerImage: string | null;
  chartLinked: boolean;
  chartControls: SurfaceChartControls;
  fieldLinked?: boolean;
  selectedSamples?: Uint8Array | null;
  onSelectSamples?: (indices: readonly number[]) => void;
  onClearSelection?: () => void;
  range?: FieldScale | null;
  rangeMode?: ReportRangeMode;
  palette?: ColorPalette;
  onSelectRangeMode?: (mode: ReportRangeMode) => void;
  onSelectPalette?: (palette: ColorPalette) => void;
  onApplyPreset?: (id: string) => void | Promise<void>;
  presetStatus?: string;
  mobileViewer?: () => void;
  curvatureBusy?: boolean;
  curvatureAvailable?: boolean;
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
  convergenceControls?: SurfaceConvergenceControls;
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
  const root = useRef<HTMLElement>(null);
  const [section, setSection] = useState<ReportSection>("overview");
  const goToSection = (next: ReportSection) => {
    setSection(next);
    root.current?.querySelector<HTMLElement>(`[data-report-section="${next}"]`)?.scrollIntoView({ block: "start" });
  };
  const previousPreset = useRef(report.preset?.id);
  useEffect(() => {
    if (previousPreset.current === report.preset?.id) return;
    previousPreset.current = report.preset?.id;
    const preset = report.preset && getSurfaceAnalysisPreset(report.preset.id);
    if (!preset) return;
    const next = preset.probe ? "probe" : preset.curves || preset.features ? "layers" : preset.chart ? "chart" : "overview";
    setSection(next);
    root.current?.querySelector<HTMLElement>(`[data-report-section="${next}"]`)?.scrollIntoView({ block: "start" });
  }, [report.preset]);
  const selectionCount = props.selectedSamples?.reduce((total, flag) => total + Number(flag !== 0), 0) ?? 0;
  const palette = props.palette ?? "blueRed";
  const printRange = props.range;
  return <section ref={root} className="surface-report" data-testid="surface-analysis-report" aria-label="Surface Analysis Report">
    <header className="surface-report-sticky">
      <div className="surface-report-screen-head"><div>
        <h2>Surface report</h2><p>{definition.identity.label} · revision {definition.identity.surfaceRevision}</p></div>
        <div className="surface-report-actions">
          {props.mobileViewer && <button type="button" onClick={props.mobileViewer}>Viewer</button>}
          <button type="button" disabled={report.sourceStatus !== "current"} onClick={props.onSave}>Save</button>
          <button type="button" onClick={() => props.onExport("json")}>JSON</button>
          <button type="button" onClick={() => props.onExport("csv")}>CSV</button>
          <button type="button" className="surface-report-primary" onClick={props.onPrint}>Print</button>
        </div></div>
      <nav className="surface-report-section-nav" aria-label="Report sections">{reportSections.filter(([id]) => id !== "convergence" || props.convergenceControls).map(([id, label]) =>
        <button key={id} type="button" aria-current={section === id ? "location" : undefined} onClick={() => goToSection(id)}>{label}</button>)}</nav>
      {props.onApplyPreset && <div className="surface-report-preset-bar">
        <label>Layer preset <select aria-label="Report layer preset" value={report.preset?.id ?? ""} onChange={(event) => {
          if (event.target.value) void props.onApplyPreset?.(event.target.value);
        }}><option value="" disabled>Choose preset</option>{SURFACE_ANALYSIS_PRESETS.map((preset) =>
          <option value={preset.id} key={preset.id}>{preset.label}</option>)}</select></label>
        {report.preset && <button type="button" className="surface-report-preset-results" onClick={() => goToSection("evidence")}>
          {report.preset.outputs.filter(({ available }) => available).length}/{report.preset.outputs.length} outputs available
        </button>}
        {selectionCount > 0 && <span className="surface-report-selection-status" role="status">{selectionCount.toLocaleString()} selected
          <button type="button" onClick={() => goToSection("integrals")}>Integrals</button>
          <button type="button" onClick={props.onClearSelection}>Clear</button></span>}
      </div>}
      {props.presetStatus && <p className="surface-report-preset-status" role="status">{props.presetStatus}</p>}
    </header>
    <div className="surface-report-print-head"><span>SURFACE ANALYSIS REPORT</span><h1>{definition.identity.label}</h1>
      <p>{definition.representation} · revision {definition.identity.surfaceRevision} · {surfaceReportDomainSummary(definition)}</p>
      <figure>{props.viewerImage ? <img src={props.viewerImage} alt="Captured Surface viewer" /> : <p>Viewer image unavailable in this session.</p>}
        {printRange && <figcaption><SurfaceReportLegend field={selectedField} range={printRange} units={unit} palette={palette} /></figcaption>}
      </figure>
      <h2>Source formula</h2>
      <p>{sourceFormula.qualification}{sourceFormula.lines.length === 0 ? ` · ${sourceFormula.note}` : ""}</p>
      <dl>{sourceFormula.lines.map((line) => <div key={line.label}><dt>{line.label}</dt><dd>{line.expression}</dd></div>)}</dl>
      <h2>Curvature summary</h2>
      <table><thead><tr>{["Quantity", "Sample mean", "Sample range", "Units", "Samples"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{FIELDS.map(({ key, name }) => {
          const stats = curvature?.statistics[key];
          return <tr key={key}><th scope="row">{fieldSymbol(key)} · {name}</th><td>{format(stats?.mean)}</td>
            <td>{stats ? `${format(stats.min)} to ${format(stats.max)}` : "—"}</td><td>{curvature?.units[key] ?? "—"}</td>
            <td>{stats?.count ?? "—"}</td></tr>;
        })}</tbody></table>
      <p>{curvatureSection?.status ?? "Unavailable"} · {curvatureSection?.method ?? "No current calculation"}{report.preset ? ` · Preset: ${report.preset.label}` : ""}</p>
      {statistics && (() => {
        const bins = statistics.histogram;
        const peak = Math.max(1, ...bins.map(({ count }) => count));
        const width = 216 / Math.max(1, bins.length);
        return <figure className="surface-report-print-distribution">
          <figcaption>{fieldSymbol(selectedField)} sampled distribution · {unit === "1" ? "dimensionless" : unit}</figcaption>
          <svg viewBox="0 0 240 60" role="img" aria-label="Printed curvature distribution">
            <path d="M12,45H228" stroke="#698995" />
            {bins.map(({ count }, index) => <rect key={index} x={12 + index * width} y={45 - 36 * count / peak}
              width={width * .84} height={36 * count / peak} fill="#236d83" />)}
            <g fontSize="5.5" fill="#234859"><text x="12" y="55">{format(statistics.min)}</text>
              <text x="228" y="55" textAnchor="end">{format(statistics.max)}</text></g>
          </svg>
        </figure>;
      })()}
    </div>

    <div className="surface-report-card surface-report-overview-print-hidden" data-report-section="overview" data-testid="surface-report-source-properties">
      <div className="surface-report-card-title"><h3>Formula & properties</h3>
        <span className="surface-report-method">{sourceFormula.qualification}</span></div>
      {sourceFormula.lines.length ? <div className="surface-report-source-formulas">{sourceFormula.lines.map((line) =>
        <div key={line.label}><span>{line.label}</span><code>{line.expression}</code></div>)}</div>
        : <div className="surface-report-empty">{sourceFormula.note}</div>}
      <p className="surface-report-domain">{surfaceReportDomainSummary(definition)}</p>
      <details className="surface-report-source-details"><summary>Units, orientation & sampling</summary>
        {sourceFormula.lines.length > 0 && <p className="surface-report-footnote">{sourceFormula.note}</p>}
        <div className="surface-report-source-properties">
          {formulaProperty("Family", definition.source.familyId)}
          {formulaProperty("Representation", definition.representation)}
          {formulaProperty("Units", `${definition.units.length} · angles ${definition.units.angle}`)}
          {formulaProperty("Orientation", `${definition.orientation.description} (${definition.orientation.sign > 0 ? "+" : "−"})`)}
          {formulaProperty("Sampling", Object.entries(definition.sampling).map(([name, value]) => `${name} ${value}`).join(" · ") || "source mesh")}
        </div>
        <div className="surface-report-formula-key"><span>E = ⟨Sᵤ,Sᵤ⟩</span><span>F = ⟨Sᵤ,Sᵥ⟩</span><span>G = ⟨Sᵥ,Sᵥ⟩</span><span>dA = √(EG − F²) du dv</span></div>
      </details>
    </div>

    <div className="surface-report-card surface-report-overview-print-hidden" data-testid="surface-report-curvature-overview">
      <div className="surface-report-card-title"><h3>All curvature fields</h3>
        <span className="surface-report-method">{curvatureSection?.status ?? "unavailable"} · {curvatureSection?.method ?? "not computed"}</span></div>
      <p className="surface-report-footnote">{curvature ? `${report.validCount.toLocaleString()} valid · ${report.uncertainCount.toLocaleString()} uncertain · ${report.directionCount.toLocaleString()} with directions` : "Sample mean and range"} </p>
      <div className="surface-report-curvature-grid">{FIELDS.map(({ key, name }) => {
        const stats = curvature?.statistics[key]; const fieldUnit = curvature?.units[key] ?? "";
        return <button key={key} type="button" data-testid={`surface-report-overview-${key}`} disabled={!stats}
          aria-pressed={selectedField === key} onClick={() => props.onSelectField(key)}>
          <span><b>{fieldSymbol(key)}</b>{name}</span><strong>{format(stats?.mean)}</strong>
          <small>{stats ? `${format(stats.min)} to ${format(stats.max)} · ${fieldUnit} · ${stats.count} samples` : curvatureSection?.status === "historical" ? "Historical values withheld" : "Not computed or unavailable"}</small>
        </button>;
      })}</div>
      {!curvature && <div className="surface-report-empty" role="status">
        {props.curvatureBusy ? "Computing curvature…" : curvatureSection?.status === "historical"
          ? "The curvature field is historical for this source." : props.curvatureAvailable === false
            ? "This source has no current curvature samples." : "No current curvature field is available."}
        {!props.curvatureBusy && props.curvatureAvailable !== false && <button type="button" onClick={props.onComputeCurvature}>Compute curvature</button>}
      </div>}
      {curvature && <div className="surface-report-map-settings">
        {props.onSelectPalette && <label>Palette <select aria-label="Report curvature palette" value={palette} onChange={(event) => props.onSelectPalette?.(event.target.value as ColorPalette)}>
          <option value="blueRed">Blue / red</option><option value="redYellow">Red / yellow</option><option value="grayscale">Grayscale</option><option value="rainbow">Rainbow</option>
        </select></label>}
        {props.onSelectRangeMode && <label>Range <select aria-label="Report curvature range" value={props.rangeMode} onChange={(event) => props.onSelectRangeMode?.(event.target.value as ReportRangeMode)}>
          <option value="automatic">Sample range</option><option value="symmetric">Symmetric</option><option value="percentile">5th–95th percentile</option>
        </select></label>}
      </div>}
    </div>

    <div className="surface-report-card" data-testid="surface-report-field-card">
      <div className="surface-report-card-title"><div><span className="surface-report-kicker">FIELD MAP</span><h3>{FIELDS.find((field) => field.key === selectedField)?.name}{selectedField === "shapeIndex" || selectedField === "curvedness" ? "" : " curvature"} <em>{fieldSymbol(selectedField)}</em></h3></div>
        <span className="surface-report-method">{report.sections.find((section) => section.kind === "curvature-field")?.method ?? "unavailable"}</span></div>
      {statistics && curvature ? <><div className="surface-report-range"><strong>{format(statistics.min)}</strong><span>to</span><strong>{format(statistics.max)}</strong><small>{unit}</small></div>
        <SurfaceCurvatureHistogram field={curvature} scalar={selectedField} idPrefix="surface-report"
          selection={props.fieldLinked ? props.selectedSamples : null} onSelect={props.fieldLinked ? props.onSelectSamples : undefined} />
        <div className="surface-report-statline">Sampled distribution · mean {format(statistics.mean)} · p05 {format(statistics.p05)} · p95 {format(statistics.p95)}</div></>
        : <div className="surface-report-empty">No qualified samples for this field.</div>}
      <div className="surface-report-regions" aria-label="Curvature regions">
        {curvature?.regions.filter((region) => region.classification !== "invalid").map((region) =>
          <button key={region.classification} type="button" disabled={!region.indices.length} onClick={() => props.onSelectRegion(region.classification)}>
            <span className={`surface-report-region-dot ${region.classification}`} />{region.classification}<strong>{region.indices.length}</strong></button>)}
      </div><p className="surface-report-footnote">Regions and extrema cover evaluated samples. Selection links to the viewer when the sample mapping is available.</p>
      <div className="surface-report-formula-key"><span>K = k₁k₂</span><span>H = (k₁ + k₂) / 2</span><span>C = √((k₁² + k₂²) / 2)</span><span>S = (2/π) atan((k₁ + k₂) / (k₁ − k₂)) where defined</span></div>
    </div>

    <div className="surface-report-card" data-report-section="probe" data-testid="surface-report-local-card">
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

    <div className="surface-report-card" data-report-section="layers" data-testid="surface-report-layers-card"><div className="surface-report-card-title"><div><span className="surface-report-kicker">FEATURE LAYERS</span><h3>Lines & landmarks</h3></div><span className="surface-report-method">{report.curveLayers.length + report.featureLayers.length} layers</span></div>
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

    <div className="surface-report-card" data-report-section="chart" data-testid="surface-report-chart-card"><div className="surface-report-card-title"><div><span className="surface-report-kicker">PARAMETER CHART</span><h3>Metric & validity</h3></div><span className="surface-report-method">{report.sections.find((section) => section.kind === "chart-diagnostics")?.method ?? "unavailable"}</span></div>
      {chart ? <><SurfaceParameterChart chart={chart} controls={props.chartControls} />
        {props.chartLinked && props.onSelectSamples && <details className="surface-report-chart-bounds">
          <summary>Drag to select samples or enter UV bounds</summary>
          <form onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            const uMin = Number(values.get("uMin")), uMax = Number(values.get("uMax"));
            const vMin = Number(values.get("vMin")), vMax = Number(values.get("vMax"));
            props.onSelectSamples?.(reportChartRegionSamples(chart, { uMin: Math.min(uMin, uMax), uMax: Math.max(uMin, uMax),
              vMin: Math.min(vMin, vMax), vMax: Math.max(vMin, vMax) }));
          }}>
            {([["uMin", "u min", chart.domain.u.min], ["uMax", "u max", chart.domain.u.max],
              ["vMin", "v min", chart.domain.v.min], ["vMax", "v max", chart.domain.v.max]] as const).map(([name, label, value]) =>
              <label key={name}>{label}<input name={name} type="number" step="any" defaultValue={value} required /></label>)}
            <button type="submit">Select UV region</button>
          </form>
        </details>}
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

    <div className="surface-report-card" data-report-section="integrals" data-testid="surface-report-integrals"><div className="surface-report-card-title"><div><span className="surface-report-kicker">INTEGRAL EVIDENCE</span><h3>Surface integrals</h3></div><span className="surface-report-method">{report.sections.find((section) => section.kind === "surface-integrals")?.method ?? "unavailable"}</span></div>
      {selectionCount > 0 && <p className="surface-report-footnote" data-testid="surface-report-integral-selection-ready">{selectionCount.toLocaleString()} samples selected. Compute integrals to record this region.</p>}
      <SurfaceIntegralSummary result={report.integrals} lengthUnit={definition.units.length} onCompute={() => props.onComputeIntegrals?.()}
        status={report.sections.find((section) => section.kind === "surface-integrals")?.status} />
    </div>
    {props.convergenceControls && <div data-report-section="convergence" className={`surface-report-card surface-report-convergence-card${report.convergence ? "" : " surface-report-no-print"}`}>
      <SurfaceConvergencePanel controls={props.convergenceControls} lengthUnit={definition.units.length} />
    </div>}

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

    <div className="surface-report-card surface-report-evidence" data-report-section="evidence" data-testid="surface-report-provenance"><span className="surface-report-kicker">SOURCE & EVIDENCE</span><h3>Provenance ledger</h3>
      {report.preset && <div className="surface-report-preset-evidence" data-testid="surface-report-preset-evidence">
        <strong>{report.preset.label}</strong><ul>{report.preset.outputs.map(({ layer, available }) =>
          <li key={layer}>{layer.replaceAll("-", " ")} <strong>{available ? "Available" : "Unavailable"}</strong></li>)}</ul>
      </div>}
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
