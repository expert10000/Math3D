import { useState } from "react";
import { captureFieldPresetView, isFieldPresetCurrent, type DocumentIdentity, type FieldPresentation,
  type FieldStudio, type FieldWorkspacePreset, type VectorField3DWorkspace } from "@math3d/core";

type VisibleLayer = "vectors" | "section" | "surfaces" | "paths";
export type FieldPipelineNode = Readonly<{ id: string; label: string; detail: string;
  status: "ready" | "draft" | "stale" | "on-demand";
  layer?: VisibleLayer; run?: () => void }>;

export function FieldPipeline({ title, reference, nodes, presentation, change, busy }: {
  title: string; reference: string; nodes: readonly FieldPipelineNode[]; presentation: FieldPresentation;
  change: (patch: Partial<FieldPresentation>) => void; busy: boolean;
}) {
  const [selected, setSelected] = useState("");
  const node = nodes.find(n => n.id === selected);
  const statuses = { ready: "Current", stale: "Changed source", draft: "Awaiting computation", "on-demand": "On demand" };
  return <section className="fex-pipeline" aria-label="Visualization pipeline">
    <h4>Visualization pipeline</h4>
    <p aria-current="true"><strong>{title}</strong><br /><small>{reference}</small></p>
    <ul>{nodes.map(item => <li key={item.id}>
      <button type="button" aria-pressed={node?.id === item.id} onClick={() => setSelected(item.id)}>
        {item.label} <small>{statuses[item.status]}</small>
      </button>
      {item.layer && <label><input type="checkbox" checked={presentation[item.layer]}
        onChange={event => change({ [item.layer!]: event.target.checked })} />Show {item.label}</label>}
      {node?.id === item.id && <><p>{item.detail}</p>
        {item.run && <button type="button" disabled={busy} onClick={item.run}>Recompute {item.label}</button>}</>}
    </li>)}</ul>
  </section>;
}

export function FieldStudioTools({ studio, source, view, change, restore, disabled, scalar }: {
  studio: FieldStudio; source: DocumentIdentity; view: VectorField3DWorkspace;
  scalar?: DocumentIdentity;
  change: (patch: Partial<FieldStudio>) => void; restore: (preset: FieldWorkspacePreset) => void; disabled: boolean;
}) {
  const [name, setName] = useState("");
  const label = name.trim();
  const { presentation, presets } = studio;
  const set = (patch: Partial<FieldPresentation>) => change({ presentation: { ...presentation, ...patch } });
  return <details className="fex-scientific-tools"><summary>View settings</summary><div>
    <fieldset><legend>Rendering</legend>
      {!scalar && <label>Vector color map <select value={presentation.palette} onChange={e =>
        set({ palette: e.target.value as FieldPresentation["palette"] })}>
        <option value="cool-warm">Cool to warm</option><option value="viridis">Viridis</option><option value="gray">Grayscale</option>
      </select></label>}
      <label>Layer opacity <input type="range" min={0} max={1} step={.05} value={presentation.opacity}
        onChange={e => set({ opacity: e.target.valueAsNumber })} /></label>
      <label><input type="checkbox" checked={presentation.legend} onChange={e => set({ legend: e.target.checked })} />
        Show color legend</label>
      {scalar && <><label>Volume quality <select value={presentation.quality} onChange={e =>
        set({ quality: e.target.value as FieldPresentation["quality"] })}>
        <option value="adaptive">Adaptive during interaction</option><option value="full">Full configured steps</option>
        <option value="draft">Draft preview</option>
      </select></label>
      <label>Volume gradient lighting <input type="range" min={0} max={1} step={.1} value={presentation.lighting}
        onChange={e => set({ lighting: e.target.valueAsNumber })} /></label></>}
      <small>Verified values and missing samples keep their scientific meaning. These controls affect the display.</small>
    </fieldset>
    <fieldset><legend>Project view presets</legend>
      <label>Preset name <input maxLength={48} value={name} onChange={e => setName(e.target.value)} /></label>
      <button type="button" disabled={disabled || !label || presets.length >= 8 && !presets.some(p => p.name === label)}
        onClick={() => {
          change({ presets: [...presets.filter(p => p.name !== label),
            { name: label, source, ...(scalar ? { scalar } : {}),
              view: captureFieldPresetView(view), presentation, cursor: studio.cursor }] });
          setName("");
        }}>Save view preset</button>
      {presets.length > 0 && <ul>{presets.map(preset => <li key={preset.name}>
        <button type="button" disabled={disabled || !isFieldPresetCurrent(preset, source, scalar)}
          onClick={() => restore(preset)}>Restore {preset.name}</button>
        <button type="button" disabled={disabled} onClick={() => change({ presets: presets.filter(p => p !== preset) })}>
          Remove {preset.name}</button>
        {!isFieldPresetCurrent(preset, source, scalar) && <small> Saved for a different source generation.</small>}
      </li>)}</ul>}
    </fieldset>
  </div></details>;
}
