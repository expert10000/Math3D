import { useMemo, useState } from "react";
import type { GeometryAnalysisOutput } from "../geometry/analysisPipeline";
import type { GeometryReportEvidence, GeometryReportModel, GeometryReportResult } from "../geometry/geometryReport";
import "./geometryReportPanel.css";

type Props = {
  model: GeometryReportModel;
  viewerImage: string | null;
  savedReports: readonly GeometryReportEvidence[];
  onClose: () => void;
  onSelectObject: (id: string) => void;
  onSelectResult: (id: string, sourceId: string) => void;
  onOpenAtlas: (id?: string) => void;
  onOpenFeature: (id: string) => void;
  onSave: () => void;
  onExport: (format: "json" | "csv") => void;
  onExportSaved: (index: number) => void;
  onPrint: () => void;
  notice: string;
};

const groups: Readonly<Record<string, string>> = {
  "basic-metrics": "Size & position", measurement: "Measurements", "section-analysis": "Sections",
  "curve-analysis": "Curves & edges", "surface-analysis": "Surface differential",
  "intrinsic-geometry": "Intrinsic geometry", "topology-summary": "Topology",
  diagnostics: "Validity", "feature-analysis": "Features",
  "sampled-fields": "Sampled fields", comparison: "Exact ↔ discrete",
  "differential-geometry": "Mesh handoff",
};
const analysisSections = [
  { id: "measurements", title: "Measurements & sections", kinds: ["basic-metrics", "measurement", "section-analysis"],
    featureId: "geometry.measurement", detail: "Area, volume, centroid, bounds, angles and section dimensions." },
  { id: "curves", title: "Curves & edges", kinds: ["curve-analysis"],
    featureId: "geometry.curve-analysis", detail: "Arc length, curvature, torsion and the local curve frame." },
  { id: "surfaces", title: "Surface curvature & principal frame", kinds: ["surface-analysis", "sampled-fields"],
    featureId: "geometry.surface-analysis", detail: "k₁, k₂, H, K, principal directions, normal and fundamental forms." },
  { id: "topology", title: "Topology & validity", kinds: ["topology-summary", "diagnostics"],
    featureId: "geometry.topology-summary", detail: "Vertices, edges, faces, boundaries, manifold state and continuity." },
  { id: "intrinsic", title: "Intrinsic paths & features", kinds: ["intrinsic-geometry", "feature-analysis"],
    featureId: "geometry.intrinsic-geometry", detail: "Metric, geodesics, characteristic lines and intersections." },
  { id: "comparison", title: "Comparison & Mesh handoff", kinds: ["comparison", "differential-geometry"],
    featureId: "geometry.comparison", detail: "Analytic versus discrete error and recorded Mesh analysis handoff." },
] as const;
const value = (v: unknown): string => typeof v === "number" ? Number.isFinite(v) ? v.toPrecision(6) : "undefined"
  : Array.isArray(v) ? v.map(value).join(", ") : v == null ? "—" : String(v);

function ResultOutput({ output }: { output: GeometryAnalysisOutput }) {
  if (output.kind === "table") return <div className="geometry-report-table-wrap"><table>
    <thead><tr>{output.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead>
    <tbody>{output.rows.slice(0, 36).map((row, index) => <tr key={index}>
      {row.map((cell, cellIndex) => <td key={cellIndex}>{value(cell)}</td>)}
    </tr>)}</tbody>
  </table>{output.rows.length > 36 && <small>{output.rows.length - 36} more rows in JSON/CSV</small>}</div>;
  if (output.kind === "curve") return <div className="geometry-report-output">
    <span>{output.label}</span><strong>{output.points.length} points · {output.closed ? "closed" : "open"}</strong>
  </div>;
  return <div className="geometry-report-output">
    <span>{output.label}</span><strong>{value(output.value)} {output.unit ?? ""}</strong>
  </div>;
}

function ResultCard({ result, onSelectResult }: { result: GeometryReportResult; onSelectResult: Props["onSelectResult"] }) {
  return <details className="geometry-report-result" data-status={result.status}
    open={["basic-metrics", "measurement", "surface-analysis", "curve-analysis", "topology-summary"].includes(result.kind)}>
    <summary><span><strong>{groups[result.kind] ?? result.label}</strong><small>{result.sourceLabel} · r{result.sourceRevision} · {result.method}</small></span>
      <b>{result.status}</b></summary>
    <div className="geometry-report-result-body">
      <p>{result.reason}</p>
      {result.basis && <p className="geometry-report-basis">{result.basis} · analytic definition scope</p>}
      {result.status === "current" ? result.outputs.map(output => <ResultOutput key={output.id} output={output} />)
        : <p className="geometry-report-muted">Historical values withheld from report and exports.</p>}
      {result.warnings.map((warning, index) => <p className="geometry-report-warning" key={index}>{warning}</p>)}
      <button type="button" onClick={() => onSelectResult(result.id, result.sourceId)}>Locate result in viewer</button>
    </div>
  </details>;
}

export function GeometryReportPanel({ model, viewerImage, savedReports, onClose, onSelectObject, onSelectResult, onOpenAtlas,
  onOpenFeature, onSave, onExport, onExportSaved, onPrint, notice }: Props) {
  const [tab, setTab] = useState<"analysis" | "lineage" | "registry" | "saved">("analysis");
  const [scope, setScope] = useState<"selected" | "scene">("selected");
  const [query, setQuery] = useState("");
  const visibleResults = useMemo(() => model.results.filter(result =>
    (scope === "scene" || !model.selectedObjectId || result.sourceId === model.selectedObjectId)
    && (!query || `${result.label} ${result.kind} ${result.sourceLabel} ${result.method} ${result.outputs.map(o => o.label).join(" ")}`
      .toLowerCase().includes(query.toLowerCase()))), [model, scope, query]);
  const visibleFeatures = useMemo(() => model.features.filter(feature =>
    !query || `${feature.title} ${feature.id} ${feature.family ?? ""}`.toLowerCase().includes(query.toLowerCase())), [model.features, query]);
  const current = visibleResults.filter(result => result.status === "current").length;
  const affected = visibleResults.filter(result => result.status === "stale" || result.status === "broken").length
    + model.lineage.filter(node => ["stale", "frozen", "broken", "failed"].includes(node.status)
      && (scope === "scene" || !model.selectedObjectId || node.sourceId === model.selectedObjectId
        || node.objectId === model.selectedObjectId)).length;
  const scalarHighlights = visibleResults.filter(result => result.status === "current").flatMap(result =>
    result.outputs.filter(output => output.kind === "scalar").map(output => ({ ...output, source: result.sourceLabel,
      method: result.basis ?? result.method }))).slice(0, 12);
  const lineage = model.lineage.filter(node => scope === "scene" || !model.selectedObjectId
    || node.objectId === model.selectedObjectId || node.sourceId === model.selectedObjectId);
  return <section className="geometry-report" aria-label="Geometry Report" data-testid="geometry-report">
    <header className="geometry-report-header">
      <div><span className="geometry-report-kicker">GEOMETRY / EVIDENCE WORKSPACE</span>
        <h2>Geometry Report</h2>
        <p>{model.selectedObjectName ?? "Scene"}{model.selectedRevision === null ? "" : ` · source r${model.selectedRevision}`}</p></div>
      <button type="button" onClick={onClose} aria-label="Close Geometry Report">Close</button>
    </header>
    <div className="geometry-report-print-viewer">{viewerImage
      ? <img src={viewerImage} alt="Captured Geometry viewer" />
      : <p>Viewer image unavailable in this session.</p>}</div>
    <div className="geometry-report-actions">
      <button type="button" onClick={onSave}>Save</button>
      <button type="button" onClick={() => onExport("json")}>JSON</button>
      <button type="button" onClick={() => onExport("csv")}>CSV</button>
      <button type="button" className="geometry-report-print" onClick={onPrint}>Print</button>
      {notice && <span role="status">{notice}</span>}
    </div>
    <div className="geometry-report-controls">
      <div role="tablist" aria-label="Report sections">
        {(["analysis", "lineage", "registry", "saved"] as const).map(item => <button key={item} type="button" role="tab"
          aria-selected={tab === item} onClick={() => setTab(item)}>{item === "analysis" ? "Analysis" : item === "lineage" ? "Lineage"
            : item === "registry" ? `Registry (${model.features.length})` : `Saved (${savedReports.length})`}</button>)}
      </div>
      <div className="geometry-report-filters"><label>Scope <select value={scope} onChange={event => setScope(event.target.value as typeof scope)}>
        <option value="selected">Selected object</option><option value="scene">Whole scene</option></select></label>
        <label>Find <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Area, curvature, edge…" /></label></div>
    </div>
    <div className="geometry-report-body">
      <div className="geometry-report-summary">
        <div><span>Scene objects</span><strong>{model.sceneObjectCount}</strong></div>
        <div><span>Current analyses</span><strong>{current}</strong></div>
        <div><span>Need attention</span><strong>{affected}</strong></div>
        <div><span>Registered features</span><strong>{model.features.length}</strong></div>
      </div>
      <div className="geometry-report-tab-content" data-active={tab === "analysis"}>
        <div className="geometry-report-section-head"><div><span>QUANTITATIVE EVIDENCE</span><h3>Measurements & analysis</h3></div>
          <button type="button" onClick={() => onOpenFeature("geometry.measurement")}>Run measurements</button></div>
        {model.edge && <div className="geometry-report-edge" data-testid="geometry-report-selected-edge">
          <div><span>SELECTED EDGE · DISPLAY MESH</span><strong>Edge {model.edge.vertices.join("–")}</strong>
            <small>Source r{model.edge.sourceRevision} · measured between picked mesh vertices</small></div>
          <strong>{value(model.edge.length)} scene-unit</strong></div>}
        {scalarHighlights.length > 0 && <div className="geometry-report-highlights">
          {scalarHighlights.map((output, index) => <div key={`${output.source}-${output.id}-${index}`}>
            <span>{output.label}</span><strong>{value(output.value)} <small>{output.unit ?? ""}</small></strong>
            <small>{output.source} · {output.method}</small></div>)}
        </div>}
        {analysisSections.map(section => {
          const sectionResults = visibleResults.filter(result => (section.kinds as readonly string[]).includes(result.kind));
          if (query && !sectionResults.length) return null;
          return <section className="geometry-report-analysis-section" key={section.id} data-testid={`geometry-report-section-${section.id}`}>
            <div className="geometry-report-analysis-heading"><div><h4>{section.title}</h4><p>{section.detail}</p></div>
              <button type="button" onClick={() => onOpenFeature(section.featureId)}>{sectionResults.length ? "Open tools" : "Compute"}</button></div>
            {sectionResults.length ? sectionResults.map(result => <ResultCard key={result.id} result={result} onSelectResult={onSelectResult} />)
              : <div className="geometry-report-empty">No recorded result for this scene and scope. Open the relevant Analysis tools to compute it.</div>}
          </section>;
        })}
      </div>
      <div className="geometry-report-tab-content" data-active={tab === "lineage"}>
        <div className="geometry-report-section-head"><div><span>CONSTRUCTION RECORD</span><h3>Lineage & derived results</h3></div>
          <button type="button" onClick={() => onOpenAtlas(model.selectedObjectId ? `object:${model.selectedObjectId}` : undefined)}>Open Atlas</button></div>
        {lineage.map(node => <button className="geometry-report-lineage" type="button" key={node.id}
          data-status={node.status} onClick={() => node.objectId ? onSelectObject(node.objectId) : node.sourceId ? onSelectObject(node.sourceId) : onOpenAtlas(node.id)}>
          <span><strong>{node.label}</strong><small>{node.lane} · {node.kind} · {node.reason ?? "Recorded in scene lineage"}</small></span>
          <b>{node.status}</b></button>)}
        {!lineage.length && <div className="geometry-report-empty">No construction descendants or handoffs in this scope.</div>}
      </div>
      <div className="geometry-report-tab-content" data-active={tab === "registry"}>
        <div className="geometry-report-section-head"><div><span>COMPLETE GEOMETRY INVENTORY</span><h3>Feature coverage</h3></div></div>
        <p className="geometry-report-muted">Availability describes the command. Evidence counts come from current analyses and scene lineage; other tools do not create a direct report record.</p>
        {(["Create", "Edit", "View", "Analyze", "Export", "Study"] as const).map(group => {
          const features = visibleFeatures.filter(feature => feature.group === group);
          return features.length ? <div key={group} className="geometry-report-feature-group"><h4>{group} <small>{features.length}</small></h4>
            {features.map(feature => <button type="button" key={feature.id} className="geometry-report-feature"
              onClick={() => onOpenFeature(feature.id)}>
              <span><strong>{feature.title}</strong><small>{feature.id} · {feature.detail}</small></span>
              <span className="geometry-report-feature-status">{feature.availability ?? "supported"}<small>{feature.id === "geometry.report" || feature.id === "geometry.report-export"
                ? `${savedReports.length} saved snapshot(s)`
                : feature.currentCount ? `${feature.currentCount} current evidence`
                  : feature.resultCount ? `${feature.resultCount} historical` : "no direct record"}</small></span>
            </button>)}</div> : null;
        })}
      </div>
      <div className="geometry-report-tab-content geometry-report-saved-tab" data-active={tab === "saved"}>
        <div className="geometry-report-section-head"><div><span>VERSIONED SNAPSHOTS</span><h3>Saved reports</h3></div></div>
        {savedReports.map((snapshot, index) => <div className="geometry-report-saved" key={`${snapshot.createdAt}-${index}`}>
          <span><strong>{snapshot.scope.selectedObjectName ?? "Scene"} · r{snapshot.scope.selectedRevision ?? "—"}</strong>
            <small>{snapshot.createdAt} · {snapshot.results.length} result records · {snapshot.features.length} registry features</small></span>
          <button type="button" onClick={() => onExportSaved(index)}>JSON</button>
        </div>)}
        {!savedReports.length && <div className="geometry-report-empty">No saved report snapshots. Use Save to record the current report.</div>}
      </div>
      <footer>Values are shown only for current recorded results. Analytic definitions, display meshes and saved Mesh handoffs retain separate methods and revisions.</footer>
    </div>
  </section>;
}
