import { useMemo, useState } from "react";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { createCurveReport, curveReportCsv, curveReportHtml, curveReportMarkdown,
  formatCurveReportValue, type CurveReportEvidence, type CurveReportTable } from "../curveAnalysis/curveReport";
import { CurveScalarPlots } from "./CurveScalarPlots";
import type { CurveReportProjection, CurveReportVisualization } from "../curveAnalysis/curveReportVisualizations";

type Props = {
  definition: CanonicalCurveDefinition;
  evidence: CurveReportEvidence;
  normalizedProbe: number;
  onSelectProbe: (parameter: number) => void;
};
const Table = ({ table }: { table: CurveReportTable }) => table.rows.length ? <div style={{ overflowX: "auto" }}>
  <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12, textAlign: "left" }}>
    <caption style={{ textAlign: "left", fontWeight: 700, padding: "8px 0" }}>{table.caption}</caption>
    <thead><tr>{table.columns.map(column => <th key={column} scope="col"
      style={{ padding: "7px 10px", borderBottom: "2px solid #cbd5e1", background: "var(--workspace-section-bg, #f1f5f9)" }}>{column}</th>)}</tr></thead>
    <tbody>{table.rows.map((row, index) => <tr key={index}>{row.map((value, column) => <td key={column}
      style={{ padding: "7px 10px", borderBottom: "1px solid #e2e8f0", verticalAlign: "top",
        whiteSpace: typeof value === "number" ? "nowrap" : undefined,
        overflowWrap: typeof value === "number" ? "normal" : "anywhere", maxWidth: 460 }}>
      {formatCurveReportValue(value)}</td>)}</tr>)}</tbody>
  </table>
</div> : <p style={{ color: "var(--workspace-muted-text, #64748b)" }}>{table.caption}: no recorded entries.</p>;

export function CurveAnalysisReport({ definition, evidence, normalizedProbe, onSelectProbe }: Props) {
  const [projection, setProjection] = useState<CurveReportProjection | "auto">("auto");
  const effectiveProjection = projection === "auto" ? definition.dimension === 2 ? "xy" : "isometric" : projection;
  const report = useMemo(() => createCurveReport(definition, evidence, Date.now(), { projection: effectiveProjection }),
    [definition, evidence, effectiveProjection]);
  const exportFigure = (figure: CurveReportVisualization) => {
    const url = URL.createObjectURL(new Blob([figure.svg], { type: "image/svg+xml;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${definition.identity.curveId}-r${definition.identity.curveRevision}-${figure.id}`.replace(/[^a-zA-Z0-9_-]/g, "-") + ".svg";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportReport = (format: "html" | "md" | "json" | "csv") => {
    const body = format === "html" ? curveReportHtml(report) : format === "md" ? curveReportMarkdown(report)
      : format === "csv" ? curveReportCsv(report) : JSON.stringify(report, null, 2);
    const mime = { html: "text/html", md: "text/markdown", json: "application/json", csv: "text/csv" }[format];
    const url = URL.createObjectURL(new Blob([body], { type: `${mime};charset=utf-8` }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${definition.identity.curveId.replace(/[^a-zA-Z0-9_-]/g, "-")}-r${definition.identity.curveRevision}.analysis-report.${format}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const printReport = () => {
    const frame = document.createElement("iframe");
    frame.title = "Printable Curve analysis report";
    frame.style.cssText = "position:fixed;width:1px;height:1px;left:-10000px;top:0;border:0";
    frame.onload = () => {
      const target = frame.contentWindow;
      if (!target) { frame.remove(); return; }
      target.addEventListener("afterprint", () => frame.remove(), { once: true });
      target.focus();
      target.print();
    };
    frame.srcdoc = curveReportHtml(report);
    document.body.appendChild(frame);
  };
  return <article data-testid="curve-analysis-report" data-source-revision={definition.identity.curveRevision}
    data-report-status={report.status} style={{ gridColumn: "1 / -1", overflow: "auto", minHeight: 0,
      background: "var(--workspace-section-bg, #fff)", color: "var(--workspace-text, #17233a)",
      border: "1px solid #dbe2ea", borderRadius: 10, padding: "20px 24px", fontSize: 13, lineHeight: 1.5 }}>
    <header style={{ borderBottom: "1px solid #cbd5e1", paddingBottom: 16 }}>
      <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: "#64748b" }}>Current curve · scientific report</div>
      <h2 style={{ margin: "4px 0 8px", fontSize: 24 }}>{report.title}</h2>
      <div>Revision {definition.identity.curveRevision} · {definition.representation} · {definition.dimension}D · {report.status}</div>
      <div style={{ color: "#64748b", fontSize: 11 }}>Generated {report.generatedAt}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 12 }}>
        {(["html", "md", "json", "csv"] as const).map(format => <button key={format} type="button"
          disabled={report.status !== "current"} onClick={() => exportReport(format)}>
          Export full {format === "md" ? "Markdown" : format.toUpperCase()}</button>)}
        <button type="button" disabled={report.status !== "current"} onClick={printReport}>Print / PDF</button>
      </div>
    </header>
    <nav aria-label="Curve report contents" style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", padding: "14px 0" }}>
      {report.sections.map(entry => <a key={entry.id} href={`#curve-report-${entry.id}`}>{entry.title}</a>)}
      {report.plots.length > 0 && <a href="#curve-report-plots">Scalar plots</a>}
      {report.visualizations.length > 0 && <a href="#curve-report-visualizations">Visual appendix</a>}
    </nav>
    {report.sections.map(entry => {
      const content = <>{entry.paragraphs.map((text, index) => <p key={index}>{text}</p>)}
        {entry.tables.map(item => <Table key={item.caption} table={item} />)}</>;
      return <section key={entry.id} id={`curve-report-${entry.id}`} data-testid={`curve-report-section-${entry.id}`}
        style={{ borderTop: "1px solid #dbe2ea", padding: "12px 0 20px", scrollMarginTop: 12 }}>
        {entry.id === "samples" || entry.id === "controls" ? <details><summary style={{ fontSize: 18, fontWeight: 700, cursor: "pointer" }}>{entry.title}</summary>{content}</details>
          : <><h3 style={{ margin: "6px 0", fontSize: 18 }}>{entry.title}</h3>{content}</>}
      </section>;
    })}
    {report.plots.length > 0 && <section id="curve-report-plots" data-testid="curve-report-section-plots">
      <h3>Scalar plots against parameter</h3>
      <p>Click a plot to move the shared Curve probe. Undefined values are omitted.</p>
      <CurveScalarPlots rows={report.plots} domain="parameter" activeParameter={normalizedProbe} onSelect={onSelectProbe} />
    </section>}
    {report.visualizations.length > 0 && <section id="curve-report-visualizations" data-testid="curve-report-visualizations"
      data-probe-parameter={evidence.probeParameter} style={{ borderTop: "1px solid #cbd5e1", marginTop: 24, paddingTop: 12, scrollMarginTop: 12 }}>
      <h3 style={{ fontSize: 20 }}>Visual appendix</h3>
      <p>These figures use the same source revision and computed samples as the report. Change the projection or move the probe to inspect the local geometry. HTML and Print/PDF include the figures shown here.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", margin: "12px 0 18px" }}>
        <label>Projection <select aria-label="Report visualization projection" value={projection}
          onChange={event => setProjection(event.target.value as typeof projection)}>
          <option value="auto">Automatic</option><option value="xy">XY</option><option value="xz">XZ</option>
          <option value="yz">YZ</option><option value="isometric">Isometric</option>
        </select></label>
        {evidence.field && <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          Report probe <input aria-label="Report probe" type="range" min={0} max={1} step={0.001}
            value={normalizedProbe} onChange={event => onSelectProbe(Number(event.target.value))} />
          <span>{formatCurveReportValue(evidence.probeParameter)}</span>
        </label>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
        {report.visualizations.map(figure => <figure key={figure.id} data-testid={`curve-report-visualization-${figure.id}`}
          data-projection={figure.projection} style={{ margin: 0, border: "1px solid #dbe2ea", borderRadius: 9, padding: 12, minWidth: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 15 }}>{figure.title}</h4>
          <div dangerouslySetInnerHTML={{ __html: figure.svg }} />
          <figcaption style={{ color: "var(--workspace-muted-text, #475569)", fontSize: 11, marginTop: 9 }}>{figure.caption}</figcaption>
          {figure.unavailableReason && <p style={{ fontSize: 11 }}>{figure.unavailableReason}</p>}
          <button type="button" onClick={() => exportFigure(figure)} style={{ marginTop: 9 }}>Save SVG</button>
        </figure>)}
      </div>
    </section>}
  </article>;
}
