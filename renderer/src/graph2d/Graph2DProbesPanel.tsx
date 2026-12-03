import { useState } from "react";
import { graph2DPinnedProbeState, compareGraph2DProbes, GRAPH2D_MAX_PINNED_PROBES,
  type Graph2DDocument, type Graph2DProbeAction, type Graph2DProbeContext } from "@math3d/core";
export function Graph2DProbesPanel({ document, context, onAction, onLocate }: {
  document: Graph2DDocument; context: Graph2DProbeContext; onAction: (action: Graph2DProbeAction) => void; onLocate: (id: string) => void;
}) {
  const [label, setLabel] = useState("Probe"), [labels, setLabels] = useState<Record<string, string>>({}), [error, setError] = useState("");
  const act = (action: Graph2DProbeAction) => { try { onAction(action); setError(""); } catch (e) { setError((e as Error).message); } };
  const [pair, setPair] = useState<[string, string]>(["", ""]);
  const probes = document.display.pinnedProbes ?? [];
  const selectedKind = document.source.objects.find(o => o.id === document.selection.probe?.objectId)?.kind;
  const canPin = selectedKind === "explicit-cartesian" ||
    (selectedKind === "parametric" || selectedKind === "polar" || selectedKind === "phase-portrait") && document.selection.probe?.parameter !== undefined ||
    selectedKind === "point-series" && !!document.selection.probe?.rowId;
  return <section className="graph2d-probes-panel" aria-label="Saved probes" data-testid="graph2d-probes">
    <h3>Saved probes ({probes.length}/{GRAPH2D_MAX_PINNED_PROBES})</h3>
    <label>New probe label<input maxLength={80} value={label} onChange={e => setLabel(e.target.value)} /></label>
    <button disabled={!canPin || probes.length >= GRAPH2D_MAX_PINNED_PROBES} onClick={() => act({ type: "pin", label })}>Pin current probe</button>
    <div className="graph2d-probe-comparison">{([0, 1] as const).map(index => <label key={index}>Compare {index ? "B" : "A"}<select value={pair[index]} onChange={event => setPair(old => index ? [old[0], event.target.value] : [event.target.value, old[1]])}><option value="">{index ? "Second saved probe" : "First saved probe"}</option>{probes.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>)}<p>{compareGraph2DProbes(document, context, [pair[0] || probes[0]?.id || "", pair[1] || probes[1]?.id || ""])}</p></div>{error && <p role="alert">{error}</p>}
    {probes.map(p => { const state = graph2DPinnedProbeState(document, p, context); return <div key={p.id} className="graph2d-probe-card" data-state={state}>
      <p>{p.label}: ({p.x.toPrecision(6)}, {p.y.toPrecision(6)})
        {p.parameter !== undefined ? ` · ${document.source.objects.find(o => o.id === p.objectId)?.kind === "polar" ? "θ" : document.source.objects.find(o => o.id === p.objectId)?.kind === "trajectory" ? "x" : "t"}=${p.parameter.toPrecision(6)}` : ""}
        {p.rowId ? ` · ${p.rowId}` : ""}{p.seedIndex !== undefined ? ` · orbit ${p.seedIndex + 1}` : ""}
        {` · ${state}`}{state === "invalid" ? " — source coordinate or domain no longer verifies" : ""}
        {state === "unverified" ? " — backing table or sampled orbit unavailable" : ""}</p>
      <label>Label for {p.label}<input maxLength={80} value={labels[p.id] ?? p.label} onChange={e => setLabels({ ...labels, [p.id]: e.target.value })} /></label>
      <button onClick={() => act({ type: "rename", id: p.id, label: labels[p.id] ?? p.label })}>Rename {p.label}</button>
      <button disabled={state !== "current"} onClick={() => onLocate(p.id)}>Locate {p.label}</button>
      <button aria-pressed={p.visible !== false} onClick={() => act({ type: "visibility", id: p.id })}>{p.visible === false ? "Show" : "Hide"} {p.label}</button>
      <button onClick={() => act({ type: "delete", id: p.id })}>Delete {p.label}</button>
    </div>; })}
  </section>;
}
