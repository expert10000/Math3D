import React, { useMemo } from "react";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import type { CurveAnalysisResultStore } from "../curveAnalysis/infrastructure";
import { qualifyCurveResult } from "../curveAnalysis/resultQualification";
import { ResultPublicationActions } from "../results/ResultPublicationActions";
import {
  CURVE_ANALYSIS_PRESETS,
  applyCurveAnalysisPreset,
  beginCurveAnalysisPreset,
  compareCurveResultCards,
  curveResultToCsv,
  curveResultToJson,
  curveResultToSvg,
  curveResultPublication,
  deriveCurveResultCards,
  removeCurveResult,
  saveCurveResultReference,
  setCurveComparisonSelection,
  updateCurveResultLayer,
  type CurveAnalysisPresetId,
  type CurveLayerSeries,
  type CurveResultCard,
  type CurveResultLifecycleState,
} from "../curveAnalysis/resultLifecycle";

export type CurveResultLifecyclePanelProps = {
  definition: CanonicalCurveDefinition;
  points: readonly { x: number; y: number; z: number }[];
  distanceSpeed: CurveLayerSeries | null;
  store: CurveAnalysisResultStore;
  lifecycle: CurveResultLifecycleState;
  workspace: CurveAnalysisWorkspaceDocument;
  onStoreChange: (store: CurveAnalysisResultStore) => void;
  onLifecycleChange: (state: CurveResultLifecycleState) => void;
  onWorkspaceChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
  onPresetApplied?: (presetId: CurveAnalysisPresetId) => void;
  onSelectResult?: (card: CurveResultCard) => void;
  onFrameResult?: (card: CurveResultCard) => void;
  children?: React.ReactNode;
};

const download = (name: string, contents: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url);
};

export const CurveResultLifecyclePanel: React.FC<CurveResultLifecyclePanelProps> = ({ definition, points, distanceSpeed, store, lifecycle, workspace, onStoreChange, onLifecycleChange, onWorkspaceChange, onPresetApplied, onSelectResult, onFrameResult, children }) => {
  const cards = useMemo(() => deriveCurveResultCards(store, definition, lifecycle), [definition, lifecycle, store]);
  const compared = lifecycle.compareKeys.map((key) => cards.find((card) => card.resultKey === key))
    .filter((card): card is NonNullable<typeof card> => !!card && qualifyCurveResult(card, definition).canPublish);
  const comparison = compared.length === 2 ? compareCurveResultCards(compared[0], compared[1]) : null;
  const active = lifecycle.activePreset;
  const activePresetId = active?.state === "current" && active.curveId === definition.identity.curveId
    && active.curveRevision === definition.identity.curveRevision ? active.presetId : null;
  const eligible = (id: CurveAnalysisPresetId) => id !== "distance-tangent" || distanceSpeed !== null;
  const presetStatus = activePresetId && !eligible(activePresetId) ? "unavailable" : active?.state;
  const apply = (presetId: CurveAnalysisPresetId) => {
    if (!eligible(presetId)) return;
    const begun = beginCurveAnalysisPreset(lifecycle, definition, presetId);
    const applied = applyCurveAnalysisPreset({ state: begun, store, definition, points, distanceSpeed, token: begun.activePreset!.token });
    if (!applied.accepted) return;
    onLifecycleChange(applied.state); onStoreChange(applied.store); onPresetApplied?.(presetId);
  };
  const changeLayer = (key: string, action: Parameters<typeof updateCurveResultLayer>[2]) => onLifecycleChange(updateCurveResultLayer(lifecycle, key, action));
  return <section data-testid="curve-result-lifecycle" style={{ borderTop: "1px solid #d6deea", paddingTop: 8, display: "grid", gap: 7 }}>
    <strong>Layer presets</strong>
    <div data-testid="curve-analysis-preset" role="group" aria-label="Layer presets"
      style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 5 }}>
      {CURVE_ANALYSIS_PRESETS.map(preset => {
        const pressed = activePresetId === preset.id && eligible(preset.id);
        const available = eligible(preset.id);
        return <button key={preset.id} type="button" data-testid={`curve-analysis-preset-${preset.id}`}
          disabled={!available} aria-pressed={pressed} onClick={() => apply(preset.id)}
          style={{ display: "grid", gap: 4, padding: "6px 7px", textAlign: "left", borderRadius: 7,
            border: `1px solid ${pressed ? "var(--workspace-control-active-border)" : "var(--workspace-control-border)"}`,
            background: pressed ? "var(--workspace-control-active-bg)" : "var(--workspace-control-bg)", color: "var(--workspace-control-text)" }}>
          <strong>{preset.label}</strong>
          <span style={{ fontSize: 10 }}>{available ? preset.description : "Requires a visible curve with a valid distance axis and tangent samples."}</span>
        </button>;
      })}
    </div>
    {active && <div data-testid="curve-active-analysis-preset" style={{ color: presetStatus === "current" ? "#166534" : "#9a3412", fontSize: 10 }}>Preset {CURVE_ANALYSIS_PRESETS.find(preset => preset.id === active.presetId)?.label} · {presetStatus} · Curve r{active.curveRevision}</div>}
    {children}
    <div data-testid="curve-result-cards" style={{ display: "grid", gap: 6 }}>
      {cards.length === 0 && <div style={{ color: "#64748b" }}>Apply an analysis preset to create scientific result cards.</div>}
      {cards.map((card) => { const qualification = qualifyCurveResult(card, definition);
        const publication = curveResultPublication(card, definition);
        const cardPreset = CURVE_ANALYSIS_PRESETS.find(preset => preset.layers.some(layer => layer.variant === card.variant));
        return <article key={card.resultKey} data-testid={`curve-result-card-${card.variant}`}
        data-evidence-status={qualification.status} style={{ border: card.layer.selected ? "2px solid #2563eb" : "1px solid #cbd5e1", borderRadius: 7, padding: 7, background: qualification.status === "current" ? "#fff" : "#fff7ed", display: "grid", gap: 4 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 5 }}><strong>{card.label}</strong><span>{card.state}</span></div>
        <div data-testid="curve-result-qualification" style={{ fontSize: 10 }}>
          <strong>{qualification.claim}</strong> · {qualification.status} · {qualification.verification}
          {qualification.status !== "current" && ` · ${qualification.reason}`}
        </div>
        <div style={{ fontSize: 10 }}>{card.method} · {card.valueUnit} · {card.backend} · {card.computeTimeMs ?? "—"} ms</div>
        <div style={{ fontSize: 10 }}>Curve {card.identity.curveId} r{card.identity.curveRevision} · result v{card.resultVersion} · dependencies {card.dependencies.length}</div>
        {qualification.canPublish && card.statistics && <div style={{ fontSize: 10 }}>valid {card.statistics.validCount}/{card.statistics.sampleCount} · min {card.statistics.minimum?.toPrecision(4) ?? "—"} · max {card.statistics.maximum?.toPrecision(4) ?? "—"} · mean {card.statistics.mean?.toPrecision(4) ?? "—"}</div>}
        {qualification.canPublish && card.uncertainty && <div style={{ fontSize: 10 }}>Uncertainty: {card.uncertainty.kind} {card.uncertainty.absolute ?? "—"} · {card.uncertainty.note}</div>}
        {card.warnings.map((warning, index) => <div key={index} style={{ color: "#9a3412", fontSize: 10 }}>{warning}</div>)}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
          <button type="button" aria-pressed={card.layer.visible} onClick={() => changeLayer(card.resultKey, card.layer.visible ? "hide" : "show")}>{card.layer.visible ? "Hide" : "Show"}</button>
          <button type="button" aria-pressed={card.layer.selected} disabled={!qualification.canPublish}
            title={qualification.canPublish ? undefined : qualification.reason}
            onClick={() => { changeLayer(card.resultKey, "select"); onSelectResult?.(card); }}>Select</button>
          <button type="button" aria-pressed={card.layer.framed} disabled={!qualification.canPublish}
            title={qualification.canPublish ? undefined : qualification.reason}
            onClick={() => { changeLayer(card.resultKey, "frame"); onFrameResult?.(card); }}>Frame</button>
          <button type="button" aria-pressed={card.layer.pinned} onClick={() => changeLayer(card.resultKey, card.layer.pinned ? "unpin" : "pin")}>{card.layer.pinned ? "Unpin" : "Pin"}</button>
          <button type="button" aria-pressed={card.layer.saved} disabled={!qualification.canPublish}
            title={qualification.canPublish ? undefined : qualification.reason}
            onClick={() => { changeLayer(card.resultKey, "save"); onWorkspaceChange(saveCurveResultReference(workspace, card)); }}>Save</button>
          <button type="button" aria-pressed={lifecycle.compareKeys.includes(card.resultKey)}
            disabled={!qualification.canPublish}
            onClick={() => onLifecycleChange(setCurveComparisonSelection(lifecycle, card.resultKey))}>Compare</button>
          {cardPreset && <button type="button" disabled={!eligible(cardPreset.id)} onClick={() => apply(cardPreset.id)}>Recompute</button>}
          <button type="button" onClick={() => { const removed = removeCurveResult(store, lifecycle, card.resultKey); onStoreChange(removed.store); onLifecycleChange(removed.state); }}>Remove</button>
          <button type="button" onClick={() => download(`${card.variant}.svg`, curveResultToSvg(card, definition), "image/svg+xml")}>SVG</button>
        </div>
        <ResultPublicationActions publication={publication} onExport={format => download(
          `${card.variant}.${format}`, format === "json" ? curveResultToJson(card, definition) : curveResultToCsv(card, definition),
          format === "json" ? "application/json" : "text/csv")}
          jsonLabel="JSON" csvLabel="CSV" />
      </article>; })}
    </div>
    {comparison && <div data-testid="curve-result-comparison" style={{ border: "1px solid #bfdbfe", background: "#eff6ff", borderRadius: 6, padding: 6 }}>Common domain [{comparison.domain?.join(", ")}] · aligned {comparison.samples.length} · max |Δ| {comparison.maximumAbsoluteDelta?.toPrecision(4) ?? "—"} · RMS {comparison.rmsDelta?.toPrecision(4) ?? "—"}</div>}
  </section>;
};
