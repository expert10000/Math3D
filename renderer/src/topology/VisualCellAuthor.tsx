import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { ScientificSourceGeneration } from "@math3d/core";
import { applyVisualCellEdit, emptyVisualDiagram, inspectVisualAttachment, visualAttachmentPath, visualCellLayout, type CellPoint, type VisualAttachmentGap, type VisualCellEdit } from "./visualCellAuthoring";
import type { CellSelection } from "./editorTools";
import { VisualFaceOccurrences } from "./VisualFaceOccurrences";
import { VisualOneChainTrace } from "./VisualOneChainTrace";
import { VisualAttachmentRepairPanel } from "./VisualAttachmentRepairPanel";
import { attachmentWithVisualRepair, suggestVisualAttachmentRepairs, type VisualAttachmentRepair } from "./visualAttachmentRepairs";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge, QuotientBuildResult } from "./types";

type Props = {
  diagram: FundamentalDiagram;
  sourceKey: string;
  tracePreview: QuotientBuildResult | null;
  traceSource: ScientificSourceGeneration | null;
  canCheckRelativeTrace: boolean;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
  onChange: (diagram: FundamentalDiagram) => void;
  onDelete: (cell: CellSelection) => void;
  onUndo: () => void;
  onRedo: () => void;
  history: { undoCount: number; redoCount: number };
  onAlgebra: () => void;
};
type Mode = "move" | "vertex" | "edge" | "triangle" | "face" | "trace";
const toPixel = (p: CellPoint) => ({ x: 250 + p.x * 155, y: 180 - p.y * 145 });
const emptyAttachment: FundamentalDiagramBoundaryHalfEdge[] = [];
const gapStyles = [
  { kind: "join", color: "#b91c1c", dash: "5 4", radius: 12 },
  { kind: "closure", color: "#a16207", dash: "2 4", radius: 16 },
] as const;

const pointOnCurve = (points: readonly CellPoint[], t: number): CellPoint => {
  let level = points;
  while (level.length > 1) {
    level = level.slice(1).map((end, i) => {
      const start = level[i]!;
      return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
    });
  }
  return level[0]!;
};

const occurrenceLabel = (index: number, token: FundamentalDiagramBoundaryHalfEdge) =>
  `#${index + 1} ${token.edgeId} (${token.direction === 1 ? "forward" : "reverse"})`;

export const VisualCellAuthor = ({
  diagram, sourceKey, tracePreview, traceSource, canCheckRelativeTrace, onInspectCell, onChange, onDelete, onUndo, onRedo, history, onAlgebra,
}: Props) => {
  const [mode, setMode] = useState<Mode>("move");
  const [chosen, setChosen] = useState<string[]>([]);
  const [selected, setSelected] = useState<CellSelection | null>(null);
  const [attachmentDraft, setAttachment] = useState<FundamentalDiagramBoundaryHalfEdge[]>([]);
  const attachmentSource = useRef({ diagram, sourceKey });
  const attachment = attachmentSource.current.diagram === diagram && attachmentSource.current.sourceKey === sourceKey ? attachmentDraft : emptyAttachment;
  const [gapFocus, setGapFocus] = useState<{ gap: VisualAttachmentGap; attachment: FundamentalDiagramBoundaryHalfEdge[] } | null>(null);
  const focusedGap = gapFocus?.attachment === attachment ? gapFocus.gap : null;
  const [previewRepair, setPreviewRepair] = useState<VisualAttachmentRepair | null>(null);
  const canvasId = useId();
  const canvasFocus = useRef<HTMLDivElement>(null);
  const warningButton = useRef<HTMLButtonElement>(null);
  const applyAttachmentButton = useRef<HTMLButtonElement>(null);
  const focusApplyAfterStage = useRef(false);
  const [editedFaceId, setEditedFaceId] = useState<string>();
  const [direction, setDirection] = useState<1 | -1>(1);
  const [faceName, setFaceName] = useState("Face");
  const [coordinates, setCoordinates] = useState({ x: "0", y: "0" });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragPoint, setDragPoint] = useState<{ id: string; point: CellPoint } | null>(null);
  const drag = useRef<{ id: string; original: CellPoint; point: CellPoint } | null>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  const layout = visualCellLayout(diagram);
  useEffect(() => {
    if (focusedGap) canvasFocus.current?.focus();
  }, [gapFocus, focusedGap]);
  const returnToWarning = () => {
    setGapFocus(null);
    setPreviewRepair(null);
    warningButton.current?.focus();
  };
  const replaceAttachment = (next: FundamentalDiagramBoundaryHalfEdge[]) => {
    setAttachment(next);
    setGapFocus(null);
    setPreviewRepair(null);
  };
  useEffect(() => {
    attachmentSource.current = { diagram, sourceKey };
    setChosen([]);
    setAttachment([]);
    setGapFocus(null);
    setPreviewRepair(null);
    setEditedFaceId(undefined);
    setFaceName("Face");
    setSelected(null);
    setError(null);
    drag.current = null;
    setDragPoint(null);
  }, [diagram, sourceKey]);
  const clearPendingCell = () => {
    setChosen([]);
    replaceAttachment([]);
    setEditedFaceId(undefined);
    setDirection(1);
    setFaceName("Face");
    setError(null);
  };
  const fail = (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason));
  const commit = (edit: VisualCellEdit) => {
    try { onChange(applyVisualCellEdit(diagram, edit)); setError(null); setNotice("Source updated in one undoable edit. Its exact preview is being recomputed."); }
    catch (reason) { fail(reason); }
  };
  const pointFor = (id: string) => {
    const v = diagram.vertices.find((entry) => entry.id === id)!;
    return toPixel(layout.project(dragPoint?.id === id ? dragPoint.point : v));
  };
  const sourcePoint = (clientX: number, clientY: number) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    if (!drag.current && (p.x < 14 || p.x > 506 || p.y < 14 || p.y > 346)) return null;
    return layout.unproject({ x: (Math.max(14, Math.min(506, p.x)) - 250) / 155, y: (180 - Math.max(14, Math.min(346, p.y))) / 145 });
  };
  const selectVertex = (id: string) => {
    setError(null);
    if (mode === "edge") {
      if (!chosen.length) setChosen([id]); else commit({ kind: "edge", from: chosen[0]!, to: id });
    } else if (mode === "triangle") {
      if (chosen.includes(id)) { setError("Choose three distinct source vertices."); return; }
      const next = [...chosen, id];
      if (next.length === 3) commit({ kind: "triangle", vertices: next }); else setChosen(next);
    } else {
      setSelected({ dimension: 0, id }); const point = diagram.vertices.find((v) => v.id === id)!;
      setCoordinates({ x: String(point.x), y: String(point.y) });
    }
  };
  const selectEdge = (id: string) => {
    if (mode !== "face" && mode !== "trace") { setSelected({ dimension: 1, id }); return; }
    try {
      const next = [...attachment, { edgeId: id, direction }];
      if (mode === "trace") {
        const limit = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences;
        if (next.length > limit) throw new RangeError(`Trace at most ${limit} edge occurrences.`);
      } else if (editedFaceId === undefined || next.length > TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences) {
        visualAttachmentPath(diagram, next);
      }
      replaceAttachment(next);
      setError(null);
    }
    catch (reason) { fail(reason); }
  };
  const finishDrag = () => {
    const value = drag.current; drag.current = null; setDragPoint(null);
    if (value && Math.hypot(value.point.x - value.original.x, value.point.y - value.original.y) > 1e-8) commit({ kind: "move", vertexId: value.id, point: value.point });
  };
  const keyActivate = (event: KeyboardEvent, action: () => void) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); action(); } };
  const validation = useMemo(() => {
    if (mode !== "face") return { path: null, error: null };
    try { return { path: inspectVisualAttachment(diagram, attachment), error: null }; }
    catch (reason) { return { path: null, error: reason instanceof Error ? reason.message : String(reason) }; }
  }, [diagram, attachment, mode]);
  const { path } = validation;
  const repairs = useMemo(() => focusedGap ? suggestVisualAttachmentRepairs(diagram, attachment, focusedGap, editedFaceId) : [],
    [diagram, attachment, focusedGap, editedFaceId]);
  const repairPreview = useMemo(() => {
    if (!previewRepair || !repairs.includes(previewRepair)) return null;
    const proposed = attachmentWithVisualRepair(attachment, previewRepair);
    return inspectVisualAttachment(diagram, proposed).closed ? { repair: previewRepair, attachment: proposed } : null;
  }, [diagram, attachment, repairs, previewRepair]);
  const gaps = repairPreview ? [] : focusedGap ? [focusedGap] : path?.gaps ?? [];
  const focusedOccurrences = mode === "trace" && attachment.length
    ? [{ index: attachment.length - 1, token: attachment[attachment.length - 1]! }]
    : repairPreview ? [{ index: repairPreview.repair.index, token: repairPreview.repair }] :
    focusedGap ? [...new Set([focusedGap.after, focusedGap.before])].map((index) => ({
    index,
    token: attachment[index]!,
  })) : [];
  useEffect(() => {
    if (!path?.closed || !focusApplyAfterStage.current) return;
    focusApplyAfterStage.current = false;
    applyAttachmentButton.current?.focus();
  }, [path]);
  const markedOccurrences = new Set(path?.invalidOccurrences);
  for (const gap of path?.gaps ?? []) {
    markedOccurrences.add(gap.after);
    markedOccurrences.add(gap.before);
  }
  const selectedFace = selected?.dimension === 2 ? diagram.faces.find((face) => face.id === selected.id) : undefined;
  const editSelectedFace = () => {
    if (!selectedFace) return;
    clearPendingCell();
    setMode("face");
    setEditedFaceId(selectedFace.id);
    setFaceName(selectedFace.name ?? selectedFace.id);
    replaceAttachment(selectedFace.boundary.map((token) => ({ ...token })));
    setNotice(null);
  };
  return <div data-testid="topology-visual-author" style={{ display: "grid", gap: 8, fontSize: 13 }}>
    <h2 style={{ margin: 0 }}>Visual cell authoring</h2>
    <div>Place source vertices, draw directed edges (including loops), and attach 2-cells. Positions are schematic; existing identifications still apply.</div>
    <div role="toolbar" aria-label="Visual cell tools" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {([["move", "Select / move"], ["vertex", "Place vertex"], ["edge", "Draw edge"], ["triangle", "Triangular face"], ["face", "Attach CW face"], ["trace", "Trace 1-chain"]] as const).map(([id, label]) =>
        <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); clearPendingCell(); }}>{label}</button>)}
      <button type="button" disabled={!history.undoCount} onClick={onUndo}>Undo cell edit</button>
      <button type="button" disabled={!history.redoCount} onClick={onRedo}>Redo cell edit</button>
      <button type="button" onClick={onAlgebra}>Analyze authored cells</button>
    </div>
    <div data-testid="topology-visual-counts">Source cells: {diagram.vertices.length} vertices · {diagram.edges.length} edges · {diagram.faces.length} faces.</div>
    <div role="status" data-testid="topology-visual-instruction">{mode === "vertex" ? "Click inside the canvas to place a vertex, or enter coordinates below." : mode === "edge" ? "Choose a start and end vertex. Choosing the same vertex twice creates a loop." : mode === "triangle" ? "Choose three vertices in orientation order. Missing boundary edges are created automatically." : mode === "face" ? "Choose source edges in walk order, using Forward or Reverse for each occurrence; then finish the closed attachment." : mode === "trace" ? "Select signed source edges to check their sum in the quotient. A trace can close after identification." : "Select a cell, or drag a vertex. Dragging commits once when released."} {chosen.length ? `Chosen: ${chosen.join(" → ")}` : ""}</div>
    {mode !== "trace" && (chosen.length > 0 || attachment.length > 0 || editedFaceId !== undefined) && <button type="button" onClick={() => {
      if (editedFaceId !== undefined) setMode("move");
      clearPendingCell();
    }}>{editedFaceId === undefined ? "Cancel pending cell" : "Cancel face edit"}</button>}
    {mode === "trace" && <VisualOneChainTrace key={sourceKey} diagram={diagram} preview={tracePreview}
      source={traceSource} canCheckRelative={canCheckRelativeTrace}
      trace={attachment} direction={direction} onDirection={setDirection} onChange={(next) => {
        replaceAttachment(next);
        setError(null);
      }} onInspectCell={onInspectCell} />}
    {mode === "face" && <div style={{ display: "grid", gap: 6 }}>
      <label>Next edge direction <select aria-label="Next edge direction" value={direction} onChange={(e) => setDirection(Number(e.target.value) as 1 | -1)}><option value={1}>Forward (source arrow)</option><option value={-1}>Reverse</option></select></label>
      {editedFaceId !== undefined && <strong>Editing face {editedFaceId}</strong>}
      <label>Face name <input value={faceName} maxLength={100} onChange={(e) => setFaceName(e.target.value)} /></label>
      <div data-testid="topology-visual-attachment" style={{ overflowWrap: "anywhere" }}>
        Attachment: {attachment.length ? attachment.map((token, index) => <span key={index}>
          {index > 0 && " "}
          <span data-attachment-gap={markedOccurrences.has(index) ? "true" : undefined}
            style={markedOccurrences.has(index) ? { color: "#991b1b", background: "#fef2f2", fontWeight: 700, textDecoration: "underline" } : undefined}>
            {token.edgeId}{token.direction === -1 ? "^-1" : ""}
          </span>
        </span>) : "(empty)"} · {path?.closed ? `${path.start} → ${path.end} · closed` : validation.error ?? (attachment.length ? "not closed" : "choose the first edge")}
      </div>
      <div aria-live="polite">
        {!!(path?.gaps.length || path?.invalidOccurrences.length) && <ul data-testid="topology-visual-attachment-gaps" style={{ margin: 0, paddingInlineStart: 24, maxHeight: 140, overflowY: "auto" }}>
          {path.invalidOccurrences.map((index) => <li key={`invalid-${index}`}>Occurrence {index + 1} needs an existing edge with direction +1 or −1.</li>)}
          {path.gaps.map((gap) => {
            const { kind, after, before, endVertex, startVertex } = gap;
            return <li key={`${kind}-${after}`}>
              <button type="button" aria-pressed={focusedGap === gap} aria-controls={canvasId}
                style={{ textAlign: "left", color: kind === "join" ? "#991b1b" : "#854d0e" }}
                onClick={(event) => {
                  warningButton.current = event.currentTarget;
                  setPreviewRepair(null);
                  setGapFocus({ gap, attachment });
                }}>
                <strong>{kind === "join" ? "Broken join" : "Closing gap"} {after + 1} → {before + 1}</strong>{" · "}
                ends at {endVertex}, starts at {startVertex}.
              </button>
            </li>;
          })}
        </ul>}
      </div>
      <VisualFaceOccurrences key={editedFaceId ?? "new-face"} attachment={attachment} markedOccurrences={markedOccurrences} onChange={(next) => {
        replaceAttachment(next);
        setError(null);
      }} />
      <button type="button" ref={applyAttachmentButton} disabled={!path?.closed} onClick={() => commit({ kind: "face", attachment, name: faceName, faceId: editedFaceId })}>
        {editedFaceId === undefined ? "Finish CW face" : "Apply face changes"}
      </button>
    </div>}
    {(mode === "vertex" || mode === "move" && selected?.dimension === 0) && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <label>X <input aria-label="Cell vertex X" type="number" step="0.1" value={coordinates.x} onChange={(e) => setCoordinates((p) => ({ ...p, x: e.target.value }))} style={{ width: 90 }} /></label>
      <label>Y <input aria-label="Cell vertex Y" type="number" step="0.1" value={coordinates.y} onChange={(e) => setCoordinates((p) => ({ ...p, y: e.target.value }))} style={{ width: 90 }} /></label>
      <button type="button" onClick={() => { if (!coordinates.x.trim() || !coordinates.y.trim()) { setError("Enter both coordinates."); return; } const point = { x: Number(coordinates.x), y: Number(coordinates.y) }; commit(mode === "vertex" ? { kind: "vertex", point } : { kind: "move", vertexId: selected!.id, point }); }}>{mode === "vertex" ? "Add vertex at coordinates" : "Move selected vertex"}</button>
    </div>}
    {error && <div role="alert" data-testid="topology-visual-error" style={{ color: "#b91c1c" }}>{error} The source was not changed.</div>}
    <div id={canvasId} ref={canvasFocus} tabIndex={-1} role="group" aria-label="Source cell canvas"
      aria-describedby={focusedGap ? `${canvasId}-description` : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && focusedGap) {
          event.preventDefault();
          event.stopPropagation();
          returnToWarning();
        }
      }}>
    {focusedGap && <p id={`${canvasId}-description`} data-testid="topology-visual-focused-gap">
      <strong>{focusedGap.kind === "join" ? "Broken join" : "Closing gap"} {focusedGap.after + 1} → {focusedGap.before + 1}</strong>{" · "}
      {occurrenceLabel(focusedGap.after, attachment[focusedGap.after]!)} ends at {focusedGap.endVertex}.{" "}
      {occurrenceLabel(focusedGap.before, attachment[focusedGap.before]!)} starts at {focusedGap.startVertex}.{" "}
      <button type="button" onClick={returnToWarning}>Return to warning</button>
    </p>}
    {focusedGap && <VisualAttachmentRepairPanel key={`${focusedGap.kind}-${focusedGap.after}`} repairs={repairs}
      preview={repairPreview} onPreview={setPreviewRepair} onStage={() => {
        if (!repairPreview) return;
        focusApplyAfterStage.current = true;
        replaceAttachment(repairPreview.attachment);
      }} />}
    <svg ref={svg} data-testid="topology-visual-canvas" aria-label="Visual source cell canvas" viewBox="0 0 520 360" style={{ width: "100%", maxHeight: 450, border: "1px solid #cbd5e1", background: "#fff" }}
      onClick={(event) => { if (mode === "vertex") { const point = sourcePoint(event.clientX, event.clientY); if (point) commit({ kind: "vertex", point }); } }}
      onPointerMove={(event) => { if (!drag.current) return; const point = sourcePoint(event.clientX, event.clientY); if (point) { drag.current.point = point; setDragPoint({ id: drag.current.id, point }); } }}
      onPointerUp={finishDrag} onPointerCancel={() => { drag.current = null; setDragPoint(null); }}>
      <defs><marker id="visualCellArrow" markerWidth={7} markerHeight={7} refX={8} refY={3.5} orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#334155" /></marker></defs>
      <rect x={14} y={14} width={492} height={332} rx={8} fill="#f8fbff" stroke="#e2e8f0" />
      {diagram.faces.map((face) => {
        const starts = face.boundary.map((token) => { const edge = diagram.edges.find((e) => e.id === token.edgeId); return edge ? token.direction === 1 ? edge.from : edge.to : null; });
        if (starts.some((id) => !id || !diagram.vertices.some((v) => v.id === id)) || new Set(starts).size < 3) return null;
        return <polygon key={face.id} points={starts.map((id) => { const p = pointFor(id!); return `${p.x},${p.y}`; }).join(" ")} fill={selected?.dimension === 2 && selected.id === face.id ? "#99f6e4" : "#dbeafe"} fillOpacity={0.55} stroke="#94a3b8" style={{ pointerEvents: mode === "move" ? "auto" : "none" }} onClick={(e) => { e.stopPropagation(); setSelected({ dimension: 2, id: face.id }); }} />;
      })}
      {diagram.edges.map((edge) => {
        if (!diagram.vertices.some((v) => v.id === edge.from) || !diagram.vertices.some((v) => v.id === edge.to)) return null;
        const a = pointFor(edge.from), b = pointFor(edge.to);
        const peers = diagram.edges.filter((e) => e.from === edge.from && e.to === edge.to || e.from === edge.to && e.to === edge.from), rank = peers.findIndex((e) => e.id === edge.id);
        const loop = edge.from === edge.to, radius = Math.min(85, 32 + rank * 13);
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1, offset = Math.max(-85, Math.min(85, (rank - (peers.length - 1) / 2) * 28));
        const canonicalDirection = edge.from < edge.to ? 1 : -1;
        const c = { x: (a.x + b.x) / 2 - (b.y - a.y) / length * offset * canonicalDirection, y: (a.y + b.y) / 2 + (b.x - a.x) / length * offset * canonicalDirection };
        const curve = loop ? [
          { x: a.x - 6, y: a.y - 5 },
          { x: a.x - radius * 2, y: a.y - radius * 2 },
          { x: a.x + radius * 2, y: a.y - radius * 2 },
          { x: a.x + 6, y: a.y - 5 },
        ] : [a, c, b];
        const [origin, ...controls] = curve;
        const d = `M${origin!.x},${origin!.y} ${loop ? "C" : "Q"}${controls.map(({ x, y }) => `${x},${y}`).join(" ")}`;
        const mid = loop ? { x: a.x, y: a.y - radius * 1.5 } : { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 };
        const focusOnEdge = focusedOccurrences.filter(({ token }) => token.edgeId === edge.id);
        const active = selected?.dimension === 1 && selected.id === edge.id || attachment.some((token) => token.edgeId === edge.id);
        return <g key={edge.id} role="button" tabIndex={0} aria-label={`Edge ${edge.id}: ${edge.from} to ${edge.to}`} data-testid={`topology-visual-edge-${edge.id}`} onClick={(e) => { e.stopPropagation(); selectEdge(edge.id); }} onKeyDown={(e) => keyActivate(e, () => selectEdge(edge.id))} style={{ cursor: "pointer" }}>
          <title>{edge.id}: {edge.from} → {edge.to}</title><path d={d} fill="none" stroke="transparent" strokeWidth={16} /><path d={d} fill="none" stroke={focusOnEdge.length ? "#1d4ed8" : active ? "#0f766e" : "#334155"} strokeWidth={focusOnEdge.length ? 4 : active ? 3 : 1.7} markerEnd="url(#visualCellArrow)" style={{ pointerEvents: "none" }} />
          <text x={mid.x} y={mid.y - 5} textAnchor="middle" fontSize={10}>{edge.id}</text>
          {focusOnEdge.map(({ index, token }, i) => {
            const t = focusOnEdge.length === 1 ? 0.5 : (i + 1) / 3;
            const start = pointOnCurve(curve, t - 0.02 * token.direction);
            const end = pointOnCurve(curve, t + 0.02 * token.direction);
            const point = pointOnCurve(curve, t);
            const angle = Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI;
            return <g key={index} aria-hidden="true" pointerEvents="none" data-testid="topology-visual-focused-occurrence"
              data-occurrence={index + 1} data-direction={token.direction} transform={`translate(${point.x},${point.y})`}>
              <path d="M-10,0 H10 M4,-5 L10,0 L4,5" fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${angle})`} />
              <path d="M-10,0 H10 M4,-5 L10,0 L4,5" fill="none" stroke="#1d4ed8" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${angle})`} />
              <text x={0} y={i === 0 ? -12 : 20} textAnchor="middle" fontSize={12} fontWeight={700} fill="#1e3a8a" stroke="#fff" strokeWidth={3} paintOrder="stroke">
                #{index + 1}{token.direction === -1 ? " −" : " +"}
              </text>
            </g>;
          })}
        </g>;
      })}
      {diagram.vertices.map((v) => { const p = pointFor(v.id), active = selected?.dimension === 0 && selected.id === v.id || chosen.includes(v.id); return <g key={v.id} role="button" tabIndex={0} aria-label={`Vertex ${v.id}`} data-testid={`topology-visual-vertex-${v.id}`} onKeyDown={(e) => keyActivate(e, () => selectVertex(v.id))}
        onClick={(e) => { e.stopPropagation(); selectVertex(v.id); }} onPointerDown={(event) => { if (mode !== "move") return; event.stopPropagation(); selectVertex(v.id); svg.current?.setPointerCapture(event.pointerId); drag.current = { id: v.id, original: { x: v.x, y: v.y }, point: { x: v.x, y: v.y } }; }} style={{ cursor: mode === "move" ? "grab" : "pointer" }}>
        <circle cx={p.x} cy={p.y} r={8} fill={active ? "#0f766e" : "#fff"} stroke="#0f172a" strokeWidth={2} /><text x={p.x + 12} y={p.y + 4} fontSize={11}>{v.id}</text>
      </g>; })}
      {mode === "face" && gapStyles.map(({ kind, color, dash, radius }) => {
        const segments = new Set<string>();
        const endpoints = new Set<string>();
        const vertexIds = new Set(diagram.vertices.map((vertex) => vertex.id));
        for (const gap of gaps) {
          if (gap.kind !== kind || !vertexIds.has(gap.endVertex) || !vertexIds.has(gap.startVertex)) continue;
          const end = pointFor(gap.endVertex);
          const start = pointFor(gap.startVertex);
          segments.add(`M${end.x},${end.y} L${start.x},${start.y}`);
          endpoints.add(gap.endVertex);
          endpoints.add(gap.startVertex);
        }
        if (!segments.size) return null;
        return <g key={kind} aria-hidden="true" pointerEvents="none" data-testid={`topology-visual-gap-${kind}`}>
          <path d={[...segments].join(" ")} fill="none" stroke={color} strokeWidth={2} strokeDasharray={dash} />
          {[...endpoints].map((id) => {
            const point = pointFor(id);
            return <circle key={id} cx={point.x} cy={point.y} r={radius} fill="none" stroke={color} strokeWidth={2} />;
          })}
        </g>;
      })}
    </svg>
    </div>
    <div>Arrows give the positive source-edge direction. Triangle order and CW occurrence signs determine attachments; this picture is not an embedding certificate.</div>
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <button type="button" onClick={() => commit({ kind: "fit" })}>Fit source layout</button>
      <button type="button" disabled={!selectedFace || editedFaceId !== undefined} onClick={editSelectedFace}>Edit selected face</button>
      <button type="button" disabled={!selected || editedFaceId !== undefined} onClick={() => selected && onDelete(selected)}>Delete selected cell</button>
      <button type="button" onClick={() => { onChange(emptyVisualDiagram()); setNotice("Started an empty complex. Undo restores the previous source."); }}>Start empty complex</button>
    </div>
    <div>Selected: {selected ? `${selected.dimension}-cell ${selected.id}` : "none"}.</div>
    {diagram.faces.length > 0 && <div role="group" aria-label="Source faces" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{diagram.faces.map((face) => <button key={face.id} type="button" onClick={() => setSelected({ dimension: 2, id: face.id })}>Select face {face.id}</button>)}</div>}
    {layout.fitted && <div>Legacy coordinates are fitted for this view. Fit source layout stores normalized positions as one undoable layout edit.</div>}
    {notice && <div role="status">{notice}</div>}
    <div>Limits remain 256 cells per dimension and 4096 attachment occurrences. Undo/redo, replay, and diagram saves include these edits.</div>
  </div>;
};
