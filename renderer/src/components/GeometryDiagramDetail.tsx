import { useEffect, useMemo, useState } from "react";
import { SurfaceViewer, type CameraFitCommand, type OverlayLabelSet, type OverlayPointSet, type OverlayPolylineGroup } from "./SurfaceViewer";
import type { GeometryDiagramDetail as Detail } from "../geometry/geometryDiagramDetail";
import "./geometryDiagramDetail.css";

export function GeometryDiagramDetail({ detail, lines, points, labels, onClose }: {
  detail: Detail; lines: OverlayPolylineGroup[]; points: OverlayPointSet[]; labels: OverlayLabelSet[] | null | undefined; onClose: () => void;
}) {
  const [fit, setFit] = useState<CameraFitCommand | null>(null);
  const frame = () => setFit(previous => ({ token: (previous?.token ?? 0) + 1, bounds: detail.bounds,
    center: { x: (detail.bounds.min.x + detail.bounds.max.x) / 2, y: (detail.bounds.min.y + detail.bounds.max.y) / 2, z: (detail.bounds.min.z + detail.bounds.max.z) / 2 },
    radius: Math.max(0.01, Math.hypot(detail.bounds.max.x - detail.bounds.min.x, detail.bounds.max.y - detail.bounds.min.y) / 2), avoidOverlays: false }));
  useEffect(frame, [detail.bounds]);
  const [camera] = useState(() => {
    const target = { x: (detail.bounds.min.x + detail.bounds.max.x) / 2, y: (detail.bounds.min.y + detail.bounds.max.y) / 2, z: (detail.bounds.min.z + detail.bounds.max.z) / 2 };
    return { target, position: { ...target, z: target.z + 20 }, up: { x: 0, y: 1, z: 0 } };
  });
  const detailLabels = useMemo(() => labels?.map(set => ({ ...set,
    labels: set.labels.filter(label => detail.pointIds.includes(label.text)).map(label => ({ ...label,
      screenHeight: label.text === "X" ? 46 : label.screenHeight, color: label.text === "X" ? 0x9a3412 : label.color,
    })),
  })), [labels, detail.pointIds]);
  return <aside className="geometry-diagram-detail" data-testid="geometry-diagram-detail" aria-label="Zoomed triangle detail">
    <header><div><h3>Triangle ABC &amp; X</h3><span>Zoomed detail · follows scene edits</span></div>
      <button type="button" onClick={frame} aria-label="Reset detail view">Reset</button>
      <button type="button" onClick={onClose} aria-label="Hide detail view" title="Hide detail view">×</button>
    </header>
    <div className="geometry-diagram-detail-canvas">
      <SurfaceViewer surfaceId="surface_mesh" surfaceMeshFallbackMode="none" sceneOverlaysArePrimary planarNavigation
        overlayPolylineGroups={lines} overlayPointSets={points} overlayLabelSets={detailLabels}
        cameraOverride={camera} cameraFitCommand={fit} meshInteractionQualityMode="full" renderQuality="balanced"
        showOverlayControls={false} showViewGizmo={false} showBoundingBox={false} showPlanes={false} showContours={false} />
    </div>
    <footer>Wheel to zoom · right-drag to pan</footer>
  </aside>;
}
