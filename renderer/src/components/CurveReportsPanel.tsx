import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnyCurve } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveAnalysisResultStore } from "../curveAnalysis/infrastructure";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { qualifyCurveResult } from "../curveAnalysis/resultQualification";
import { curveResultPublication, curveResultToSvg, deriveCurveResultCards,
  saveCurveResultReference, type CurveResultLifecycleState } from "../curveAnalysis/resultLifecycle";
import { ResultPublicationActions } from "../results/ResultPublicationActions";
import { curveReportEntries, curveReportNumber as formatValue } from "../curveAnalysis/curveReport";
import type { CurvePublicationSnapshot } from "../curveAnalysis/curvePublicationProtocol";
import { useCurvePublication,CurvePublicationStatus,downloadCurvePublication } from "./useCurvePublication";
import "./curveReports.css";
import { CurveReportStudio } from "./CurveReportStudio";
import { CurveSceneReports } from "./CurveSceneReports";
import type { ReportVector } from "../curveAnalysis/curveReportAnalysis";

type Props = {
  definition: CanonicalCurveDefinition;
  store: CurveAnalysisResultStore;
  lifecycle: CurveResultLifecycleState;
  workspace: CurveAnalysisWorkspaceDocument;
  onWorkspaceChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
  onOpenAnalysis: () => void;
  onClose?: () => void;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onFrame?: () => void;
  curve?: AnyCurve | null;
  polyline?: readonly ReportVector[];
  activeParameter?: number;
  onProbe?: (u: number) => void;
  onCaptureViewport?: () => string | null;
  initialTab?: string;
};

const panelStyle = { border: "1px solid var(--workspace-control-border, #dbe2ea)",
  borderRadius: 8, padding: "8px 10px", background: "var(--workspace-section-bg, #fff)",
  display: "grid", gap: 7, minWidth: 0 } as const;
export function CurveReportsPanel({ definition, store, lifecycle, workspace,
  onWorkspaceChange, onOpenAnalysis, onClose, expanded, onExpandedChange, onFrame, curve, polyline, activeParameter, onProbe, onCaptureViewport, initialTab }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [tab, setTab] = useState(initialTab??"overview");
  const [reportedDefinition, setReportedDefinition] = useState<CanonicalCurveDefinition | null>(null);
  const sourceDefinition = reportedDefinition ?? definition;
  const [fullPublication,setFullPublication]=useState<CurvePublicationSnapshot|null>(null);
  const onPublicationChange=useCallback((report:CurvePublicationSnapshot|null)=>setFullPublication(report),[]);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"all" | "saved">("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const cards = useMemo(() => deriveCurveResultCards(store, definition, lifecycle),
    [store, definition, lifecycle]);
  const allEntries = useMemo(()=>curveReportEntries(definition, cards, workspace.savedResults),[definition,cards,workspace.savedResults]);
  const entries = useMemo(()=>allEntries.filter(entry => (filter === "all" || entry.saved)
    && `${entry.label} ${entry.card?.method ?? ""} ${entry.identity.curveRevision}`.toLowerCase().includes(query.toLowerCase())),[allEntries,filter,query]);
  const savedKeys = new Set(allEntries.filter(entry => entry.saved).map(entry => entry.key));
  const currentCount = allEntries.filter(entry => entry.card && qualifyCurveResult(entry.card, definition).canPublish).length;
  const warningCount = cards.reduce((sum, card) => sum + card.warnings.length, definition.warnings.length);
  const selected = entries.find(entry => entry.key === selectedKey) ?? entries[0];
  const card = selected?.card;
  const qualification = card ? qualifyCurveResult(card, definition) : null;
  const publicationScope=useMemo(()=>({fullPublication,definition,entries,card,tab}),[fullPublication,definition,entries,card,tab]),publicationJob=useCurvePublication(publicationScope);
  const selectedPublication=useMemo(()=>card?curveResultPublication(card,definition):null,[card,definition]);
  const exportResult = async (format: "json" | "csv" | "receipt") => {
    if (!card) return;
    const contents=await publicationJob.run({kind:format==="receipt"?"receipt":"result",card,definition},format==="receipt"?"json":format);
    if(contents===null)return;
    const name=format==="receipt"?`result-${selectedPublication!.resultId.replace(/[^A-Za-z0-9_-]/g,"-").slice(0,80)}.publication.json`
      :`curve-${card.identity.curveId}-r${card.identity.curveRevision}-${card.variant}`.replace(/[^a-zA-Z0-9_-]/g,"-")+`.report.${format}`;
    downloadCurvePublication(name,contents,format==="csv"?"text/csv;charset=utf-8":"application/json;charset=utf-8");
  };

  useEffect(() => {
    if (!closeRef.current) return;
    const root = panelRef.current?.parentElement;
    const prior = document.activeElement as HTMLElement | null;
    // Keep the linked viewer interactive while the surrounding workspace is modal.
    const siblings: { element: HTMLElement; inert: boolean }[] = [];
    for (let ancestor = root; ancestor?.parentElement; ancestor = ancestor.parentElement) {
      for (const sibling of ancestor.parentElement.children) {
        if (sibling !== ancestor && sibling instanceof HTMLElement) {
          siblings.push({ element: sibling, inert: sibling.inert });
          sibling.inert = true;
        }
      }
    }
    panelRef.current?.querySelector<HTMLButtonElement>('[aria-label="Close Curves Reports"]')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault(); closeRef.current?.(); return;
      }
      if (event.key !== "Tab" || !root) return;
      const controls = Array.from(root.querySelectorAll<HTMLElement>(
        'button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]'))
        .filter(element => element.getClientRects().length > 0);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    root?.addEventListener("keydown", keydown);
    return () => {
      root?.removeEventListener("keydown", keydown);
      siblings.forEach(({ element, inert }) => { element.inert = inert; });
      if (prior?.isConnected) prior.focus();
    };
  }, []);

  const exportDocument = async () => {
    const text=await publicationJob.run(fullPublication?{kind:"snapshot",snapshot:fullPublication}:{kind:"results",definition,entries},"html");
    if(text===null)return;
    downloadCurvePublication(`curve-${definition.identity.curveId}-r${definition.identity.curveRevision}`.replace(/[^a-zA-Z0-9_-]/g,"-")+".report.html",text,"text/html;charset=utf-8");
    setNotice(`Exported ${entries.length} result records in a printable HTML report.`);
  };

  return <section ref={panelRef} className="curve-report" data-testid="curve-reports" aria-label="Curves Reports">
    <header className="curve-report-header">
      <div><span className="curve-report-eyebrow">CURVES / SCIENTIFIC EVIDENCE</span><h2>Curves Reports</h2>
        <p>{definition.identity.label} <span>· r{definition.identity.curveRevision} · {definition.dimension}D {definition.representation}</span></p></div>
      <div className="curve-report-header-actions">
        {onFrame && <button type="button" onClick={onFrame}>Fit curve</button>}
        {onExpandedChange && <button type="button" onClick={() => onExpandedChange(!expanded)} aria-pressed={!!expanded}>{expanded ? "Restore" : "Expand"}</button>}
        {onClose && <button type="button" className="curve-report-close" aria-label="Close Curves Reports" onClick={onClose}>×</button>}
      </div>
    </header>
    <nav className="curve-report-tabs" aria-label="Report sections">
      {([["scene", "Scene"], ["overview", "Overview"], ["analysis", "Analysis"], ["charts", "Charts"], ["results", "Results"], ["snapshots", "Snapshots"], ["compare", "Compare"], ["reliability", "Reliability"], ["publication", "Publication"], ["source", "Source & quality"]] as const).map(([id, label]) =>
        <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
    </nav>
    <div className="curve-report-body">
    {tab==="scene"&&<CurveSceneReports workspace={workspace} onChange={onWorkspaceChange}/>}
    <CurveReportStudio tab={tab} definition={definition} curve={curve} polyline={polyline} entries={allEntries}
      workspace={workspace} onWorkspaceChange={onWorkspaceChange} activeParameter={activeParameter} onProbe={onProbe}
      onCaptureViewport={onCaptureViewport} onPublicationChange={onPublicationChange} onDefinitionChange={setReportedDefinition} />
    {tab === "overview" && <>
      <div className="curve-report-metrics" data-testid="curve-report-overview">
        <div><strong>{allEntries.length}</strong><span>Result records</span></div>
        <div><strong>{currentCount}</strong><span>Current</span></div>
        <div><strong>{savedKeys.size}</strong><span>Saved references</span></div>
        <div><strong>{warningCount}</strong><span>Warnings</span></div>
      </div>
      <div className="curve-report-basis"><strong>Report basis</strong><p>Results for the active Curve, with source revisions, computation methods, and recorded uncertainty. Select a result to inspect its evidence.</p>
        <small>The linked viewer shows the current source. Historical and unavailable records withhold quantitative summaries.</small></div>
    </>}
    {(tab === "overview" || tab === "results") && <>
    <div className="curve-report-filters">
      <input type="search" aria-label="Search Curve reports" placeholder="Search results or methods…" value={query} onChange={event => setQuery(event.target.value)} />
      <label>Show reports <select aria-label="Curve report filter" value={filter}
        onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="all">All results</option><option value="saved">Saved results</option>
      </select></label>
    </div>
    <div className="curve-report-list">
      <strong>Result reports · {entries.length}</strong>
      {entries.length === 0 && <div className="curve-report-empty"><h3>{query ? "No matching results" : `No ${filter === "saved" ? "saved " : ""}results for this Curve`}</h3>
        <p>{query ? "Try a different search or show all results." : "Apply an analysis preset, then save a result to keep its reference."}</p>
        <button type="button" onClick={onOpenAnalysis}>Open Analysis</button></div>}
      {entries.map(entry => <button key={entry.key} type="button" data-testid="curve-report-entry"
        aria-pressed={selected?.key === entry.key} onClick={() => setSelectedKey(entry.key)}
        className="curve-report-entry">
        <span><strong>{entry.label}</strong><small>Revision {entry.identity.curveRevision}{entry.saved && " · saved reference"}</small></span>
        <span className="curve-report-status" data-status={entry.card ? qualifyCurveResult(entry.card, definition).status : "unavailable"}>{entry.card
          ? qualifyCurveResult(entry.card, definition).status : "unavailable"}</span>
      </button>)}
    </div>
    {selected && <article data-testid="curve-report-detail" data-evidence-status={qualification?.status ?? "unavailable"}
      style={{ ...panelStyle, overflowWrap: "anywhere" }}>
      <div className="curve-report-section-heading"><span className="curve-report-eyebrow">SELECTED RESULT</span><h3>{selected.label}</h3></div>
      <details className="curve-report-provenance"><summary>Source and computation details</summary><div data-testid="curve-report-provenance">Source: {selected.identity.curveId} · revision {selected.identity.curveRevision}
        <div>Result key: {selected.key}</div>
        {card && <><div>Result version: {card.resultVersion} · {new Date(card.updatedAt).toLocaleString()}</div>
          <div>Method: {card.method} · Engine: {card.backend} · {card.computeTimeMs ?? "—"} ms</div>
          <div>Dependencies: {card.dependencies.length} · lifecycle: {card.state}</div></>}
      </div></details>
      {!card && <p>Saved reference only. Result values are unavailable in this session. Open Analysis to recompute.</p>}
      {card && qualification && <>
        <div><strong>{qualification.claim} · {qualification.status}</strong><p>{qualification.reason}</p>
          <p>{qualification.verification}</p></div>
        {qualification.canPublish && <>
          <div>Domain: {definition.domain.parameter} ∈ [{definition.domain.min}, {definition.domain.max}]
            <div>Units: position {definition.units.position} · parameter {definition.units.parameter}</div>
            <div>Sampling: {definition.sampling.strategy} · tolerance {definition.sampling.tolerance ?? "unspecified"}</div>
          </div>
          {card.statistics ? <table data-testid="curve-report-measurements" style={{ width: "100%", textAlign: "left" }}>
            <caption>Quantitative summary</caption>
            <thead><tr><th>Quantity</th><th>Value</th><th>Unit</th></tr></thead>
            <tbody>{([
              ["Minimum", formatValue(card.statistics.minimum), card.valueUnit],
              ["Maximum", formatValue(card.statistics.maximum), card.valueUnit],
              ["Mean", formatValue(card.statistics.mean), card.valueUnit],
              ["Valid samples", `${card.statistics.validCount}/${card.statistics.sampleCount}`, "count"],
            ] as const).map(([quantity, value, unit]) => <tr key={quantity}><th scope="row">{quantity}</th><td>{value}</td><td>{unit}</td></tr>)}</tbody>
          </table> : <div>No quantitative summary recorded for this result.</div>}
          {card.series && <figure className="curve-report-plot" data-testid="curve-report-plot">
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(curveResultToSvg(card, definition))}`}
              alt={`${card.label} recorded samples against ${definition.domain.parameter}`} />
            <figcaption>Recorded samples against {definition.domain.parameter} · {card.valueUnit}</figcaption>
          </figure>}
          {card.uncertainty && <div>Uncertainty: {card.uncertainty.kind} · {formatValue(card.uncertainty.absolute)}
            <p>{card.uncertainty.note}</p></div>}
        </>}
        {card.warnings.length > 0 && <div><strong>Warnings</strong><ul>{card.warnings.map((warning, index) =>
          <li key={index}>{warning}</li>)}</ul></div>}
        <button type="button" disabled={!qualification.canPublish || savedKeys.has(card.resultKey)}
          onClick={() => onWorkspaceChange(saveCurveResultReference(workspace, card))}>
          {savedKeys.has(card.resultKey) ? "Reference saved" : "Save result reference"}
        </button>
        <ResultPublicationActions publication={selectedPublication!} onExport={exportResult} exportDisabled={publicationJob.busy} onExportReceipt={()=>void exportResult("receipt")}
          jsonLabel="Export report JSON" csvLabel="Export report CSV" />
      </>}
    </article>}
    </>}
    {tab === "source" && <div className="curve-report-source" data-testid="curve-report-source">
      <span className="curve-report-eyebrow">SOURCE / BASIS / LIMITS</span><h3>Source & quality</h3>
      <dl><dt>Source</dt><dd>{sourceDefinition.identity.curveId} · revision {sourceDefinition.identity.curveRevision}</dd>
        <dt>Fingerprint</dt><dd><code>{sourceDefinition.fingerprint}</code></dd>
        <dt>Representation</dt><dd>{sourceDefinition.dimension}D {sourceDefinition.representation} · {sourceDefinition.coordinateSystem}</dd>
        <dt>Definition</dt><dd>{Object.entries(sourceDefinition.source.expressions ?? {}).map(([axis, expression]) => <div key={axis}><code>{axis} = {expression}</code></div>)}
          {!sourceDefinition.source.expressions && sourceDefinition.source.familyId}</dd>
        <dt>Domain</dt><dd>{sourceDefinition.domain.parameter} ∈ [{sourceDefinition.domain.min}, {sourceDefinition.domain.max}] · {sourceDefinition.domain.closed ? "closed" : "open"} · {sourceDefinition.domain.periodic ? "periodic" : "nonperiodic"}</dd>
        <dt>Units</dt><dd>Position: {sourceDefinition.units.position} · parameter: {sourceDefinition.units.parameter} · angle: {sourceDefinition.units.angle}</dd>
        <dt>Sampling</dt><dd>{sourceDefinition.sampling.strategy} · tolerance {sourceDefinition.sampling.tolerance ?? "unspecified"}</dd>
        <dt>Derivative availability</dt><dd>First: {sourceDefinition.derivatives.first} · second: {sourceDefinition.derivatives.second} · third: {sourceDefinition.derivatives.third}</dd>
        <dt>Arc length method</dt><dd>{sourceDefinition.derivatives.arcLength}</dd>
        <dt>Orientation</dt><dd>{sourceDefinition.orientation.description}</dd>
      </dl>
      <h3>Dependencies · {sourceDefinition.dependencies.length}</h3>
      {sourceDefinition.dependencies.map((dependency, index) => <p key={index}>{dependency.module}: {dependency.objectId} · revision {dependency.revision} · {dependency.relation}</p>)}
      {!sourceDefinition.dependencies.length && <p>No external source dependencies recorded.</p>}
      <h3>Quality and verification</h3><p>Sampling tolerance is not a proven result error bound. No independent mathematical check is recorded in this report.</p>
      {sourceDefinition.warnings.length ? <ul>{sourceDefinition.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul> : <p>No source warnings recorded.</p>}
      <p>Live active source: {currentCount} current result records · {allEntries.length - currentCount} historical or unavailable records.</p>
    </div>}
    </div>
    <footer className="curve-report-footer">
      <CurvePublicationStatus job={publicationJob} testId="curve-results-publication-status"/>
      <div><button type="button" className="curve-report-primary" disabled={publicationJob.busy} onClick={()=>void exportDocument()}>Export report HTML</button>
        <button type="button" onClick={onOpenAnalysis}>Open Analysis</button></div>
      <small>Complete snapshots retain measurements, samples, frames, source settings and figures. Use Publication for PDF and combined data exports.</small>
      {notice && <p role="status">{notice}</p>}
    </footer>
  </section>;
}
