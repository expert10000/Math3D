import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Dimensions, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { fitGraph2DViewport, panGraph2DViewport, GRAPH2D_DEFAULT_VIEWPORT, graph2DWorldToScreen, graph2DHasLogScale, projectGraph2DConstructionVector, pickGraph2DProbe,
  graph2DSceneFitBounds, graph2DConstructionFitBounds,
  resolveGraph2DViewport, selectionForGraph2DObject, clipGraph2DLineOverlay, Graph2DPointTableStore, graph2DParameterSessionKey,
  previewGraph2DParameterValues, graph2DRegressionOverlaySeries, applyGraph2DAuthoring, type Graph2DDocument, type Graph2DViewport, type Graph2DAnyPromotion,
  type Graph2DPhasePortraitArtifact, type Graph2DTimeOdeArtifact } from "@math3d/core";
import { createGraph2DSplineRegressionJob, createGraph2DPolynomialRegressionJob, createGraph2DExponentialRegressionJob,
  createGraph2DLogisticRegressionJob, type Graph2DSplineRegressionJob, type Graph2DPolynomialRegressionJob,
  type Graph2DExponentialRegressionJob, type Graph2DLogisticRegressionJob } from "@math3d/core";
import { projectGraph2DConstrainedPoint, previewGraph2DConstrainedPoint, resolveGraph2DConstructions } from "@math3d/core";
import { graph2DPhaseSeedAtScreen, graph2DPhaseSeedAction, graph2DPhaseSeedRemovalAction, previewGraph2DPhaseSeed } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { MobileGraphGesture, mobileGraphProbeRadius, type GraphTouch } from "./models/mobileGraphGestures";
import { mobileGraphCapabilities } from "./models/mobileGraphProject";
import { mobileGraphDisplayScene, MOBILE_GRAPH_DEFAULT_OVERLAYS } from "./models/mobileGraphDisplay";
import { useMobileGraphSampling } from "./useMobileGraphSampling";
import { MobileGraphDisplayPanel } from "./MobileGraphDisplayPanel";
import { MobileGraphExportPanel } from "./MobileGraphExportPanel";
import { MobileGraphParametersPanel } from "./MobileGraphParametersPanel";
import { MobileGraphToolsPanel } from "./MobileGraphToolsPanel";
import { projectGraph2DProbeMarkers, graph2DPinnedProbeState, type Graph2DTool } from "@math3d/core";
import { graph2DLineConstructionActionsFromProbe } from "@math3d/core";
import { getGraph2DGuidedDocumentGuidance } from "@math3d/core";
import { mobileGraphAreaRects } from "./viewer/mobileGraphOverlays";
import { editMobileGraphProbes } from "./models/mobileGraphProbes";
import { MobileGraphProbesPanel } from "./MobileGraphProbesPanel";
import { MobileGraphConstructionsPanel } from "./MobileGraphConstructionsPanel";
import { MobileGraphFunctionsPanel } from "./MobileGraphFunctionsPanel";
import { applyMobileGraphAuthoring, type MobileGraphEditor } from "./models/mobileGraphAuthoring";
import { mobileGraphKindAction, type MobileGraphAdvancedEditor } from "./models/mobileGraphAdvancedAuthoring";
import { mobileGraphPointTables, pickMobileGraphPointText } from "./services/mobileGraphPointTables";
import { mobileGraphAdvancedGeometry } from "./viewer/mobileGraphAdvancedProjection";
import { MobileGraphPromotionPanel } from "./MobileGraphPromotionPanel";
import { mobileGraphLayout, mobileGraphPanelDestination, type MobileGraphDestination } from "./models/mobileGraphLayout";
import { MobileGraphAnalysisPanel } from "./MobileGraphAnalysisPanel";
import { mobileGraphAnalysisDraft, mobileGraphAnalysisInputHash, mobileGraphRegressionResult, mobileGraphSplineSmoothness,
  mobileGraphExponentialInitial, mobileGraphLogisticInitial,
  runMobileGraphAnalysis, isMobileGraphAnalysisCurrent, mobileGraphAnalysisProbe,
  type MobileGraphRegressionAnalysis } from "./models/mobileGraphAnalysis";
import { mobileGraphToolUnavailable, mobileGraphTangentDraft } from "./models/mobileGraphTools";
import { mobileWithheldScientificRows } from "./models/mobileScientificGraphRows";
import { clipMobileGraphLine, projectMobileGraphGrid, projectMobileGraphLines, type MobileGraphLine } from "./viewer/mobileGraphProjection";

const touches = (event: GestureResponderEvent): GraphTouch[] => event.nativeEvent.touches.map((touch) =>
  ({ id: touch.identifier, x: touch.locationX, y: touch.locationY }));
const Line = ({ a, b, color, width }: MobileGraphLine) => <View pointerEvents="none" style={{ position: "absolute",
  left: (a.x + b.x) / 2 - Math.hypot(b.x - a.x, b.y - a.y) / 2, top: (a.y + b.y) / 2 - width / 2,
  width: Math.hypot(b.x - a.x, b.y - a.y), height: width, backgroundColor: color,
  transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }] }} />;

export const MobileGraphsWorkspace = ({ document, onChange, onSave, message, onHaptic, promotions, onPromotion, onGallery, onPresentationChange, sessionAdapter, pointTables }: {
  document: Graph2DDocument; onChange: (document: Graph2DDocument) => void;
  onSave: () => Promise<boolean>; message: string; onHaptic?: () => void;
  promotions: readonly Graph2DAnyPromotion[]; onPromotion: (promotion: Graph2DAnyPromotion) => Promise<boolean>;
  onGallery?: () => void; onPresentationChange?: (active: boolean) => void;
  sessionAdapter?: Graph2DCommandAdapter; pointTables?: Graph2DPointTableStore;
}) => {
  const [fallbackAdapter] = useState(() => new Graph2DCommandAdapter(document));
  const adapter = sessionAdapter ?? fallbackAdapter;
  const tableStore = pointTables ?? mobileGraphPointTables;
  const withheldScientificRows = mobileWithheldScientificRows(document);
  const gesture = useRef(new MobileGraphGesture());
  const [size, setSize] = useState({ width: 320, height: 320 });
  const [preview, setPreview] = useState<Graph2DViewport | null>(null);
  const pointDrag = useRef<{ id: string; touchId: string | number; x: number; y: number; start: number;
    parameter: number; moved: boolean; sourceHash: string; documentId: string } | null>(null);
  const [pointDragPreview, setPointDragPreview] = useState<{ id: string; parameter: number } | null>(null);
  const cancelPointDrag = () => { pointDrag.current = null; setPointDragPreview(null); };
  const phaseSeedDrag = useRef<{ objectId: string; index: number; touchId: string | number; x: number; y: number;
    start: { x: number; y: number }; point: { x: number; y: number }; moved: boolean; sourceHash: string; documentId: string } | null>(null);
  const [phaseSeedPreview, setPhaseSeedPreview] = useState<{ objectId: string; index: number; point: { x: number; y: number } } | null>(null);
  const [phaseSeedPlacement, setPhaseSeedPlacement] = useState<string | null>(null);
  const [selectedPhaseSeed, setSelectedPhaseSeed] = useState<{ objectId: string; index: number } | null>(null);
  const cancelPhaseSeedDrag = () => { phaseSeedDrag.current = null; setPhaseSeedPreview(null); };
  const parameterKey = graph2DParameterSessionKey(document);
  const [parameterPreview, setParameterPreview] = useState<{ key: string; values: Record<string, number> } | null>(null);
  const parameterPreviewActive = parameterPreview?.key === parameterKey;
  const sampledDocument = useMemo(() => {
    const parameterDocument = parameterPreview?.key === parameterKey ? previewGraph2DParameterValues(document, parameterPreview.values) : document;
    if (!phaseSeedPreview || phaseSeedDrag.current?.documentId !== document.identity.id) return parameterDocument;
    try { return previewGraph2DPhaseSeed(parameterDocument, phaseSeedPreview.objectId, phaseSeedPreview.index, phaseSeedPreview.point); }
    catch { return parameterDocument; }
  }, [document, parameterKey, parameterPreview, phaseSeedPreview]);
  const [parameterEpoch, setParameterEpoch] = useState(0);
  const cancelParameter = () => { setParameterPreview(null); setParameterEpoch(value => value + 1); };
  const [destination, setDestination] = useState<MobileGraphDestination>("Graph");
  const [presentation, setPresentation] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const setPresentationMode = (active: boolean) => { setPresentation(active); onPresentationChange?.(active); };
  useEffect(() => () => onPresentationChange?.(false), [onPresentationChange]);
  const routeTool = (tool: Graph2DTool) => {
    const selected = document.source.objects.find(o => o.id === document.selection.objectId);
    const reason = mobileGraphToolUnavailable(document, tool, selected?.kind !== "point-series" || !!tableStore.resolve(selected.table));
    if (reason) { setError(reason); return; }
    cancel(); cancelParameter();
    if (tool === "move" || tool === "probe") { setDestination("Graph"); setError(tool === "probe" ? "Tap a curve to commit a probe." : "Drag to move; tap a curve to select."); return; }
    if (tool === "slider") { setDestination("Parameters"); return; }
    if (tool === "tangent") {
      const draft = mobileGraphTangentDraft(document, analysisDraft);
      setAnalysisDraft(draft); setDestination("Analyze"); setOverlays(current => ({ ...current, tangent: true }));
      try { setAnalysis(runMobileGraphAnalysis(document, draft)); setError(""); }
      catch (caught) { setAnalysis(null); setError((caught as Error).message); }
      return;
    }
    setAnalysisDraft({ ...analysisDraft, kind: tool === "roots" || tool === "extrema" ? "features" : tool === "regression" ? "regression-linear" : tool,
      objectId: selected!.id, x: String(document.selection.probe?.x ?? 0), secondId: document.source.objects.find(o => o.kind === "explicit-cartesian" && o.id !== selected!.id)?.id ?? "" });
    setDestination("Analyze"); setError("");
  };
  const window = useWindowDimensions();
  const [frame, setFrame] = useState({ width: window.width, height: window.height });
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  const screen = Dimensions.get("screen");
  const layout = mobileGraphLayout({ ...frame, fontScale: window.fontScale, screenWidth: screen.width, screenHeight: screen.height });
  const compactLandscape = layout.compactLandscape && !presentation;
  const compactActions = layout.compactActions && !presentation;
  useEffect(() => setMoreOpen(false), [compactActions]);
  const panelDestination = presentation ? null : mobileGraphPanelDestination(destination, layout.split);
  const fullPanel = !layout.split && !!panelDestination && (compactLandscape || keyboardVisible);
  const [overlays, setOverlays] = useState(MOBILE_GRAPH_DEFAULT_OVERLAYS);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<MobileGraphEditor | null>(null);
  const visibleError = (panelDestination === "Functions" && editor) || panelDestination === "Analyze" ? "" : error;
  const [advanced, setAdvanced] = useState<MobileGraphAdvancedEditor | null>(null);
  const [analysisDraft, setAnalysisDraft] = useState(() => mobileGraphAnalysisDraft(document));
  const [analysis, setAnalysis] = useState<MobileGraphRegressionAnalysis | null>(null);
  const [analysisPending, setAnalysisPending] = useState<number | null>(null);
  const analysisGeneration = useRef(0);
  const activeFit = useRef<{ token: number; timer: ReturnType<typeof setTimeout> | null; job: Graph2DSplineRegressionJob | Graph2DPolynomialRegressionJob | Graph2DExponentialRegressionJob | Graph2DLogisticRegressionJob;
    sourceKey: string; draftHash: string; progressBucket: number } | null>(null);
  const sourceKey = `${document.identity.id}|${document.identity.revision}|${document.identity.structuralHash}`;
  const sourceKeyRef = useRef(sourceKey); sourceKeyRef.current = sourceKey;
  const draftHash = mobileGraphAnalysisInputHash(analysisDraft);
  const draftHashRef = useRef(draftHash); draftHashRef.current = draftHash;
  const cancelFit = (announce = false) => {
    const active = activeFit.current;
    if (!active) return;
    analysisGeneration.current++;
    if (active.timer) clearTimeout(active.timer);
    active.job.cancel(); activeFit.current = null; setAnalysisPending(null);
    if (announce) setError("Fit cancelled. No new result was published.");
  };
  const runAnalysis = () => {
    cancel(); cancelFit(false);
    const analysisStartedAt = Date.now();
    try {
      const object = document.source.objects.find(o => o.id === analysisDraft.objectId);
      const rows = object?.kind === "point-series" ? tableStore.resolve(object.table) : null;
      if (!analysisDraft.kind.startsWith("regression-")) {
        setAnalysis(runMobileGraphAnalysis(document, analysisDraft, rows)); setError(""); return;
      }
      const job = analysisDraft.kind === "regression-spline" ?
        createGraph2DSplineRegressionJob({ document, objectId: analysisDraft.objectId, rows,
          smoothing: mobileGraphSplineSmoothness(analysisDraft) }) : analysisDraft.kind === "regression-exponential" ?
        createGraph2DExponentialRegressionJob({ document, objectId: analysisDraft.objectId, rows,
          initial: mobileGraphExponentialInitial(analysisDraft) }) : analysisDraft.kind === "regression-logistic" ?
        createGraph2DLogisticRegressionJob({ document, objectId: analysisDraft.objectId, rows,
          initial: mobileGraphLogisticInitial(analysisDraft) }) :
        createGraph2DPolynomialRegressionJob({ document, objectId: analysisDraft.objectId, rows,
          model: analysisDraft.kind === "regression-linear" ? "linear" : analysisDraft.kind === "regression-quadratic" ? "quadratic" :
            analysisDraft.kind === "regression-cubic" ? "cubic" : "quartic" });
      const token = ++analysisGeneration.current, sourceAtStart = sourceKey, draftAtStart = draftHash, draft = analysisDraft;
      const active = { token, timer: null as ReturnType<typeof setTimeout> | null, job,
        sourceKey: sourceAtStart, draftHash: draftAtStart, progressBucket: 0 };
      activeFit.current = active; setAnalysisPending(0); setError("");
      const advance = () => {
        active.timer = null;
        if (activeFit.current !== active) return;
        if (sourceKeyRef.current !== sourceAtStart || draftHashRef.current !== draftAtStart) { cancelFit(false); return; }
        try {
          if (job.advance(draft.kind === "regression-exponential" || draft.kind === "regression-logistic" ? 1 : draft.kind === "regression-spline" ? 128 : 2048)) {
            const result = mobileGraphRegressionResult(draft, job.result());
            activeFit.current = null; setAnalysisPending(null); setAnalysis(result); setError("");
            console.info(`MATH3D_DEVICE_METRIC fit-publish durationMs=${Date.now() - analysisStartedAt} model=${draft.kind} rows=${rows?.length ?? 0}`);
          } else {
            const bucket = Math.floor(job.progress * 20);
            if (bucket !== active.progressBucket) { active.progressBucket = bucket; setAnalysisPending(job.progress); }
            active.timer = setTimeout(advance, 0);
          }
        } catch (caught) {
          activeFit.current = null; setAnalysisPending(null); setError((caught as Error).message);
        }
      };
      active.timer = setTimeout(advance, 50);
    } catch (caught) { setError((caught as Error).message); }
  };
  const viewport = preview ?? document.display.viewport;
  const guided = getGraph2DGuidedDocumentGuidance(document);
  const cancel = () => { gesture.current.cancel(); setPreview(null); cancelPointDrag(); cancelPhaseSeedDrag(); };
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => { if (state !== "active") { cancel(); cancelFit(false); setParameterPreview(null); } });
    return () => { listener.remove(); gesture.current.cancel(); const active = activeFit.current;
      if (active) { if (active.timer) clearTimeout(active.timer); active.job.cancel(); activeFit.current = null; } };
  }, []);
  useEffect(() => { const active = activeFit.current;
    if (active && (active.sourceKey !== sourceKey || active.draftHash !== draftHash || destination !== "Analyze")) cancelFit(false);
  }, [sourceKey, draftHash, destination]);
  const sampling = useMobileGraphSampling(sampledDocument, viewport, size, !!preview || !!phaseSeedPreview,
    // A completed analysis remains source-linked while Android's document picker backgrounds the app.
    // In-flight fits are cancelled above; source/draft identity still gates display and publication.
    () => { setParameterPreview(null); }, parameterPreviewActive || phaseSeedPreview ? document.identity : undefined, tableStore);
  const { series, budget } = sampling;
  const selectedPhase = series.find(item => item.objectId === document.selection.objectId &&
    "kind" in item.artifact && item.artifact.kind === "phase-portrait")?.artifact as Graph2DPhasePortraitArtifact | undefined;
  const selectedPhaseObject = document.source.objects.find(item => item.id === document.selection.objectId && item.kind === "phase-portrait");
  const selectedTimeOde = series.find(item => item.objectId === document.selection.objectId &&
    "kind" in item.artifact && item.artifact.kind === "time-ode")?.artifact as Graph2DTimeOdeArtifact | undefined;
  const selectedTimeOdeObject = document.source.objects.find(item => item.id === document.selection.objectId && item.kind === "time-ode");
  const highlightedPhaseSeed = selectedPhaseObject?.kind === "phase-portrait" &&
    selectedPhaseSeed?.objectId === selectedPhaseObject.id ? selectedPhaseObject.seeds[selectedPhaseSeed.index] : null;
  const pointPreviewDocument = useMemo(() => {
    if (!pointDragPreview || pointDrag.current?.documentId !== document.identity.id) return null;
    try { return previewGraph2DConstrainedPoint(document, pointDragPreview.id, pointDragPreview.parameter); }
    catch { return null; }
  }, [document, pointDragPreview]);
  const pointPreviewConstructions = useMemo(() => pointPreviewDocument ? resolveGraph2DConstructions(pointPreviewDocument) : null,
    [pointPreviewDocument]);
  const constructions = parameterPreviewActive ? null : pointPreviewConstructions ?? sampling.constructions;
  useEffect(() => { if (pointDrag.current && (pointDrag.current.sourceHash !== document.identity.structuralHash ||
    pointDrag.current.documentId !== document.identity.id)) cancelPointDrag(); },
    [document.identity.id, document.identity.structuralHash]);
  useEffect(() => { if (phaseSeedDrag.current && (phaseSeedDrag.current.sourceHash !== document.identity.structuralHash ||
    phaseSeedDrag.current.documentId !== document.identity.id)) cancelPhaseSeedDrag();
    const placingObject = document.source.objects.find(item => item.id === phaseSeedPlacement);
    if (phaseSeedPlacement && (document.selection.objectId !== phaseSeedPlacement ||
      placingObject?.kind !== "phase-portrait" || placingObject.seeds.length >= 8 ||
      !document.display.objects.find(item => item.objectId === phaseSeedPlacement)?.visible)) setPhaseSeedPlacement(null);
  }, [document.identity.id, document.identity.structuralHash, document.selection.objectId, document.display.objects, phaseSeedPlacement]);
  const geometry = useMemo(() => mobileGraphAdvancedGeometry(series, viewport, size, budget), [series, viewport, size, budget.fills, budget.markers]);
  const lines = useMemo(() => projectMobileGraphLines(geometry.boundaries, viewport, size, document.selection.objectId, budget.lines), [geometry, viewport, size, document.selection.objectId, budget.lines]);
  const continuationLines = useMemo(() => viewport.continuation ? projectMobileGraphLines(series.filter(item => item.continuation).map(item => ({ ...item,
    artifact: item.continuation!, style: { ...item.style, lineStyle: "dotted" } })), viewport, size, null, Math.max(0, budget.lines - lines.length)) : [], [series, viewport, size, budget.lines, lines.length]);
  const ticks = useMemo(() => projectMobileGraphGrid(document.display.axes, viewport, size), [document.display.axes, viewport, size]);
  const bounds = resolveGraph2DViewport(viewport, size);
  const probe = parameterPreviewActive ? null : document.selection.probe;
  const marker = probe ? graph2DWorldToScreen(viewport, size, probe) : null;
  const analysisCurrent = !parameterPreviewActive && !!analysis && isMobileGraphAnalysisCurrent(analysis, document, analysisDraft);
  const regressionLines = useMemo(() => analysisCurrent && analysis?.regression && document.display.objects.find(s => s.objectId === analysis.regression!.objectId)?.visible ?
    projectMobileGraphLines(graph2DRegressionOverlaySeries(analysis.regression), viewport, size, null, Math.max(0, budget.lines - lines.length - continuationLines.length)) : [],
    [analysis, analysisCurrent, document.display.objects, viewport, size, budget.lines, lines.length, continuationLines.length]);
  const history = adapter.history();
  const commit = (action: () => Graph2DDocument | null) => {
    cancel(); try { const next = action(); if (next) onChange(next); setError(""); return true; }
    catch (caught) { setError((caught as Error).message); return false; }
  };
  const tap = (screen: { x: number; y: number }) => commit(() => {
    if (!sampling.ready || parameterPreviewActive) throw new TypeError("Graph updating/previewing; apply or cancel and wait before probing.");
    const picked = pickGraph2DProbe({ document, series, viewport: document.display.viewport, size, screen,
      previous: document.selection, radiusPx: mobileGraphProbeRadius(size.width) });
    if (picked.selection.probe) onHaptic?.();
    return adapter.commitSelection(picked.selection);
  });
  const finish = (event: GestureResponderEvent) => {
    const seedDrag = phaseSeedDrag.current;
    if (seedDrag) {
      const released = event.nativeEvent.changedTouches.find(touch => touch.identifier === seedDrag.touchId);
      if (released && (seedDrag.moved || Math.hypot(released.locationX - seedDrag.x, released.locationY - seedDrag.y) >= 4)) {
        const point = graph2DPhaseSeedAtScreen(document, seedDrag.objectId, document.display.viewport, size,
          { x: released.locationX, y: released.locationY }, "drag");
        if (point) { seedDrag.point = point; seedDrag.moved = true; }
      }
      cancelPhaseSeedDrag();
      if (seedDrag.moved && seedDrag.sourceHash === document.identity.structuralHash &&
          seedDrag.documentId === document.identity.id &&
          Math.hypot(seedDrag.point.x - seedDrag.start.x, seedDrag.point.y - seedDrag.start.y) > 1e-9)
        commit(() => adapter.commitScene(applyGraph2DAuthoring(document,
          graph2DPhaseSeedAction(document, seedDrag.objectId, seedDrag.index, seedDrag.point)), "edit-phase-portrait"));
      return;
    }
    const dragged = pointDrag.current;
    if (dragged) {
      const released = event.nativeEvent.changedTouches.find(touch => touch.identifier === dragged.touchId);
      if (released && (dragged.moved || Math.hypot(released.locationX - dragged.x, released.locationY - dragged.y) >= 4)) {
        dragged.moved = true;
        const projection = projectGraph2DConstrainedPoint(document, dragged.id, document.display.viewport, size,
          { x: released.locationX, y: released.locationY }, dragged.parameter);
        if (projection) dragged.parameter = projection.parameter;
      }
      cancelPointDrag();
      const definition = document.source.constructions?.objects.find(item => item.id === dragged.id);
      if (dragged.moved && dragged.sourceHash === document.identity.structuralHash &&
          dragged.documentId === document.identity.id && definition?.kind === "point-on-curve" &&
          Math.abs(dragged.parameter - dragged.start) > 1e-9) {
        commit(() => adapter.commitConstruction({ type: "update", object: { ...definition,
          anchor: { ...definition.anchor, value: dragged.parameter } } }));
      }
      return;
    }
    const result = gesture.current.finish(sourceKey); setPreview(null);
    if (result.viewport) commit(() => adapter.commitViewport(result.viewport!));
    else if (result.tap) {
      if (phaseSeedPlacement && sampling.ready && !parameterPreviewActive && !graph2DHasLogScale(viewport)) {
        const point = graph2DPhaseSeedAtScreen(document, phaseSeedPlacement, document.display.viewport, size, result.tap, "place");
        if (point && commit(() => adapter.commitScene(applyGraph2DAuthoring(document,
          graph2DPhaseSeedAction(document, phaseSeedPlacement, null, point)), "edit-phase-portrait"))) {
          setPhaseSeedPlacement(null); onHaptic?.();
        } else if (!point) setError("Tap inside the selected phase portrait domain to place an initial point.");
      } else tap(result.tap);
    }
  };
  const beginPointOrPan = (event: GestureResponderEvent) => {
    cancelParameter();
    const activeTouches = touches(event);
    if (activeTouches.length === 1 && sampling.ready && !parameterPreviewActive && sampling.constructions) {
      const touch = activeTouches[0]!;
      const nearest = sampling.constructions.objects.filter(item => item.kind === "point-on-curve" &&
        item.state === "ready" && item.style.visible && item.point).map(item => {
        const screen = graph2DWorldToScreen(document.display.viewport, size, item.point!);
        return { item, distance: Math.hypot(screen.x - touch.x, screen.y - touch.y) };
      }).filter(item => item.distance <= 22).sort((a, b) => a.distance - b.distance)[0];
      const definition = nearest && document.source.constructions?.objects.find(item => item.id === nearest.item.id);
      if (definition?.kind === "point-on-curve") {
        gesture.current.cancel(); setPreview(null);
        pointDrag.current = { id: definition.id, touchId: touch.id, x: touch.x, y: touch.y,
          start: definition.anchor.value, parameter: definition.anchor.value, moved: false,
          sourceHash: document.identity.structuralHash, documentId: document.identity.id };
        return;
      }
    }
    if (activeTouches.length === 1 && sampling.ready && !parameterPreviewActive && !graph2DHasLogScale(viewport) &&
        selectedPhaseObject?.kind === "phase-portrait" && document.display.objects.find(item =>
          item.objectId === selectedPhaseObject.id)?.visible) {
      const touch = activeTouches[0]!;
      const nearest = selectedPhaseObject.seeds.map((seed, index) => ({ seed, index,
        distance: Math.hypot(graph2DWorldToScreen(viewport, size, seed).x - touch.x,
          graph2DWorldToScreen(viewport, size, seed).y - touch.y) }))
        .filter(item => item.distance <= 22).sort((a, b) => a.distance - b.distance)[0];
      if (nearest) {
        gesture.current.cancel(); setPreview(null); setSelectedPhaseSeed({ objectId: selectedPhaseObject.id, index: nearest.index });
        phaseSeedDrag.current = { objectId: selectedPhaseObject.id, index: nearest.index, touchId: touch.id,
          x: touch.x, y: touch.y, start: nearest.seed, point: nearest.seed, moved: false,
          sourceHash: document.identity.structuralHash, documentId: document.identity.id };
        return;
      }
    }
    gesture.current.begin(document.display.viewport, size, activeTouches, sourceKey);
  };
  const movePointOrPan = (event: GestureResponderEvent) => {
    const activeTouches = touches(event);
    const seedDrag = phaseSeedDrag.current;
    const dragged = pointDrag.current;
    if ((seedDrag || dragged) && activeTouches.length !== 1) {
      cancelPointDrag(); cancelPhaseSeedDrag();
      gesture.current.beginPinch(document.display.viewport, size, activeTouches, sourceKey);
      setPreview(null);
      return;
    }
    if (seedDrag) {
      if (activeTouches[0]!.id !== seedDrag.touchId) { cancelPhaseSeedDrag(); return; }
      const touch = activeTouches[0]!;
      if (!seedDrag.moved && Math.hypot(touch.x - seedDrag.x, touch.y - seedDrag.y) < 4) return;
      const point = graph2DPhaseSeedAtScreen(document, seedDrag.objectId, document.display.viewport, size, touch, "drag");
      if (point) { seedDrag.point = point; seedDrag.moved = true;
        setPhaseSeedPreview({ objectId: seedDrag.objectId, index: seedDrag.index, point }); }
      return;
    }
    if (!dragged) { try { setPreview(gesture.current.update(activeTouches)); } catch { cancel(); } return; }
    if (activeTouches[0]!.id !== dragged.touchId) { cancelPointDrag(); return; }
    const touch = activeTouches[0]!;
    if (!dragged.moved && Math.hypot(touch.x - dragged.x, touch.y - dragged.y) < 4) return;
    dragged.moved = true;
    const projection = projectGraph2DConstrainedPoint(document, dragged.id, document.display.viewport, size,
      touch, dragged.parameter);
    if (projection) { dragged.parameter = projection.parameter;
      setPointDragPreview({ id: dragged.id, parameter: projection.parameter }); }
  };
  const fit = (mode: "selection" | "all") => {
    if (!sampling.ready || parameterPreviewActive) { setError("Wait for sampling and apply or cancel parameter preview before Fit."); return; }
    const bounds = graph2DSceneFitBounds(series, constructions, mode, document.selection.objectId);
    if (!bounds) { setError(mode === "selection" ? "Select a curve with finite samples first." : "No finite visible content to fit."); return; }
    commit(() => adapter.commitViewport(fitGraph2DViewport(bounds, size, viewport.aspect, .12, viewport)));
  };
  const fitConstruction = (id: string) => {
    const bounds = graph2DConstructionFitBounds(constructions, id);
    if (!bounds) { setError("Construction is unavailable for Fit."); return; }
    commit(() => adapter.commitViewport(fitGraph2DViewport(bounds, size, viewport.aspect, .12, viewport)));
  };
  const axis = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const line = clipMobileGraphLine(graph2DWorldToScreen(viewport, size, a), graph2DWorldToScreen(viewport, size, b), size);
    return line ? <Line {...line} color="#64748b" width={1.5} /> : null;
  };
  const button = (label: string, action: () => void, disabled = false, compact = false, expanded?: boolean) => <Pressable key={label} accessibilityRole="button"
    accessibilityLabel={label} accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={action} style={[s.button, compact && s.toolbarButton]}>
    <Text style={{ color: disabled ? "#94a3b8" : "#1d4ed8", fontSize: compact ? 12 : 14, textAlign: compact ? "center" : "left" }}>{label}</Text></Pressable>;
  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.root} testID="mobile-graphs-workspace"
    onLayout={(event) => { const { width, height } = event.nativeEvent.layout; if (width > 0 && height > 0)
      setFrame((current) => current.width === width && current.height === height ? current : { width, height }); }}>
    {presentation ? <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Text style={[s.title, { flex: 1 }]} numberOfLines={1}>Presentation · {document.metadata.title}</Text>
      {button("Exit presentation", () => setPresentationMode(false))}
    </View> : <View style={{ flexDirection: "row", alignItems: "center", flexWrap: compactActions ? "wrap" : "nowrap" }}><Text style={[s.title, { flex: 1, minWidth: 0 }]} numberOfLines={1}>{document.metadata.title}</Text>
      {onGallery && button("Gallery", () => {
        cancel(); cancelParameter();
        if (editor || advanced) { setError("Save or cancel the current function edit before opening Gallery."); return; }
        onGallery();
      })}
      {button("Display", () => { cancel(); cancelParameter(); setMoreOpen(false); setDestination(destination === "Display" ? "Graph" : "Display"); })}
      {compactActions && button("More", () => setMoreOpen(value => !value), false, false, moreOpen)}</View>}
    {!presentation && withheldScientificRows.length > 0 &&
      <Text accessibilityLiveRegion="polite" testID="mobile-scientific-rows-withheld"
        style={s.readout}>Values withheld for {withheldScientificRows.length} source-linked scientific {withheldScientificRows.length === 1 ? "row" : "rows"}. Mobile has not verified the pinned source for these rows; the saved recipes and IDs remain available.</Text>}
    {!presentation && <>{!compactActions && <View style={s.toolbar}>
      {button("Fit selection", () => fit("selection"), !document.selection.objectId, true)}
      {button("Fit all", () => fit("all"), false, true)}
      {button("Reset view", () => commit(() => adapter.commitViewport(GRAPH2D_DEFAULT_VIEWPORT)), false, true)}
      {button("More", () => setMoreOpen(value => !value), false, true, moreOpen)}
    </View>}{moreOpen && <ScrollView style={{ maxHeight: compactLandscape ? 96 : 140 }} contentContainerStyle={s.moreActions}>
      {compactActions && <>
        {button("Fit selection", () => { fit("selection"); setMoreOpen(false); }, !document.selection.objectId)}
        {button("Fit all", () => { fit("all"); setMoreOpen(false); })}
        {button("Reset view", () => { commit(() => adapter.commitViewport(GRAPH2D_DEFAULT_VIEWPORT)); setMoreOpen(false); })}
      </>}
      {button("Present", () => { cancel(); cancelParameter(); if (editor || advanced) { setError("Save or cancel the function edit before presenting."); return; } setDestination("Graph"); setPresentationMode(true); setMoreOpen(false); })}
      {button("Parameters", () => { cancel(); cancelParameter(); setDestination(destination === "Parameters" ? "Graph" : "Parameters"); setMoreOpen(false); })}
      {button("Tools", () => { cancel(); cancelParameter(); setDestination(destination === "Tools" ? "Graph" : "Tools"); setMoreOpen(false); })}
      {button("Parameter cards", () => { cancel(); cancelParameter(); setDestination(destination === "Cards" ? "Graph" : "Cards"); setMoreOpen(false); })}
      {button("Export", () => { cancel(); cancelParameter(); if (editor || advanced) { setError("Save or cancel the function edit before exporting."); return; } setDestination(destination === "Export" ? "Graph" : "Export"); setMoreOpen(false); })}
      {button("Undo", () => commit(() => adapter.undo()), history.undoDepth === 0)}
      {button("Redo", () => commit(() => adapter.redo()), history.redoDepth === 0)}
      {button(saving ? "Saving…" : "Save", () => { setSaving(true); void onSave().finally(() => setSaving(false)); }, saving)}
    </ScrollView>}</>}
    <View style={[s.workspace, layout.split && s.split]} testID={layout.split ? "mobile-graph-split-pane" : "mobile-graph-phone-layout"}>
    <View style={[s.graphPane, layout.split && { minWidth: layout.graphMinWidth }, fullPanel && s.compactHiddenGraph]}>
    <View style={s.plot} testID="mobile-graph-plot" accessibilityLabel={document.source.objects.some(object => object.kind === "time-ode") ?
      "Graph plot with a time-dependent ODE. Time t is horizontal and state x is vertical. Initial value is marked. Backward path is dashed; forward path is solid. Use Analyze for each stop reason. Drag to pan and pinch to zoom." :
      "Graph plot. Drag marked phase portrait initial points to update orbits, drag saved points along curves, drag elsewhere to pan, pinch to zoom, tap to probe or place an armed initial point."}
      onLayout={(event) => { const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) { cancel(); setSize({ width, height }); } }}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderGrant={beginPointOrPan}
      onResponderStart={movePointOrPan}
      onResponderMove={movePointOrPan}
      onResponderEnd={(event) => { if (event.nativeEvent.touches.length) movePointOrPan(event); }}
      onResponderRelease={finish} onResponderTerminate={cancel} onResponderTerminationRequest={() => true}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {geometry.fills.map((rect, index) => <View key={`region${index}`} style={{ position: "absolute", ...rect, backgroundColor: rect.color, opacity: 0.18 }} />)}
        {!graph2DHasLogScale(viewport) && overlays.area && analysisCurrent && analysis && document.display.objects.find((style) => style.objectId === analysisDraft.objectId)?.visible &&
          mobileGraphAreaRects(analysis, viewport, size, budget.fills).map((rect, index) => <View key={`area${index}`} style={{ position: "absolute", ...rect, backgroundColor: rect.color, opacity: 0.5 }} />)}
        {document.display.axes.x && axis({ x: bounds.xMin, y: 0 }, { x: bounds.xMax, y: 0 })}
        {document.display.axes.y && axis({ x: 0, y: bounds.yMin }, { x: 0, y: bounds.yMax })}
        {ticks.lines.map((line, index) => <Line key={`grid${index}`} {...line} />)}
        {(document.display.axes.grid || document.display.axes.labels) && ticks.x.map((x) => {
          const point = graph2DWorldToScreen(viewport, size, { x, y: 0 });
          return <React.Fragment key={`x${x}`}>
            {document.display.axes.labels && <Text style={{ position: "absolute", fontSize: 10, left: Math.max(0, Math.min(size.width - 26, point.x + 2)),
              top: size.height - 14 }}>{Number(x.toPrecision(3))}</Text>}</React.Fragment>;
        })}
        {(document.display.axes.grid || document.display.axes.labels) && ticks.y.map((y) => {
          const point = graph2DWorldToScreen(viewport, size, { x: 0, y });
          return <React.Fragment key={`y${y}`}>
            {document.display.axes.labels && <Text style={{ position: "absolute", fontSize: 10, left: 2,
              top: Math.max(0, Math.min(size.height - 14, point.y + 2)) }}>{Number(y.toPrecision(3))}</Text>}</React.Fragment>;
        })}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: .35 }]}>{continuationLines.map((line, index) => <Line key={`continuation${index}`} {...line} />)}</View>
        {lines.map((line, index) => <Line key={index} {...line} />)}
        {constructions?.objects.filter(item => item.kind !== "curvature" && item.state === "ready" && item.style.visible).map(item => {
          if (item.roots) return <React.Fragment key={item.id}>
            {item.roots.map(root => {
              const screen = graph2DWorldToScreen(viewport, size, root);
              return Number.isFinite(screen.x) && Number.isFinite(screen.y) ?
                <View key={root.x} pointerEvents="none" style={{ position: "absolute", left: screen.x - 5, top: screen.y - 5,
                  width: 10, height: 10, borderRadius: 5, borderColor: "white", borderWidth: 1, backgroundColor: item.style.color }} /> : null;
            })}
          </React.Fragment>;
          if (!item.point) return null;
          if (item.circle) {
            if (graph2DHasLogScale(viewport)) return null;
            const center = graph2DWorldToScreen(viewport, size, item.circle.center);
            const xEdge = graph2DWorldToScreen(viewport, size, { x: item.circle.center.x + item.circle.radius, y: item.circle.center.y });
            const yEdge = graph2DWorldToScreen(viewport, size, { x: item.circle.center.x, y: item.circle.center.y + item.circle.radius });
            const rx = Math.abs(xEdge.x - center.x), ry = Math.abs(yEdge.y - center.y);
            if (![center.x, center.y, rx, ry].every(Number.isFinite) || rx <= 0 || ry <= 0 ||
                center.x + rx < 0 || center.x - rx > size.width || center.y + ry < 0 || center.y - ry > size.height) return null;
            const segments = [];
            for (let index = 0; index < 96; index++) {
              if ((item.style.lineStyle === "dashed" && index % 8 >= 5) ||
                  (item.style.lineStyle === "dotted" && index % 6 >= 2)) continue;
              const a = { x: center.x + rx * Math.cos(index * Math.PI / 48), y: center.y + ry * Math.sin(index * Math.PI / 48) };
              const b = { x: center.x + rx * Math.cos((index + 1) * Math.PI / 48), y: center.y + ry * Math.sin((index + 1) * Math.PI / 48) };
              const clipped = clipMobileGraphLine(a, b, size);
              if (clipped) segments.push(<Line key={index} {...clipped} color={item.style.color} width={item.style.lineWidth} />);
            }
            const anchor = graph2DWorldToScreen(viewport, size, item.point!);
            const radiusLine = clipMobileGraphLine(center, anchor, size);
            return <React.Fragment key={item.id}>{segments}
              {radiusLine && <Line {...radiusLine} color={item.style.color} width={1.5} />}
              <View pointerEvents="none" testID={`mobile-graph-construction-center-${item.id}`}
                style={{ position: "absolute", left: center.x - 5, top: center.y - 5, width: 10, height: 10,
                  borderRadius: 5, borderWidth: 2, borderColor: item.style.color, backgroundColor: "white" }} />
            </React.Fragment>;
          }
          if (item.direction) {
            if (graph2DHasLogScale(viewport)) return null;
            const clipped = clipGraph2DLineOverlay({ artifactId: item.id, kind: item.kind === "normal" ? "normal" : "tangent",
              source: constructions.source, probeGeneration: constructions.generationKey, objectId: item.sourceObjectId,
              anchor: item.point!, direction: item.direction }, viewport, size);
            if (!clipped) return null;
            const vector = projectGraph2DConstructionVector(viewport, size, item.point!, item.direction);
            return <React.Fragment key={item.id}>
              <Line a={graph2DWorldToScreen(viewport, size, clipped[0])}
                b={graph2DWorldToScreen(viewport, size, clipped[1])} color={item.style.color} width={item.style.lineWidth} />
              {vector && <React.Fragment>
                <Line a={vector.start} b={vector.tip} color={item.style.color} width={Math.max(2, item.style.lineWidth)} />
                <Line a={vector.left} b={vector.tip} color={item.style.color} width={Math.max(2, item.style.lineWidth)} />
                <Line a={vector.right} b={vector.tip} color={item.style.color} width={Math.max(2, item.style.lineWidth)} />
                <Text testID={`mobile-graph-construction-vector-${item.id}`}
                  style={{ position: "absolute", left: vector.label.x - 7, top: vector.label.y - 9, width: 14,
                    color: item.style.color, fontSize: 12, fontWeight: "700", textAlign: "center" }}>
                  {item.kind === "normal" ? "N" : "T"}
                </Text>
              </React.Fragment>}
            </React.Fragment>;
          }
          const screen = graph2DWorldToScreen(viewport, size, item.point!);
          return Number.isFinite(screen.x) && Number.isFinite(screen.y) ? <View key={item.id} testID={`mobile-graph-construction-${item.id}`}
            style={{ position: "absolute", left: screen.x - 6, top: screen.y - 6, width: 12, height: 12,
              borderRadius: 6, borderWidth: item.style.lineWidth, borderColor: item.style.color, backgroundColor: "white" }} /> : null;
        })}
        {regressionLines.map((line, index) => <Line key={`regression${index}`} {...line} />)}
        {geometry.points.map((point, index) => <View key={`data${index}`} style={{ position: "absolute", left: point.x - 3, top: point.y - 3,
          width: 6, height: 6, borderRadius: 3, borderWidth: point.open ? 1 : 0, borderColor: point.color, backgroundColor: point.open ? "white" : point.color }} />)}
        {!graph2DHasLogScale(viewport) && overlays.tangent && analysis && analysisCurrent && analysis.overlays.filter((overlay) =>
          document.display.objects.find((style) => style.objectId === overlay.objectId)?.visible).map((overlay) => {
          const points = clipGraph2DLineOverlay(overlay, viewport, size);
          return points && <Line key={overlay.artifactId} a={graph2DWorldToScreen(viewport, size, points[0])}
            b={graph2DWorldToScreen(viewport, size, points[1])} color="#b45309" width={2} />;
        })}
        {overlays.features && analysis && analysisCurrent && (analysis.kind === "features" || analysis.kind === "intersections") && analysis.rows.filter((row) =>
          row.probe && document.display.objects.find((style) => style.objectId === row.probe!.objectId)?.visible).slice(0, budget.markers).map((row, index) => {
          const point = graph2DWorldToScreen(viewport, size, row.probe!);
          return point.x >= 0 && point.x <= size.width && point.y >= 0 && point.y <= size.height ? <View key={`feature${index}`} style={{ position: "absolute",
            left: point.x - 4, top: point.y - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: "#9333ea" }} /> : null;
        })}
        {(parameterPreviewActive ? [] : projectGraph2DProbeMarkers({ ...document, display: { ...document.display, viewport } }, size)).map(({ probe, point, text, label }) =>
          <React.Fragment key={probe.id}><View style={{ position: "absolute", left: point.x - 5, top: point.y - 5, width: 10, height: 10, borderRadius: 5, backgroundColor: "#b45309" }} />
            {label && <Text numberOfLines={1} style={{ position: "absolute", left: label.x, top: label.y, width: label.width, height: 20, fontSize: 11, backgroundColor: "white" }}>{text}</Text>}
          </React.Fragment>)}
        {marker && marker.x >= 0 && marker.x <= size.width && marker.y >= 0 && marker.y <= size.height &&
          <View style={{ position: "absolute", left: marker.x - 7, top: marker.y - 7, width: 14, height: 14,
            borderRadius: 7, borderWidth: 2, borderColor: "#0f172a", backgroundColor: "#fff" }} />}
        {phaseSeedPreview && (() => { const point = graph2DWorldToScreen(viewport, size, phaseSeedPreview.point);
          return <View style={{ position: "absolute", left: point.x - 7, top: point.y - 7, width: 14, height: 14,
            borderRadius: 7, borderWidth: 2, borderColor: "#f97316", backgroundColor: "#fff" }} />; })()}
        {highlightedPhaseSeed && (() => {
          const point = graph2DWorldToScreen(viewport, size, highlightedPhaseSeed);
          return <View pointerEvents="none" style={{ position: "absolute", left: point.x - 11, top: point.y - 11,
            width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: "#f97316" }} />;
        })()}
      </View>
      {!document.source.objects.length && <Text pointerEvents="none" style={s.empty}>Empty graph. Open Functions to add a graph object, or import a desktop Graph project.</Text>}
    </View>
    {!presentation && (!compactLandscape || probe) && <Text accessibilityLiveRegion="polite" style={s.readout} numberOfLines={2} testID="mobile-graph-probe">{probe ?
      `${document.source.objects.find((object) => object.id === probe.objectId)?.label}: x=${probe.x.toPrecision(6)}, y=${probe.y.toPrecision(6)}${probe.parameter !== undefined ? `, parameter=${probe.parameter.toPrecision(6)}` : ""}${probe.rowId ? `, ${probe.rowId}` : ""}` : "Tap a curve to probe. Tap overlaps again to cycle."}</Text>}
    {/* Fixed status height prevents ready/incomplete changes from resizing and resampling the plot in a loop. */}
    {!presentation && <Text style={[s.readout, { height: (compactLandscape ? 20 : 36) * Math.max(1, window.fontScale) }]} numberOfLines={compactLandscape ? 1 : 2}>{[
      parameterPreviewActive ? "Parameter preview — not saved. Apply or Cancel; committed analysis overlays hidden." : "",
      phaseSeedPreview ? `Initial point preview: (${phaseSeedPreview.point.x.toPrecision(4)}, ${phaseSeedPreview.point.y.toPrecision(4)}). Release to save.` : "",
      phaseSeedPlacement ? "Tap inside the selected phase portrait domain to place an initial point." : "",
      viewport.continuation ? "Light dotted continuation is visual only; not analysed/exported." : "",
      graph2DHasLogScale(viewport) ? "Log axes omit non-positive values. Analysis uses world units; area/tangent overlays hidden." : "",
      !sampling.ready ? sampling.active ? sampling.retained ? "Graph updating; previous samples visible." : "Graph updating…" : "Graph sampling paused in background." : "",
      series.some((item) => item.artifact.diagnostics.some((diagnostic) => diagnostic.code === "missing-table"))
        ? "Point table missing or corrupt. Import its CSV/TSV sidecar to display and analyse it." :
      geometry.truncated || sampling.truncated || lines.length >= budget.lines || series.some((item) => !item.artifact.converged)
        ? series.length > 0 && series.every((item) => item.artifact.segments.length > 0 &&
            item.artifact.diagnostics.length > 0 && item.artifact.diagnostics.every((diagnostic) => diagnostic.code === "sample-limit") &&
            document.source.objects.some((object) => object.id === item.objectId && object.kind === "point-series" && object.mode === "line" &&
              object.table.rowCount > item.artifact.samplesEvaluated))
          ? "Plot downsampled for display. Regression uses all original checked rows."
          : "Approximate/incomplete display. Check Display diagnostics." : "",
    ].filter(Boolean).join(" ")}</Text>}
    {!presentation && (visibleError || sampling.error || message ? <Text accessibilityLiveRegion="polite" numberOfLines={2} style={s.readout}>{visibleError || sampling.error || message}</Text> : null)}
    {!presentation && ticks.warnings.length > 0 && <Text accessibilityLiveRegion="polite" style={s.readout}>{ticks.warnings.join(" ")}</Text>}
    </View>
    {panelDestination && <ScrollView keyboardShouldPersistTaps="handled" style={[s.sheet, layout.split && s.sidePanel, layout.split && { width: layout.panelWidth }, fullPanel && s.compactPanel]}
      accessibilityLabel={`${panelDestination} ${layout.split ? "side panel" : fullPanel ? "panel" : "bottom sheet"}`} testID={`mobile-graph-${panelDestination.toLowerCase()}-sheet`}>
      {panelDestination === "Tools" ? <MobileGraphToolsPanel document={document} rowsAvailable={document.source.objects.every(o => o.id !== document.selection.objectId || o.kind !== "point-series" || !!tableStore.resolve(o.table))} onTool={routeTool} onClose={() => setDestination("Graph")} /> : panelDestination === "Parameters" || panelDestination === "Cards" ? <MobileGraphParametersPanel key={`${parameterKey}:${parameterEpoch}`} document={document} settled={sampling.settled && sampling.phase === "refine"} samplingError={sampling.error}
        compact={panelDestination === "Cards"} onExpand={() => setDestination("Parameters")} onClose={() => { cancelParameter(); setDestination("Graph"); }}
        onPreview={values => { if (values) previewGraph2DParameterValues(document, values); setParameterPreview(values ? { key: parameterKey, values } : null); }}
        onCommit={action => { const next = adapter.commitScene(applyGraph2DAuthoring(document, action), action.type); cancel(); setParameterPreview(null); onChange(next); }} /> :
        panelDestination === "Export" ? <MobileGraphExportPanel pointTables={tableStore} document={document} analysis={analysisCurrent ? analysis : null} draft={analysisDraft} /> : panelDestination === "Display" ? <MobileGraphDisplayPanel document={document} series={series} overlays={overlays} lineCount={lines.length} sampling={sampling}
        onViewport={v => { const next = adapter.commitViewport(v); cancel(); cancelParameter(); onChange(next); }}
        onGrid={axes => { const next = adapter.commitScene(mobileGraphDisplayScene(document, { type: "grid", axes }), "style"); cancel(); cancelParameter(); onChange(next); }}
        onOverlays={setOverlays} onAxis={(key) => commit(() => adapter.commitScene(mobileGraphDisplayScene(document, { type: "axis", key }), "style"))}
        onQuality={(quality) => commit(() => adapter.commitScene(mobileGraphDisplayScene(document, { type: "quality", quality }), "style"))} /> : panelDestination === "Promote" ?
        <MobileGraphPromotionPanel document={document} promotions={promotions} onCreate={onPromotion}
          onLocate={(id) => commit(() => adapter.commitSelection(selectionForGraph2DObject(document, series, id)))} /> : panelDestination === "Functions" ? <MobileGraphFunctionsPanel document={document} editor={editor}
        onEditor={(next) => { setEditor(next); if (error) setError(""); }} validationError={editor ? error : ""}
        advanced={advanced} onAdvanced={setAdvanced}
        onApplyAdvanced={() => { if (!advanced) return; if (commit(() => {
          // Validate using a transient store before any persistent sidecar write or scene command.
          applyMobileGraphAuthoring(document, mobileGraphKindAction(advanced, new Graph2DPointTableStore()));
          const action = mobileGraphKindAction(advanced, tableStore);
          return adapter.commitScene(applyMobileGraphAuthoring(document, action), action.type);
        })) setAdvanced(null); }}
        onPick={() => { const pending = advanced; void pickMobileGraphPointText().then((data) => {
          if (data !== null) setAdvanced((current) => current && current === pending ? { ...current, draft: { ...current.draft, data } } : current);
        }).catch((caught: Error) => setError(caught.message)); }}
        onApply={(action) => commit(() => adapter.commitScene(applyMobileGraphAuthoring(document, action), action.type))}
        onSelect={(id) => commit(() => adapter.commitSelection(selectionForGraph2DObject(document, series, id)))} /> : <><Text style={s.readout}>{mobileGraphCapabilities(document)}</Text>
        <Text style={s.readout}>Probes: evaluated explicit/parametric/polar, interpolated contours, nearest data row. Explicit calculus, polar measurements, and parametric/polar local differentials use source expressions; regression uses original point data. Sampling is approximate.</Text>
        {!!document.source.fieldReferences?.length && <View accessibilityLabel="Saved scientific field references" testID="mobile-graph-field-references">
          <Text style={s.title}>Saved scientific fields</Text>
          {document.source.fieldReferences.map(reference => <View key={reference.id}>
            <Text>{reference.datasetId} · {reference.component} · {reference.shape.join(" × ")}</Text>
            <Text>{reference.axes.map(axis => `${axis.name} (${axis.unit})`).join(" / ")}</Text>
            <Text>Source metadata only. Reverify the original .sscene on desktop before viewing values.</Text>
          </View>)}
        </View>}
        {guided && <View accessibilityLabel={`Guide ${guided.concept.title}`} testID="mobile-graph-guided-panel">
          <Text accessibilityRole="header" style={s.title}>Guide: {guided.concept.title} · {guided.state}</Text>
          {guided.state === "stale" && <Text accessibilityLiveRegion="polite">Source or marker changed. These steps describe the original example; request fresh analysis.</Text>}
          {guided.concept.steps.map((step,index)=><View key={step.heading} style={{ paddingVertical: 8 }}>
            <Text style={s.title}>{index+1}. {step.heading}</Text><Text>{step.explanation}</Text><Text>Try this: {step.tryThis}</Text>
          </View>)}
          <Text>Saved markers are source-linked. Numerical results are computed only when requested and keep their stated limits.</Text>
        </View>}
        {series.some((item) => !item.artifact.converged) && <Text style={s.readout}>Sampling budget reached; unresolved regions are not a proof of absence.</Text>}
        {selectedTimeOdeObject?.kind === "time-ode" && <View accessibilityLabel="Time-dependent ODE integration status" testID="mobile-graph-time-ode-status">
          <Text style={s.title}>x′ = {selectedTimeOdeObject.expression.source}; x({selectedTimeOdeObject.seed.t}) = {selectedTimeOdeObject.seed.x}</Text>
          <Text>Time t is horizontal; state x is vertical. Numerical approximation on linear axes.</Text>
          <Text>Time bounds {selectedTimeOdeObject.domain.min} to {selectedTimeOdeObject.domain.max}; state bounds {selectedTimeOdeObject.stateDomain.min} to {selectedTimeOdeObject.stateDomain.max}.</Text>
          {selectedTimeOde?.backward && <Text accessibilityLabel={`Backward numerical path: ${selectedTimeOde.backward.stop.replace("-", " ")}; last time ${selectedTimeOde.backward.last.t}, state ${selectedTimeOde.backward.last.x}; ${selectedTimeOde.backward.acceptedSteps} accepted and ${selectedTimeOde.backward.rejectedSteps} rejected steps.`}>Backward: {selectedTimeOde.backward.stop}; last ({selectedTimeOde.backward.last.t}, {selectedTimeOde.backward.last.x}); {selectedTimeOde.backward.acceptedSteps} accepted, {selectedTimeOde.backward.rejectedSteps} rejected.</Text>}
          {selectedTimeOde?.forward && <Text accessibilityLabel={`Forward numerical path: ${selectedTimeOde.forward.stop.replace("-", " ")}; last time ${selectedTimeOde.forward.last.t}, state ${selectedTimeOde.forward.last.x}; ${selectedTimeOde.forward.acceptedSteps} accepted and ${selectedTimeOde.forward.rejectedSteps} rejected steps.`}>Forward: {selectedTimeOde.forward.stop}; last ({selectedTimeOde.forward.last.t}, {selectedTimeOde.forward.last.x}); {selectedTimeOde.forward.acceptedSteps} accepted, {selectedTimeOde.forward.rejectedSteps} rejected.</Text>}
          {selectedTimeOde && !selectedTimeOde.forward && <Text>Integration unavailable on logarithmic axes.</Text>}
        </View>}
        {selectedPhase && <View accessibilityLabel="Phase portrait equilibrium analysis" testID="mobile-graph-phase-equilibria">
          <Text style={s.title}>Equilibrium scan · {selectedPhase.analysis.status}</Text>
          {selectedPhaseObject?.kind === "phase-portrait" && <>
            <Text>Field: {selectedPhaseObject.fieldDensity ?? 12} arrows per longest side; x {selectedPhaseObject.fieldUnits?.x || "unitless"}, y {selectedPhaseObject.fieldUnits?.y || "unitless"}, time {selectedPhaseObject.fieldUnits?.time || "unitless"}.</Text>
            <Text>{selectedPhase.fieldSegments.length} sampled arrows. Arrow length indicates median-relative speed.
              {selectedPhase.fieldMagnitudes.length ? ` Speed range ${Math.min(...selectedPhase.fieldMagnitudes).toPrecision(3)}–${Math.max(...selectedPhase.fieldMagnitudes).toPrecision(3)} coordinate units per time unit.` : " No finite nonzero vectors sampled."}</Text>
            <Text>Initial points: {selectedPhaseObject.seeds.length}/8. Drag a marked point to update its orbit.</Text>
            {selectedPhaseObject.seeds.length === 0 && <Text>No initial points. Place one on the graph.</Text>}
            {selectedPhaseObject.seeds.map((seed, index) => {
              const orbit = selectedPhase.orbits[index];
              return <View key={index} style={{ paddingVertical: 5 }} testID={`mobile-graph-phase-seed-${index + 1}`}>
                {button(`Select point ${index + 1} (${seed.x.toPrecision(5)}, ${seed.y.toPrecision(5)})`,
                  () => setSelectedPhaseSeed({ objectId: selectedPhaseObject.id, index }), false, true)}
                {orbit && <Text>Backward {orbit.backward}; forward {orbit.forward} · {orbit.acceptedSteps} accepted, {orbit.rejectedSteps} rejected</Text>}
                {button(`Remove initial point ${index + 1}`, () => {
                  if (commit(() => adapter.commitScene(applyGraph2DAuthoring(document,
                    graph2DPhaseSeedRemovalAction(document, selectedPhaseObject.id, index)), "edit-phase-portrait"))) {
                    setSelectedPhaseSeed(null); setPhaseSeedPlacement(null);
                  }
                }, !!parameterPreviewActive, true)}
              </View>;
            })}
            {button("Clear all initial points", () => {
              if (commit(() => adapter.commitScene(applyGraph2DAuthoring(document,
                graph2DPhaseSeedRemovalAction(document, selectedPhaseObject.id, null)), "edit-phase-portrait"))) {
                setSelectedPhaseSeed(null); setPhaseSeedPlacement(null);
              }
            }, selectedPhaseObject.seeds.length === 0 || !!parameterPreviewActive, true)}
            {button(phaseSeedPlacement === selectedPhaseObject.id ? "Cancel initial point placement" : "Place initial point",
              () => { setPhaseSeedPlacement(current => current === selectedPhaseObject.id ? null : selectedPhaseObject.id);
                setDestination("Graph"); setError(""); }, !sampling.ready || selectedPhaseObject.seeds.length >= 8 ||
                  !document.display.objects.find(item => item.objectId === selectedPhaseObject.id)?.visible || graph2DHasLogScale(viewport))}
          </>}
          <Text>Orange dashed: x′=0. Cyan dotted: y′=0. Markers are residual-checked numerical candidates.</Text>
          {selectedPhase.equilibria.length ? selectedPhase.equilibria.map((point, index) =>
            <Text key={index}>({point.x.toPrecision(5)}, {point.y.toPrecision(5)}) · residual {point.residual.toExponential(2)}
              {" · "}{point.linearization.kind.replace(/-/g, " ")} · {point.linearization.stability}
              {point.linearization.reason ? ` · ${point.linearization.reason}` : ""}</Text>) :
            <Text>No equilibrium resolved at the sampled grid resolution.</Text>}
          <Text>Jacobian estimates use two finite-difference scales. Linear center and nonhyperbolic cases do not determine nonlinear stability.</Text>
        </View>}
        {button("Clear probe", () => commit(() => adapter.commitSelection({ objectId: null, probe: null })))}
        {probe && button("Cycle overlap", () => tap(graph2DWorldToScreen(document.display.viewport, size, probe)))}
        <MobileGraphAnalysisPanel document={document} draft={analysisDraft} result={analysis} pending={analysisPending}
          validationError={error} onDraft={(draft) => { cancelFit(false); setError(""); setAnalysisDraft(draft); }} onRun={runAnalysis} onCancel={() => cancelFit(true)}
          onSaveCandidate={(object) => commit(() => adapter.commitConstruction({ type: "create", object }))}
          onSaveTangent={(point) => commit(() => {
            if (!analysis || !isMobileGraphAnalysisCurrent(analysis, document, analysisDraft) || !analysis.overlays.length)
              throw new TypeError("Tangent result is unavailable or stale; run analysis again.");
            return adapter.commitConstructions(graph2DLineConstructionActionsFromProbe(document, point, "tangent"));
          })}
          onLocate={(point) => commit(() => {
            if (!analysis || !isMobileGraphAnalysisCurrent(analysis, document, analysisDraft)) throw new TypeError("Result is stale; run analysis again.");
            return adapter.commitSelection({ objectId: point.objectId, probe: mobileGraphAnalysisProbe(document, point) });
          })} />
        <MobileGraphProbesPanel document={document} onAction={(action) => commit(() => adapter.commitScene({ source: document.source,
          selection: document.selection, display: { ...document.display, pinnedProbes: editMobileGraphProbes(document, action) } }, "pinned-probes"))}
          onLocate={(id) => commit(() => {
            const pinned = document.display.pinnedProbes?.find((entry) => entry.id === id);
            if (!pinned || ["stale", "invalid"].includes(graph2DPinnedProbeState(document, pinned))) throw new TypeError("Saved probe is stale or invalid.");
            const screen = graph2DWorldToScreen(document.display.viewport, size, pinned);
            return adapter.commitScene({ source: document.source,
              display: { ...document.display, viewport: panGraph2DViewport(document.display.viewport, size,
                { x: size.width / 2 - screen.x, y: size.height / 2 - screen.y }) },
              selection: { objectId: pinned.objectId, probe: { objectId: pinned.objectId, x: pinned.x, y: pinned.y } } }, "restore");
          })} />
        <MobileGraphConstructionsPanel document={pointPreviewDocument ?? document} artifact={constructions}
          onAction={(action) => { commit(() => adapter.commitConstruction(action)); }}
          onBatchAction={(actions) => { commit(() => adapter.commitConstructions(actions)); }} onFitConstruction={fitConstruction} />
      </>}
    </ScrollView>}
    </View>
    {!presentation && <View style={s.destinations} accessibilityRole="tablist">{(["Graph", "Functions", "Analyze", "Promote"] as const).map((value) =>
      <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: destination === value }} style={s.button}
        onPress={() => { cancel(); cancelParameter(); setMoreOpen(false); setDestination(value); }}><Text>{value}</Text></Pressable>)}</View>}
  </KeyboardAvoidingView>;
};

const s = StyleSheet.create({ root: { flex: 1, minHeight: 0, paddingHorizontal: 8 }, title: { fontSize: 18, fontWeight: "600" },
  workspace: { flex: 1, minHeight: 0 }, split: { flexDirection: "row", gap: 12 }, graphPane: { flex: 1, minHeight: 0, minWidth: 0 },
  compactHiddenGraph: { display: "none" },
  toolbar: { flexDirection: "row", justifyContent: "space-between" }, toolbarButton: { flex: 1, minWidth: 0, paddingHorizontal: 2 },
  moreActions: { flexDirection: "row", flexWrap: "wrap" },
  button: { minWidth: 44, minHeight: 44, padding: 8, justifyContent: "center" },
  plot: { flex: 1, minHeight: 48, backgroundColor: "#fff", overflow: "hidden", borderWidth: 1, borderColor: "#cbd5e1" },
  readout: { fontSize: 12, paddingVertical: 3 }, empty: { padding: 20, color: "#64748b" },
  sheet: { position: "absolute", bottom: 0, left: 0, right: 0, maxHeight: "45%", flexGrow: 0,
    backgroundColor: "#f8fafc", zIndex: 2, borderWidth: 1, borderColor: "#cbd5e1" },
  compactPanel: { position: "relative", bottom: undefined, left: undefined, right: undefined,
    maxHeight: "100%", flex: 1, flexGrow: 1 },
  sidePanel: { position: "relative", bottom: undefined, left: undefined, right: undefined, maxHeight: "100%", flexShrink: 0, padding: 8 },
  destinations: { flexDirection: "row", justifyContent: "space-around" } });
