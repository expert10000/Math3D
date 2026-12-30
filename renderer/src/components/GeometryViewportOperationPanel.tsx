import {StudyAction, useConstructionDock} from "../studies/StudyStrip";
import { useEffect, useState, useRef, type ReactNode } from "react";
import type { SectionPlanePreset } from "../geometry/meshSection";
import type { ConstructionPlaneAxis } from "../geometry/viewportReferences";
import type { SectionView } from "./GeometrySectionVolumeControls";
import "./geometryViewportOperationPanel.css";

export function ViewportOperationPanel({ title, testId, onClose, children, onReset }: {
  title: string; onReset?: () => void;
  testId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const docked = useConstructionDock();
  const panel = useRef<HTMLElement>(null);
  const drag=useRef<{x:number;y:number}|null>(null);
  const [right,side]=useState(false);
  const [position,move]=useState<{left:number;top:number}>();
  useEffect(()=>{
    const parent=panel.current?.parentElement;
    if(!parent||typeof ResizeObserver==="undefined")return;
    const o=new ResizeObserver(()=>move(undefined));o.observe(parent);return ()=>o.disconnect();
  },[]);
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  return (
    <section ref={panel} data-construction-dock={docked || undefined} className="geometry-viewport-operation-panel" aria-label={title} tabIndex={-1}
      style={position??(right?{left:"auto",right:12}:undefined)} data-testid={testId} onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}>
      <header style={{cursor:docked?"default":"move",touchAction:"none"}} onPointerDown={e=>{
        if(docked)return;
        if((e.target as HTMLElement).closest("button")||!panel.current)return;
        drag.current={x:e.clientX-panel.current.offsetLeft,y:e.clientY-panel.current.offsetTop};
        e.currentTarget.setPointerCapture(e.pointerId);
      }} onPointerMove={e=>{
        const el=panel.current,parent=el?.offsetParent;
        if(!drag.current||!el||!parent||!e.currentTarget.hasPointerCapture(e.pointerId))return;
        move({left:Math.max(0,Math.min(parent.clientWidth-el.offsetWidth,e.clientX-drag.current.x)),top:Math.max(0,Math.min(parent.clientHeight-el.offsetHeight,e.clientY-drag.current.y))});
      }} onLostPointerCapture={()=>drag.current=null}>
        <strong style={{marginRight:"auto"}}>{title}</strong>
        {onReset&&<button type="button" onClick={onReset}>Reset</button>}
        <button hidden={docked} type="button" aria-label="Switch panel side" onClick={()=>{move(undefined);side(!right)}}>{right?"←":"→"}</button>
        <button type="button" aria-label={`Close ${title}`} onClick={onClose}>×</button>
      </header>
      {children}
    </section>
  );
}

function ViewportPlaneFields<Plane extends SectionPlanePreset>({ plane, offset, customLabel, onPlane, onOffset }: {
  plane: Plane;
  offset: number;
  customLabel?: string;
  onPlane: (plane: Plane) => void;
  onOffset: (offset: number) => void;
}) {
  return (
    <div className="geometry-viewport-operation-fields">
      <label>Plane<select aria-label="Plane" value={plane} onChange={event => onPlane(event.currentTarget.value as Plane)}>
        <option value="xy">XY</option><option value="xz">XZ</option><option value="yz">YZ</option>
        {customLabel && <option value="custom">{customLabel}</option>}
      </select></label>
      <label>Offset<input type="number" step="0.05" value={offset} onChange={event => {
        const value = event.currentTarget.valueAsNumber;
        if (Number.isFinite(value)) onOffset(value);
      }} /></label>
    </div>
  );
}

export function GeometryViewportSectionPanel({ source, plane, offset, area, intersects, view, onView, onPlane, onOffset, onClose }: {
  source: string;
  plane: SectionPlanePreset;
  offset: number;
  area: string | null;
  intersects: boolean;
  view: SectionView;
  onView?: (view: SectionView) => void;
  onPlane: (plane: SectionPlanePreset) => void;
  onOffset: (offset: number) => void;
  onClose: () => void;
}) {
  return (
    <ViewportOperationPanel title="Section plane" testId="geometry-viewport-section-panel" onClose={onClose}>
      <p className="geometry-viewport-operation-source">{source} · Drag the purple handle to move the plane.</p>
      <ViewportPlaneFields plane={plane} offset={offset} customLabel="Custom" onPlane={onPlane} onOffset={onOffset} />
      {onView && <label>View<select value={view} onChange={event => onView(event.currentTarget.value as SectionView)}>
        <option value="whole">Whole object</option>
        <option value="positive">Positive side only</option>
        <option value="negative">Negative side only</option>
      </select></label>}
      <div className="geometry-viewport-operation-actions">
        <output data-testid="geometry-viewport-section-area">{area !== null ? `Area ${area}` : intersects ? "Open section" : "No intersection at this offset"}</output>
        <button type="button" onClick={() => onOffset(0)}>Center plane</button>
      </div>
    </ViewportOperationPanel>
  );
}

export type ViewportBooleanOperation = "union" | "difference" | "intersection" | "imprint";
type ViewportBooleanSolver = "auto" | "fast" | "robust";
type BooleanOperand = { id: string; name: string; visible: boolean };

function operandOptions(objects: readonly BooleanOperand[], excludedId?: string | null) {
  return objects.map((object, index) => <option key={object.id} value={object.id} disabled={excludedId === object.id}>
    {objects.filter(other => other.name === object.name).length > 1 ? `${object.name} (${index + 1})` : object.name}
  </option>);
}

export function GeometryViewportMirrorPanel({ objects, source, plane, offset, pickedFace, showSource, error,
  onSource, onPlane, onOffset, onShowSource, onApply, onClose }: {
  objects: readonly BooleanOperand[];
  source: string;
  plane: SectionPlanePreset;
  offset: number;
  pickedFace: boolean;
  showSource: boolean;
  error?: string;
  onSource: (id: string) => void;
  onPlane: (plane: SectionPlanePreset) => void;
  onOffset: (offset: number) => void;
  onShowSource: (visible: boolean) => void;
  onApply?: () => void;
  onClose: () => void;
}) {
  const visible = objects.filter(object => object.visible);
  return (
    <ViewportOperationPanel title="Mirror body" testId="geometry-viewport-mirror-panel" onClose={onClose}>
      <label>Body to mirror<select aria-label="Body to mirror" value={visible.some(object => object.id === source) ? source : ""}
        onChange={event => onSource(event.currentTarget.value)}>
        <option value="">Choose a body</option>{operandOptions(visible)}
      </select></label>
      <ViewportPlaneFields plane={plane} offset={offset} customLabel={pickedFace ? "Picked face" : undefined}
        onPlane={onPlane} onOffset={onOffset} />
      <p className="geometry-viewport-operation-source">Drag the purple handle to move the mirror plane.</p>
      <label className="geometry-viewport-operation-checkbox">
        <input type="checkbox" checked={showSource} onChange={event => onShowSource(event.currentTarget.checked)} /> Keep original visible
      </label>
      {error && <div role="alert">{error}</div>}
      <div className="geometry-viewport-operation-actions">
        <StudyAction index={2} action="Apply mirror" go={onApply}/>
        <button type="button" data-primary="true" disabled={!onApply} onClick={onApply}>Apply mirror</button>
      </div>
    </ViewportOperationPanel>
  );
}

export function GeometryViewportSplitPanel({ objects, objectA, objectB, method, plane, offset, previewActive,
  onMirror,limits,volumes, status, error, warnings, onOperand, onMethod, onPlane, onOffset, onCenter, onPreview, onApply, onDetails, onClose }: {
  objects: readonly BooleanOperand[];
  objectA: string | null;
  objectB: string | null;
  method: "plane" | "body";
  plane: ConstructionPlaneAxis;
  offset: number;
  previewActive: boolean;
  limits?:{min:readonly number[];max:readonly number[]}|null;
  onMirror?:(side:"positive"|"negative")=>void;
  volumes?: Readonly<{ positive: number; negative: number }>;
  status: string | null;
  error?: string;
  warnings: readonly string[];
  onOperand: (role: "a" | "b", id: string | null) => void;
  onMethod: (method: "plane" | "body") => void;
  onPlane: (plane: ConstructionPlaneAxis) => void;
  onOffset: (offset: number) => void;
  onCenter?: () => void;
  onPreview: () => void;
  onApply?: () => void;
  onDetails: () => void;
  onClose: () => void;
}) {
  const visible = objects.filter(object => object.visible);
  const [side,choose]=useState<"positive"|"negative">("positive");
  const axis=plane==="yz"?0:plane==="xz"?1:2;
  const cutters = visible.filter(object => object.id !== objectA);
  const hasBody = visible.some(object => object.id === objectA);
  return (
    <ViewportOperationPanel title="Split body" testId="geometry-viewport-split-panel" onClose={onClose}>
      <div className="geometry-viewport-operation-fields">
        <label>Body to split<select aria-label="Body to split" value={hasBody ? objectA ?? "" : ""}
          onChange={event => onOperand("a", event.currentTarget.value || null)}>
          <option value="">Choose a body</option>{operandOptions(visible)}
        </select></label>
        <label>Split with<select aria-label="Split with" value={method} onChange={event => onMethod(event.currentTarget.value as "plane" | "body")}>
          <option value="plane">Construction plane</option><option value="body">Cutter body</option>
        </select></label>
      </div>
      {method === "plane" ? <>
        <ViewportPlaneFields plane={plane} offset={offset} onPlane={onPlane} onOffset={onOffset} />
        {hasBody && <p className="geometry-viewport-operation-source">Drag the purple handle to move the plane.</p>}
        {limits&&<div className="geometry-viewport-operation-actions">{["¼","½","¾"].map((label,i)=><button type="button" key={label} onClick={()=>onOffset(limits.min[axis]+(limits.max[axis]-limits.min[axis])*(i+1)/4)}>{label}</button>)}</div>}
        {volumes && <div className="geometry-viewport-operation-fields" aria-label="Preview volumes">
          <span>Negative<br /><strong data-testid="geometry-split-negative-volume">{volumes.negative.toPrecision(5)}</strong> units³</span>
          <span>Positive<br /><strong data-testid="geometry-split-positive-volume">{volumes.positive.toPrecision(5)}</strong> units³</span>
        </div>}
        {hasBody&&<div className="geometry-viewport-operation-actions"><label>Half to mirror<select value={side} onChange={e=>choose(e.target.value==="negative"?"negative":"positive")}><option value="positive">Positive · blue</option><option value="negative">Negative · teal</option></select></label>
        <StudyAction index={1} action="Split &amp; mirror" go={onMirror?()=>onMirror(side):undefined}/>
        <button type="button" disabled={!onMirror} onClick={()=>onMirror?.(side)}>Split &amp; mirror →</button></div>}
      </> : <label>Cutter<select aria-label="Cutter" value={cutters.some(object => object.id === objectB) ? objectB ?? "" : ""}
        disabled={!cutters.length} onChange={event => onOperand("b", event.currentTarget.value || null)}>
        <option value="">Choose a cutter</option>{operandOptions(cutters)}
      </select></label>}
      {error && <div role="alert">{error}</div>}
      <div role="status">{status ?? (method === "body"
        ? cutters.length ? "Choose an intersecting cutter for a preview." : "Add another visible solid to use as the cutter."
        : !hasBody ? "Choose a visible solid to split." : "")}</div>
      {warnings.length > 0 && <ul>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      <div className="geometry-viewport-operation-actions">
        {method === "plane" && <button type="button" disabled={!onCenter} onClick={onCenter}>Center on body</button>}
        <button type="button" disabled={!hasBody || (method === "body" && !cutters.some(object => object.id === objectB))}
          onClick={onPreview}>{method === "plane" && previewActive ? "Hide preview" : "Preview split"}</button>
        {method === "plane" && <button type="button" data-primary="true" disabled={!onApply} onClick={onApply}>Apply split</button>}
        <button type="button" onClick={onDetails}>Sidebar details</button>
      </div>
    </ViewportOperationPanel>
  );
}

export function GeometryViewportBooleanPanel({ objects, objectA, objectB, operation, solver, status, warnings, busy,
  onOperand, onOperation, onSolver, onPreview, onApply, onDetails, onClose }: {
  objects: readonly BooleanOperand[];
  objectA: string | null;
  objectB: string | null;
  operation: ViewportBooleanOperation;
  solver: ViewportBooleanSolver;
  status: string | null;
  warnings: readonly string[];
  busy: boolean;
  onOperand: (role: "a" | "b", id: string | null) => void;
  onOperation: (operation: ViewportBooleanOperation) => void;
  onSolver: (solver: ViewportBooleanSolver) => void;
  onPreview: () => void;
  onApply: () => void;
  onDetails: () => void;
  onClose: () => void;
}) {
  const visible = objects.filter(object => object.visible);
  const ready = objectA !== objectB && visible.some(object => object.id === objectA) && visible.some(object => object.id === objectB);
  const operandField = (role: "a" | "b", id: string | null, otherId: string | null) => (
    <label>Body {role.toUpperCase()}
      <select value={visible.some(object => object.id === id) ? id ?? "" : ""} disabled={busy}
        onChange={event => onOperand(role, event.currentTarget.value || null)}>
        <option value="">Choose a body</option>
        {operandOptions(visible, otherId)}
      </select>
    </label>
  );
  return (
    <ViewportOperationPanel title="Boolean operation" testId="geometry-viewport-boolean-panel" onClose={onClose}>
      <div className="geometry-viewport-operation-fields">
        <label>Operation<select aria-label="Operation" value={operation} disabled={busy} onChange={event => onOperation(event.currentTarget.value as ViewportBooleanOperation)}>
          <option value="union">Union</option><option value="difference">Difference (A − B)</option>
          <option value="intersection">Intersection</option><option value="imprint">Imprint / intersection curve</option>
        </select></label>
        <label>Solver<select aria-label="Solver" value={solver} disabled={busy} onChange={event => onSolver(event.currentTarget.value as ViewportBooleanSolver)}>
          <option value="auto">Auto</option><option value="fast">Fast</option>
          <option value="robust" disabled={operation === "imprint"}>Robust</option>
        </select></label>
      </div>
      <div className="geometry-viewport-operation-fields">
        {operandField("a", objectA, objectB)}
        {operandField("b", objectB, objectA)}
      </div>
      <div className="geometry-viewport-operation-actions">
        <button type="button" disabled={!ready || busy} onClick={onPreview}>Preview</button>
        <button type="button" data-primary="true" disabled={!ready || busy} onClick={onApply}>{busy ? "Applying…" : "Apply"}</button>
        <button type="button" onClick={onDetails}>Sidebar details</button>
      </div>
      <div role="status">{status ?? (!ready ? "Choose two visible bodies to preview the operation." : "")}</div>
      {warnings.length > 0 && <ul>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
    </ViewportOperationPanel>
  );
}
