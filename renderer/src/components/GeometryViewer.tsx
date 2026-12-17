import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GeometryDiagramDetail } from "./GeometryDiagramDetail";
import { DiagramSelectionLayer } from "./DiagramSelectionLayer";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";
import { useFitAfterScriptRun } from "./useFitAfterScriptRun";
import { constructionSelection } from "../geometry/constructionSelection";
import { geometryDiagramDetail } from "../geometry/geometryDiagramDetail";
import type { DiagramDetailInteraction } from "../geometry/diagramVertexDrag";
import { geometrySceneExtentPoints } from "../geometry/render";
import {
  SurfaceViewer,
  type CameraFitCommand,
  type MeshInteractionQualityMode,
  type GeometryViewerPresentation,
  type RenderQuality,
  type CameraTourCommand,
  type CameraTourEvent,
  type CameraSyncState,
  type ColorMode,
  type OverlayLabelSet,
  type OverlayMeshGroup,
  type OverlayPointSet,
  type OverlayPolylineGroup,
  type SurfaceTopologyGizmoDragInfo,
  type SurfaceTopologyGizmoTarget,
  type SurfaceViewerPickModifiers,
  type SurfaceViewerPlacement,
  type SurfaceViewerGizmoChange,
} from "./SurfaceViewer";
import type { GeometryScene, Polygon3 } from "../geometry/types";
import { buildGeometryRenderData } from "../geometry/render";
import type { PolylineSet } from "../scene/renderPrimitives";
import { polygonNormalFromVertices } from "../geometry/polyhedra";
import { normalizeVec3, scaleVec3 } from "../geometry/vec";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { ReferencePlaneGridSettings } from "@math3d/renderer-web";
import type { GeometryPickPolicy, GeometryRenderableMetadata } from "../geometry/picking";

export type GeometryViewerProps = {
  scene: GeometryScene;
  diagramMode?: boolean;
  detailInteraction?: DiagramDetailInteraction;
  meshOverride?: SurfaceMeshData | null;
  meshOverrides?: Array<
    SurfaceMeshData & {
      id?: string;
      color?: number;
      opacity?: number;
      roughness?: number;
      metalness?: number;
      wireframe?: boolean;
      flatShading?: boolean;
      pickPolicy?: GeometryPickPolicy;
      renderableMetadata?: GeometryRenderableMetadata;
      transform?: {
        position?: { x: number; y: number; z: number };
        rotation?: { x: number; y: number; z: number };
        scale?: { x: number; y: number; z: number };
      };
    }
  > | null;
  colorMode?: ColorMode;
  wireframe?: boolean;
  materialOpacity?: number;
  showPlanes?: boolean;
  showViewGizmo?: boolean;
  planeGridSettings?: ReferencePlaneGridSettings;
  geometryPresentation?: GeometryViewerPresentation;
  resetToken?: number;
  onCameraSync?: (state: CameraSyncState) => void;
  cameraOverride?: CameraSyncState | null;
  cameraOverrideToken?: number;
  cameraFitCommand?: CameraFitCommand | null;
  planarView?: boolean;
  captureToken?: number;
  captureSize?: "thumbnail" | "report";
  onCaptureThumbnail?: (dataUrl: string | null) => void;
  cameraTourCommand?: CameraTourCommand | null;
  onCameraTourEvent?: (event: CameraTourEvent) => void;
  extraOverlayPolylineGroups?: OverlayPolylineGroup[] | null;
  extraOverlayMeshGroups?: OverlayMeshGroup[] | null;
  extraOverlayPointSets?: OverlayPointSet[] | null;
  persistentOverlayMeshGroups?: OverlayMeshGroup[] | null;
  persistentOverlayPolylineGroups?: OverlayPolylineGroup[] | null;
  persistentOverlayPointSets?: OverlayPointSet[] | null;
  highlightPolygons?: Polygon3[] | null;
  highlightColor?: number;
  highlightOpacity?: number;
  highlightRadiusScale?: number;
  highlightFillColor?: number;
  highlightFillOpacity?: number;
  highlightFillOffset?: number;
  highlightPointSets?: OverlayPointSet[] | null;
  overlayLabelSets?: OverlayLabelSet[] | null;
  persistentOverlayLabelSets?: OverlayLabelSet[] | null;
  dragEnabled?: boolean;
  onDragStart?: (info: {
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    meshKey?: string;
  }) => void;
  onDrag?: (info: {
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    delta: { x: number; y: number; z: number };
    meshKey?: string;
  }) => void;
  onDragEnd?: (info: {
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    meshKey?: string;
    canceled?: boolean;
  }) => void;
  dragPlaneAnchor?: {
    point: { x: number; y: number; z: number };
    normal?: { x: number; y: number; z: number };
    meshKey?: string;
  } | null;
  onShiftWheelScale?: (info: { delta: number }) => void;
  pickEnabled?: boolean;
  placement?: SurfaceViewerPlacement;
  onPick?: (info: {
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    meshKey?: string;
    faceIndex?: number;
    vertexIndex?: number;
    distance?: number;
    screenPoint?: [number, number];
    sourceTriangleScreen?: [[number, number], [number, number], [number, number]];
    modifiers?: SurfaceViewerPickModifiers;
  }) => void;
  onPickMiss?: (info?: {
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    screenPoint?: [number, number];
    modifiers?: SurfaceViewerPickModifiers;
  }) => void;
  onPickHover?: (info: {
    pointerPaused?: boolean;
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    meshKey?: string;
    faceIndex?: number;
    vertexIndex?: number;
    distance?: number;
    screenPoint?: [number, number];
    sourceTriangleScreen?: [[number, number], [number, number], [number, number]];
    modifiers?: SurfaceViewerPickModifiers;
  }) => void;
  onPickHoverMiss?: () => void;
  selectedMeshKey?: string | null;
  inspectSelectionMeshKey?: string | null;
  gizmoEnabled?: boolean;
  gizmoMeshKey?: string | null;
  gizmoMode?: "translate" | "rotate" | "scale";
  gizmoSpace?: "world" | "local";
  gizmoTranslationSnap?: number | null;
  gizmoRotationSnapDeg?: number | null;
  gizmoScaleSnap?: number | null;
  onGizmoTransform?: SurfaceViewerGizmoChange;
  previewGizmoTransform?: boolean;
  topologyGizmo?: SurfaceTopologyGizmoTarget | null;
  onTopologyGizmoDragStart?: (info: SurfaceTopologyGizmoDragInfo) => void;
  onTopologyGizmoDrag?: (info: SurfaceTopologyGizmoDragInfo) => void;
  onTopologyGizmoDragEnd?: (info: SurfaceTopologyGizmoDragInfo) => void;
  lineRadiusScale?: number;
  segmentRadiusScale?: number;
  edgeRadiusScale?: number;
  meshInteractionQualityMode?: MeshInteractionQualityMode;
  meshInteractionRestoreDelayMs?: number;
  meshInteractionPreviewTriangleTarget?: number;
  meshInteractionHideVertexMarkers?: boolean;
  meshInteractionHideFaceNormals?: boolean;
  meshInteractionHideCurvatureGlyphs?: boolean;
  meshInteractionHideWireframe?: boolean;
  meshInteractionHideSceneOverlays?: boolean;
  onMeshInteractionStateChange?: (active: boolean) => void;
  renderQuality?: RenderQuality;
  showBoundingBox?: boolean;
};

export const GeometryViewer: React.FC<GeometryViewerProps> = ({
  scene,
  diagramMode = false,
  detailInteraction,
  meshOverride = null,
  meshOverrides = null,
  colorMode = "solid",
  wireframe = false,
  materialOpacity = 0.85,
  showPlanes = false,
  showViewGizmo = true,
  planeGridSettings,
  geometryPresentation,
  resetToken,
  onCameraSync,
  cameraOverride = null,
  cameraOverrideToken = 0,
  cameraFitCommand = null,
  planarView = false,
  captureToken = 0,
  captureSize = "thumbnail",
  onCaptureThumbnail,
  cameraTourCommand = null,
  onCameraTourEvent,
  extraOverlayPolylineGroups = null,
  extraOverlayMeshGroups = null,
  extraOverlayPointSets = null,
  persistentOverlayMeshGroups = null,
  persistentOverlayPolylineGroups = null,
  persistentOverlayPointSets = null,
  highlightPolygons,
  highlightColor = 0xf97316,
  highlightOpacity = 0.9,
  highlightRadiusScale = 2.2,
  highlightFillColor,
  highlightFillOpacity = 0.22,
  highlightFillOffset = 0.004,
  highlightPointSets,
  overlayLabelSets,
  persistentOverlayLabelSets = null,
  dragEnabled = false,
  onDragStart,
  onDrag,
  onDragEnd,
  dragPlaneAnchor = null,
  onShiftWheelScale,
  pickEnabled = false,
  placement,
  onPick,
  onPickMiss,
  onPickHover,
  onPickHoverMiss,
  selectedMeshKey = null,
  inspectSelectionMeshKey = null,
  gizmoEnabled = false,
  gizmoMeshKey = null,
  gizmoMode = "translate",
  gizmoSpace = "world",
  gizmoTranslationSnap = null,
  gizmoRotationSnapDeg = null,
  gizmoScaleSnap = null,
  onGizmoTransform,
  previewGizmoTransform,
  topologyGizmo = null,
  onTopologyGizmoDragStart,
  onTopologyGizmoDrag,
  onTopologyGizmoDragEnd,
  lineRadiusScale = 1,
  segmentRadiusScale = 1,
  edgeRadiusScale = 1,
  meshInteractionQualityMode = "adaptive",
  meshInteractionRestoreDelayMs = 150,
  meshInteractionPreviewTriangleTarget = 100_000,
  meshInteractionHideVertexMarkers = true,
  meshInteractionHideFaceNormals = true,
  meshInteractionHideCurvatureGlyphs = true,
  meshInteractionHideWireframe = false,
  meshInteractionHideSceneOverlays = false,
  onMeshInteractionStateChange,
  renderQuality = "balanced",
  showBoundingBox = true,
}) => {
  const renderData = useMemo(
    () =>
      buildGeometryRenderData(scene, {
        label: "Geometry",
        emitEdges: true,
        lineRadiusScale,
        segmentRadiusScale,
        edgeRadiusScale,
      }),
    [scene, lineRadiusScale, segmentRadiusScale, edgeRadiusScale]
  );

  const meshOverrideList = meshOverrides?.length ? meshOverrides : null;
  const mesh = meshOverrideList ? null : meshOverride ?? renderData.mesh;
  const surfaceMeshOverrideForViewer = useMemo(
    () =>
      mesh
        ? {
            positions: mesh.positions,
            indices: mesh.indices,
            normals: mesh.normals ?? null,
            uvs: mesh.uvs ?? null,
            adjacency: mesh.adjacency ?? null,
            meanEdgeLength: mesh.meanEdgeLength ?? null,
            validation: mesh.validation ?? null,
          }
        : null,
    [mesh]
  );
  const surfaceMeshOverridesForViewer = useMemo(
    () =>
      meshOverrideList
        ? meshOverrideList.map((entry) => ({
            id: entry.id,
            positions: entry.positions,
            indices: entry.indices,
            normals: entry.normals ?? null,
            uvs: entry.uvs ?? null,
            adjacency: entry.adjacency ?? null,
            meanEdgeLength: entry.meanEdgeLength ?? null,
            validation: entry.validation ?? null,
            color: entry.color,
            opacity: entry.opacity,
            roughness: entry.roughness,
            metalness: entry.metalness,
            wireframe: entry.wireframe,
            flatShading: entry.flatShading,
            pickPolicy: entry.pickPolicy,
            renderableMetadata: entry.renderableMetadata,
            transform: entry.transform,
          }))
        : null,
    [meshOverrideList]
  );
  const highlightGroups = useMemo(() => {
    if (!highlightPolygons?.length) return [];
    const lines: PolylineSet = [];
    for (const poly of highlightPolygons) {
      const verts = poly.vertices ?? [];
      if (verts.length < 2) continue;
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % verts.length];
        lines.push([a, b]);
      }
    }
    if (!lines.length) return [];
    return [
      {
        lines,
        color: highlightColor,
        opacity: highlightOpacity,
        radiusScale: highlightRadiusScale,
      },
    ];
  }, [highlightPolygons, highlightColor, highlightOpacity, highlightRadiusScale]);
  const overlayPolylineGroups = useMemo(
    () => [...renderData.overlayPolylineGroups, ...highlightGroups, ...(extraOverlayPolylineGroups ?? [])],
    [renderData.overlayPolylineGroups, highlightGroups, extraOverlayPolylineGroups]
  );
  const overlayMeshGroups = useMemo(() => {
    const extra = extraOverlayMeshGroups ?? [];
    if (!highlightPolygons?.length) return extra;
    const positions: number[] = [];
    const indices: number[] = [];
    let baseIndex = 0;
    for (const poly of highlightPolygons) {
      const verts = poly.vertices ?? [];
      if (verts.length < 3) continue;
      const normal = polygonNormalFromVertices(verts);
      const offsetVec = normal
        ? scaleVec3(normalizeVec3(normal) ?? normal, highlightFillOffset)
        : { x: 0, y: 0, z: 0 };
      for (const v of verts) {
        positions.push(v.x + offsetVec.x, v.y + offsetVec.y, v.z + offsetVec.z);
      }
      for (let i = 1; i + 1 < verts.length; i++) {
        indices.push(baseIndex, baseIndex + i, baseIndex + i + 1);
      }
      baseIndex += verts.length;
    }
    if (positions.length < 9 || indices.length < 3) return extra;
    return [
      {
        positions,
        indices,
        color: highlightFillColor ?? highlightColor,
        opacity: highlightFillOpacity,
        doubleSided: true,
      },
      ...extra,
    ];
  }, [
    extraOverlayMeshGroups,
    highlightPolygons,
    highlightFillOffset,
    highlightFillOpacity,
    highlightFillColor,
    highlightColor,
  ]);

  const overlayPointSets = useMemo(
    () => [...renderData.overlayPointSets, ...(highlightPointSets ?? []), ...(extraOverlayPointSets ?? [])],
    [renderData.overlayPointSets, highlightPointSets, extraOverlayPointSets]
  );

  const diagramLabels = useMemo(() => !diagramMode ? overlayLabelSets : overlayLabelSets?.map(set => ({
    ...set, screenSpace: true, font: set.font ?? 'italic 600 32px Georgia, "Times New Roman", serif',
    labels: set.labels.map(label => ({ ...label,
      screenHeight: /^[ABC]$/.test(label.text) ? 46 : label.screenHeight ?? 36,
      position: scene.points?.find(point => (point.label ?? point.id) === label.text) ?? label.position,
    })),
  })), [diagramMode, overlayLabelSets, scene.points]);
  const workspaceLink = useGeometryWorkspaceLink();
  const linked = useMemo(() => constructionSelection(diagramMode ? workspaceLink.graph : null, workspaceLink.selection.ids), [diagramMode, workspaceLink.graph, workspaceLink.selection.ids]);
  // Transparent halos render after opaque strokes in Three.js and obscure their colours.
  const styledLines = useMemo(() => diagramMode ? [...(linked.lines.length ? [{ lines: linked.lines, color: 0xf59e0b, opacity: 1, widthPixels: 5 }] : []),
    ...overlayPolylineGroups.map(group => ({ ...group, widthPixels: 1.5 }))] : overlayPolylineGroups, [diagramMode, overlayPolylineGroups, linked]);
  const styledPoints = useMemo(() => diagramMode ? [...overlayPointSets.map(set => ({ ...set, sizePixels: 5 })),
    ...(linked.points.length ? [{ points: linked.points, color: 0xf97316, sizePixels: 11 }] : [])] : overlayPointSets, [diagramMode, overlayPointSets, linked]);
  const retainedDetailKey = useRef<string | null>(null);
  const detail = useMemo(() => {
    if (!diagramMode) { retainedDetailKey.current = null; return null; }
    const computed = geometryDiagramDetail(scene);
    if (computed) { retainedDetailKey.current = detailInteraction?.key ?? null; return computed; }
    return detailInteraction?.key && retainedDetailKey.current === detailInteraction.key ? geometryDiagramDetail(scene, true) : null;
  }, [diagramMode, scene, detailInteraction?.key]);
  const [detailDragging, setDetailDragging] = useState(false);
  const [dragOverviewFit, setDragOverviewFit] = useState<CameraFitCommand | null>(null);
  const dragFitSerial = useRef(0);
  const dragFitExternalToken = useRef<number | undefined>(undefined);
  const detailDragActiveChanged = useCallback((active: boolean) => setDetailDragging(active), []);
  useEffect(() => {
    if (!detailDragging && (!dragOverviewFit || dragFitExternalToken.current !== cameraFitCommand?.token)) return;
    const points = geometrySceneExtentPoints(scene).filter(point => [point.x, point.y, point.z].every(Number.isFinite));
    if (!points.length) return;
    const min = { x: Math.min(...points.map(p => p.x)), y: Math.min(...points.map(p => p.y)), z: Math.min(...points.map(p => p.z)) };
    const max = { x: Math.max(...points.map(p => p.x)), y: Math.max(...points.map(p => p.y)), z: Math.max(...points.map(p => p.z)) };
    dragFitExternalToken.current = cameraFitCommand?.token;
    setDragOverviewFit({ token: -(++dragFitSerial.current), bounds: { min, max }, avoidOverlays: true,
      center: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 }, radius: Math.max(.01, Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2) });
  }, [detailDragging, scene, cameraFitCommand?.token]);
  const [detailOpen, setDetailOpen] = useState(true);
  const overviewRef = useRef<HTMLDivElement | null>(null);
  const [overviewView, setOverviewView] = useState<CameraSyncState | null>(null);
  const overviewCameraChanged = useCallback((view: CameraSyncState) => { setOverviewView(view); onCameraSync?.(view); }, [onCameraSync]);
  const [runFit, setRunFit] = useState<CameraFitCommand | null>(null);
  const runFitExternalToken = useRef<number | undefined>(undefined);
  useFitAfterScriptRun(overviewRef, overviewView, geometrySceneExtentPoints(scene), fit => {
    runFitExternalToken.current = cameraFitCommand?.token; setDragOverviewFit(null); setRunFit(fit);
  }, true, scene.points ?? []);
  useEffect(() => {
    if (!detail) return;
    const node = overviewRef.current;
    const host = node?.closest<HTMLElement>('[data-testid="main-viewer"]');
    if (!node || !host) return;
    const update = () => {
      host.style.setProperty("--geometry-overview-height", `${node.clientHeight}px`);
      host.style.setProperty("--geometry-overview-width", `${node.clientWidth}px`);
    };
    update(); const observer = new ResizeObserver(update); observer.observe(node);
    return () => { observer.disconnect(); host.style.removeProperty("--geometry-overview-height"); host.style.removeProperty("--geometry-overview-width"); };
  }, [!!detail]);
  const overview = (
    <>
    {renderData.diagnostics.length > 0 && <div role="status" data-testid="geometry-render-diagnostics"
      style={{position:"absolute",zIndex:5,top:8,left:8,right:8,padding:8,background:"#fff7ed",color:"#7c2d12",borderRadius:6,fontSize:12}}>
      {[...new Set(renderData.diagnostics)].join(" ")}
    </div>}
    <SurfaceViewer
      surfaceId="surface_mesh"
      surfaceMeshOverride={surfaceMeshOverrideForViewer}
      surfaceMeshOverrides={surfaceMeshOverridesForViewer}
      sceneOverlaysArePrimary={renderData.overlayPolylineGroups.length > 0 || renderData.overlayPointSets.length > 0}
      colorMode={colorMode}
      wireframe={wireframe}
      materialOpacity={materialOpacity}
      showPlanes={showPlanes}
      showViewGizmo={showViewGizmo && (!planarView || Boolean(geometryPresentation))}
      planeGridSettings={planeGridSettings}
      geometryPresentation={geometryPresentation}
      overlayPolylineGroups={styledLines}
      persistentOverlayPolylineGroups={persistentOverlayPolylineGroups}
      persistentOverlayMeshGroups={persistentOverlayMeshGroups}
      overlayPointSets={styledPoints}
      persistentOverlayPointSets={persistentOverlayPointSets}
      overlayMeshGroups={overlayMeshGroups}
      overlayLabelSets={diagramLabels}
      persistentOverlayLabelSets={persistentOverlayLabelSets}
      showContours={false}
      showBoundingBox={showBoundingBox}
      resetToken={resetToken}
      isCameraLeader={diagramMode || Boolean(onCameraSync)}
      onCameraSync={diagramMode ? overviewCameraChanged : onCameraSync}
      cameraOverride={cameraOverride}
      cameraOverrideToken={cameraOverrideToken}
      planarView={planarView}
      cameraFitCommand={dragOverviewFit && dragFitExternalToken.current === cameraFitCommand?.token ? dragOverviewFit : runFit && runFitExternalToken.current === cameraFitCommand?.token ? runFit : cameraFitCommand}
      captureToken={captureToken}
      captureSize={captureSize}
      onCaptureThumbnail={onCaptureThumbnail}
      cameraTourCommand={cameraTourCommand}
      onCameraTourEvent={onCameraTourEvent}
      renderQuality={renderQuality}
      meshInteractionQualityMode={meshInteractionQualityMode}
      meshInteractionRestoreDelayMs={meshInteractionRestoreDelayMs}
      meshInteractionPreviewTriangleTarget={meshInteractionPreviewTriangleTarget}
      meshInteractionHideVertexMarkers={meshInteractionHideVertexMarkers}
      meshInteractionHideFaceNormals={meshInteractionHideFaceNormals}
      meshInteractionHideCurvatureGlyphs={meshInteractionHideCurvatureGlyphs}
      meshInteractionHideWireframe={meshInteractionHideWireframe}
      meshInteractionHideSceneOverlays={meshInteractionHideSceneOverlays}
      onMeshInteractionStateChange={onMeshInteractionStateChange}
      dragEnabled={dragEnabled}
      onDragStart={onDragStart}
      onDrag={onDrag}
      onDragEnd={onDragEnd}
      dragPlaneAnchor={dragPlaneAnchor}
      onShiftWheelScale={onShiftWheelScale}
      gizmoEnabled={gizmoEnabled}
      gizmoMeshKey={gizmoMeshKey}
      gizmoMode={gizmoMode}
      gizmoSpace={gizmoSpace}
      gizmoTranslationSnap={gizmoTranslationSnap}
      gizmoRotationSnapDeg={gizmoRotationSnapDeg}
      gizmoScaleSnap={gizmoScaleSnap}
      onGizmoTransform={onGizmoTransform}
      previewGizmoTransform={previewGizmoTransform}
      topologyGizmo={topologyGizmo}
      onTopologyGizmoDragStart={onTopologyGizmoDragStart}
      onTopologyGizmoDrag={onTopologyGizmoDrag}
      onTopologyGizmoDragEnd={onTopologyGizmoDragEnd}
      inspectEnabled={pickEnabled}
      onInspectPick={
        pickEnabled && onPick
          ? (info) => {
              onPick({
                point: info.point,
                normal: info.normal,
                meshKey: info.meshKey,
                faceIndex: info.faceIndex,
                vertexIndex: info.vertexIndex,
                distance: info.distance,
                screenPoint: info.screenPoint,
                sourceTriangleScreen: info.sourceTriangleScreen,
                modifiers: info.modifiers,
              });
            }
          : undefined
      }
      onInspectPickMiss={pickEnabled ? onPickMiss : undefined}
      inspectPlacement={placement}
      onInspectHover={
        pickEnabled && onPickHover
          ? (info) => {
              onPickHover({
                pointerPaused: info.pointerPaused,
                point: info.point,
                normal: info.normal,
                meshKey: info.meshKey,
                faceIndex: info.faceIndex,
                vertexIndex: info.vertexIndex,
                distance: info.distance,
                screenPoint: info.screenPoint,
                sourceTriangleScreen: info.sourceTriangleScreen,
                modifiers: info.modifiers,
              });
            }
          : undefined
      }
      onInspectHoverMiss={pickEnabled ? onPickHoverMiss : undefined}
      inspectSelectionMeshKey={inspectSelectionMeshKey}
      highlightedMeshKey={selectedMeshKey}
      surfaceMeshFallbackMode="none"
    />
    </>
  );
  const pointSelection = diagramMode && <DiagramSelectionLayer points={scene.points ?? []} view={overviewView} location="overview" />;
  const selectedBadge = diagramMode && workspaceLink.selection.ids.length > 0 && <span className="geometry-linked-selection" data-testid="geometry-linked-selection">Selected: {workspaceLink.selection.ids.join(", ")}</span>;
  if (!detail) return diagramMode ? <div ref={overviewRef} className="geometry-diagram-overview" style={{ width: "100%", height: "100%" }}>{overview}{pointSelection}{selectedBadge}</div> : overview;
  return <div className="geometry-diagram-layout-host" data-testid="geometry-diagram-layout" data-selected-objects={workspaceLink.selection.ids.join(" ")}>
    <div className="geometry-diagram-layout" data-detail-open={detailOpen}>
      <div className="geometry-diagram-overview" ref={overviewRef} data-testid="geometry-diagram-overview">
        {overview}
        {pointSelection}{selectedBadge}
        <span className="geometry-diagram-overview-badge">Whole construction</span>
        {!detailOpen && <button type="button" className="geometry-diagram-show-detail" onClick={() => setDetailOpen(true)}>Show detail view</button>}
      </div>
      {detailOpen && <GeometryDiagramDetail key={detailInteraction?.key ?? "diagram"} detail={detail} lines={styledLines} points={styledPoints} scenePoints={scene.points ?? []} labels={diagramLabels} interaction={detailInteraction} onDragActiveChange={detailDragActiveChanged} onClose={() => setDetailOpen(false)} />}
    </div>
  </div>;
};
