import { useState } from "react";
import { defaultVectorField3DWorkspace, fieldExplorerWorkflow, reviseVectorField3DWorkspace,
  type VectorField3DDocument, type VectorField3DWorkspace } from "@math3d/core";

const defaults = { sources: 300, inspector: 285, hideSources: false, hideInspector: false };
const key = "math3d.field-explorer.panels.v1";

export function readPanels(raw: string | null) {
  try {
    const p = JSON.parse(raw ?? "null");
    if (p && [p.sources, p.inspector].every(n => Number.isInteger(n) && n >= 220 && n <= 440) &&
        typeof p.hideSources === "boolean" && typeof p.hideInspector === "boolean")
      return { sources: Number(p.sources), inspector: Number(p.inspector),
        hideSources: Boolean(p.hideSources), hideInspector: Boolean(p.hideInspector) };
  } catch { /* Discard corrupt local preferences. */ }
  return defaults;
}

export function useFieldPanels() {
  const [panels, update] = useState(() => {
    try { return readPanels(localStorage.getItem(key)); } catch { return defaults; }
  });
  const change = (patch: Partial<typeof defaults>) => {
    const next = { ...panels, ...patch };
    update(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session only. */ }
  };
  return { panels, change };
}

/** Field-only entry hints. The Journey host owns navigation and lifecycle. */
export function fieldJourney(mode: "guided" | "native" | "split", view: VectorField3DWorkspace) {
  return { layout: mode === "split" ? "split" as const : mode === "guided" ? "three-pane" as const : view.layout,
    guide: mode === "guided", preserveComparison: mode === "native" };
}

/** Derive a temporary Field Explorer view for the host's checkpoint.
 * Navigation can re-enter with the original checkpoint, including its comparison pin and probe.
 */
export function fieldJourneyDocument(mode: Parameters<typeof fieldJourney>[0], document: VectorField3DDocument) {
  const view = document.workspace ?? defaultVectorField3DWorkspace(document.source);
  const entry = fieldJourney(mode, view);
  if (entry.preserveComparison) return document;
  return reviseVectorField3DWorkspace(document, { ...view, layout: entry.layout,
    explorer: { ...fieldExplorerWorkflow(document), comparisonVisible: false } });
}

export function FieldPanelTools({ panels, change, focused }: ReturnType<typeof useFieldPanels> & { focused: boolean }) {
  return <div className="fex-panels" role="group" aria-label="Workspace panels">
    {(["sources", "inspector"] as const).map(side => {
      const flag = side === "sources" ? "hideSources" : "hideInspector";
      const label = side === "sources" ? "Sources" : "Inspector";
      const locked = side === "sources" && focused;
      return <div key={side}>
        <button type="button" disabled={locked} aria-expanded={!locked && !panels[flag]}
          aria-controls={`fex-${side}`} onClick={() => change({ [flag]: !panels[flag] })}>
          {panels[flag] || locked ? "+" : "−"} {label}</button>
        {!locked && !panels[flag] && <input type="range" min={220} max={440} step={5}
          aria-label={label + " width"} aria-valuetext={panels[side] + " pixels"}
          value={panels[side]} onChange={event => change({ [side]: event.target.valueAsNumber })} />}
      </div>;
    })}
    <button type="button" onClick={() => change(defaults)}>Reset panels</button>
  </div>;
}
