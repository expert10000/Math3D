import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { CameraSyncState } from "./SurfaceViewer";
import type { Point3 } from "../geometry/types";
import { diagramDragCamera, diagramPixelOnPlane, diagramPointPixel, type DiagramDetailInteraction } from "../geometry/diagramVertexDrag";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";

export function DiagramVertexHandles({ interaction, view, onActiveChange }: {
  interaction: DiagramDetailInteraction; view: CameraSyncState; onActiveChange: (id: string | null) => void;
}) {
  const workspaceLink = useGeometryWorkspaceLink();
  const layer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [active, setActive] = useState<string | null>(null);
  const notify = useRef(onActiveChange); notify.current = onActiveChange;
  const drag = useRef<{
    id: string; pointer: number; initial: Point3; last: Point3; offset: Point3;
    camera: ReturnType<typeof diagramDragCamera>; width: number; height: number;
    sessionId: string; emit: DiagramDetailInteraction["onMove"];
  } | null>(null);
  const pendingFrame = useRef<number | null>(null);
  useEffect(() => {
    const node = layer.current; if (!node) return;
    const update = () => {
      const current = drag.current;
      if (current && (current.width !== node.clientWidth || current.height !== node.clientHeight)) finish(true);
      setSize({ width: node.clientWidth, height: node.clientHeight });
    };
    update(); const observer = new ResizeObserver(update); observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const camera = useMemo(() => diagramDragCamera(view, size.width, size.height), [view, size]);
  const vertices = interaction.vertices.map(vertex => ({ ...vertex, pixel: diagramPointPixel(vertex.point, camera, size.width, size.height) }));

  const finish = (cancel: boolean) => {
    const current = drag.current; if (!current) return;
    drag.current = null;
    if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
    pendingFrame.current = null;
    current.emit({ id: current.id, point: cancel ? current.initial : current.last, phase: cancel ? "cancel" : "end", sessionId: current.sessionId });
    setActive(null); notify.current(null);
    if (layer.current?.hasPointerCapture(current.pointer)) layer.current.releasePointerCapture(current.pointer);
  };
  useEffect(() => {
    const blur = () => finish(true);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("blur", blur); finish(true); };
  }, []);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current, rect = layer.current?.getBoundingClientRect();
    if (!current || current.pointer !== event.pointerId || !rect) return;
    event.preventDefault(); event.stopPropagation();
    const hit = diagramPixelOnPlane(event.clientX - rect.left, event.clientY - rect.top, current.camera, current.width, current.height, current.initial.z);
    if (!hit) return;
    current.last = { x: hit.x + current.offset.x, y: hit.y + current.offset.y, z: current.initial.z };
    if (pendingFrame.current !== null) return;
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = null;
      const current = drag.current;
      if (current) current.emit({ id: current.id, point: current.last, phase: "move", sessionId: current.sessionId });
    });
  };
  return <div ref={layer} className="geometry-diagram-vertex-layer" data-dragging={active ?? undefined}
    onPointerMoveCapture={move}
    onPointerUpCapture={event => { if (drag.current?.pointer === event.pointerId) { move(event); finish(false); } }}
    onPointerCancelCapture={() => finish(true)} onLostPointerCapture={() => finish(true)}
    onKeyDownCapture={event => { if (drag.current && (event.key === "Escape" || (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z")) { event.preventDefault(); event.stopPropagation(); finish(true); } }}>
    {vertices.filter(vertex => vertex.pixel.visible).map(vertex => <button key={vertex.id} type="button"
      className="geometry-diagram-vertex-handle" data-testid={`geometry-detail-vertex-${vertex.id}`}
      aria-label={`Drag vertex ${vertex.id} in detail`} aria-pressed={active === vertex.id}
      data-linked-selected={workspaceLink.selection.ids.includes(vertex.id)}
      title={`Drag ${vertex.id} · arrow keys move · Escape cancels`}
      style={{ left: vertex.pixel.x, top: vertex.pixel.y }}
      onPointerDownCapture={event => {
        if (event.button !== 0 || drag.current || !layer.current) return;
        workspaceLink.select([vertex.id], "scene");
        const rect = layer.current.getBoundingClientRect();
        const frozenCamera = diagramDragCamera(view, size.width, size.height);
        const hit = diagramPixelOnPlane(event.clientX - rect.left, event.clientY - rect.top, frozenCamera, size.width, size.height, vertex.point.z);
        if (!hit) return;
        event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true });
        drag.current = { id: vertex.id, pointer: event.pointerId, initial: { ...vertex.point }, last: { ...vertex.point },
          offset: { x: vertex.point.x - hit.x, y: vertex.point.y - hit.y, z: 0 }, camera: frozenCamera,
          width: size.width, height: size.height, sessionId: interaction.key, emit: interaction.onMove };
        layer.current.setPointerCapture(event.pointerId);
        setActive(vertex.id); notify.current(vertex.id);
        interaction.onMove({ id: vertex.id, point: vertex.point, phase: "start", sessionId: interaction.key });
      }}
      onKeyDown={event => {
        const delta = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[event.key];
        if (!delta || drag.current) return;
        event.preventDefault(); event.stopPropagation();
        const step = event.shiftKey ? 10 : 1;
        const point = diagramPixelOnPlane(vertex.pixel.x + delta[0] * step, vertex.pixel.y + delta[1] * step, camera, size.width, size.height, vertex.point.z);
        if (point) interaction.onMove({ id: vertex.id, point, phase: "end", sessionId: interaction.key });
      }} />)}
  </div>;
}
