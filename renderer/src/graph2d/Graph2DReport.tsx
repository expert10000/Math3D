import { useEffect, useRef, useState } from "react";
import { MATH3D_PLATFORM_DISCOVERY, graph2DPinnedProbeState, graph2DPublicationCSVCell,
  GRAPH_REPORT_OPERATIONS, graphReportResultCurrent, graphReportPublicationHtml, parseProjectGraphReport,
  type Graph2DDocument, type Graph2DProbeContext, type Graph2DPublicationTable, type Math3DProject,
  type GraphReportResult, type GraphReportSettings, type GraphReportTarget, type GraphReportOperation,
  type ProjectGraphReport, type GraphReportLayout } from "@math3d/core";
import { useGraphReportQueue } from "./useGraphReportQueue";
import { captureGraphReportFigure, graphReportRaster } from "./captureGraphReportFigure";
import "./graph2dReport.css";

const features = (["constructors", "commands", "visualizations", "exporters"] as const)
  .flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", kind));
export const graphReportCurrent = (document: Graph2DDocument, table: Graph2DPublicationTable) => {
  const source = table.publication.provenance.source;
  return source.documentId === document.identity.id && source.revision === document.identity.revision && source.structuralHash === document.identity.structuralHash;
};
const download = (name: string, value: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([value], { type: mime }));
  const anchor = globalThis.document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const names: Record<GraphReportOperation, string> = { critical: "Roots, extrema and inflections", integral: "Integral / polar swept area",
  "arc-length": "Arc length", intersections: "Pair intersections", comparison: "Difference curve and intersections", sweep: "Parameter sweep" };
const initialSettings = (document: Graph2DDocument): GraphReportSettings => {
  const parameter = document.source.variables.find(p => p.control);
  return { min: document.display.viewport.xMin, max: document.display.viewport.xMax, tolerance: 1e-6,
    maxEvaluations: 12000, secondObjectId: "", parameter: parameter?.name ?? "", parameterMin: parameter?.control?.min ?? -1,
    parameterMax: parameter?.control?.max ?? 1, samples: 17, fixedX: 0 };
};
function StudyChart({ result }: { result: GraphReportResult }) {
  const points = result.segments.flatMap(s => s.points);
  if (!points.length) return null;
  const xs = points.map(p => p.x), ys = points.map(p => p.y), minX = Math.min(...xs), maxX = Math.max(...xs),
    minY = Math.min(...ys), maxY = Math.max(...ys), dx = maxX - minX || 1, dy = maxY - minY || 1;
  return <figure className="graph2d-report-study"><svg viewBox="0 0 640 230" role="img" aria-label={`${result.label} sampled curve`}>
    <path d="M50 10V190H620" fill="none" stroke="currentColor" />
    {result.segments.map((s, i) => <polyline key={i} points={s.points.map(p => `${50 + (p.x - minX) / dx * 570},${180 - (p.y - minY) / dy * 160}`).join(" ")}
      fill="none" stroke="#0f766e" strokeWidth="2.5" />)}
    <text x="50" y="210">{minX.toPrecision(4)}</text><text x="550" y="210">{maxX.toPrecision(4)}</text>
    <text x="4" y="25">{maxY.toPrecision(4)}</text><text x="4" y="180">{minY.toPrecision(4)}</text>
  </svg><figcaption>{result.operation === "sweep" ? `Horizontal: ${result.settings.parameter}; vertical: y at x=${result.settings.fixedX}.` : "Horizontal: authored x; vertical: f(x) − g(x)."} Sampled geometry; gaps retained.</figcaption></figure>;
}
export function Graph2DReport({ open, document, analyses, context, project, onSaveReport, onDeleteReport,
  onClose, onSelect, onAnalyze, onExport, onLocate, onLocateProbe, onDifference }: {
  open: boolean; document: Graph2DDocument; analyses: readonly Graph2DPublicationTable[]; context: Graph2DProbeContext;
  project?: Math3DProject | null; onSaveReport?: (report: ProjectGraphReport) => void; onDeleteReport?: (id: string) => void;
  onClose: () => void; onSelect: (id: string) => void; onAnalyze: () => void; onExport: () => void;
  onLocate?: (result: GraphReportResult, target: GraphReportTarget) => void;
  onLocateProbe?: (id: string) => void; onDifference?: (result: GraphReportResult) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null), opener = useRef<HTMLElement | null>(null), preview = useRef<HTMLIFrameElement>(null);
  const latest = useRef(document); latest.current = document;
  const [tab, setTab] = useState("Analysis"), [scope, setScope] = useState("selected"), [query, setQuery] = useState("");
  const [settings, setSettings] = useState(() => initialSettings(document));
  const [plan, setPlan] = useState<ProjectGraphReport["plan"]>({ scope: "selected", objectIds: [], operations: ["critical", "integral", "arc-length"] });
  const [operations, setOperations] = useState<GraphReportOperation[]>(["critical", "integral", "arc-length"]);
  const [name, setName] = useState(`${document.metadata.title} report`.slice(0, 160));
  const [figureCapture, setFigureCapture] = useState<{ hash: string; image: string | null } | null>(null);
  const image = figureCapture?.hash === document.identity.structuralHash ? figureCapture.image : null;
  const [loaded, setLoaded] = useState<ProjectGraphReport | null>(null), [notice, setNotice] = useState(""), [saving, setSaving] = useState(false);
  const [layout, setLayout] = useState<GraphReportLayout>({ title: document.metadata.title, annotation: "", resultIds: [], orientation: "portrait" });
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null), [html, setHtml] = useState<{ key: string; value: string } | null>(null);
  const [layoutError, setLayoutError] = useState("");
  const queue = useGraphReportQueue(document, open);
  useEffect(() => {
    const dialog = ref.current!;
    if (open) {
      setFigureCapture({ hash: document.identity.structuralHash, image: captureGraphReportFigure() });
      if (!dialog.open) { opener.current = globalThis.document.activeElement as HTMLElement;
        dialog.showModal(); dialog.querySelector<HTMLButtonElement>("button")?.focus(); }
    } else if (dialog.open) { dialog.close(); opener.current?.focus(); }
  }, [open, document.identity.id, document.identity.structuralHash]);
  const current = queue.results.filter(r => graphReportResultCurrent(document, r));
  const historical = queue.results.length - current.length;
  const workspaceTables = analyses.filter(t => graphReportCurrent(document, t));
  const snapshotResults = loaded ? loaded.results : current;
  const selection = (selectedIds ?? snapshotResults.map(r => r.id)).filter(id => snapshotResults.some(r => r.id === id));
  const buildSnapshot = async (): Promise<ProjectGraphReport> => {
    const identity = { ...document.identity };
    const figure = loaded ? loaded.figure : await graphReportRaster(image);
    if (!loaded && !graphReportResultCurrent(latest.current, { source: identity })) throw new Error("Source changed while capturing. Reopen the report and recompute.");
    return parseProjectGraphReport({ format: "math3d.graph-report.v1", id: loaded?.id ?? crypto.randomUUID(), name: name.trim(),
      createdAt: loaded?.createdAt ?? Date.now(), source: loaded?.source ?? identity, settings: loaded?.settings ?? settings,
      results: snapshotResults.filter(r => selection.includes(r.id)), plan: loaded?.plan ?? plan, figure, units: loaded?.units ?? { x: document.display.axes.axisLabels?.xUnit || "unspecified", y: document.display.axes.axisLabels?.yUnit || "unspecified" },
      layout: { ...layout, resultIds: selection } });
  };
  const layoutKey = open && tab === "Publication" ? JSON.stringify({ source: document.identity, loaded, name, layout, selection, settings, plan, results: snapshotResults, image }) : "";
  useEffect(() => {
    if (!open || tab !== "Publication") return;
    let stopped = false;
    setLayoutError("");
    const timer = setTimeout(() => { buildSnapshot().then(snapshot => { if (!stopped) setHtml({ key: layoutKey, value: graphReportPublicationHtml(snapshot) }); })
      .catch(error => { if (!stopped) setLayoutError((error as Error).message); }); }, 150);
    return () => { stopped = true; clearTimeout(timer); };
  }, [open, tab, layoutKey]);
  const run = () => {
    setLoaded(null); setSelectedIds(null); setNotice("");
    const ids = scope === "scene" ? document.source.objects.map(o => o.id) : document.selection.objectId ? [document.selection.objectId] : [];
    setPlan({ scope: scope as "selected" | "scene", objectIds: ids, operations });
    void queue.start(ids, operations, settings);
  };
  const save = async () => {
    try { setSaving(true); if (!onSaveReport) throw new Error("Project persistence is unavailable in this host.");
      if (loaded && !graphReportResultCurrent(document, loaded)) throw new Error("Historical evidence cannot be saved as current. Export it or recompute for this source.");
      const snapshot = await buildSnapshot();
      onSaveReport({ ...snapshot, id: crypto.randomUUID(), createdAt: Date.now() });
      setNotice("Named report saved inside the Project. It is retained across restarts and Project export.");
    } catch (e) { setNotice((e as Error).message); } finally { setSaving(false); }
  };
  const matches = (label: string) => label.toLowerCase().includes(query.toLowerCase());
  const saved = project?.graphReports ?? [];
  if (!open) return <dialog ref={ref} className="graph2d-report" />;
  return <dialog ref={ref} className="graph2d-report" aria-labelledby="graph-report-title" data-testid="graph2d-report"
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <header><div><small>GRAPHS / ANALYSIS WORKSPACE</small><h2 id="graph-report-title">Graph Report</h2>
      <p>{document.metadata.title} · source r{document.identity.revision} · {project?.metadata.title ?? "Project created when saving"}</p></div>
      <button onClick={onClose}>Close Graph Report</button></header>
    <div className="graph2d-report-actions"><label>Report name<input maxLength={160} value={name} onChange={e => setName(e.target.value)} /></label>
      <button disabled={saving || queue.busy} onClick={() => void save()}>{saving ? "Saving…" : "Save to Project"}</button>
      <button onClick={() => void buildSnapshot().then(s => download("graph-report.json", JSON.stringify(s, null, 2), "application/json")).catch(e => setNotice(e.message))}>JSON</button>
      <button onClick={() => { const rows = [["result", "source", "status", "field", "value"]]; current.forEach(r => r.rows.forEach(row => rows.push([r.label, r.source.structuralHash, r.status, r.columns.join(" / "), row.map(v => v ?? "Unavailable").join(" / ")])));
        const csv = rows.map(row => row.map(graph2DPublicationCSVCell).join(",")).join("\r\n");
        if (new TextEncoder().encode(csv).length > 8 * 1024 * 1024) { setNotice("Report CSV exceeds 8 MiB. Clear computed results and use a smaller scope."); return; }
        download("graph-report.csv", csv, "text/csv"); }}>CSV</button>
      <button onClick={() => setTab("Publication")}>Publication preview</button><button onClick={onExport}>Graph image/data export</button></div>
    {notice && <p role="status">{notice}</p>}
    <div className="graph2d-report-summary"><span>{document.source.objects.length} scene objects</span><span>{current.length} current report results</span>
      <span>{historical} historical results withheld</span><span>{analyses.length - workspaceTables.length} stale tables withheld</span><span>{saved.length} Project reports</span></div>
    <nav aria-label="Graph report sections">{["Analysis", "Compare", "Publication", "Lineage", "Registry", "Saved"].map(name =>
      <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</nav>
    <div className="graph2d-report-filters"><label>Compute scope<select value={scope} onChange={e => setScope(e.target.value)}><option value="selected">Selected graph</option><option value="scene">Whole scene</option></select></label>
      <label>Find in report<input value={query} onChange={e => setQuery(e.target.value)} /></label></div>
    {(tab === "Analysis" || tab === "Compare") && <>
      <section className="graph2d-report-compute"><h3>{tab === "Compare" ? "Function and parameter comparisons" : "Compute report evidence"}</h3>
        <p>Each job uses the captured source, authored domains and bounded numerical kernels. Up to 48 jobs per run; each worker has a 10 second deadline.</p>
        <p>Numerical tolerance applies to critical-point and integration kernels. Intersections retain their kernel tolerance; sweeps are finite point samples.</p>
        <div className="graph2d-report-options">{(["min", "max", "tolerance", "maxEvaluations"] as const).map(key => <label key={key}>{({ min: "From x / θ", max: "To x / θ", tolerance: "Numerical tolerance", maxEvaluations: "Evaluation budget" })[key]}
          <input type="number" step="any" value={Number.isFinite(settings[key]) ? settings[key] : ""} onChange={e => setSettings(s => ({ ...s, [key]: e.target.value.trim() ? Number(e.target.value) : NaN }))} /></label>)}</div>
        <fieldset><legend>Operations</legend>{GRAPH_REPORT_OPERATIONS.map(operation => <label key={operation}><input type="checkbox" checked={operations.includes(operation)}
          onChange={e => setOperations(old => e.target.checked ? [...old, operation] : old.filter(o => o !== operation))} />{names[operation]}</label>)}</fieldset>
        {(tab === "Compare" || operations.some(o => o === "comparison" || o === "intersections" || o === "sweep")) && <div className="graph2d-report-options">
          <label>Second function<select aria-label="Second function" value={settings.secondObjectId} onChange={e => setSettings(s => ({ ...s, secondObjectId: e.target.value }))}><option value="">Choose a second function</option>
            {document.source.objects.filter(o => o.kind === "explicit-cartesian").map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
          <label>Sweep parameter<select aria-label="Sweep parameter" value={settings.parameter} onChange={e => setSettings(s => ({ ...s, parameter: e.target.value }))}><option value="">Choose a saved parameter</option>{document.source.variables.filter(p => p.control).map(p => <option key={p.name}>{p.name}</option>)}</select></label>
          {(["parameterMin", "parameterMax", "samples", "fixedX"] as const).map(key => <label key={key}>{({ parameterMin: "Parameter from", parameterMax: "Parameter to", samples: "Sweep samples (2–64)", fixedX: "Fixed authored x" })[key]}
            <input type="number" step="any" value={Number.isFinite(settings[key]) ? settings[key] : ""} onChange={e => setSettings(s => ({ ...s, [key]: e.target.value.trim() ? Number(e.target.value) : NaN }))} /></label>)}</div>}
        <div className="graph2d-report-actions"><button disabled={queue.busy} onClick={run}>Compute report</button><button disabled={!queue.busy} onClick={queue.cancel}>Cancel computation</button>
          <button disabled={queue.busy} onClick={() => { queue.load([]); setLoaded(null); setSelectedIds(null); setNotice("Computed report results cleared; saved Project reports retained."); }}>Clear computed results</button>
          <button onClick={onAnalyze}>Other workspace tools</button></div>
        <p role="status">{queue.busy ? "Computing" : "Idle"} · {queue.jobs.filter(j => !["queued", "running"].includes(j.status)).length}/{queue.jobs.length} jobs finished</p>
        {queue.error && <p role="alert">{queue.error}</p>}
        <ol className="graph2d-report-jobs">{queue.jobs.map(j => <li key={j.id}>{j.label} · {names[j.operation]} · <b>{j.status}</b>{j.error && ` — ${j.error}`}</li>)}</ol>
      </section>
      <section><h3>Scene sources</h3><div className="graph2d-report-cards">{document.source.objects.filter(o => matches(`${o.label} ${o.kind}`)).map(o => <article key={o.id}><h4>{o.label}</h4><p>{o.kind} · {document.display.objects.find(s => s.objectId === o.id)?.visible ? "visible" : "hidden"}</p><button aria-pressed={o.id === document.selection.objectId} onClick={() => onSelect(o.id)}>Focus {o.label}</button></article>)}</div></section>
      {queue.results.filter(r => matches(`${r.label} ${r.method}`)).map(result => {
        const valid = graphReportResultCurrent(document, result);
        return <article className="graph2d-report-evidence" key={result.id} data-status={valid ? result.status : "historical"}>
          <h3>{result.label}</h3><p><strong>{valid ? result.status : "historical — values withheld"}</strong> · {result.method}</p>
          <small>Source r{result.source.revision} · {result.source.structuralHash}</small>
          {valid && <><ul>{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            {result.operation === "comparison" || result.operation === "sweep" ? <StudyChart result={result} /> : null}
            {result.operation === "comparison" && result.status !== "unsupported" && <div className="graph2d-report-actions">
              <button onClick={() => onLocate?.(result, { label: result.label, objectId: result.objectId, interval: { min: result.settings.min, max: result.settings.max } })}>Show difference in plot</button>
              <button onClick={() => { try { onDifference?.(result); } catch (e) { setNotice((e as Error).message); } }}>Add difference curve to scene</button></div>}
            <div className="graph2d-report-table"><table><thead><tr>{result.columns.map((c, i) => <th key={i}>{c}</th>)}<th>Plot link</th></tr></thead><tbody>{result.rows.slice(0, 256).map((row, i) => <tr key={i}>
              {row.map((v, j) => <td key={j}>{v === null ? "Unavailable" : typeof v === "number" ? Number(v.toPrecision(8)) : v}</td>)}<td>{result.targets[i] && <button onClick={() => onLocate?.(result, result.targets[i]!)}>Locate {result.targets[i]!.label}</button>}</td></tr>)}</tbody></table></div>
            {result.status !== "unsupported" && !result.rows.length && <p>No candidates found within this bounded scan. This does not prove absence.</p>}
          </>}
        </article>;
      })}
      {!queue.results.length && <p>No report jobs have run. Choose scope and operations, then Compute report.</p>}
      <section><h3>Existing workspace analysis</h3><p>{workspaceTables.length} current bounded tables. Compute above to create linked report results for every requested source.</p>
        {workspaceTables.map((t, i) => <details key={i}><summary>{t.publication.provenance.operation.type} · {t.publication.status}</summary><pre>{JSON.stringify(t.rows.slice(0, 36), null, 2)}</pre></details>)}</section>
      <section><h3>Saved probe evidence</h3>{(document.display.pinnedProbes ?? []).map(p => { const state = graph2DPinnedProbeState(document, p, context); return <p key={p.id}>{p.label} · {state} · {p.objectId} <button disabled={state !== "current"} onClick={() => onLocateProbe?.(p.id)}>Locate probe {p.label}</button></p>; })}
        {!document.display.pinnedProbes?.length && <p>No saved probes.</p>}</section>
    </>}
    {tab === "Publication" && <section><h3>Publication layout</h3><p>{loaded && !graphReportResultCurrent(document, loaded) ? "Historical saved evidence — original source and values retained." : "Current source evidence."} Preview and HTML export use the same rendered layout.</p>
      <div className="graph2d-report-options"><label>Publication title<input maxLength={160} value={layout.title} onChange={e => setLayout(s => ({ ...s, title: e.target.value }))} /></label>
        <label>Page orientation<select aria-label="Page orientation" value={layout.orientation} onChange={e => setLayout(s => ({ ...s, orientation: e.target.value as GraphReportLayout["orientation"] }))}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label></div>
      <label>Figure annotation<textarea maxLength={2000} value={layout.annotation} onChange={e => setLayout(s => ({ ...s, annotation: e.target.value }))} /></label>
      <fieldset><legend>Result cards to include</legend>{snapshotResults.map(r => <label key={r.id}><input type="checkbox" checked={selection.includes(r.id)} onChange={e => setSelectedIds(e.target.checked ? [...selection, r.id] : selection.filter(id => id !== r.id))} />{r.label} · {r.status}</label>)}</fieldset>
      {layoutError ? <p role="alert">{layoutError}</p> : html?.key !== layoutKey ? <p role="status">Preparing checked layout…</p> : <>
        <div className="graph2d-report-actions"><button onClick={() => download("graph-publication.html", html.value, "text/html")}>Export publication HTML</button>
          <button onClick={() => preview.current?.contentWindow?.print()}>Print publication</button></div>
        <iframe ref={preview} title="Graph publication layout preview" data-testid="graph2d-report-layout-preview" sandbox="allow-same-origin allow-modals" srcDoc={html.value} />
      </>}
    </section>}
    {tab === "Lineage" && <section><h3>Source lineage and validity</h3><p>Document r{document.identity.revision} · <code>{document.identity.structuralHash}</code></p>{document.source.objects.map(o => <article key={o.id}><h4>{o.label}</h4><p>{o.id} · {o.kind}</p>
      <p>{"sourceObjectId" in o ? `Derived from ${o.sourceObjectId}` : "sourceFieldId" in o ? `Integrated from field ${o.sourceFieldId}` : "derivativeOrigin" in o && o.derivativeOrigin ? `Derived from ${o.derivativeOrigin.sourceObjectId}` : "Authored source"}</p>
      {"table" in o && <p>Table {o.table.id} · checksum {o.table.checksum}</p>}</article>)}</section>}
    {tab === "Registry" && <section><h3>Graph feature registry</h3>{features.filter(f => matches(`${f.title} ${f.id}`)).map(f => <article key={f.id}><h4>{f.title}</h4><p>{f.kind} · {f.status}</p><small>{f.description}</small></article>)}</section>}
    {tab === "Saved" && <section><h3>Reports saved inside Projects</h3><p>Named evidence, settings, selected result cards and raster figures are part of the Project. Historical sources are never relabelled current.</p>
      {saved.map(report => <article key={report.id}><h4>{report.name}</h4><p>{new Date(report.createdAt).toLocaleString()} · r{report.source.revision} · {graphReportResultCurrent(document, report) ? "current source" : "historical or different source"}</p>
        <button onClick={() => { queue.load(report.results); setLoaded(report); setName(report.name); setSettings(report.settings); setOperations(report.plan.operations); setScope(report.plan.scope); setPlan(report.plan); setLayout(report.layout); setSelectedIds(report.layout.resultIds); setTab("Publication"); }}>Open saved report {report.name}</button>
        <button onClick={() => download("saved-graph-report.json", JSON.stringify(report, null, 2), "application/json")}>Export saved report {report.name}</button>
        <button onClick={() => { try { onDeleteReport?.(report.id); setNotice("Project report removed."); } catch (e) { setNotice((e as Error).message); } }}>Remove report {report.name}</button>
      </article>)}{!saved.length && <p>No Graph reports saved in this Project.</p>}</section>}
  </dialog>;
}
