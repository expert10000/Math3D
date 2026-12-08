import { useEffect, useMemo, useRef, useState } from "react";
import type { CameraSyncState } from "./SurfaceViewer";
import type { Point3 } from "../geometry/types";
import { diagramDragCamera, diagramPointPixel } from "../geometry/diagramVertexDrag";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";

export function DiagramSelectionLayer({ points, view, location }: { points: Point3[]; view: CameraSyncState | null; location: "overview" | "detail" }) {
  const link = useGeometryWorkspaceLink(), host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  useEffect(() => {
    const node = host.current; if (!node) return;
    const update = () => setSize({ width: node.clientWidth, height: node.clientHeight }); update();
    const observer = new ResizeObserver(update); observer.observe(node); return () => observer.disconnect();
  }, []);
  const camera = useMemo(() => view ? diagramDragCamera(view, size.width, size.height) : null, [view, size]);
  return <div ref={host} className="geometry-diagram-select-layer" aria-label={`${location} point selection`}>
    {camera && [...new Map(points.filter(point => point.id).map(point => [point.id, point])).values()].map(point => ({ point, pixel: diagramPointPixel(point, camera, size.width, size.height) }))
      .filter(({ pixel }) => pixel.visible).map(({ point, pixel }) => <button key={point.id} type="button"
        className="geometry-diagram-select-point" style={{ left: pixel.x, top: pixel.y }}
        aria-label={`Select ${point.id} in ${location}`} aria-pressed={link.selection.ids.includes(point.id!)}
        data-testid={`geometry-${location}-select-${point.id}`} title={`Select ${point.id} · show script definition`}
        onClick={() => link.select([point.id!], "scene")} />)}
  </div>;
}
