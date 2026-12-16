type Position = { x: number; y: number; z: number };
type Mode = "translate" | "rotate" | "scale";
type Props = {
  placement?: "overlay" | "toolbar";
  pickTestIds?: boolean;
  pickMode?: "object" | "face" | "edge" | "vertex";
  onPickMode?: (mode: "object" | "face" | "edge" | "vertex") => void;
  objects: readonly { id: string; name: string; visible: boolean }[];
  selected: { id: string; transform: { position: Position } } | null;
  locked: boolean;
  mode: Mode | null;
  onSelect: (id: string) => void;
  onMode: (mode: Mode) => void;
  onPosition: (patch: Partial<Position>) => void;
};

export function GeometryObjectQuickControls(props: Props) {
  return <section className="geometry-object-quick-controls" data-placement={props.placement ?? "overlay"} aria-label="Move selected scene object" data-testid="geometry-object-quick-controls"
    title="Move changes the selected object. Pan changes the camera.">
    {props.placement === "toolbar" && props.pickMode === "object" && props.onPickMode && <div className="geometry-object-quick-actions" aria-label="Geometry pick mode">
      {(["object", "face", "edge", "vertex"] as const).map(mode => <button key={mode} type="button"
        data-testid={props.pickTestIds === false ? undefined : `geometry-context-pick-${mode}`} aria-pressed={props.pickMode === mode}
        onClick={() => props.onPickMode?.(mode)}>{mode[0].toUpperCase() + mode.slice(1)}</button>)}
    </div>}
    <label>Object <select aria-label="Scene object to move" value={props.selected?.id ?? ""} onChange={event => props.onSelect(event.target.value)}>
      <option value="">Select an object</option>
      {props.objects.map(object => <option key={object.id} value={object.id}>{object.name}{object.visible ? "" : " (hidden)"}</option>)}
    </select></label>
    <div className="geometry-object-quick-actions">
      {([{ mode: "translate", label: "Move", key: "W" }, { mode: "rotate", label: "Rotate", key: "E" }, { mode: "scale", label: "Scale", key: "R" }] as const).map(action =>
        <button type="button" key={action.mode} aria-label={`${action.label} selected object`} aria-pressed={props.mode === action.mode}
          title={`${action.label} only the selected object (${action.key})`} disabled={!props.selected || props.locked || !!props.pickMode && props.pickMode !== "object"}
          onClick={() => props.onMode(action.mode)}>{action.label} <span>({action.key})</span></button>)}
    </div>
    {props.selected && <div className="geometry-object-quick-position">
      {(["x", "y", "z"] as const).map(axis => <label key={axis}>{axis.toUpperCase()}<input type="number" step="0.1"
        aria-label={`Selected object position ${axis}`} value={props.selected!.transform.position[axis]} disabled={props.locked}
        onChange={event => { if (event.target.value !== "" && Number.isFinite(event.target.valueAsNumber)) props.onPosition({ [axis]: event.target.valueAsNumber }); }} /></label>)}
    </div>}
    <span className="geometry-object-quick-hint">{props.locked ? "Object locked · unlock in Scene to move it." : "Move changes this object. Pan changes the camera."}</span>
  </section>;
}
