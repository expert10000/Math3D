import { useLayoutEffect, useState } from "react";
import type { MeshFaceComponent } from "../mesh/meshFaceComponents";
import { SHELL_VOLUME_REASON, type MeshShellVolume } from "../mesh/meshShellVolumes";
import { MeshComponentCrossingsPanel, type MeshComponentCrossingsControls } from "./MeshComponentCrossingsPanel";

const PAGE_SIZE = 24;
const signedVolume = (value: number) => `${value > 0 ? "+" : ""}${Number(value.toPrecision(7))}`;

export type MeshComponentInspectionControls = {
  components?: readonly MeshFaceComponent[];
  volumes?: readonly MeshShellVolume[];
  selected?: MeshFaceComponent;
  running: boolean;
  error: string | null;
  unavailableReason?: string;
  onFind: () => void;
  onCancel: () => void;
  onSelect: (component: MeshFaceComponent | null) => void;
  onSave: () => Promise<string>;
  onRemove?: (component: MeshFaceComponent) => void;
  crossings: MeshComponentCrossingsControls;
  winding: {
    onReverse?: () => void;
    onRepair?: () => void;
    preview?: { kind: "reverse"; signedVolume: number } |
      { kind: "repair"; signedVolume: number | null; faceCount: number };
    error?: string;
    onApply: () => void;
    onCancel: () => void;
  };
};

export function MeshComponentInspectionPanel({ controls }: { controls: MeshComponentInspectionControls }) {
  const { components, volumes, selected, running, error, unavailableReason, onFind, onCancel, onSelect, onSave, onRemove, winding, crossings } = controls;
  const [page, setPage] = useState(0);
  const [removal, setRemoval] = useState<MeshFaceComponent | null>(null);
  const [saveState, setSaveState] = useState<{
    selection: MeshFaceComponent; status: "saving" | "saved" | "error"; message: string;
  } | null>(null);
  useLayoutEffect(() => setPage(0), [components]);
  useLayoutEffect(() => setRemoval(null), [selected]);
  const save = saveState?.selection === selected ? saveState : null;
  const confirmingRemoval = !!onRemove && !winding.preview && removal === selected;
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, components?.length ?? 0);

  const saveComponent = async () => {
    if (!selected || saveState?.status === "saving") return;
    setSaveState({ selection: selected, status: "saving", message: "Saving component…" });
    try {
      const message = await onSave();
      setSaveState({ selection: selected, status: "saved", message });
    } catch (error) {
      setSaveState({ selection: selected, status: "error", message: (error as Error).message });
    }
  };
  return <section data-testid="mesh-topology-components" style={{ display: "grid", gap: 5, marginTop: 6 }}>
    <div>
      <button type="button" disabled={!!unavailableReason || running || !!components} onClick={onFind}>Inspect components</button>{" "}
      {running && <button type="button" onClick={onCancel}>Cancel component inspection</button>}
    </div>
    {unavailableReason && <div>{unavailableReason}</div>}
    {running && <div role="status">Finding face components…</div>}
    {error && <div role="alert">{error}</div>}
    {components && <>
      <div>{components.length.toLocaleString()} edge-connected face {components.length === 1 ? "component" : "components"}</div>
      <div>Signed volume follows the face winding. Closure is checked by edge incidence.</div>
      <ul style={{ margin: 0, maxHeight: 160, overflow: "auto", paddingInlineStart: 20 }}>
        {components.slice(start, end).map((component, index) => {
          const volume = volumes?.[start + index];
          return <li key={component.firstFace}>
            <button type="button" aria-pressed={selected === component} onClick={() => onSelect(component)}>
              Component {start + index + 1} · {component.faceCount.toLocaleString()} {component.faceCount === 1 ? "face" : "faces"}
            </button>
            {volume && <div data-testid="mesh-component-volume">{volume.reason
              ? `Volume unavailable · ${SHELL_VOLUME_REASON[volume.reason]}`
              : `Signed ${signedVolume(volume.signedVolume)} · Magnitude ${Number(Math.abs(volume.signedVolume).toPrecision(7))} mesh units³`}</div>}
            {volume?.reason === "open" && volume.inconsistentInteriorEdges > 0 &&
              <div>{volume.inconsistentInteriorEdges.toLocaleString()} inconsistent interior {volume.inconsistentInteriorEdges === 1 ? "edge" : "edges"}</div>}
          </li>;
        })}
      </ul>
      {components.length > PAGE_SIZE && <div>
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous components</button>{" "}
        {start + 1}–{end} of {components.length.toLocaleString()}{" "}
        <button type="button" disabled={end >= components.length} onClick={() => setPage(page + 1)}>Next components</button>
      </div>}
    </>}
    {selected && <>
      <div>
        <button type="button" disabled={saveState?.status === "saving"} onClick={() => void saveComponent()}>Save component to Projects</button>{" "}
        <button type="button" onClick={() => onSelect(null)}>Clear component highlight</button>{" "}
        <button type="button" disabled={!onRemove || !!winding.preview || confirmingRemoval}
          title={components?.length === 1 ? "The last component cannot be removed." : undefined}
          onClick={() => {
            crossings.onClear();
            setRemoval(selected);
          }}>Remove selected component</button>{" "}
        <button type="button" disabled={!winding.onReverse || !!winding.preview || confirmingRemoval}
          title={winding.onReverse ? undefined : "Reverse winding requires a closed shell with consistent winding."}
          onClick={winding.onReverse}>Reverse winding</button>
        {winding.onRepair && <button type="button" disabled={!!winding.preview || confirmingRemoval} onClick={winding.onRepair}>Repair winding</button>}
      </div>
      {confirmingRemoval && <div role="group" aria-label="Confirm component removal">
        <p>Remove the selected component with {selected.faceCount.toLocaleString()} {selected.faceCount === 1 ? "face" : "faces"}?</p>
        <button type="button" onClick={() => { setRemoval(null); onRemove?.(selected); }}>Confirm removal</button>{" "}
        <button type="button" onClick={() => setRemoval(null)}>Cancel removal</button>
      </div>}
      {winding.error && <div role="alert">{winding.error}</div>}
      {winding.preview && <div data-testid="mesh-component-winding-preview" style={{ display: "grid", gap: 4 }}>
        <div role="status">{winding.preview.kind === "repair"
          ? `${winding.preview.faceCount} ${winding.preview.faceCount === 1 ? "triangle" : "triangles"} to flip · ${winding.preview.signedVolume === null
            ? "Volume unavailable · Open boundary"
            : `Predicted signed volume ${signedVolume(winding.preview.signedVolume)} mesh units³`}`
          : `Signed volume ${signedVolume(winding.preview.signedVolume)} → ${signedVolume(-winding.preview.signedVolume)} mesh units³`}</div>
        <div>
          <button type="button" onClick={winding.onApply}>{winding.preview.kind === "repair" ? "Apply winding repair" : "Apply winding reversal"}</button>{" "}
          <button type="button" onClick={winding.onCancel}>Cancel winding preview</button>
        </div>
      </div>}
    </>}
    {save && <div role={save.status === "error" ? "alert" : "status"}>{save.message}</div>}
    {!confirmingRemoval && components && components.length > 0 &&
      <MeshComponentCrossingsPanel components={components} selected={selected} controls={crossings} />}
  </section>;
}
