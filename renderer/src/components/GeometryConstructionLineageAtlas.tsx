import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  GEOMETRY_ATLAS_LANES, geometryAtlasNeighborhood,
  type GeometryAtlasModel, type GeometryAtlasNode,
} from "../geometry/constructionLineageAtlas";
import "./geometryConstructionLineageAtlas.css";

type Props = {
  model: GeometryAtlasModel;
  selectedId: string | null;
  compact: boolean;
  height: number;
  onHeightChange: (height: number) => void;
  onSelect: (node: GeometryAtlasNode) => void;
  onOpen: (node: GeometryAtlasNode) => void;
  onFrame: () => void;
  onRegenerate: (node: GeometryAtlasNode) => void;
  onClose: () => void;
};

const laneLabels: Record<GeometryAtlasNode["lane"], string> = {
  source: "Sources", operation: "Operations", derived: "Derived geometry",
  analysis: "Analyses", mesh: "Mesh handoffs",
};
const laneGlyphs: Record<GeometryAtlasNode["lane"], string> = {
  source: "◈", operation: "◇", derived: "◫", analysis: "∑", mesh: "▦",
};

export const GeometryConstructionLineageAtlas: React.FC<Props> = ({
  model, selectedId, compact, height, onHeightChange, onSelect, onOpen, onFrame, onRegenerate, onClose,
}) => {
  const [query, setQuery] = useState("");
  const [depth, setDepth] = useState(2);
  const [limit, setLimit] = useState(60);
  const [view, setView] = useState<"map" | "list">("map");
  const [showHistory, setShowHistory] = useState(false);
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());
  const mapScrollRef = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => geometryAtlasNeighborhood(model, selectedId, depth, limit, query),
    [model, selectedId, depth, limit, query]);
  const lanes = useMemo(() => GEOMETRY_ATLAS_LANES.map((lane) => ({
    lane, nodes: visible.nodes.filter((node) => node.lane === lane),
  })), [visible.nodes]);
  const positions = useMemo(() => {
    const result = new Map<string, { x: number; y: number }>();
    for (let column = 0; column < lanes.length; column += 1) {
      lanes[column].nodes.forEach((node, row) => result.set(node.id, { x: 16 + column * 224, y: 58 + row * 104 }));
    }
    return result;
  }, [lanes]);
  const mapHeight = Math.max(220, ...lanes.map((lane) => 70 + lane.nodes.length * 104));
  const selected = selectedId ? model.byId.get(selectedId) ?? null : null;
  useLayoutEffect(() => {
    if (view !== "map" || !selectedId) return;
    const scroll = mapScrollRef.current;
    const card = cardRefs.current.get(selectedId);
    if (!scroll || !card) return;
    const margin = 12;
    const outsideHorizontally = card.offsetLeft < scroll.scrollLeft + margin
      || card.offsetLeft + card.offsetWidth > scroll.scrollLeft + scroll.clientWidth - margin;
    const outsideVertically = card.offsetTop < scroll.scrollTop + margin
      || card.offsetTop + card.offsetHeight > scroll.scrollTop + scroll.clientHeight - margin;
    if (outsideHorizontally) scroll.scrollLeft = card.offsetLeft + card.offsetWidth / 2 - scroll.clientWidth / 2;
    if (outsideVertically) scroll.scrollTop = card.offsetTop + card.offsetHeight / 2 - scroll.clientHeight / 2;
  }, [selectedId, view, visible.nodes]);
  const selectedLinks = selected ? model.edges.filter((edge) => edge.sourceId === selected.id || edge.targetId === selected.id).slice(0, 8) : [];
  const select = (node: GeometryAtlasNode) => { setShowHistory(false); onSelect(node); };
  const moveFocus = (node: GeometryAtlasNode, key: string) => {
    const currentLane = GEOMETRY_ATLAS_LANES.indexOf(node.lane);
    const neighbors = visible.edges
      .filter((edge) => edge.sourceId === node.id || edge.targetId === node.id)
      .map((edge) => model.byId.get(edge.sourceId === node.id ? edge.targetId : edge.sourceId))
      .filter((entry): entry is GeometryAtlasNode => !!entry);
    const laneNodes = lanes[currentLane].nodes;
    const row = laneNodes.findIndex((entry) => entry.id === node.id);
    const next = key === "ArrowDown" ? laneNodes[row + 1]
      : key === "ArrowUp" ? laneNodes[row - 1]
      : key === "ArrowRight" ? neighbors.find((entry) => GEOMETRY_ATLAS_LANES.indexOf(entry.lane) > currentLane)
      : neighbors.find((entry) => GEOMETRY_ATLAS_LANES.indexOf(entry.lane) < currentLane);
    if (next) { cardRefs.current.get(next.id)?.focus(); select(next); }
  };
  const card = (node: GeometryAtlasNode, map: boolean) => (
    <button
      key={node.id}
      ref={map ? (element) => { if (element) cardRefs.current.set(node.id, element); else cardRefs.current.delete(node.id); } : undefined}
      type="button"
      className="geometry-atlas-card"
      data-testid={`geometry-atlas-node-${node.id}`}
      data-status={node.status}
      aria-pressed={selectedId === node.id}
      aria-label={`${node.label}, ${node.lane}, ${node.status}`}
      onClick={() => select(node)}
      onDoubleClick={() => onOpen(node)}
      onKeyDown={(event) => {
        if (event.key.startsWith("Arrow")) { event.preventDefault(); moveFocus(node, event.key); }
        if (event.key.toLowerCase() === "f" && selectedId === node.id) { event.preventDefault(); onFrame(); }
      }}
      style={map ? { left: positions.get(node.id)?.x, top: positions.get(node.id)?.y } : undefined}
    >
      <span className="geometry-atlas-card-top"><span aria-hidden="true">{laneGlyphs[node.lane]}</span><strong>{node.label}</strong></span>
      <span className="geometry-atlas-card-bottom"><span>{node.kind.replaceAll("-", " ")}</span><b>{node.status}</b></span>
      {(node.sourceRevision != null || node.currentRevision != null) && (
        <span className="geometry-atlas-revisions">
          {node.sourceRevision != null ? `from r${node.sourceRevision}` : ""}
          {node.currentRevision != null ? ` · now r${node.currentRevision}` : ""}
        </span>
      )}
    </button>
  );
  const maxHeight = typeof window === "undefined" ? 800 : Math.round(window.innerHeight * 0.68);
  const clampHeight = (value: number) => Math.round(Math.max(260, Math.min(maxHeight, value)));
  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const startY = event.clientY;
    const startHeight = height;
    const move = (pointer: PointerEvent) => onHeightChange(clampHeight(startHeight + startY - pointer.clientY));
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
    event.preventDefault();
  };
  return (
    <section className={`geometry-atlas ${compact ? "geometry-atlas-compact" : ""}`} data-testid="geometry-construction-lineage-atlas"
      aria-label="Construction and Lineage Atlas" style={compact ? undefined : { height }}>
      {!compact && <div className="geometry-atlas-resize-handle" role="separator" aria-label="Resize Atlas"
        aria-orientation="horizontal" aria-valuenow={height} aria-valuemin={260}
        aria-valuemax={maxHeight} tabIndex={0}
        onPointerDown={startResize}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault(); onHeightChange(clampHeight(height + (event.key === "ArrowUp" ? 24 : -24)));
          }
        }} />}
      <header className="geometry-atlas-header">
        <div className="geometry-atlas-heading"><span className="geometry-atlas-mark" aria-hidden="true">⌁</span>
          <div><strong>Construction &amp; Lineage Atlas</strong><small>Trace how this scene was made</small></div></div>
        <div className="geometry-atlas-header-actions">
          <span className="geometry-atlas-count">{model.nodes.length} nodes · {model.edges.length} links</span>
          <button type="button" onClick={onClose} aria-label="Close Atlas">Close</button>
        </div>
      </header>
      <div className="geometry-atlas-toolbar">
        <label className="geometry-atlas-search">Search scene
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Object, operation, status…" aria-label="Search Atlas nodes" />
        </label>
        <div className="geometry-atlas-segment" aria-label="Atlas view">
          {(["map", "list"] as const).map((option) => (
            <button type="button" key={option} aria-pressed={view === option} onClick={() => setView(option)}>
              {option === "map" ? "Map" : "List"}
            </button>
          ))}
          {compact && <button type="button" onClick={onClose}>Viewer</button>}
        </div>
        <button type="button" onClick={() => setDepth((value) => value === 2 ? 4 : 2)}
          aria-pressed={depth === 4}>{depth === 2 ? "Expand chain" : "Two hops"}</button>
        <span className="geometry-atlas-visible-count">{visible.nodes.length} shown
          {visible.hiddenCount > 0 ? ` · ${visible.hiddenCount} more` : ""}</span>
        {visible.hiddenCount > 0 && limit < 180 && <button type="button" onClick={() => setLimit((value) => Math.min(180, value + 60))}>Show more</button>}
      </div>
      {view === "map" ? (
        <div className="geometry-atlas-map-scroll" data-testid="geometry-atlas-map" ref={mapScrollRef} tabIndex={0} aria-label="Scrollable lineage map">
          <div className="geometry-atlas-map" style={{ height: mapHeight }}>
            {lanes.map(({ lane }, index) => <div key={lane} className="geometry-atlas-lane-heading" style={{ left: 16 + index * 224 }}>
              <span aria-hidden="true">{laneGlyphs[lane]}</span> {laneLabels[lane]}
            </div>)}
            <svg className="geometry-atlas-links" aria-hidden="true" width="1120" height={mapHeight}>
              <defs><marker id="geometry-atlas-arrow" viewBox="0 0 8 8" refX="7" refY="4"
                markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 8 4 L 0 8 z" fill="#6ba6b7" /></marker></defs>
              {visible.edges.map((edge) => {
                const from = positions.get(edge.sourceId); const to = positions.get(edge.targetId);
                if (!from || !to) return null;
                const x1 = from.x + 192; const y1 = from.y + 39; const x2 = to.x; const y2 = to.y + 39;
                const bend = Math.max(32, Math.abs(x2 - x1) / 2);
                return <path key={`${edge.sourceId}|${edge.targetId}|${edge.relation}`}
                  d={`M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`}
                  className={selectedId === edge.sourceId || selectedId === edge.targetId ? "geometry-atlas-link-active" : ""}
                  markerEnd="url(#geometry-atlas-arrow)"
                  strokeDasharray={model.byId.get(edge.targetId)?.status === "stale" ? "5 4" : undefined}><title>{edge.relation}</title></path>;
              })}
            </svg>
            {visible.nodes.map((node) => card(node, true))}
          </div>
        </div>
      ) : (
        <div className="geometry-atlas-list" data-testid="geometry-atlas-list">
          {lanes.map(({ lane, nodes }) => <div key={lane}><h3>{laneLabels[lane]} <span>{nodes.length}</span></h3>
            <div className="geometry-atlas-list-cards">{nodes.map((node) => card(node, false))}</div></div>)}
        </div>
      )}
      <footer className="geometry-atlas-detail" data-testid="geometry-atlas-detail">
        {selected ? <><div className="geometry-atlas-detail-copy">
          <strong>{selected.label}</strong><span>{selected.lane} · {selected.status}
            {selected.sourceRevision != null ? ` · source r${selected.sourceRevision} → r${selected.currentRevision}` : ""}
          </span>{selected.reason && <em>{selected.reason}</em>}
          {!!selectedLinks.length && <div className="geometry-atlas-related" aria-label="Connected lineage">
            {selectedLinks.map((edge) => {
              const incoming = edge.targetId === selected.id;
              const other = model.byId.get(incoming ? edge.sourceId : edge.targetId);
              return other ? <button type="button" key={edge.sourceId + edge.targetId + edge.relation}
                onClick={() => select(other)} title={edge.relation}>
                {incoming ? "←" : "→"} {edge.relation}: {other.label}
              </button> : null;
            })}
          </div>}
          {showHistory && !!selected.history?.length && <ul>{selected.history.map((step, index) =>
            <li key={index}><b>{step.cause}</b> · {step.label} — {step.detail}</li>)}</ul>}
        </div><div className="geometry-atlas-detail-actions">
          <button type="button" onClick={() => onOpen(selected)}>{selected.relationId ? "Open linked Mesh" : selected.resultId ? "Inspect result" : "Open in viewer"}</button>
          {selected.objectId && <button type="button" onClick={onFrame}>Frame selection</button>}
          {(selected.status === "stale" && (selected.relationId || selected.productId)) &&
            <button type="button" onClick={() => onRegenerate(selected)}>Regenerate</button>}
          {!!selected.history?.length && <button type="button" aria-expanded={showHistory}
            onClick={() => setShowHistory((value) => !value)}>History</button>}
        </div></> : <span>Select a node to inspect its provenance and available actions.</span>}
      </footer>
    </section>
  );
};
