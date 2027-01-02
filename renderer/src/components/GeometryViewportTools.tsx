import { useId, useRef, useState, type ReactNode } from "react";
import type { CameraOrientation } from "./cameraOrientation";
import {
  boardCellName,
  VIEWPORT_REFERENCES,
  type BoardCell,
  type ConstructionPlaneAxis,
  type GeometryConstructionFrame,
  type GeometryViewportReferences,
  type ViewportDisplay,
  type ViewportProjection,
  type ViewportReference,
  type ViewportSelectionReadout,
} from "../geometry/viewportReferences";
import "./geometryViewportTools.css";

type ViewDirection = "free" | CameraOrientation;
type Quality = "auto" | "fast-preview" | "full" | "publication";
type Pick = "object" | "face" | "edge" | "vertex";
type Plane = "showXY" | "showXZ" | "showYZ";

type Props = {
  presentation?: "inline" | "compact";
  modeControl?: ReactNode;
  primaryExtra?: ReactNode;
  selectionExtra?: ReactNode;
  displayOptions?: ReactNode;
  selectionOptions?: ReactNode;
  projection: ViewportProjection;
  onProjection: (projection: ViewportProjection) => void;
  direction: ViewDirection;
  onDirection: (direction: ViewDirection) => void;
  display: ViewportDisplay;
  onDisplay: (display: ViewportDisplay) => void;
  quality: Quality;
  onQuality: (quality: Quality) => void;
  pick?: Pick;
  onPick: (mode: Pick) => void;
  transform?: "translate" | "rotate" | "scale";
  onTransform?: (mode: "translate" | "rotate" | "scale") => void;
  refs: GeometryViewportReferences;
  planes: Record<Plane, boolean>;
  onPlane: (plane: Plane, value: boolean) => void;
  onReference: (reference: ViewportReference, value: boolean) => void;
  onSettings: (refs: GeometryViewportReferences) => void;
  canFitSelection: boolean;
  fit: (kind: "all" | "selection" | "home" | "stage" | "claim") => void;
  teachingFrames: boolean;
  onCapture: () => void;
  onExport: () => void;
  onCopy: () => void;
  onFocus: () => void;
  focused: boolean;
};

const qualities: ReadonlyArray<[Quality, string]> = [
  ["auto", "Auto"], ["fast-preview", "Draft"], ["full", "High"], ["publication", "Publication"],
];
const displays: ReadonlyArray<[ViewportDisplay, string]> = [
  ["solid", "Solid"], ["wireframe", "Wireframe"], ["transparent", "Transparent"], ["xray", "X-ray"],
];

function ReferenceNumber({ label, value, min, max, step = "any", onChange }: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number | "any";
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label>{label}<input type="number" min={min} max={max} step={step} value={draft ?? value}
    onChange={event => {
      setDraft(event.currentTarget.value);
      if (Number.isFinite(event.currentTarget.valueAsNumber)) onChange(event.currentTarget.valueAsNumber);
    }}
    onBlur={() => setDraft(null)} /></label>;
}

export function GeometryViewportTools({
  projection, onProjection, direction, onDirection, display, onDisplay, quality, onQuality, pick, onPick, transform, onTransform,
  refs, planes, onPlane, onReference, onSettings, canFitSelection, fit, teachingFrames, onCapture, onExport,
  onCopy, onFocus, focused, displayOptions, selectionOptions,
  presentation = "compact", modeControl, primaryExtra, selectionExtra,
}: Props) {
  const id = useId();
  const [active, setActive] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const closeStrip = () => {
    setActive(null);
    trigger.current?.focus();
  };
  const group = (name: string, controls: ReactNode, hint?: string) => {
    const expanded = active === name;
    const panelId = `${id}-${name.replaceAll(" ", "-")}`;
    return (
      <>
        <button type="button" aria-expanded={expanded} aria-controls={panelId}
          data-testid={name === "Selection" && selectionOptions ? "geometry-selection-options" : undefined}
          onClick={event => {
            trigger.current = event.currentTarget;
            setActive(expanded ? null : name);
          }}>
          {name}{hint && <small aria-hidden="true"> {hint}</small>}
        </button>
        <div id={panelId} role="group" aria-label={name} hidden={!expanded} className="geometry-toolstrip">
          {controls}
        </div>
      </>
    );
  };
  return (
    <nav className="geometry-viewport-tools" aria-label="Viewport controls" data-testid="geometry-viewport-tools" data-presentation={presentation}
      onKeyDown={event => {
        if (event.key === "Escape" && active) {
          event.stopPropagation();
          closeStrip();
        }
      }}>
      {group("Camera", <>
          <label>Projection<select aria-label="Camera projection" value={projection}
            onChange={event => onProjection(event.target.value as ViewportProjection)}>
            <option value="perspective">Perspective</option>
            <option value="orthographic">Orthographic</option>
          </select></label>
          <label>Direction<select aria-label="Camera direction" value={direction}
            onChange={event => onDirection(event.target.value as ViewDirection)}>
            <option value="free">Free orbit</option>
            <option value="xy">Top (+Z)</option>
            <option value="xz">Front (+Y)</option>
            <option value="yz">Right (+X)</option>
            <option value="iso">Isometric</option>
            <option value="xyNeg">Bottom (−Z)</option>
            <option value="xzNeg">Back (−Y)</option>
            <option value="yzNeg">Left (−X)</option>
          </select></label>
      </>)}
      {group("Framing", <>
          <button type="button" onClick={() => { closeStrip(); fit("all"); }}>Fit all</button>
          <button type="button" disabled={!canFitSelection} onClick={() => { closeStrip(); fit("selection"); }}>Fit selection</button>
          <button type="button" title="Reset the camera view" onClick={() => { closeStrip(); fit("home"); }}>Home</button>
          {teachingFrames && <>
            <button type="button" onClick={() => { closeStrip(); fit("stage"); }}>Fit active construction stage</button>
            <button type="button" onClick={() => { closeStrip(); fit("claim"); }}>Fit claim and given objects</button>
          </>}
      </>)}
      {group("Display", <>
          {displays.map(([value, name]) => (
            <button type="button" key={value} aria-pressed={display === value} onClick={() => onDisplay(value)}>{name}</button>
          ))}
      </>)}
      {displayOptions && group("Display options", displayOptions)}
      {group("References",
        <div className="geometry-reference-menu" data-testid="geometry-reference-menu">
          <div className="geometry-reference-columns">
            {VIEWPORT_REFERENCES.map(([key, title]) => (
              <label key={key}><input type="checkbox" checked={refs.flags[key]}
                onChange={event => onReference(key, event.target.checked)} />{title}</label>
            ))}
            {(["showXY", "showXZ", "showYZ"] as const).map(key => (
              <label key={key}><input type="checkbox" checked={planes[key]}
                onChange={event => onPlane(key, event.target.checked)} />{key.slice(4)} plane</label>
            ))}
          </div>
          <div className="geometry-reference-numerics">
            <label>Drawing plane<select aria-label="Drawing plane direction" value={refs.axis}
              onChange={event => onSettings({ ...refs, axis: event.target.value as ConstructionPlaneAxis,
                flags: { ...refs.flags, constructionPlane: true } })}>
              <option value="xy">XY</option><option value="xz">XZ</option><option value="yz">YZ</option>
            </select></label>
            <ReferenceNumber label="Plane offset" value={refs.offset}
              onChange={offset => onSettings({ ...refs, offset })} />
          </div>
          <label><input type="checkbox" checked={refs.board.enabled}
            onChange={event => onSettings({ ...refs, board: { ...refs.board, enabled: event.target.checked } })} />Checkerboard</label>
          {refs.board.enabled && <>
            <div className="geometry-reference-numerics">
              {(["rows", "columns", "cellSize"] as const).map(key => (
                <ReferenceNumber key={key} label={key === "cellSize" ? "Cell size" : key === "rows" ? "Rows" : "Columns"}
                    min={key === "cellSize" ? 0.001 : 1}
                    max={key === "cellSize" ? 100000 : 24} step={key === "cellSize" ? "any" : 1}
                    value={refs.board[key]}
                    onChange={value => onSettings({ ...refs, board: { ...refs.board, [key]: value } })} />
              ))}
            </div>
            <label><input type="checkbox" checked={refs.board.labels}
              onChange={event => onSettings({ ...refs, board: { ...refs.board, labels: event.target.checked } })} />Row and column labels</label>
            <label><input type="checkbox" checked={refs.board.snap}
              onChange={event => onSettings({ ...refs, board: { ...refs.board, snap: event.target.checked } })} />Snap to cell centres</label>
          </>}
        </div>
      )}
      {pick && group("Selection", <>
        {selectionOptions && pick === "object" ? selectionOptions : <>
          {(["object", "face", "edge", "vertex"] as const).map(value => (
            <button type="button" key={value} aria-pressed={pick === value} onClick={() => onPick(value)}>
              {value[0].toUpperCase()}{value.slice(1)}
            </button>
          ))}
          {onTransform && (["translate", "rotate", "scale"] as const).map((value, index) => (
            <button type="button" key={value} aria-pressed={transform === value} onClick={() => onTransform(value)}>
              {["Move handle", "Rotate handle", "Scale handle"][index]}
            </button>
          ))}
        </>}
        {selectionExtra}
      </>)}
      {group("Quality", <>
          {qualities.map(([value, name]) => (
            <button type="button" key={value} aria-pressed={quality === value} onClick={() => onQuality(value)}>{name}</button>
          ))}
      </>, qualities.find(([value]) => value === quality)?.[1])}
      {group("Capture", <>
          <button type="button" onClick={() => { closeStrip(); onCapture(); }}>Screenshot</button>
          <button type="button" onClick={() => { closeStrip(); onExport(); }}>Export GLB</button>
          <button type="button" onClick={() => { closeStrip(); onCopy(); }}>Copy view</button>
      </>)}
      <button type="button" onClick={onFocus} aria-pressed={focused} title="F11">
        {focused ? "Exit focus" : "Focus"}
      </button>
      {primaryExtra && (presentation === "compact" ? group("Scene tools", primaryExtra) : primaryExtra)}
      {modeControl && <div className="geometry-toolstrip-mode">{modeControl}</div>}
    </nav>
  );
}

export function GeometrySelectionReadout({ selection }: { selection: ViewportSelectionReadout }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="geometry-scene-selection-readout" aria-label="Scene selection" data-testid="geometry-scene-selection">
      <button type="button" className="geometry-selection-label-button" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>
        <strong>{selection.name}</strong>
        <span data-preview={selection.preview}>{selection.preview ? "Preview" : "In scene"}</span>
        <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>
      {selection.relation && <p data-testid="geometry-plane-relation">{selection.relation}</p>}
      {expanded && <div>
        {selection.equation && <code>{selection.equation}</code>}
        <p>Centre {selection.centre}{selection.radius && ` · r = ${selection.radius}`}</p>
        {selection.dimensions && <p>Bounds {selection.dimensions} units</p>}
      </div>}
    </section>
  );
}

export function GeometryReferenceReadout({
  frame, refs, cell,
}: {
  frame: GeometryConstructionFrame;
  refs: GeometryViewportReferences;
  cell: BoardCell | null;
}) {
  if (!refs.flags.constructionPlane && !refs.board.enabled) return null;
  const board = refs.board;
  return <section className="geometry-reference-readout" aria-label="Drawing reference" data-testid="geometry-reference-readout">
    <strong>{frame.label}</strong>
    {board.enabled && <span>
      {board.columns} × {board.rows} cells · {Number((board.columns * board.cellSize).toPrecision(6))} × {Number((board.rows * board.cellSize).toPrecision(6))} units
      {cell ? ` · Cell ${boardCellName(cell)}` : ` · ${board.cellSize} per cell`}
    </span>}
  </section>;
}
