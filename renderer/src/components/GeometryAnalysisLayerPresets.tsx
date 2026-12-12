export function GeometryAnalysisLayerPresets({ source, sectionActive, onSection }: {
  source: string | null;
  sectionActive: boolean;
  onSection: () => void;
}) {
  return <section aria-label="Layer presets" style={{
    border: "1px solid var(--workspace-control-border)", borderRadius: 8,
    background: "var(--workspace-section-bg)", padding: 8, display: "grid", gap: 6,
  }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
      <strong>Layer presets</strong>
      <span style={{ fontSize: 10, overflowWrap: "anywhere" }}>{source ?? "Select a mesh-backed object"}</span>
    </div>
    <button type="button" aria-label="Section and volume" data-testid="geometry-analysis-preset-section-volume"
      disabled={!source} aria-pressed={sectionActive} onClick={onSection}
      style={{
        border: `1px solid var(--workspace-control-${sectionActive ? "active-" : ""}border)`, borderRadius: 7,
        background: `var(--workspace-control-${sectionActive ? "active-" : ""}bg)`,
        padding: "7px 9px", display: "grid", gap: 3, textAlign: "left", color: "var(--workspace-control-text)",
      }}>
      <strong>Section and volume</strong>
      <span style={{ fontSize: 10 }}>Section curve, cap fill, and volume on both sides</span>
    </button>
  </section>;
}
