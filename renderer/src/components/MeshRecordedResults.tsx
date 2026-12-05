import { useMemo, useState } from "react";
import type { MeshAnalysisMeshIdentity, MeshAnalysisResult, MeshAnalysisResultStore } from "../mesh/analysisResultStore";
import { createMeshScientificReport, meshReportLabel, meshReportValue,
  meshScientificReportCsv, meshScientificReportHtml } from "../mesh/meshScientificReport";
import { ResultPublicationActions } from "../results/ResultPublicationActions";
import "./meshReports.css";

type Props = { mesh: MeshAnalysisMeshIdentity | null; store: MeshAnalysisResultStore;
  resolveResult: (result: MeshAnalysisResult) => MeshAnalysisResult | null; onOpenAnalysis: () => void };

export function MeshRecordedResults({ mesh, store, resolveResult, onOpenAnalysis }: Props) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<"generation" | "lineage">("generation");
  const entries = Object.entries(store.entries).filter(([, result]) => mesh &&
    (filter === "generation" ? result.identity.key === mesh.key : result.identity.meshId === mesh.meshId))
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt);
  const selected = entries.find(([key]) => key === selectedKey) ?? entries[0];
  const record = selected?.[1];
  const key = selected?.[0];
  const report = useMemo(() => {
    if (!mesh || !record || !key) return null;
    // Missing retained artifacts must not masquerade as completed quantitative results.
    const hydrated = resolveResult(record) ?? { ...record, payload: null };
    return createMeshScientificReport(store, mesh, hydrated, key);
  }, [store, mesh, record, key, resolveResult]);
  const download = (format: "json" | "csv" | "html") => {
    if (!report) return;
    const contents = format === "json" ? JSON.stringify(report, null, 2)
      : format === "csv" ? meshScientificReportCsv(report) : meshScientificReportHtml(report);
    const url = URL.createObjectURL(new Blob([contents], { type: format === "json" ? "application/json;charset=utf-8"
      : format === "csv" ? "text/csv;charset=utf-8" : "text/html;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url;
    link.download = `mesh-${report.source.label}-${report.result.kind}-v${report.result.version}`
      .replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 140) + `.report.${format}`;
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="mesh-reports" data-testid="mesh-recorded-results" aria-label="Mesh scientific reports">
    <header className="mesh-report-card">
      <span className="mesh-report-eyebrow">MESH / SCIENTIFIC REPORTS</span>
      <h2>Analysis reports</h2>
      <p>Review measurements, methods and source evidence for each recorded computation.</p>
      <button type="button" onClick={onOpenAnalysis}>Open Analysis</button>
      <label>Report scope <select aria-label="Mesh report scope" value={filter}
        onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="generation">Current mesh generation</option>
        <option value="lineage">Include earlier generations</option>
      </select></label>
    </header>
    <nav className="mesh-report-card" aria-label="Recorded Mesh results">
      <strong>Recorded results · {entries.length}</strong>
      {!entries.length && <p>{mesh ? "No recorded results for this mesh. Open Analysis and run a computation to create a report."
        : "Select or create a mesh to view its reports."}</p>}
      {entries.map(([entryKey, result]) => <button key={entryKey} type="button"
        data-testid="mesh-report-entry" aria-pressed={key === entryKey} onClick={() => setSelectedKey(entryKey)}>
        <strong>{meshReportLabel(result.kind)}</strong><span>{result.variant} · v{result.resultVersion} · {result.identity.key !== mesh?.key ? "historical" : result.state}</span>
      </button>)}
    </nav>
    {report && <article className="mesh-report-card" data-testid="mesh-report-detail"
      data-evidence-status={report.qualification.status}>
      <div className="mesh-report-eyebrow">{report.source.label}</div>
      <h3>{report.title}</h3>
      <div className="mesh-report-assessment"><strong>{report.qualification.status}</strong>
        <p>{report.qualification.reason}</p><p>{report.claim}</p></div>
      <h4>Source and reproducibility</h4>
      <dl data-testid="mesh-report-provenance">
        <dt>Mesh ID</dt><dd>{report.source.meshId}</dd>
        <dt>Content revision</dt><dd>{report.source.revision}</dd>
        <dt>Source</dt><dd>{report.source.sourceLabel}</dd>
        <dt>Size</dt><dd>{report.source.vertexCount} vertices / {report.source.faceCount} faces</dd>
        <dt>Result</dt><dd>{report.result.variant} · version {report.result.version}</dd>
        <dt>Backend</dt><dd>{report.result.backend}</dd>
        <dt>Recorded</dt><dd>{new Date(report.result.updatedAt).toLocaleString()}</dd>
        <dt>Compute time</dt><dd>{meshReportValue(report.result.computeTimeMs)} ms</dd>
      </dl>
      {!!report.distributions.length && <div className="mesh-report-table-scroll" data-testid="mesh-report-statistics">
        <table><caption>Field statistics</caption><thead><tr><th>Quantity</th><th>Min</th><th>Mean</th><th>Max</th><th>Std. dev.</th><th>Valid / excluded</th></tr></thead>
          <tbody>{report.distributions.map(row => <tr key={row.quantity}><th scope="row">{row.quantity}<small>{row.unit}</small></th>
            <td>{meshReportValue(row.min)}</td><td>{meshReportValue(row.mean)}</td><td>{meshReportValue(row.max)}</td>
            <td>{meshReportValue(row.std)}</td><td>{row.count} / {row.excluded}</td></tr>)}</tbody></table>
        <p>Finite samples passing the recorded validity mask. Standard deviation uses the population convention.</p>
      </div>}
      {!!report.measurements.length && <table data-testid="mesh-report-measurements"><caption>Measurements and checks</caption>
        <thead><tr><th>Quantity</th><th>Value</th><th>Unit</th></tr></thead><tbody>{report.measurements.map((row, i) =>
          <tr key={i}><th scope="row">{row.quantity}</th><td>{meshReportValue(row.value)}</td><td>{row.unit}</td></tr>)}</tbody></table>}
      <details><summary>Parameters and dependencies</summary>
        <pre>{JSON.stringify(report.result.parameters, null, 2)}</pre>
        <p>Parameter identity: {report.result.parameterHash}</p>
        <p>Result key: {report.result.key}</p>
        {report.result.dependencies.length ? <ul>{report.result.dependencies.map((entry, i) =>
          <li key={i}>{entry.kind} · {entry.variant} · version {entry.resultVersion ?? "unrecorded"} · {entry.state}</li>)}</ul>
          : <p>No analysis dependencies recorded.</p>}
      </details>
      {!!report.conventions.length && <details><summary>Methods and conventions</summary><dl>
        {report.conventions.map((row, i) => <div key={i}><dt>{row.quantity}</dt><dd>{meshReportValue(row.value)}</dd></div>)}
      </dl></details>}
      <h4>Limitations and warnings</h4><p>{report.independentCheck}</p>
      {report.result.error && <p role="alert">{report.result.error}</p>}
      {!!report.warnings.length && <ul>{report.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>}
      <button type="button" data-testid="mesh-report-export-html" onClick={() => download("html")}>Download printable report HTML</button>
      <p>Open the downloaded report and use Print to print or save as PDF.</p>
      <ResultPublicationActions publication={report.publication} onExport={download}
        jsonLabel="Export report JSON" csvLabel="Export report CSV" />
    </article>}
  </section>;
}
