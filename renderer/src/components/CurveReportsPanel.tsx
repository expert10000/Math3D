import { useMemo, useState } from "react";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveAnalysisResultStore } from "../curveAnalysis/infrastructure";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { qualifyCurveResult } from "../curveAnalysis/resultQualification";
import { curveResultPublication, curveResultToCsv, curveResultToJson, deriveCurveResultCards,
  saveCurveResultReference, type CurveResultLifecycleState } from "../curveAnalysis/resultLifecycle";
import { ResultPublicationActions } from "../results/ResultPublicationActions";

type Props = {
  definition: CanonicalCurveDefinition;
  store: CurveAnalysisResultStore;
  lifecycle: CurveResultLifecycleState;
  workspace: CurveAnalysisWorkspaceDocument;
  onWorkspaceChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
  onOpenAnalysis: () => void;
};

const panelStyle = { border: "1px solid var(--workspace-control-border, #dbe2ea)",
  borderRadius: 8, padding: "8px 10px", background: "var(--workspace-section-bg, #fff)",
  display: "grid", gap: 7, minWidth: 0 } as const;
const formatValue = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) ? Number(value.toPrecision(6)).toString() : "—";

export function CurveReportsPanel({ definition, store, lifecycle, workspace,
  onWorkspaceChange, onOpenAnalysis }: Props) {
  const [filter, setFilter] = useState<"all" | "saved">("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const cards = useMemo(() => deriveCurveResultCards(store, definition, lifecycle),
    [store, definition, lifecycle]);
  const saved = workspace.savedResults.filter(entry => entry.identity.curveId === definition.identity.curveId);
  const savedKeys = new Set(saved.map(entry => entry.resultKey));
  const entries = [
    ...cards.filter(card => filter === "all" || savedKeys.has(card.resultKey)).map(card => ({
      key: card.resultKey, label: card.label, identity: card.identity, card,
    })),
    ...saved.filter(entry => !cards.some(card => card.resultKey === entry.resultKey)).map(entry => ({
      key: entry.resultKey, label: entry.label, identity: entry.identity, card: null,
    })),
  ];
  const selected = entries.find(entry => entry.key === selectedKey) ?? entries[0];
  const card = selected?.card;
  const qualification = card ? qualifyCurveResult(card, definition) : null;
  const exportResult = (format: "json" | "csv") => {
    if (!card) return;
    const contents = format === "json" ? curveResultToJson(card, definition) : curveResultToCsv(card, definition);
    const url = URL.createObjectURL(new Blob([contents], {
      type: format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8",
    }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `curve-${card.identity.curveId}-r${card.identity.curveRevision}-${card.variant}`
      .replace(/[^a-zA-Z0-9_-]/g, "-") + `.report.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <section data-testid="curve-reports" style={{ display: "grid", gap: 10, fontSize: 11 }}>
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <label>Show reports <select aria-label="Curve report filter" value={filter}
        onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="all">All results</option><option value="saved">Saved results</option>
      </select></label>
      <button type="button" onClick={onOpenAnalysis}>Open Analysis</button>
    </div>
    <div style={panelStyle}>
      <strong>Individual results · {entries.length}</strong>
      {entries.length === 0 && <p>No {filter === "saved" ? "saved " : ""}results for this Curve.
        Apply an analysis preset, then save a result to keep its reference.</p>}
      {entries.map(entry => <button key={entry.key} type="button" data-testid="curve-report-entry"
        aria-pressed={selected?.key === entry.key} onClick={() => setSelectedKey(entry.key)}
        style={{ textAlign: "left", padding: "6px 8px", borderRadius: 7,
          border: `1px solid ${selected?.key === entry.key ? "#0a66c2" : "var(--workspace-control-border, #dbe2ea)"}`,
          background: selected?.key === entry.key ? "var(--workspace-control-active-bg, #eaf3ff)" : "var(--workspace-control-bg, #fff)" }}>
        <strong>{entry.label}</strong> · r{entry.identity.curveRevision} · {entry.card
          ? qualifyCurveResult(entry.card, definition).status : "unavailable"}
        {savedKeys.has(entry.key) && " · saved reference"}
      </button>)}
    </div>
    {selected && <article data-testid="curve-report-detail" data-evidence-status={qualification?.status ?? "unavailable"}
      style={{ ...panelStyle, overflowWrap: "anywhere" }}>
      <strong>{selected.label}</strong>
      <div data-testid="curve-report-provenance">Source: {selected.identity.curveId} · revision {selected.identity.curveRevision}
        <div>Result key: {selected.key}</div>
        {card && <><div>Result version: {card.resultVersion} · {new Date(card.updatedAt).toLocaleString()}</div>
          <div>Method: {card.method} · Engine: {card.backend} · {card.computeTimeMs ?? "—"} ms</div>
          <div>Dependencies: {card.dependencies.length} · lifecycle: {card.state}</div></>}
      </div>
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
          {card.uncertainty && <div>Uncertainty: {card.uncertainty.kind} · {formatValue(card.uncertainty.absolute)}
            <p>{card.uncertainty.note}</p></div>}
        </>}
        {card.warnings.length > 0 && <div><strong>Warnings</strong><ul>{card.warnings.map((warning, index) =>
          <li key={index}>{warning}</li>)}</ul></div>}
        <button type="button" disabled={!qualification.canPublish || savedKeys.has(card.resultKey)}
          onClick={() => onWorkspaceChange(saveCurveResultReference(workspace, card))}>
          {savedKeys.has(card.resultKey) ? "Reference saved" : "Save result reference"}
        </button>
        <ResultPublicationActions publication={curveResultPublication(card, definition)} onExport={exportResult}
          jsonLabel="Export selected result JSON" csvLabel="Export selected result CSV" />
      </>}
    </article>}
  </section>;
}
