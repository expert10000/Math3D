import { useEffect, useRef, useState } from "react";
import { MATH3D_PLATFORM_DISCOVERY, graph2DPinnedProbeState, graph2DPublicationCSVCell,
  type Graph2DDocument, type Graph2DProbeContext, type Graph2DPublicationTable } from "@math3d/core";
import "./graph2dReport.css";

const GRAPH2D_PLATFORM_FUNCTIONS = (["constructors", "commands", "visualizations", "exporters"] as const).flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", kind));
export const graphReportCurrent = (document: Graph2DDocument, table: Graph2DPublicationTable) => {
  const source = table.publication.provenance.source;
  return source.documentId === document.identity.id && source.revision === document.identity.revision &&
    source.structuralHash === document.identity.structuralHash;
};
const download = (name: string, value: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([value], { type: mime }));
  const anchor = globalThis.document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
type Snapshot = { source: Graph2DDocument["identity"]; title: string; created: string;
  objects: { id: string; label: string; kind: string }[]; analyses: Graph2DPublicationTable[];
  probes: NonNullable<Graph2DDocument["display"]["pinnedProbes"]>; image: string | null };
export function Graph2DReport({ open, document, analyses, context, onClose, onSelect, onAnalyze, onExport }: {
  open: boolean; document: Graph2DDocument; analyses: readonly Graph2DPublicationTable[]; context: Graph2DProbeContext;
  onClose: () => void; onSelect: (id: string) => void; onAnalyze: () => void; onExport: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null), opener = useRef<HTMLElement | null>(null);
  const [tab, setTab] = useState("Analysis"), [query, setQuery] = useState(""), [scope, setScope] = useState("scene");
  const [saved, setSaved] = useState<Snapshot[]>([]), [image, setImage] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const dialog = ref.current!;
    if (open) {
      opener.current = globalThis.document.activeElement as HTMLElement;
      const svg = globalThis.document.querySelector<SVGSVGElement>('[data-testid="graph2d-plot"]');
      let svgText = "";
      if (svg && svg.querySelectorAll("*").length <= 20000) {
        const copy = svg.cloneNode(true) as SVGSVGElement;
        const originals = [svg, ...svg.querySelectorAll<SVGElement>("*")];
        const copies = [copy, ...copy.querySelectorAll<SVGElement>("*")];
        originals.forEach((element, index) => {
          const computed = getComputedStyle(element);
          for (const property of ["fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "font-family", "font-size", "font-weight"])
            copies[index]!.style.setProperty(property, computed.getPropertyValue(property));
        });
        copy.style.backgroundColor = getComputedStyle(svg.closest(".graph2d-workspace")!).getPropertyValue("--graph2d-chart-bg").trim();
        svgText = new XMLSerializer().serializeToString(copy);
      }
      setImage(svgText && new TextEncoder().encode(svgText).length <= 2 * 1024 * 1024 ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}` : null);
      dialog.showModal(); dialog.querySelector<HTMLButtonElement>("button")?.focus();
    } else if (dialog.open) { dialog.close(); opener.current?.focus(); }
  }, [open]);
  const current = analyses.filter(table => graphReportCurrent(document, table));
  const snapshot = (): Snapshot => ({ source: { ...document.identity }, title: document.metadata.title,
    created: new Date().toISOString(), objects: document.source.objects.map(({ id, label, kind }) => ({ id, label, kind })),
    analyses: current.slice(), probes: (document.display.pinnedProbes ?? []).filter(p =>
      graph2DPinnedProbeState(document, p, context) === "current"), image });
  const matches = (label: string) => label.toLowerCase().includes(query.toLowerCase());
  const objects = document.source.objects.filter(o => (scope === "scene" || o.id === document.selection.objectId) && matches(`${o.label} ${o.kind}`));
  if (!open) return <dialog ref={ref} className="graph2d-report" />;
  return <dialog ref={ref} className="graph2d-report" aria-labelledby="graph-report-title" data-testid="graph2d-report"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><div><small>GRAPHS / EVIDENCE WORKSPACE</small><h2 id="graph-report-title">Graph Report</h2>
      <p>{document.metadata.title} · source r{document.identity.revision}</p></div><button onClick={onClose}>Close Graph Report</button></header>
    <div className="graph2d-report-actions"><button onClick={() => { setSaved(items => [snapshot(), ...items].slice(0, 3)); setNotice("Saved snapshot in this session (maximum 3). Export JSON to retain it."); }}>Save snapshot</button>
      <button onClick={() => download("graph-report.json", JSON.stringify(snapshot(), null, 2), "application/json")}>JSON</button>
      <button onClick={() => { const rows = [["result", "field", "value"]]; current.forEach(t => t.rows.forEach(row => rows.push([t.publication.resultId, t.columns.join(" / "), row.map(v => v ?? "").join(" / ")])));
        download("graph-report.csv", rows.map(row => row.map(graph2DPublicationCSVCell).join(",")).join("\r\n"), "text/csv"); }}>CSV</button>
      <button onClick={onExport}>Publication preview</button><button onClick={() => globalThis.print()}>Print</button></div>
    {notice && <p role="status">{notice}</p>}
    <div className="graph2d-report-summary"><span>{document.source.objects.length} scene objects</span><span>{current.length} current tables</span>
      <span>{analyses.length - current.length} stale tables withheld</span><span>{GRAPH2D_PLATFORM_FUNCTIONS.length} registered features</span></div>
    <nav aria-label="Graph report sections">{["Analysis", "Lineage", "Registry", "Saved"].map(name => <button key={name}
      aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</nav>
    <div className="graph2d-report-filters"><label>Source scope<select value={scope} onChange={e => setScope(e.target.value)}><option value="scene">Whole scene</option><option value="selected">Selected object</option></select></label>
      <label>Find in report<input value={query} onChange={e => setQuery(e.target.value)} /></label></div>
    {tab === "Analysis" && <><figure>{image ? <img src={image} alt="Graph viewer captured when report opened" /> : <p>No viewer capture available.</p>}
      <figcaption>Viewer capture · approximate sampled geometry. Export a checked publication for a reproducible snapshot.</figcaption></figure>
      <section><h3>Objects in this scene</h3><div className="graph2d-report-cards">{objects.map(o => <article key={o.id}><h4>{o.label}</h4><p>{o.kind} · {document.display.objects.find(s => s.objectId === o.id)?.visible ? "visible" : "hidden"}</p>
        <button onClick={() => { onSelect(o.id); setScope("selected"); }}>Focus {o.label}</button></article>)}</div>{!objects.length && <p>No matching Graph objects.</p>}</section>
      <section><h3>Measurements and analysis</h3><button onClick={onAnalyze}>Analyze selected graph</button>
        <p>Source and validity accompany each result. Analyses run only when requested in the workspace.</p>
        {current.filter(t => matches(t.publication.provenance.operation.type)).map((table, i) => <details key={i} open><summary>{table.publication.provenance.operation.type} · {table.publication.status}</summary>
          <p>{table.publication.provenance.operation.algorithm} · r{table.publication.provenance.source.revision}</p>
          <div className="graph2d-report-table"><table><thead><tr>{table.columns.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{table.rows.slice(0, 36).map((row, j) => <tr key={j}>{row.map((v, k) => <td key={k}>{v === null ? "Unavailable" : String(v)}</td>)}</tr>)}</tbody></table></div>
          {table.rows.length > 36 && <p>First 36 rows; JSON/CSV contain the bounded result table.</p>}</details>)}
        {!current.length && <p>No current analysis tables. Select a compatible source and run an analysis.</p>}
        <small>Analysis tables cover the currently available workspace results; they do not imply every object has been analyzed.</small></section>
      <section><h3>Saved probe evidence</h3>{(document.display.pinnedProbes ?? []).map(p => <p key={p.id}>{p.label} · {graph2DPinnedProbeState(document, p, context)} · source {p.objectId}</p>)}
        {!document.display.pinnedProbes?.length && <p>No saved probes.</p>}</section></>}
    {tab === "Lineage" && <section><h3>Source lineage and validity</h3><p>Document r{document.identity.revision} · <code>{document.identity.structuralHash}</code></p>
      {objects.map(o => <article key={o.id}><h4>{o.label}</h4><p>{o.id} · {o.kind}</p>
        <p>{"sourceObjectId" in o ? `Derived from ${o.sourceObjectId}` : "sourceFieldId" in o ? `Integrated from field ${o.sourceFieldId}` : "derivativeOrigin" in o && o.derivativeOrigin ? `Derived from ${o.derivativeOrigin.sourceObjectId}` : "Authored source"}</p>
        {"table" in o && <p>Table {o.table.id} · checksum {o.table.checksum}</p>}</article>)}</section>}
    {tab === "Registry" && <section><h3>Graph feature registry</h3>{GRAPH2D_PLATFORM_FUNCTIONS.filter(f => matches(`${f.title} ${f.id}`)).map(f => <article key={f.id}><h4>{f.title}</h4><p>{f.kind} · {f.status}</p><small>{f.description}</small></article>)}</section>}
    {tab === "Saved" && <section><h3>Saved session snapshots</h3><p>Read-only evidence. Source changes do not update a saved snapshot.</p>{saved.map((s, i) => <article key={i}><h4>{s.title} · r{s.source.revision}</h4><p>{s.created} · {s.source.structuralHash === document.identity.structuralHash ? "same source hash" : "historical source"}</p>
      <button onClick={() => download(`graph-report-${i + 1}.json`, JSON.stringify(s, null, 2), "application/json")}>Export saved snapshot {i + 1}</button></article>)}{!saved.length && <p>No saved session snapshots.</p>}</section>}
  </dialog>;
}
