import { useCallback, useMemo, useRef, useState } from "react";
import { DiagramSelectionLayer } from "./DiagramSelectionLayer";
import { useFitAfterScriptRun } from "./useFitAfterScriptRun";
import { SurfaceViewer, type CameraFitCommand, type OverlayLabelSet, type OverlayPointSet, type OverlayPolylineGroup } from "./SurfaceViewer";
import type { GeometryDiagramDetail as Detail } from "../geometry/geometryDiagramDetail";
import { DiagramVertexHandles } from "./DiagramVertexHandles";
import type { DiagramDetailInteraction } from "../geometry/diagramVertexDrag";
import "./geometryDiagramDetail.css";

export function GeometryDiagramDetail({ detail, lines, points, scenePoints, labels, onClose, interaction, onDragActiveChange }:  {
  interaction?: DiagramDetailInteraction; onDragActiveChange: (active: boolean) => void;
  detail: Detail; lines: OverlayPolylineGroup[]; points: OverlayPointSet[]; labels: OverlayLabelSet[] | null | undefined; onClose: () => void;
  scenePoints: import("../geometry/types").Point3[];
}) {
  const fitDetail = (token: number): CameraFitCommand => ({ token, bounds: detail.bounds,
    center: { x: (detail.bounds.min.x + detail.bounds.max.x) / 2, y: (detail.bounds.min.y + detail.bounds.max.y) / 2, z: (detail.bounds.min.z + detail.bounds.max.z) / 2 },
    radius: Math.max(0.01, Math.hypot(detail.bounds.max.x - detail.bounds.min.x, detail.bounds.max.y - detail.bounds.min.y) / 2), avoidOverlays: false });
  // Fit on entry or Reset. Scene edits must not replace the user's zoom and pan.
  const [fit, setFit] = useState<CameraFitCommand>(() => fitDetail(1));
  const frame = () => setFit(previous => fitDetail(previous.token + 1));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const activeChanged = useCallback((id: string | null) => { setDraggingId(id); onDragActiveChange(!!id); }, [onDragActiveChange]);
  const [camera] = useState(() => {
    const target = { x: (detail.bounds.min.x + detail.bounds.max.x) / 2, y: (detail.bounds.min.y + detail.bounds.max.y) / 2, z: (detail.bounds.min.z + detail.bounds.max.z) / 2 };
    return { target, position: { ...target, z: target.z + 20 }, up: { x: 0, y: 1, z: 0 } };
  });
  const [view, setView] = useState(camera);
  const canvasHost = useRef<HTMLDivElement>(null);
  const detailCorners = [detail.bounds.min, detail.bounds.max,
    { x: detail.bounds.min.x, y: detail.bounds.max.y, z: detail.bounds.min.z }, { x: detail.bounds.max.x, y: detail.bounds.min.y, z: detail.bounds.max.z }];
  useFitAfterScriptRun(canvasHost, view, detailCorners, command => setFit(command), false, scenePoints);
  const cameraChanged = useCallback((next: import("./SurfaceViewer").CameraSyncState) => setView(next), []);
  const detailLabels = useMemo(() => labels?.map(set => ({ ...set,
    labels: set.labels.filter(label => detail.pointIds.includes(label.text)).map(label => ({ ...label,
      screenHeight: label.text === "X" ? 46 : label.screenHeight, color: label.text === "X" ? 0x9a3412 : label.color,
    })),
  })), [labels, detail.pointIds]);
  return <aside className="geometry-diagram-detail" data-testid="geometry-diagram-detail" aria-label="Zoomed triangle detail">
    <header><div><h3>Triangle ABC &amp; X</h3><span>Zoomed detail · follows scene edits</span></div>
      <button type="button" onClick={frame} disabled={!!draggingId} aria-label="Reset detail view">Reset</button>
      <button type="button" onClick={onClose} disabled={!!draggingId} aria-label="Hide detail view" title="Hide detail view">×</button>
    </header>
    <div ref={canvasHost} className="geometry-diagram-detail-canvas">
      <SurfaceViewer surfaceId="surface_mesh" surfaceMeshFallbackMode="none" sceneOverlaysArePrimary planarNavigation
        overlayPolylineGroups={lines} overlayPointSets={points} overlayLabelSets={detailLabels}
        cameraOverride={camera} cameraFitCommand={fit} isCameraLeader onCameraSync={cameraChanged} suspendPointerInteractions={!!draggingId} meshInteractionQualityMode="full" renderQuality="balanced"
        showOverlayControls={false} showViewGizmo={false} showBoundingBox={false} showPlanes={false} showContours={false} />
      {interaction && <DiagramVertexHandles interaction={interaction} view={view} onActiveChange={activeChanged} />}
      <DiagramSelectionLayer points={scenePoints.filter(point => !!point.id && !["A", "B", "C"].includes(point.id) && detail.pointIds.includes(point.id))} view={view} location="detail" />
    </div>
    <footer>{interaction && <span className="geometry-detail-checks" data-testid="geometry-detail-checks" data-state={interaction.checks.state} role="status" title={interaction.checks.text}>{draggingId ? `Dragging ${draggingId} · ` : ""}{interaction.checks.text}</span>}
      <span>{interaction ? "Drag A, B or C · " : ""}wheel to zoom · right-drag to pan</span></footer>
  </aside>;
}
