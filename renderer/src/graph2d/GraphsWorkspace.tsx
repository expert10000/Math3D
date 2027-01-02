import {SectionDialog} from "./SectionDialog";
import {ExperimentEvidence} from "../components/ExperimentEvidence";
import {sourceKey as experimentSource} from "./experimentProjection";
import {ExperimentDialog} from "./ExperimentDialog";
import type {Experiment} from "../kernel/experiment";
import {GraphEvidence} from "../components/GraphEvidence";
import {isCurrent} from "../kernel/graphExecution";
import {graphGeneration} from "./graphProjection";
import {GraphComputeDialog} from "./GraphComputeDialog";
import type {Choice} from "../components/GraphRoute";
import type {GraphReport as CalculationReport} from "../kernel/graphExecution";
import {SurfaceLab} from "./SurfaceLab";
import {PlanarLab} from "./PlanarLab";
import {useGraphSelection} from "./useGraphSelection";
import {useGraphLayout,useParameterCardLayout} from "./useGraphLayout";
import {InspectorNavigation} from "./InspectorNavigation";
import {GraphActions} from "./GraphActions";
import {GraphMode,graphRoutes} from "./GraphMode";
import "./graphNavigation.css";
import { RegionStudyDialog } from "./RegionStudyPanel";
import {TraceInspector} from "./TraceInspector";
import {PlaneCurveEvidence} from "./PlaneCurveEvidencePanel";
import {dragBounds} from "./inspectorIntervals";
import {stageLabDraft,useLabDraft} from "../kernel/labDraft";
import { GraphNativeCartesianFieldInspector } from "../components/NativeCartesianFieldInspector";
import { nativeNumericPreviewEnabled } from "../math/nativeNumericPreviewFlag";
import { graph2DLocalPointer } from "./graph2dPointerCoordinates";
import {
  analyzeGraph2DArcLength, analyzeGraph2DCriticalPoints, analyzeGraph2DIntegral, analyzeGraph2DIntervals,
  analyzeGraph2DIntersections,
  sampleGraph2DDerivativeCurve,
  differentiateGraph2DExpression,
  analyzeGraph2DLocalDifferential, fitGraph2DViewport,
  graph2DSceneFitBounds, graph2DConstructionFitBounds,
  previewGraph2DScientificDataset,
  previewGraph2DScientificSlice, verifyGraph2DScientificPlane, verifyGraph2DScientificVectorPlane,
  verifyGraph2DScientificVolume,
  parseScientificSceneManifest, createGraph2DFieldReference, inspectGraph2DFieldReference,
  isGraph2DFieldLocator,
  scientificSceneLibraryKey, type ScientificSceneLibraryReference,
  createGraph2DVectorFieldReference, inspectGraph2DVectorFieldReference,
  reviewGraph2DVectorFieldRelink,
  reviewGraph2DFieldRelink,
  analyzeGraph2DPolarLocalDifferential, isGraph2DPolarLocalDifferentialCurrent,
  analyzeGraph2DParametricLocalDifferential, isGraph2DParametricLocalDifferentialCurrent,
  analyzeGraph2DPolarMeasurement, isGraph2DPolarMeasurementCurrent,
  GRAPH2D_DEFAULT_VIEWPORT, GRAPH2D_WORKSPACE_CONTRACT,
  GRAPH2D_MAX_OBJECTS,
  applyGraph2DAuthoring,
  createLorenzDynamicsLab, liftGraph2DDynamics,
  graph2DWorldToScreen, graph2DScreenToWorld, panGraph2DViewport, pickGraph2DProbe, graph2DVisibleCurveDomains,
  evaluateGraph2DParametric, evaluateGraph2DPolar,
  graph2DPhaseSeedAtScreen, graph2DPhaseSeedAction, graph2DPhaseSeedRemovalAction, previewGraph2DPhaseSeed,
  isGraph2DIntegralCurrent, isGraph2DIntervalAnalysisCurrent, isGraph2DCriticalAnalysisCurrent,
  isGraph2DIntersectionCurrent,
  isGraph2DLocalDifferentialCurrent, queryGraph2DInspector,
  resolveGraph2DViewport, selectionForGraph2DObject, zoomGraph2DViewport,
  type Graph2DAuthoringAction, type Graph2DDocument, type Graph2DProbe, type Graph2DSelection, type Graph2DViewport,
  type Graph2DPointRow, type Graph2DPointSeriesDraft, type Graph2DPointSeriesObject,
  type Graph2DLinkedLineOrigin, type Graph2DLinkedRegionOrigin,
  type Graph2DLinkedCombinedRegionOrigin, type Graph2DLinkedRegionSelection,
  type Graph2DLinkedVectorRegionOrigin,
  type Graph2DScientificDatasetPreview,
  type VectorField3DDerivedLine,
  type Graph2DScientificPlane,
  type Graph2DScientificVolume,
  type Graph2DFieldLocator, type Graph2DFieldReference,
  type Graph2DVectorFieldReference,
  type Graph2DTrajectoryArtifact,
  type Graph2DPhasePortraitArtifact,
  type Graph2DTimeOdeArtifact,
  type Graph2DConstructionAction,
  graph2DConstructionFromCandidate, graph2DIntegralConstructionFromAnalysis,
  graph2DLineConstructionActionsFromProbe, GRAPH2D_MAX_CONSTRUCTIONS,
  graph2DConstructionActionsFromIntersectionCandidates,
  type Graph2DIntegralMode,
  type Graph2DPolarMeasurement,
  type Graph2DAnyPromotion,
  type Graph2DPreset,
  type Graph2DPersonalPresetPreview,
  graph2DPublicationAnalysisTables,
  graph2DParameterSessionKey, previewGraph2DParameterValues, graph2DHasLogScale,
  isGraph2DRegressionCurrent, graph2DRegressionResidualTable, graph2DRegressionCurveTable, graph2DPublicationAnalysisTable,
  type Graph2DRegression, type Graph2DRegressionModel,
  projectGraph2DGrid, projectGraph2DPolarGrid,
  structuralHash, canonicalJsonStringify,
  createVectorField3DDocument, parseVectorField3DDocument,
  FIELD_REGION, defaultVectorField3DWorkspace, reviseVectorField3DWorkspace,
  type VectorField3DDocument, type VectorField3DSource,
  type VectorField3DOverlayRegion,
  createVectorField2DDocument, reviseVectorField2DDocument, type VectorField2DDocument,
  createScientificFieldDocument, reviseScientificFieldDocument,
  scientificFieldGraphResultState, scientificFieldResultBinding, type ScientificFieldDocument,
  graph2DToolUnavailable, graph2DIntervalAnalysisUnavailable, graph2DSceneStatusLabel, type Graph2DTool,
  editGraph2DProbes, graph2DPinnedProbeState, projectGraph2DProbeMarkers, type Graph2DProbeTarget,
  getGraph2DGuidedDocumentGuidance,
  projectGraph2DConstrainedPoint, previewGraph2DConstrainedPoint, resolveGraph2DConstructions,
  type Math3DProject,
  createProjectProfileGraphOrigin, findProjectProfileSelection, projectProfileGraphRows,
  projectProfileGraphStatus,
  createProjectComparisonProfileOrigin, projectComparisonProfileRows,
  projectComparisonProfileGraphStatus, vectorField3DComparisonTransferKey,
  computeTemporalSpectrum, createTemporalSpectrumGraphOrigin,
  projectTemporalSpectrumGraphStatus, projectTemporalSpectrumStatus,
  temporalSpectrumGraphRows,
  computeTemporalFtleProfile, createTemporalFtleGraphOrigin,
  projectTemporalFtleGraphStatus, temporalFtleGraphRows,
  computeVectorField3DPoincareSection, createPoincareGraphOrigin,
  poincareGraphRows, projectPoincareGraphStatus,
  computeVectorField3DPoincareReturnMap, createPoincareReturnGraphOrigin,
  poincareReturnGraphRows,
  type VerifiedTemporalTransfers, type TemporalSpectrumRecipe,
  graph2DParameterStudyStatus,
} from "@math3d/core";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { resolveWorkbookSageFreshness } from "@math3d/workbook";
import type { WorkspaceDockLayout } from "../workspaceDocks";
import { WorkspaceDockSeparator } from "../workspace/WorkspaceDockSeparator";
import { ScientificServicesPanel } from "../features/scientificServices/ScientificServicesPanel";
import { SageSymbolicAnalysisCard } from "../features/sageLab/SageSymbolicAnalysisCard";
import type { SymbolicResultRecord } from "../features/sageLab/SageSymbolicPanel";
import { graphSageSource } from "../features/sageLab/graphSageSource";
import { Graph2DPlot } from "./Graph2DPlot";
import { Graph2DColorControls, Graph2DColorLegends } from "./Graph2DColorControls";
import { Graph2DLinkedViews } from "./Graph2DLinkedViews";
import { graphCurveColor, graphMetricSegments, graphMetricSource, type GraphColorSetting, type GraphCurveColor } from "./graph2dCurveMetrics";
import { prepareGraph2DLinkedViews } from "./graph2dLinkedViewModel";
import "./graph2dCurveViews.css";
import { Graph2DSeriesLegend } from "./Graph2DSeriesLegend";
import { scientificCursorBus, type ProjectScientificCursor } from "../components/scientificCursor";
import { NativeProjectCursorInspector } from "../components/NativeProjectCursorInspector";
import { graphAnalyticRowCursorDraft } from "./fieldGraphCursor";
import { graphProbeCurveCursorDraft } from "./graphCurveCursor";
import { ScientificFieldPlane } from "./ScientificFieldPlane";
import { ScientificFieldVectorPlane } from "./ScientificFieldVectorPlane";
import { ScientificFieldVolume } from "./ScientificFieldVolume";
import { scientificExplorerEligibility } from "./scientificExplorerEligibility";
import { ScientificFieldWorkspacePanel } from "./ScientificFieldWorkspacePanel";
import { ScientificComplexVolumeLinesPanel } from "./ScientificComplexVolumeLinesPanel";
import { ScientificComplexField3DWorkspacePanel } from "./ScientificComplexField3DWorkspacePanel";
import type { ScientificComplexVolumeLineSelection } from "./ScientificComplexVolumeLinesPanel";
import { scientificFieldLineSelectionMatchesSlice } from "./reverifyScientificFieldLine";
import { ScientificFieldGraphResultControls } from "./ScientificFieldGraphResultControls";
import { invalidateVerifiedScientificFieldResults } from "./verifiedScientificFieldCache";
import { DEFAULT_SCIENTIFIC_FIELD_TRANSFER, type ScientificFieldTransfer } from "./scientificFieldTransfer";
import { focusGraphsWorkspaceNavigation } from "./focusGraphsWorkspaceNavigation";
import { FieldTransectBrush, returnToRegion, type FieldBrush } from "../vectorfield3d/FieldTransect";
import { VectorField3DPanel, fieldExplorerSessionKey, readFieldExplorerSession } from "../vectorfield3d/VectorField3DPanel";
import { DerivedProfileProvenanceCard } from "../shared/DerivedProfileProvenanceCard";
import { useDerivedProfileProvenance } from "./useDerivedProfileProvenance";
import { loadVerifiedVectorFieldTransfer } from "../vectorfield3d/loadVerifiedVectorFieldTransfer";
import { Graph2DParameterStudyPanel } from "./Graph2DParameterStudyPanel";
import { Graph2DParameterSpace, type ParameterSpacePlotSlice } from "./Graph2DParameterSpace";
import { Graph2DOdeLab } from "./Graph2DOdeLab";
import { Graph2DComplexFunctionExplorer, type GraphComplexView } from "./Graph2DComplexFunctionExplorer";
import type { LinkedExplorerProbe } from "../vectorfield3d/linkedFieldProbe";
import { scientificExplorerLibrary, scientificSceneReferenceFromManifest, savedScientificExplorerEntries,
  type BuiltinExplorerSceneId, type ExplorerLibraryEntry } from
  "../vectorfield3d/scientificExplorerLibrary";
import { vectorField3DGraphLineMatches } from "../vectorfield3d/reverifyVectorField3DGraphLine";
import { reverifyVectorField3DDerivedLine } from "../vectorfield3d/reverifyVectorField3DDerivedLine";
import { reverifyLinkedOverlayGraphPair } from "../vectorfield3d/reverifyLinkedOverlayGraphPair";
import { reverifyLinkedOverlayRegionGraphPair } from "../vectorfield3d/reverifyLinkedOverlayRegionGraphPair";
import { checkCombinedRegionGraphSeries, createCombinedRegionVerificationSession,
  isCombinedRegionKind, isCombinedRegionOrigin,
  seriesForCombinedRegion,
  validateCombinedRegionGraphGroup, type CombinedRegionGraphGroup } from
  "../vectorfield3d/linkedCombinedRegionGraphs";
import { checkVectorDerivedRegionGraphSeries, isVectorDerivedRegionOrigin,
  validateVectorDerivedRegionGraphGroup, vectorDerivedRegionSeries,
  type VectorDerivedRegionGraphGroup,
  type VectorDerivedRegionVerificationSession } from
  "../vectorfield3d/linkedVectorDerivedRegionGraphs";
import { linkedCombinedRegionGraphFocus, linkedCombinedRegionIntersectionFocus,
  linkedRegionGraphFocus,
  linkedVectorDerivedRegionGraphFocus, linkedVectorDerivedRegionIntersectionFocus,
  type LinkedRegionGraphFocus } from
  "../vectorfield3d/linkedRegionGraphFocus";
import type { SavedRegionSourceStatus } from "../vectorfield3d/checkSavedRegionResultSources";
import { verifiedVectorSubrectangleResult } from
  "../vectorfield3d/vectorDerivedSubrectangleResult";
import { inspectCombinedSubrectangle } from
  "../vectorfield3d/combinedSubrectangleResult";
import { prepareCombinedSubrectanglePublication } from
  "../vectorfield3d/prepareCombinedSubrectanglePublication";
import { prepareVectorSubrectanglePublication } from
  "../vectorfield3d/prepareVectorSubrectanglePublication";
import type { CombinedRegionInspection } from "../vectorfield3d/combinedFieldInspection";
import type { LinkedOverlayGraphSeries } from "../vectorfield3d/linkedOverlayGraphPair";
import { VectorField2DPanel } from "./VectorField2DPanel";
import { Graph2DAuthoringPanel, type Graph2DLeftPalette } from "./Graph2DAuthoringPanel";
import { Graph2DMathInput } from "./Graph2DMathInput";
import {GraphVisitInspector} from "./GraphVisitInspector";
import { Graph2DFunctionInspector } from "./Graph2DFunctionInspector";
import { useGraph2DFunctionInspector } from "./useGraph2DFunctionInspector";
import { Graph2DCalculusExplorer, type CalculusPlotState } from "./Graph2DCalculusExplorer";
import { pointTableStore } from "./pointTableStore";
import { Graph2DPromotionPanel } from "./Graph2DPromotionPanel";
import { useGraph2DSampling } from "./useGraph2DSampling";
import { useGraph2DCurveExtensions, type Graph2DViewportPreview } from "./useGraph2DCurveExtensions";
import { useGraph2DPhaseAnalysis } from "./useGraph2DPhaseAnalysis";
import { useGraph2DVectorFieldAnalysis } from "./useGraph2DVectorFieldAnalysis";
import { GraphGalleryDialog } from "./GraphGalleryDialog";
import { loadGraph2DPresetCatalog } from "./loadGraph2DPresetCatalog";
import { graph2DNearbySpatialValues, graph2DSpatialHoverIndex, graph2DUnifiedHoverValues } from "./graph2dUnifiedHover";
import { graphReportResultCurrent, graphReportSingularityEvents, inspectGraphReportSingularity, type GraphReportResult, type GraphReportTarget } from "@math3d/core";
import { GraphReportPlotOverlay, type GraphReportPlotLocation } from "./GraphReportPlotOverlay";
import { Graph2DReport } from "./Graph2DReport";
import { Graph2DExportDialog } from "./Graph2DExportDialog";
import { Graph2DParametersPanel } from "./Graph2DParametersPanel";
import { Graph2DScalePanel } from "./Graph2DScalePanel";
import { Graph2DGridPanel } from "./Graph2DGridPanel";
import { Graph2DRegressionPanel } from "./Graph2DRegressionPanel";
import { Graph2DFourierPanel } from "./Graph2DFourierPanel";
import { Graph2DComplexMappingPanel } from "./Graph2DComplexMappingPanel";
import { Graph2DToolsPanel } from "./Graph2DToolsPanel";
import { Graph2DProbesPanel } from "./Graph2DProbesPanel";
import { Graph2DConstructionsPanel } from "./Graph2DConstructionsPanel";
import { Graph2DCriticalResultsPanel } from "./Graph2DCriticalResultsPanel";
import { Graph2DAnalysisQualityGuide } from "./Graph2DAnalysisQualityGuide";
import { Graph2DAnalysisBudgetControl, type Graph2DAnalysisBudget } from "./Graph2DAnalysisBudgetControl";
import { Graph2DUnresolvedCoverage } from "./Graph2DUnresolvedCoverage";
import { Graph2DIntersectionResultsTable } from "./Graph2DIntersectionResultsTable";
import { Graph2DIntervalResultsPanel } from "./Graph2DIntervalResultsPanel";
import { Graph2DPhaseEquilibriaTable } from "./Graph2DPhaseEquilibriaTable";
import "./graphsWorkspace.css";

const linkedVerificationKey = (origin: import("@math3d/core").Graph2DLinkedOverlayOrigin) =>
  isCombinedRegionKind(origin.kind) || isVectorDerivedRegionOrigin(origin) ?
    `${origin.pairId}:${origin.series}` : origin.pairId;
const linkedVerified = (origin: import("@math3d/core").Graph2DLinkedOverlayOrigin) =>
  isCombinedRegionKind(origin.kind) || isVectorDerivedRegionOrigin(origin) ?
    "Verified source." : "Verified both sources.";

const GRAPH2D_LEFT_PALETTE_KEY = "math3d.graphs.leftPalette.v1";
const GRAPH2D_SCIENCE_LABS = [
  { id: "ode", label: "Differential Equations Lab", panelId: "graph2d-ode-lab" },
  { id: "complex", label: "Complex Function Explorer", panelId: "graph2d-complex-explorer" },
] as const;
type GraphScienceLab = (typeof GRAPH2D_SCIENCE_LABS)[number]["id"];
const EXPLORER_SCENE_SESSION_KEY = "math3d.scientific-field-explorer.scene.v1";
const EMPTY_SCIENTIFIC_SCENES: readonly ScientificSceneLibraryReference[] = [];
type ExplorerSceneSource = Readonly<{ manifestJson: string; fingerprint: string;
  locator: Graph2DFieldLocator }>;
function readExplorerSceneSession(graphId: string): ExplorerSceneSource | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.sessionStorage.getItem(EXPLORER_SCENE_SESSION_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { graphId?: unknown; source?: Partial<ExplorerSceneSource> };
    const source = saved.source;
    if (saved.graphId !== graphId || typeof source?.manifestJson !== "string" ||
        typeof source.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(source.fingerprint) ||
        !isGraph2DFieldLocator(source.locator) ||
        !parseScientificSceneManifest(source.manifestJson).ok) return null;
    return source as ExplorerSceneSource;
  } catch { return null; }
}
const SCIENTIFIC_GRID_LINE_COLORS = ["#2563eb", "#ea580c", "#059669", "#9333ea", "#e11d48", "#0d9488"] as const;
const SCIENTIFIC_FIELD_PRESETS = [
  { id: "sincos", kind: "scalar", title: "Sine–cosine grid", detail: "2D · oscillatory, dimensionless scalar" },
  { id: "thermal", kind: "scalar", title: "Thermal gradient", detail: "2D · temperature over time and distance; mixed axis units" },
  { id: "quadraticPotential", kind: "scalar", title: "Quadratic potential", detail: "2D · u = x² + y²; Laplacian = 4 V/m²" },
  { id: "saddlePotential", kind: "scalar", title: "Saddle potential", detail: "2D · u = x² − y²; Laplacian = 0 V/m²" },
  { id: "gaussianBump", kind: "scalar", title: "Gaussian bump", detail: "2D · localized peak with varying curvature" },
  { id: "quadraticVolume", kind: "scalar", title: "Quadratic potential volume", detail: "3D · u = x² + y² + z²; Laplacian = 6 V/m²" },
  { id: "vortexFlow", kind: "vector", title: "Planar vortex", detail: "2D · east and north velocity components" },
  { id: "vortexVolume", kind: "vector", explorer: true, title: "Swirling flow volume", detail: "3D vector · small Explorer example" },
  { id: "vortex80", kind: "vector", explorer: true, title: "Generated vortex 80³", detail: "3D vector · analytic 80 × 80 × 80 grid for numerical checks" },
  { id: "burgersMeasured", kind: "vector", explorer: true, title: "Measured Burgers vortex", detail: "3D vector · 47 × 85 × 55 laboratory velocity grid · BCO-DMO, CC BY 4.0" },
  { id: "complexWave", kind: "complex", title: "Complex wave packet", detail: "2D · real and imaginary wave components" },
  { id: "complexWaveVolume", kind: "complex", title: "Complex wave volume", detail: "3D · paired real and imaginary plane lines" },
] as const;
type ScientificFieldPresetId = typeof SCIENTIFIC_FIELD_PRESETS[number]["id"];
const SCIENTIFIC_EXPLORER_PRESETS = SCIENTIFIC_FIELD_PRESETS.filter(preset =>
  "explorer" in preset && preset.explorer);

function readGraph2DLeftPalette(): Graph2DLeftPalette {
  if (typeof window === "undefined") return "classic";
  try {
    return window.localStorage.getItem(GRAPH2D_LEFT_PALETTE_KEY) === "geometry" ? "geometry" : "classic";
  } catch {
    return "classic";
  }
}

type Props = {
  twoDimensionalOnly?: boolean;
  dockLayout: WorkspaceDockLayout;
  onDockResize?: (side: "left" | "right", width: number) => void;
  onDockReset?: () => void;
  document: Graph2DDocument;
  project?: Math3DProject | null;
  onSaveReport?: (report: import("@math3d/core").ProjectGraphReport) => void;
  onDeleteReport?: (id: string) => void;
  analysisRequest?: { documentId: string; token: number } | null;
  status?: "ready" | "loading" | "error";
  errorMessage?: string;
  onViewportCommit?: (viewport: Graph2DViewport) => void;
  onGridModeCommit?: (mode: "cartesian" | "polar") => void;
  onAxesCommit?: (axes: Graph2DDocument["display"]["axes"]) => void;
  onProbesCommit?: (probes: NonNullable<Graph2DDocument["display"]["pinnedProbes"]>) => void;
  onAuthoringCommit?: (action: Graph2DAuthoringAction) => void;
  onMathInputCommit?: (input: string) => void;
  onConstructionCommit?: (action: Graph2DConstructionAction) => void;
  onConstructionBatchCommit?: (actions: readonly Graph2DConstructionAction[]) => void;
  onSelectionCommit?: (selection: Graph2DSelection) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  promotions?: readonly Graph2DAnyPromotion[];
  onPromotionCreate?: (promotion: Graph2DAnyPromotion) => void;
  onPromotionLocate?: (id: string) => void;
  onPromotionRegenerate?: (id: string, mode: "replace" | "fork") => void;
  onRevolutionSave?: (id: string, options: import("@math3d/core").Graph2DRevolveOptions) => Promise<string>;
  onRevolutionDemo?: () => void;
  existingRevolutionStudy?: import("@math3d/core").Graph2DRevolveOptions;
  onComplexContourPlace?: (target: import("@math3d/core").ComplexAnalysisDocument) => void;
  onComplexExplorerOpen?: (target: import("@math3d/core").ComplexAnalysisDocument | null, view: GraphComplexView) => void;
  onComplexExplorerContour?: (target: import("@math3d/core").ComplexAnalysisDocument) => void;
  onOpenPreset?: (preset: Graph2DPreset) => void;
  onResumeCheckpoint?: (id: string) => void;
  onCopyProject?: (id: string, title: string) => void;
  onExportPersonalProject?: (id: string) => { bytes: string; title: string; externalTableCount: number; missingTableCount: number; resultCount: number };
  onCopyGraphDefinition?: (id: string) => string;
  onPreviewPersonalImport?: (raw: string) => Graph2DPersonalPresetPreview;
  onImportPersonalProject?: (preview: Graph2DPersonalPresetPreview) => void;
  savedVectorField3D?: VectorField3DDocument | null;
  openVectorField3DRequest?: { document: VectorField3DDocument; token: number } | null;
  onSaveVectorField3D?: (document: VectorField3DDocument, activate?: boolean) => void;
  onPinVectorField3DBaseline?: (document: VectorField3DDocument) => VectorField3DDocument;
  savedVectorField3DPointResults?: readonly import("@math3d/core").AnalysisResultEnvelope[];
  onSaveVectorField3DPointResult?: (document: VectorField3DDocument,
    result: import("@math3d/core").AnalysisResultEnvelope) => void;
  savedVectorField3DRegionResults?: readonly import("@math3d/core").AnalysisResultEnvelope[];
  vectorField3DRegionStatuses?: Readonly<Record<string, SavedRegionSourceStatus>>;
  onSaveVectorField3DRegionResult?: (document: VectorField3DDocument,
    result: import("@math3d/core").AnalysisResultEnvelope) => void;
  onSaveVectorField3DLineIntegralSelection?: (document: VectorField3DDocument,
    selection: import("@math3d/core").ScientificSelection) => void;
  onSaveVectorField3DLineIntegralResult?: (document: VectorField3DDocument,
    result: import("@math3d/core").AnalysisResultEnvelope) => void;
  onSaveVectorField3DRegionIntegralSelection?: (document: VectorField3DDocument,
    selection: import("@math3d/core").ScientificSelection) => void;
  onSaveVectorField3DRegionIntegralResult?: (document: VectorField3DDocument,
    result: import("@math3d/core").AnalysisResultEnvelope) => void;
  onSaveVectorField3DTrajectorySeeds?: (document: VectorField3DDocument,
    selection: import("@math3d/core").ScientificSelection) => void;
  onPromoteVectorField3DTrajectoryCurve?: (promotion: import("@math3d/core").TrajectoryCurvePromotion) => void;
  onPromoteVectorField3DLocalSeparatrix?: (promotion: import("@math3d/core").LocalSeparatrixPromotion) => void;
  onSaveVectorField3DComparisonResult?: (result: import("@math3d/core").AnalysisResultEnvelope,
    transfers: import("@math3d/core").VectorField3DComparisonTransfers) => void;
  onSaveVectorField3DTopologyStudy?: (result: import("@math3d/core").AnalysisResultEnvelope) => void;
  onSaveVectorField3DPoincareReturn?: (study: import("@math3d/core").PoincareReturnStudy) => void;
  onSaveVectorField3DLyapunov?: (study: import("@math3d/core").LyapunovStudy) => void;
  onPromoteVectorField3DManifoldPatch?: (patch: import("@math3d/core").LocalManifoldPatch) => void;
  onPromoteVectorField3DManifoldContinuation?: (study: import("@math3d/core").ManifoldContinuationStudy) => void;
  onPromoteVectorField3DExtendedManifold?: (study: import("@math3d/core").ExtendedManifoldStudy) => void;
  onPromoteVectorField3DManifoldAtlas?: (study: import("@math3d/core").ManifoldAtlasStudy) => void;
  onValidateVectorField3DManifoldCoverage?: (baseResultId: string, refinedResultId: string) => Promise<import("@math3d/core").ManifoldSurfaceCoverageStudy>;
  onValidateVectorField3DAtlasSeams?: (coverageResultId: string) => Promise<import("@math3d/core").AtlasSeamEvidence>;
  onValidateVectorField3DAtlasRefinement?: (seamsResultId: string) => Promise<import("@math3d/core").AtlasRefinementEvidence>;
  onSaveVectorField3DTemporalSource?: (source: import("@math3d/core").TemporalFieldSourceDocument,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalPathline?: (curve: import("@math3d/core").CurveDocument,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalStreakline?: (curve: import("@math3d/core").CurveDocument,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalSpectrum?: (result: import("@math3d/core").AnalysisResultEnvelope,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalFtLeField?: (study: import("@math3d/core").TemporalLyapunovFieldStudy,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalSurfaceEvents?: (study: import("@math3d/core").TemporalSurfaceEventStudy,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalSurfaceLinkage?: (study: import("@math3d/core").TemporalSurfaceLinkageStudy,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalSurfaceTransport?: (study: import("@math3d/core").TemporalSurfaceTransportStudy,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalSurfaceIdentity?: (study: import("@math3d/core").TemporalSurfaceIdentityStudy,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onSaveVectorField3DTemporalFtleProfile?: (study: import("@math3d/core").TemporalFtleProfileStudy,
    transfers?: import("@math3d/core").VerifiedTemporalTransfers) => void;
  onRebaseVectorField3DDerivedSource?: (replacement: VectorField3DDocument,
    transfer: import("@math3d/core").VerifiedVectorFieldTransfer) => void;
  onAppendVectorField3DDerivedOperation?: (inputId: string,
    operation: import("@math3d/core").DerivedFieldOperation,
    options: { stableKey: string; title: string; secondaryInputId?: string }) => void;
  onSaveVectorField3DTensorGlyphs?: (study: import("@math3d/core").TensorGlyphStudy,
    transfers: ReadonlyMap<string, import("@math3d/core").VerifiedVectorFieldTransfer>) => void;
  onPromoteVectorField3DDerivedIsosurface?: (surface: import("@math3d/core").DerivedScalarIsosurface) => void;
  onOpenVectorField3DProjectResults?: (resultId: string) => void;
  onPromoteVectorField3DIsosurface?: (document: VectorField3DDocument,
    surface: import("@math3d/core").VectorField3DIsosurface,
    temporal?: import("@math3d/core").TemporalFieldSourceDocument, time?: number) => void;
  savedVectorField2D?: VectorField2DDocument | null;
  openVectorField2DRequest?: { document: VectorField2DDocument; token: number } | null;
  onSaveVectorField2D?: (document: VectorField2DDocument) => void;
  savedScientificFields?: readonly ScientificFieldDocument[];
  savedScientificScenes?: readonly ScientificSceneLibraryReference[];
  onSaveScientificScene?: (scene: ScientificSceneLibraryReference) => void;
  onRemoveScientificScene?: (scene: ScientificSceneLibraryReference) => void;
  openScientificFieldRequest?: { document: ScientificFieldDocument; token: number } | null;
  onSaveScientificField?: (document: ScientificFieldDocument) => void;
  onSaveSageResult?: (record: SymbolicResultRecord) => void;
  onOpenSageRuntimes?: () => void;
};

/** Desktop/web projection of shared Graph2D source and persistent display state. */
export function GraphsWorkspace({ twoDimensionalOnly=false, dockLayout, onDockResize, onDockReset, document, project, onSaveReport, onDeleteReport, analysisRequest, status = "ready", errorMessage, onViewportCommit,
  onGridModeCommit, onAxesCommit, onProbesCommit, onAuthoringCommit, onMathInputCommit, onConstructionCommit, onConstructionBatchCommit, onSelectionCommit, onUndo, onRedo, promotions = [],
  onPromotionCreate, onPromotionLocate, onPromotionRegenerate, onRevolutionSave, onRevolutionDemo, existingRevolutionStudy,
  onComplexContourPlace, onComplexExplorerOpen, onComplexExplorerContour,
  onOpenPreset, onResumeCheckpoint, onCopyProject,
  onExportPersonalProject, onCopyGraphDefinition, onPreviewPersonalImport, onImportPersonalProject,
  savedVectorField3D, openVectorField3DRequest, onSaveVectorField3D, onPinVectorField3DBaseline,
  savedVectorField3DPointResults, onSaveVectorField3DPointResult,
  savedVectorField3DRegionResults, vectorField3DRegionStatuses,
  onSaveVectorField3DRegionResult, onOpenVectorField3DProjectResults,
  onSaveVectorField3DLineIntegralSelection, onSaveVectorField3DLineIntegralResult,
  onSaveVectorField3DRegionIntegralSelection, onSaveVectorField3DRegionIntegralResult,
  onSaveVectorField3DTrajectorySeeds, onPromoteVectorField3DTrajectoryCurve,
  onPromoteVectorField3DLocalSeparatrix, onSaveVectorField3DComparisonResult,
  onSaveVectorField3DTopologyStudy, onSaveVectorField3DPoincareReturn,
  onSaveVectorField3DLyapunov, onPromoteVectorField3DManifoldPatch,
  onSaveVectorField3DTemporalSource, onSaveVectorField3DTemporalPathline,
  onSaveVectorField3DTemporalStreakline,
  onSaveVectorField3DTemporalSpectrum,
  onSaveVectorField3DTemporalFtLeField,
  onSaveVectorField3DTemporalSurfaceEvents,
  onSaveVectorField3DTemporalSurfaceLinkage,
  onSaveVectorField3DTemporalSurfaceTransport,
  onSaveVectorField3DTemporalSurfaceIdentity,
  onSaveVectorField3DTemporalFtleProfile,
  onPromoteVectorField3DManifoldContinuation,
  onPromoteVectorField3DExtendedManifold,
  onPromoteVectorField3DManifoldAtlas,
  onValidateVectorField3DManifoldCoverage,
  onValidateVectorField3DAtlasSeams,
  onValidateVectorField3DAtlasRefinement,
  onRebaseVectorField3DDerivedSource,
  onAppendVectorField3DDerivedOperation, onPromoteVectorField3DDerivedIsosurface,
  onSaveVectorField3DTensorGlyphs,
  onPromoteVectorField3DIsosurface,
  savedScientificFields = [], savedScientificScenes = EMPTY_SCIENTIFIC_SCENES,
  onSaveScientificScene, onRemoveScientificScene,
  openScientificFieldRequest, onSaveScientificField,
  savedVectorField2D, openVectorField2DRequest, onSaveVectorField2D,
  onSaveSageResult, onOpenSageRuntimes }: Props) {
  const derivedProfiles = useDerivedProfileProvenance(project);
  const [comparisonVerified, setComparisonVerified] = useState<Record<string, string>>({});
  const comparisonSourceKey = (source: VectorField3DDocument) =>
    `${source.identity.id}:${source.identity.revision}:${source.identity.structuralHash}`;
  const verifiedComparisonSource = (source: VectorField3DDocument) =>
    comparisonVerified[comparisonSourceKey(source)] ?? null;
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (active) setComparisonVerified({});
      const sources = project?.workspace.entries.filter(item => item.module === "vector3d" &&
        item.checkpoint.format === "math3d.vector-field3d-document" &&
        item.checkpoint.source.field.kind === "scientific-bundle").map(item =>
        item.checkpoint as VectorField3DDocument) ?? [];
      const results = await Promise.allSettled(sources.map(async source =>
        [comparisonSourceKey(source), vectorField3DComparisonTransferKey(
          await loadVerifiedVectorFieldTransfer(source, undefined, project ? { project } : undefined))] as const));
      if (active) setComparisonVerified(Object.fromEntries(results.flatMap(item =>
        item.status === "fulfilled" ? [item.value] : [])));
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [project?.identity.structuralHash]);
  const projectProfileRef = useRef(project);
  projectProfileRef.current = project;
  const [profileActionError, setProfileActionError] = useState("");
  const [fieldCursor, setFieldCursor] = useState<ProjectScientificCursor | null>(null);
  const [curveCursor, setCurveCursor] = useState<ProjectScientificCursor | null>(null);
  const [graphCursorError, setGraphCursorError] = useState("");
  useEffect(() => scientificCursorBus.subscribe(event => {
    setFieldCursor(event.kind === "project" && event.sourceModule === "vector3d" ? event : null);
    setCurveCursor(event.kind === "project" && event.sourceModule === "curve" ? event : null);
  }), []);
  const [spectrumVerified, setSpectrumVerified] = useState<Record<string,
    VerifiedTemporalTransfers>>({});
  const [ftleVerified, setFtleVerified] = useState<Record<string,
    VerifiedTemporalTransfers>>({});
  useEffect(() => {
    const withhold = () => { setSpectrumVerified({}); setFtleVerified({}); };
    window.addEventListener("focus", withhold);
    return () => window.removeEventListener("focus", withhold);
  }, []);
  const [selectionFocus, setSelectionFocus] = useState<{ id: string; token: number } | null>(null);
  const verifiedProfileSource = derivedProfiles.verifySource;
  const openProjectProfile = async (profileId: string) => {
    try {
      setProfileActionError("");
      if (!project || !onAuthoringCommit) throw new Error("Open a saved Project and Graph editor first.");
      const existing = document.source.objects.find(item => item.kind === "point-series" &&
        item.projectProfileOrigin?.projectId === project.identity.id &&
        item.projectProfileOrigin.profileId === profileId);
      if (existing) { onSelectionCommit?.({ objectId: existing.id, probe: null }); return true; }
      const selection = findProjectProfileSelection(project, profileId);
      if (!selection) throw new Error("Save a matching physical line selection in this Project first.");
      const result = derivedProfiles.read(profileId) ?? await derivedProfiles.compute(profileId);
      if (!result) throw new Error("The verified profile did not produce a current result.");
      if (projectProfileRef.current?.identity.structuralHash !== project.identity.structuralHash)
        throw new Error("The Project changed while the profile was computing.");
      const origin = createProjectProfileGraphOrigin(project, profileId, result, verifiedProfileSource);
      const profile = project.workspace.derivedFields?.find(item => item.identity.id === profileId);
      const count = document.source.objects.filter(item => item.kind === "point-series" &&
        item.projectProfileOrigin).length;
      onAuthoringCommit({ type: "create-point-series", draft: {
        label: profile?.metadata.title ?? "Derived profile", table: pointTableStore.publish(projectProfileGraphRows(result)),
        mode: "line", domain: { min: result.axis.min, max: result.axis.max,
          includeMin: true, includeMax: true }, projectProfileOrigin: origin,
        style: { color: SCIENTIFIC_GRID_LINE_COLORS[count % SCIENTIFIC_GRID_LINE_COLORS.length],
          lineWidth: 2, lineStyle: "solid", visible: true },
      } });
      return true;
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); return false; }
  };
  const [fieldBrush,setFieldBrush]=useState<FieldBrush|null>(null);
  const openComparisonProfile = async (result: import("@math3d/core").AnalysisResultEnvelope) => {
    try {
      setProfileActionError("");
      if (!project || !onAuthoringCommit) throw new TypeError("Open a saved Project and Graph editor first.");
      const sources = [result.provenance.source.documentId,
        (result.provenance.operation.parameters.secondSource as { documentId: string }).documentId];
      const updates: Record<string, string> = {};
      for (const id of sources) {
        const source = project.workspace.entries.find(item => item.module === "vector3d" &&
          item.expected.id === id)?.checkpoint;
        if (source?.format === "math3d.vector-field3d-document" &&
            source.source.field.kind === "scientific-bundle")
          updates[comparisonSourceKey(source)] = vectorField3DComparisonTransferKey(
            await loadVerifiedVectorFieldTransfer(source, undefined, project ? { project } : undefined));
      }
      const checked = (source: VectorField3DDocument) =>
        updates[comparisonSourceKey(source)] ?? verifiedComparisonSource(source);
      const origin = createProjectComparisonProfileOrigin(project, result, checked);
      const rows = projectComparisonProfileRows(result);
      if (result.provenance.operation.type===FIELD_REGION)
        setFieldBrush(current=>current?.resultId===result.resultId?current:{resultId:result.resultId,interval:[0,1]});
      onAuthoringCommit({ type: "create-point-series", draft: {
        label: "Field difference profile", table: pointTableStore.publish(rows),
        mode: "line", domain: { min: origin.axis.min, max: origin.axis.max,
          includeMin: true, includeMax: true }, comparisonProfileOrigin: origin,
        style: { color: SCIENTIFIC_GRID_LINE_COLORS[0], lineWidth: 2,
          lineStyle: "solid", visible: true },
      } });
      setComparisonVerified(previous => ({ ...previous, ...updates }));
      setVectorField3DOpen(false);
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const verifiedSpectrum = async (result: import("@math3d/core").AnalysisResultEnvelope) => {
    if (!project || result.provenance.operation.type !== "vector3d.temporal-spectrum")
      throw new TypeError("Open the saved temporal spectrum in its Project.");
    const temporalId = (result.provenance.operation.parameters.temporal as
      { id?: string } | undefined)?.id;
    const temporal = project.workspace.timeSources?.find(item => item.identity.id === temporalId);
    if (!temporal) throw new TypeError("The saved temporal source is missing.");
    const load = async (): Promise<VerifiedTemporalTransfers> => {
      const transfers = new Map();
      for (const frame of temporal.source.frames) {
        const field = project.workspace.entries.find(item => item.module === "vector3d" &&
          item.expected.id === frame.documentId)?.checkpoint;
        if (field?.format !== "math3d.vector-field3d-document")
          throw new TypeError("A pinned temporal frame is missing.");
        if (field.source.field.kind === "scientific-bundle")
          transfers.set(frame.documentId, await loadVerifiedVectorFieldTransfer(field, undefined, project ? { project } : undefined));
      }
      return transfers;
    };
    const transfers = await load();
    const computed = await computeTemporalSpectrum(project, temporal,
      result.provenance.operation.parameters.recipe as unknown as TemporalSpectrumRecipe,
      { transfers, currentProject: () => projectProfileRef.current!,
        verifyBeforePublish: load });
    if (computed.publication.resultId !== result.resultId ||
        structuralHash(computed.publication.summary) !== structuralHash(result.summary))
      throw new TypeError("The saved temporal spectrum changed; recompute it in Field Explorer.");
    if (projectProfileRef.current?.identity.structuralHash !== project.identity.structuralHash)
      throw new TypeError("The Project changed while verifying the temporal spectrum.");
    return { computed, transfers };
  };
  const spectrumDraft = (computed: import("@math3d/core").TemporalSpectrumResult,
    transfers: VerifiedTemporalTransfers, series: "psd" | "autocorrelation",
    style: Pick<import("@math3d/core").Graph2DObjectDisplay,
      "color" | "lineWidth" | "lineStyle" | "visible">) => {
    const origin = createTemporalSpectrumGraphOrigin(project!, computed, series, transfers);
    const rows = temporalSpectrumGraphRows(computed, series);
    return { label: series === "psd" ? "Temporal PSD" : "Temporal autocorrelation",
      table: pointTableStore.publish(rows), mode: "line" as const,
      domain: { min: rows[0]!.x, max: rows.at(-1)!.x,
        includeMin: true, includeMax: true }, temporalSpectrumOrigin: origin, style };
  };
  const openTemporalSpectrum = async (result: import("@math3d/core").AnalysisResultEnvelope) => {
    try {
      setProfileActionError("");
      if (!project || !onAuthoringCommit) throw new TypeError("Open a saved Project and Graph editor first.");
      const existing = document.source.objects.find(item => item.kind === "point-series" &&
        item.temporalSpectrumOrigin?.resultId === result.resultId);
      if (existing) { onSelectionCommit?.({ objectId: existing.id, probe: null });
        setVectorField3DOpen(false); return; }
      const { computed, transfers } = await verifiedSpectrum(result);
      onAuthoringCommit({ type: "create-point-series-pair", drafts: [
        spectrumDraft(computed, transfers, "psd", { color: SCIENTIFIC_GRID_LINE_COLORS[0],
          lineWidth: 2, lineStyle: "solid", visible: true }),
        spectrumDraft(computed, transfers, "autocorrelation", {
          color: SCIENTIFIC_GRID_LINE_COLORS[1], lineWidth: 2,
          lineStyle: "solid", visible: true })] });
      setSpectrumVerified(previous => ({ ...previous, [result.resultId]: transfers }));
      setVectorField3DOpen(false);
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const verifiedFtleProfile = async (result: import("@math3d/core").AnalysisResultEnvelope) => {
    if (!project || !project.workspace.results.some(item => item.resultId === result.resultId))
      throw new TypeError("The saved FTLE profile is missing.");
    const parameters = result.provenance.operation.parameters;
    const temporal = project.workspace.timeSources?.find(item =>
      item.identity.id === parameters.temporalId);
    if (!temporal) throw new TypeError("The pinned temporal source is missing.");
    const load = async (): Promise<VerifiedTemporalTransfers> => {
      const transfers = new Map();
      for (const frame of temporal.source.frames) {
        const source = projectProfileRef.current?.workspace.entries.find(item =>
          item.expected.id === frame.documentId)?.checkpoint;
        if (source?.format !== "math3d.vector-field3d-document")
          throw new TypeError("An FTLE frame is missing.");
        if (source.source.field.kind === "scientific-bundle")
          transfers.set(frame.documentId, await loadVerifiedVectorFieldTransfer(source, undefined, project ? { project } : undefined));
      }
      return transfers;
    };
    const transfers = await load();
    const recipe = parameters.recipe as { baseResultId: string;
      convergenceTolerance: number; profileRow: 0 | 1 };
    const computed = await computeTemporalFtleProfile(project, recipe,
      { transfers, currentProject: () => projectProfileRef.current!,
        verifyBeforePublish: load });
    if (!computed.publication || computed.publication.resultId !== result.resultId ||
        structuralHash(computed.publication.summary) !== structuralHash(result.summary) ||
        projectProfileRef.current?.identity.structuralHash !== project.identity.structuralHash)
      throw new TypeError("Saved FTLE profile changed; recompute it in Field Explorer.");
    return { computed, transfers };
  };
  const ftleDraft = (computed: import("@math3d/core").TemporalFtleProfileStudy,
    transfers: VerifiedTemporalTransfers, style: Pick<import("@math3d/core").Graph2DObjectDisplay,
      "color" | "lineWidth" | "lineStyle" | "visible">): Graph2DPointSeriesDraft => {
    const origin = createTemporalFtleGraphOrigin(project!, computed, transfers);
    const rows = temporalFtleGraphRows(computed);
    return { label: "Finite-time Lyapunov profile", table: pointTableStore.publish(rows),
      mode: "line", domain: { min: rows[0]!.x, max: rows.at(-1)!.x,
        includeMin: true, includeMax: true }, temporalFtleOrigin: origin, style };
  };
  const openTemporalFtleProfile = async (result: import("@math3d/core").AnalysisResultEnvelope) => {
    try {
      setProfileActionError("");
      if (!project || !onAuthoringCommit) throw new TypeError("Open a saved Project and Graph editor first.");
      const existing = document.source.objects.find(item => item.kind === "point-series" &&
        item.temporalFtleOrigin?.resultId === result.resultId);
      if (existing) { onSelectionCommit?.({ objectId: existing.id, probe: null });
        setVectorField3DOpen(false); return; }
      const { computed, transfers } = await verifiedFtleProfile(result);
      onAuthoringCommit({ type: "create-point-series", draft: ftleDraft(computed,
        transfers, { color: SCIENTIFIC_GRID_LINE_COLORS[0], lineWidth: 2,
          lineStyle: "solid", visible: true }) });
      setFtleVerified(previous => ({ ...previous, [result.resultId]: transfers }));
      setVectorField3DOpen(false);
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const openPoincareSection = (result: import("@math3d/core").AnalysisResultEnvelope) => {
    try {
      setProfileActionError("");
      if (!project || !onAuthoringCommit ||
          result.provenance.operation.type !== "vector3d.poincare-section")
        throw new TypeError("Open a saved Poincaré Project result and Graph editor first.");
      const existing = document.source.objects.find(item => item.kind === "point-series" &&
        item.poincareOrigin?.resultId === result.resultId);
      if (existing) { onSelectionCommit?.({ objectId: existing.id, probe: null });
        setVectorField3DOpen(false); return; }
      const source = project.workspace.entries.find(item => item.module === "vector3d" &&
        item.expected.id === result.provenance.source.documentId)?.checkpoint;
      if (source?.format !== "math3d.vector-field3d-document")
        throw new TypeError("The pinned section source is missing.");
      const study = computeVectorField3DPoincareSection(source,
        result.provenance.operation.parameters.recipe as unknown as
          import("@math3d/core").PoincareSectionRecipe);
      if (study.publication.resultId !== result.resultId ||
          structuralHash(study.publication.summary) !== structuralHash(result.summary))
        throw new TypeError("Section values changed; recompute the saved recipe.");
      const origin = createPoincareGraphOrigin(project, study);
      const rows = poincareGraphRows(study);
      onAuthoringCommit({ type: "create-point-series", draft: {
        label: "Poincaré crossings", table: pointTableStore.publish(rows),
        mode: "points", domain: { min: 0,
          max: (result.provenance.operation.parameters.recipe as unknown as
            import("@math3d/core").PoincareSectionRecipe).solver.maxTime,
          includeMin: true, includeMax: true }, poincareOrigin: origin,
        style: { color: SCIENTIFIC_GRID_LINE_COLORS[0], lineWidth: 2,
          lineStyle: "solid", visible: true } } });
      setVectorField3DOpen(false);
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const openPoincareReturnMap = (result: import("@math3d/core").AnalysisResultEnvelope) => {
    try {
      setProfileActionError("");
      if (!project || !onAuthoringCommit ||
          result.provenance.operation.type !== "vector3d.poincare-return-map")
        throw new TypeError("Open a saved return-map Project result and Graph editor first.");
      const existing = document.source.objects.find(item => item.kind === "point-series" &&
        item.poincareOrigin?.resultId === result.resultId);
      if (existing) { onSelectionCommit?.({ objectId: existing.id, probe: null });
        setVectorField3DOpen(false); return; }
      const recipe = result.provenance.operation.parameters.recipe as unknown as
        { sectionResultId: string; convergenceTolerance: number };
      const study = computeVectorField3DPoincareReturnMap(project,
        recipe.sectionResultId, recipe.convergenceTolerance);
      if (study.status !== "ready" || !study.publication ||
          study.publication.resultId !== result.resultId ||
          structuralHash(study.publication.summary) !== structuralHash(result.summary))
        throw new TypeError("Return-map values changed; recompute the saved recipe.");
      const origin = createPoincareReturnGraphOrigin(project, study);
      const section = project.workspace.results.find(item => item.resultId ===
        recipe.sectionResultId)!;
      const geometry = (section.provenance.operation.parameters.recipe as unknown as
        import("@math3d/core").PoincareSectionRecipe).section;
      const length = Math.hypot(...geometry.start.map((value, index) =>
        geometry.end[index]! - value));
      onAuthoringCommit({ type: "create-point-series", draft: {
        label: "Poincaré return map", table: pointTableStore.publish(
          poincareReturnGraphRows(study)), mode: "points",
        domain: { min: 0, max: length, includeMin: true, includeMax: true },
        poincareOrigin: origin,
        style: { color: SCIENTIFIC_GRID_LINE_COLORS[1], lineWidth: 2,
          lineStyle: "solid", visible: true } } });
      setVectorField3DOpen(false);
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const profileCards = derivedProfiles.records.map(record =>
    <div key={record.profileId}><DerivedProfileProvenanceCard view="graphs" provenance={record}
      onCompute={() => void derivedProfiles.compute(record.profileId)}
      busy={derivedProfiles.busyId === record.profileId}
      progress={derivedProfiles.busyId === record.profileId ? derivedProfiles.progress : undefined}
      error={derivedProfiles.error || undefined} />
      <button type="button" data-testid="gf07-open-profile-in-graphs"
        disabled={!onAuthoringCommit || !findProjectProfileSelection(project!, record.profileId) ||
          !["current", "not-computed", "source-unverified"].includes(record.reason ?? "current")}
        onClick={() => void openProjectProfile(record.profileId)}>Open profile in Graphs</button>
    </div>);
  const studyPanel = <Graph2DParameterStudyPanel document={document}
    onAuthoringCommit={onAuthoringCommit} onSelectionCommit={onSelectionCommit} />;
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [leftSection, setLeftSection] = useState<"objects" | "services">("objects");
  const [sageRecord, setSageRecord] = useState<SymbolicResultRecord | null>(null);
  const [galleryStartCategory, setGalleryStartCategory] = useState<"All" | "Differential equations" | "Piecewise and data">("All");
  const [quickPresets, setQuickPresets] = useState<readonly Graph2DPreset[]>([]);
  const canOpenPreset = Boolean(onOpenPreset);
  useEffect(() => {
    if (document.source.objects.length || !canOpenPreset) return;
    let active = true;
    void loadGraph2DPresetCatalog().then(catalog => {
      if (active) setQuickPresets(["sine-cosine", "cubic-extrema", "piecewise-data-gaps"]
        .flatMap(id => catalog.get(id) ? [catalog.get(id)!] : []));
    }).catch(() => { if (active) setQuickPresets([]); });
    return () => { active = false; };
  }, [document.source.objects.length, canOpenPreset]);
  const [leftPalette, setLeftPalette] = useState<Graph2DLeftPalette>(readGraph2DLeftPalette);
  const changeLeftPalette = (palette: Graph2DLeftPalette) => {
    setLeftPalette(palette);
    try { window.localStorage.setItem(GRAPH2D_LEFT_PALETTE_KEY, palette); } catch { /* Appearance remains session-local. */ }
  };
  const [presentation, setPresentation] = useState(false);
  const presentationOpener = useRef<HTMLButtonElement>(null);
  const exitPresentation = () => { setPresentation(false); requestAnimationFrame(() => presentationOpener.current?.focus()); };
  const [toolsOpen, setToolsOpen] = useState(false);
  const [calculusOpen, setCalculusOpen] = useState(false);
  const [parameterSpaceOpen, setParameterSpaceOpen] = useState(false);
  const [parameterSpacePlotSlice, setParameterSpacePlotSlice] = useState<ParameterSpacePlotSlice | null>(null);
  const [scienceLab, setScienceLab] = useState<GraphScienceLab | null>(null);
  const scienceLabShortcuts = useRef<Record<GraphScienceLab, HTMLButtonElement | null>>({ ode: null, complex: null });
  const parameterSpaceOpener = useRef<HTMLButtonElement>(null);
  const [calculusPlot, setCalculusPlot] = useState<CalculusPlotState | null>(null);
  const calculusOpener = useRef<HTMLButtonElement>(null);
  const closeCalculus = () => { setCalculusOpen(false); calculusOpener.current?.focus(); };
  const [plotLayers, setPlotLayers] = useState({ tangents: true, derivatives: true,
    critical: true, intervals: true, intersections: true, area: true });
  useEffect(() => {
    if (analysisRequest?.documentId === document.identity.id) {
      setGalleryOpen(false); setGridOpen(false); setGridPreview(null); setScalesOpen(false); setParametersOpen(false);
      setCalculusOpen(false); setParameterSpaceOpen(false); setScienceLab(null); setToolsOpen(true);
    }
  }, [analysisRequest, document.identity.id]);
  const [toolHint, setToolHint] = useState("");
  const [derivedLineStatus, setDerivedLineStatus] = useState<{ id: string; message: string } | null>(null);
  const [scientificImport, setScientificImport] = useState<{
    manifestJson: string; fingerprint: string; locator: Graph2DFieldLocator;
    datasets: ({ datasetId: string; component: string; values: number[]; shape?: never } |
      { datasetId: string; component: string; shape: [number, number] | [number, number, number]; values?: never })[] } | null>(null);
  const [explorerScene, setExplorerScene] = useState<ExplorerSceneSource | null>(() =>
    readExplorerSceneSession(document.identity.id));
  const [sceneSourceStatuses, setSceneSourceStatuses] = useState<Record<string,
    "checking" | "current" | "missing" | "changed" | "error">>({});
  const [sceneLibraryChecking, setSceneLibraryChecking] = useState(false);
  const sceneStatusKey = (scene: ScientificSceneLibraryReference) =>
    `${scientificSceneLibraryKey(scene)}:${scene.fingerprint}`;
  useEffect(() => {
    let active = true;
    const bridge = window.scientificScenes;
    if (!savedScientificScenes.length) { setSceneSourceStatuses({}); setSceneLibraryChecking(false); return; }
    setSceneSourceStatuses(Object.fromEntries(savedScientificScenes.map(scene =>
      [sceneStatusKey(scene), "checking"])));
    if (!bridge?.checkGraphDatasetReference) {
      setSceneSourceStatuses(Object.fromEntries(savedScientificScenes.map(scene =>
        [sceneStatusKey(scene), "error"])));
      return;
    }
    setSceneLibraryChecking(true);
    void (async () => {
      for (const scene of savedScientificScenes) {
        let status: "current" | "missing" | "changed" | "error" = "error";
        try {
          const opened = await bridge.checkGraphDatasetReference({ locator: scene.locator,
            sceneFingerprint: scene.fingerprint });
          if (!opened.ok) status = opened.status;
          else {
            const parsed = parseScientificSceneManifest(opened.source.manifestJson);
            status = parsed.ok && parsed.value.sceneId === scene.sceneId ? "current" : "error";
          }
        } catch { status = "error"; }
        if (!active) break;
        setSceneSourceStatuses(current => ({ ...current, [sceneStatusKey(scene)]: status }));
      }
      if (active) setSceneLibraryChecking(false);
    })();
    return () => { active = false; };
  }, [savedScientificScenes, document.identity.id]);
  const [explorerFieldLayer, setExplorerFieldLayer] = useState<ScientificFieldDocument | null>(null);
  const explorerGraphId = useRef(document.identity.id);
  useEffect(() => {
    if (explorerGraphId.current !== document.identity.id) {
      explorerGraphId.current = document.identity.id;
      setExplorerScene(null);
      setExplorerFieldLayer(null);
      setLinkedExplorerProbe(null);
    }
  }, [document.identity.id]);
  useEffect(() => {
    try {
      if (explorerScene) window.sessionStorage.setItem(EXPLORER_SCENE_SESSION_KEY,
        JSON.stringify({ graphId: document.identity.id, source: explorerScene }));
      else window.sessionStorage.removeItem(EXPLORER_SCENE_SESSION_KEY);
    } catch { try { window.sessionStorage.removeItem(EXPLORER_SCENE_SESSION_KEY); }
      catch { /* The current Explorer remains available without session storage. */ } }
  }, [document.identity.id, explorerScene]);
  const [fieldStatuses, setFieldStatuses] = useState<Record<string, "current" | "changed" | "missing" | "error">>({});
  useEffect(() => setFieldStatuses({}), [document.identity.id]);
  const [fieldRelink, setFieldRelink] = useState<{ referenceId: string; source: {
    manifestJson: string; fingerprint: string; locator: Graph2DFieldLocator;
    datasets: { datasetId: string; component: string; shape: [number, number] | [number, number, number] }[] };
    selectedKey: string } | null>(null);
  useEffect(() => setFieldRelink(null), [document.identity.id]);
  const [fieldRelinkError, setFieldRelinkError] = useState("");
  const relinkSaved = document.source.fieldReferences?.find(item => item.id === fieldRelink?.referenceId);
  const relinkSelected = fieldRelink?.source.datasets.find(item => `${item.datasetId}:${item.component}` === fieldRelink.selectedKey);
  const relinkCandidate = useMemo(() => {
    if (!fieldRelink || !relinkSelected) return null;
    try { return createGraph2DFieldReference(fieldRelink.source.manifestJson, fieldRelink.source.fingerprint,
      fieldRelink.source.locator, relinkSelected.datasetId, relinkSelected.component); }
    catch { return null; }
  }, [fieldRelink, relinkSelected]);
  const relinkReview = relinkSaved && relinkCandidate ? reviewGraph2DFieldRelink(relinkSaved, relinkCandidate) : null;
  const [vectorFieldRelink, setVectorFieldRelink] = useState<{ referenceId: string; source: {
    manifestJson: string; fingerprint: string; locator: Graph2DFieldLocator };
    datasetId: string } | null>(null);
  useEffect(() => setVectorFieldRelink(null), [document.identity.id]);
  const [vectorFieldRelinkError, setVectorFieldRelinkError] = useState("");
  const vectorRelinkSaved = document.source.vectorFieldReferences?.find(item => item.id === vectorFieldRelink?.referenceId);
  const vectorRelinkDatasets = useMemo(() => {
    if (!vectorFieldRelink) return [];
    const parsed = parseScientificSceneManifest(vectorFieldRelink.source.manifestJson);
    return parsed.ok ? parsed.value.datasets.filter(item =>
      item.semanticType === "vector-field" && item.shape.length === 2 && item.components?.length === 2) : [];
  }, [vectorFieldRelink]);
  const vectorRelinkCandidate = useMemo(() => {
    if (!vectorFieldRelink || !vectorRelinkDatasets.some(item => item.id === vectorFieldRelink.datasetId)) return null;
    try { return createGraph2DVectorFieldReference(vectorFieldRelink.source.manifestJson,
      vectorFieldRelink.source.fingerprint, vectorFieldRelink.source.locator, vectorFieldRelink.datasetId); }
    catch { return null; }
  }, [vectorFieldRelink, vectorRelinkDatasets]);
  const vectorRelinkReview = vectorRelinkSaved && vectorRelinkCandidate ?
    reviewGraph2DVectorFieldRelink(vectorRelinkSaved, vectorRelinkCandidate) : null;
  const [scientificDatasetId, setScientificDatasetId] = useState("");
  const [scientificVaryingAxis, setScientificVaryingAxis] = useState<0 | 1 | null>(null);
  const [scientificFixedIndex, setScientificFixedIndex] = useState<number | null>(null);
  const [scientificSlicePreview, setScientificSlicePreview] = useState<{ key: string; preview: Graph2DScientificDatasetPreview } | null>(null);
  const [scientificPlane, setScientificPlane] = useState<Graph2DScientificPlane | null>(null);
  const [scientificVectorPlane, setScientificVectorPlane] =
    useState<readonly [Graph2DScientificPlane, Graph2DScientificPlane] | null>(null);
  const [scientificVolume, setScientificVolume] = useState<Graph2DScientificVolume | null>(null);
  const [scientificTransfer, setScientificTransfer] = useState<ScientificFieldTransfer>(DEFAULT_SCIENTIFIC_FIELD_TRANSFER);
  const [scientificNormalAxis, setScientificNormalAxis] = useState<0 | 1 | 2>(2);
  const [scientificPlaneIndex, setScientificPlaneIndex] = useState(0);
  const scientificPreviewEpoch = useRef(0);
  const [scientificImportBusy, setScientificImportBusy] = useState(false);
  const [scientificImportError, setScientificImportError] = useState("");
  const [linkedPairVerification, setLinkedPairVerification] = useState<{
    document: Graph2DDocument | null; states: Record<string, string> }>({ document: null, states: {} });
  const [linkedRegionColumn, setLinkedRegionColumn] = useState<{
    pairId: string; index: number; probeX: number | undefined } | null>(null);
  const [linkedRegionInterval, setLinkedRegionInterval] = useState<{
    pairId: string; min: string; max: string } | null>(null);
  const [linkedRegionSelectionMode, setLinkedRegionSelectionMode] = useState<{
    pairId: string; kind: "point" | "interval" } | null>(null);
  const [linkedRegionOpenBusy, setLinkedRegionOpenBusy] = useState(false);
  const [linkedRegionOpenError, setLinkedRegionOpenError] = useState("");
  const [linkedRegionFocus, setLinkedRegionFocus] = useState<{
    focus: LinkedRegionGraphFocus; token: number } | null>(null);
  const keepIntersectionForSelection = (next: Graph2DSelection): Graph2DSelection => {
    const saved = document.selection.linkedRegionIntersection;
    const selected = document.source.objects.find(object => object.kind === "point-series" &&
      object.id === next.objectId);
    if (!saved || selected?.kind !== "point-series" ||
        !selected.linkedOrigin || ![saved.columnPairId, saved.rowPairId]
          .includes(selected.linkedOrigin.pairId)) return next;
    const axis = selected.linkedOrigin.pairId === saved.rowPairId ? 1 : 0;
    const [min, max] = saved.bounds[axis];
    return { objectId: selected.id, probe: null,
      linkedRegion: { pairId: selected.linkedOrigin.pairId,
        physical: { kind: "interval", min, max } },
      linkedRegionIntersection: saved };
  };
  const linkedVerificationQueue = useRef<Promise<void>>(Promise.resolve());
  const [scientificPresetOpen, setScientificPresetOpen] = useState(false);
  const [scientificPresetKind, setScientificPresetKind] = useState<"all" | "scalar" | "vector" | "complex" | "explorer">("all");
  const [vectorField3DDocument, setVectorField3DDocument] = useState<VectorField3DDocument | null>(readFieldExplorerSession);
  const [linkedExplorerProbe, setLinkedExplorerProbe] = useState<LinkedExplorerProbe | null>(() => {
    const saved = readFieldExplorerSession() ?? savedVectorField3D;
    return saved?.workspace?.linkedProbe ?? (saved?.workspace?.probe ? {
      point: saved.workspace.probe,
      units: saved.source.axes.map(axis => axis.unit) as [string, string, string] } : null);
  });
  useEffect(() => {
    const saved = savedVectorField3D;
    if (!saved) return;
    setLinkedExplorerProbe(current => current ?? saved.workspace?.linkedProbe ??
      (saved.workspace?.probe ? { point: saved.workspace.probe,
        units: saved.source.axes.map(axis => axis.unit) as [string, string, string] } : null));
  }, [savedVectorField3D?.identity.id]);
  const [vectorField3DOpen, showFieldExplorer] = useState(() => !twoDimensionalOnly && readFieldExplorerSession() !== null);
  function setVectorField3DOpen(open: boolean) {
    if (open && twoDimensionalOnly) {
      setToolHint("The 3D Field Explorer requires WebGL 2. Continue with 2D Graph.");
      return;
    }
    showFieldExplorer(open);
  }
  const [vectorField2DDocument, setVectorField2DDocument] = useState<VectorField2DDocument | null>(null);
  const [vectorField2DOpen, setVectorField2DOpen] = useState(false);
  const [scientificFieldDocument, setScientificFieldDocument] = useState<ScientificFieldDocument | null>(null);
  const [scientificFieldOpen, setScientificFieldOpen] = useState(false);
  useEffect(() => {
    if (!openVectorField2DRequest) return;
    setVectorField2DDocument(openVectorField2DRequest.document);
    setVectorField2DOpen(true);
  }, [openVectorField2DRequest?.token]);
  useEffect(() => {
    if (!openScientificFieldRequest) return;
    setScientificFieldDocument(openScientificFieldRequest.document);
    setScientificFieldOpen(true);
  }, [openScientificFieldRequest?.token]);
  useEffect(() => {
    if (!openVectorField3DRequest) return;
    setVectorField3DDocument(openVectorField3DRequest.document);
    setLinkedExplorerProbe(current => current ?? openVectorField3DRequest.document.workspace?.linkedProbe ?? null);
    setVectorField3DOpen(true);
  }, [openVectorField3DRequest?.token]);
  const labField=useLabDraft("graph")?.field;
  useEffect(()=>{
    if(!labField||twoDimensionalOnly)return;
    setVectorField3DDocument(labField);
    setLinkedExplorerProbe(null);
    setVectorField3DOpen(true);
    stageLabDraft("graph");
  },[labField]);
  const scientificImportAvailable = !twoDimensionalOnly && typeof window !== "undefined" && !!window.scientificScenes?.openGraphDataset;
  const scientificSelected = scientificImport?.datasets.find(item => `${item.datasetId}:${item.component}` === scientificDatasetId);
  const scientificManifest = useMemo(() => scientificImport ? parseScientificSceneManifest(scientificImport.manifestJson) : null,
    [scientificImport]);
  const explorerManifest = useMemo(() => explorerScene ?
    parseScientificSceneManifest(explorerScene.manifestJson) : null, [explorerScene]);
  const currentSceneIsSaved = !!explorerScene && savedScientificScenes.some(scene =>
    scene.fingerprint === explorerScene.fingerprint &&
    scene.locator.kind === explorerScene.locator.kind && scene.locator.value === explorerScene.locator.value);
  const explorerLibrary = [...savedScientificExplorerEntries(savedScientificScenes, sceneSourceStatuses),
    ...scientificExplorerLibrary(!currentSceneIsSaved && explorerManifest?.ok ? explorerManifest.value : null,
    [savedVectorField3D].filter((item): item is VectorField3DDocument => !!item),
    savedScientificFields, explorerScene?.fingerprint)];
  const scientificDataset = scientificManifest?.ok ? scientificManifest.value.datasets.find(item => item.id === scientificSelected?.datasetId) : null;
  const scientificCoordinate = scientificManifest?.ok ? scientificManifest.value.coordinates.find(item => item.id === scientificDataset?.coordinateSystem) : null;
  const scientificExplorerDatasets = scientificManifest?.ok ? scientificManifest.value.datasets
    .filter(item => item.shape.length === 3)
    .map(item => ({ dataset: item,
      eligibility: scientificExplorerEligibility(scientificManifest.value, item) })) : [];
  const scientificSliceKey = scientificImport && scientificSelected?.shape?.length === 2 && scientificVaryingAxis !== null && scientificFixedIndex !== null ?
    `${scientificImport.fingerprint}:${scientificSelected.datasetId}:${scientificSelected.component}:${scientificVaryingAxis}:${scientificFixedIndex}` : "";
  const scientificPreview = useMemo(() => {
    if (!scientificImport) return null;
    const selected = scientificImport.datasets.find(item => `${item.datasetId}:${item.component}` === scientificDatasetId);
    if (!selected || !selected.values) return scientificSlicePreview?.key === scientificSliceKey ? scientificSlicePreview.preview : null;
    try { return previewGraph2DScientificDataset(scientificImport.manifestJson,
      scientificImport.fingerprint, selected.datasetId, selected.values, selected.component); }
    catch { return null; }
  }, [scientificImport, scientificDatasetId, scientificSlicePreview, scientificSliceKey]);
  const scientificImportedLines = scientificImport && scientificSelected?.shape?.length === 2 ? document.source.objects.filter(item =>
    item.kind === "point-series" && item.origin?.sceneFingerprint === scientificImport.fingerprint &&
    item.origin.datasetId === scientificSelected.datasetId && (item.origin.component ?? "scalar") === scientificSelected.component &&
    item.origin.slice) : [];
  const scientificLineAlreadyImported = !!scientificPreview?.origin.slice && scientificImportedLines.some(item =>
    item.kind === "point-series" && item.origin?.slice?.varyingAxis === scientificPreview.origin.slice?.varyingAxis &&
    item.origin?.slice?.fixedIndex === scientificPreview.origin.slice?.fixedIndex);
  const scientificFieldAlreadySaved = !!scientificImport && !!scientificSelected && !!document.source.fieldReferences?.some(item =>
    item.sceneFingerprint === scientificImport.fingerprint && item.datasetId === scientificSelected.datasetId &&
    item.component === scientificSelected.component);
  const scientificVectorFieldAlreadySaved = !!scientificImport && !!scientificSelected &&
    !!document.source.vectorFieldReferences?.some(item => item.components[0].sceneFingerprint === scientificImport.fingerprint &&
      item.components[0].datasetId === scientificSelected.datasetId);
  const scientificFieldViewed = !!scientificSelected && (scientificPlane?.datasetId === scientificSelected.datasetId &&
    scientificPlane.component === scientificSelected.component || scientificVolume?.datasetId === scientificSelected.datasetId &&
    scientificVolume.component === scientificSelected.component);
  const selectDefaultScientificSlice = (shape?: readonly number[]) => {
    const axis = shape?.length === 2 ? shape[0] >= 2 ? 0 : shape[1] >= 2 ? 1 : null : null;
    setScientificVaryingAxis(axis);
    setScientificFixedIndex(axis === null ? null : Math.floor(shape![1 - axis]! / 2));
    setScientificNormalAxis(2); setScientificPlaneIndex(shape?.length === 3 ? Math.floor(shape[2]! / 2) : 0);
  };
  const resetScientificSlice = () => { scientificPreviewEpoch.current += 1; setScientificSlicePreview(null);
    setScientificPlane(null); setScientificVectorPlane(null); setScientificVolume(null); setScientificVaryingAxis(null);
    setScientificFixedIndex(null); setScientificTransfer(DEFAULT_SCIENTIFIC_FIELD_TRANSFER); setScientificImportError(""); };
  const previewScientificSlice = async () => {
    if (!scientificImport || scientificSelected?.shape?.length !== 2 || scientificVaryingAxis === null || scientificFixedIndex === null ||
        !window.scientificScenes?.previewGraphSlice) return;
    const epoch = ++scientificPreviewEpoch.current;
    setScientificImportBusy(true); setScientificImportError(""); setScientificSlicePreview(null);
    setScientificVectorPlane(null);
    try {
      const line = await window.scientificScenes.previewGraphSlice({ fingerprint: scientificImport.fingerprint,
        datasetId: scientificSelected.datasetId, component: scientificSelected.component,
        varyingAxis: scientificVaryingAxis, fixedIndex: scientificFixedIndex });
      const preview = previewGraph2DScientificSlice(scientificImport.manifestJson, scientificImport.fingerprint, line);
      if (scientificPreviewEpoch.current === epoch) setScientificSlicePreview({ key: scientificSliceKey, preview });
    } catch (error) { if (scientificPreviewEpoch.current === epoch) setScientificImportError((error as Error).message); }
    finally { if (scientificPreviewEpoch.current === epoch) setScientificImportBusy(false); }
  };
  const previewScientificPlane = async (transfer = scientificTransfer) => {
    if (!scientificImport || !scientificSelected?.shape || !window.scientificScenes?.previewGraphPlane) return;
    const selected = scientificSelected, source = scientificImport;
    const normalAxis = selected.shape.length === 3 ? scientificNormalAxis : null;
    const fixedIndex = selected.shape.length === 3 ? scientificPlaneIndex : null;
    const epoch = ++scientificPreviewEpoch.current;
    setScientificImportBusy(true); setScientificImportError(""); setScientificPlane(null);
    setScientificVectorPlane(null); setScientificVolume(null);
    try {
      const plane = await window.scientificScenes.previewGraphPlane({ fingerprint: source.fingerprint,
        datasetId: selected.datasetId, component: selected.component, normalAxis, fixedIndex });
      const verified = verifyGraph2DScientificPlane(source.manifestJson, source.fingerprint, plane);
      if (scientificPreviewEpoch.current === epoch) { setScientificTransfer(transfer); setScientificPlane(verified); }
    } catch (error) { if (scientificPreviewEpoch.current === epoch) setScientificImportError((error as Error).message); }
    finally { if (scientificPreviewEpoch.current === epoch) setScientificImportBusy(false); }
  };
  const previewScientificVectorPlane = async () => {
    if (!scientificImport || !scientificSelected || scientificSelected.shape?.length !== 2 ||
        scientificDataset?.semanticType !== "vector-field" || scientificDataset.components?.length !== 2 ||
        !window.scientificScenes?.previewVectorPlane) return;
    const source = scientificImport, datasetId = scientificSelected.datasetId;
    const components: [string, string] = [scientificDataset.components[0]!.name, scientificDataset.components[1]!.name];
    const epoch = ++scientificPreviewEpoch.current;
    setScientificImportBusy(true); setScientificImportError(""); setScientificPlane(null);
    setScientificVectorPlane(null); setScientificVolume(null);
    try {
      const planes = await window.scientificScenes.previewVectorPlane({ fingerprint: source.fingerprint,
        datasetId, components });
      const verified = verifyGraph2DScientificVectorPlane(source.manifestJson, source.fingerprint, planes);
      if (scientificPreviewEpoch.current === epoch) {
        setScientificVectorPlane(verified);
        const saved = document.source.vectorFieldReferences?.find(item =>
          item.components[0].sceneFingerprint === source.fingerprint && item.components[0].datasetId === datasetId);
        if (saved) setFieldStatuses(current => ({ ...current, [saved.id]: "current" }));
      }
    } catch (error) {
      if (scientificPreviewEpoch.current === epoch) {
        const message = (error as Error).message;
        setScientificImportError(message);
        const saved = document.source.vectorFieldReferences?.find(item =>
          item.components[0].sceneFingerprint === source.fingerprint && item.components[0].datasetId === datasetId);
        if (saved) setFieldStatuses(current => ({ ...current, [saved.id]:
          /ENOENT|not found|does not exist|missing/i.test(message) ? "missing" : "changed" }));
      }
    }
    finally { if (scientificPreviewEpoch.current === epoch) setScientificImportBusy(false); }
  };
  const previewScientificVolume = async (transfer = scientificTransfer) => {
    if (!scientificImport || scientificSelected?.shape?.length !== 3 || !window.scientificScenes?.previewGraphVolume) return;
    const selected = scientificSelected, source = scientificImport;
    const epoch = ++scientificPreviewEpoch.current;
    setScientificImportBusy(true); setScientificImportError(""); setScientificVolume(null);
    setScientificVectorPlane(null); setScientificPlane(null);
    try {
      const volume = await window.scientificScenes.previewGraphVolume({ fingerprint: source.fingerprint,
        datasetId: selected.datasetId, component: selected.component });
      const verified = verifyGraph2DScientificVolume(source.manifestJson, source.fingerprint, volume);
      if (scientificPreviewEpoch.current === epoch) { setScientificTransfer(transfer); setScientificVolume(verified); }
    } catch (error) { if (scientificPreviewEpoch.current === epoch) setScientificImportError((error as Error).message); }
    finally { if (scientificPreviewEpoch.current === epoch) setScientificImportBusy(false); }
  };
  const openScientificDataset = async (preset?: ScientificFieldPresetId) => {
    if (!window.scientificScenes?.openGraphDataset) return;
    const previousFingerprint = scientificImport?.fingerprint;
    setScientificPresetOpen(false);
    resetScientificSlice();
    setScientificImport(null);
    setScientificImportBusy(true); setScientificImportError("");
    try {
      if (previousFingerprint) await window.scientificScenes.closeGraphDataset(previousFingerprint);
      const opened = preset ? await window.scientificScenes.openGraphDatasetPreset(preset) :
        await window.scientificScenes.openGraphDataset();
      if (opened.ok) { setScientificImport(opened.source); const first = opened.source.datasets[0];
        setScientificDatasetId(first ? `${first.datasetId}:${first.component}` : "");
        selectDefaultScientificSlice(first?.shape); }
      else if (!opened.canceled) setScientificImportError(opened.error);
    } catch (error) { setScientificImportError((error as Error).message); }
    finally { setScientificImportBusy(false); }
  };
  const saveScientificFieldReference = () => {
    if (!scientificImport || !scientificSelected?.shape || !onAuthoringCommit ||
        !(scientificPlane?.datasetId === scientificSelected.datasetId && scientificPlane.component === scientificSelected.component ||
          scientificVolume?.datasetId === scientificSelected.datasetId && scientificVolume.component === scientificSelected.component)) return;
    try {
      const reference = createGraph2DFieldReference(scientificImport.manifestJson, scientificImport.fingerprint,
        scientificImport.locator, scientificSelected.datasetId, scientificSelected.component);
      if (!scientificDataset?.quantity) throw new TypeError("Field quantity metadata is unavailable.");
      const threeDimensional = scientificSelected.shape.length === 3;
      const workspace = createScientificFieldDocument({ reference,
        quantity: { name: scientificDataset.quantity.name, unit: scientificDataset.quantity.unit },
        display: { view: threeDimensional && scientificVolume ? "volume" : "plane",
          normalAxis: threeDimensional ? scientificNormalAxis : null,
          fixedIndex: threeDimensional ? scientificPlaneIndex : null, transfer: scientificTransfer } },
      { stableKey: reference.id, title: `${scientificDataset.quantity.name} · ${scientificSelected.component}` });
      onAuthoringCommit({ type: "save-field-reference", reference });
      onSaveScientificField?.(workspace);
      setScientificFieldDocument(workspace);
      setFieldStatuses(current => ({ ...current, [reference.id]: "current" }));
      setScientificImportError("");
    } catch (error) { setScientificImportError((error as Error).message); }
  };
  const saveScientificComplexField = (line: ScientificComplexVolumeLineSelection) => {
    if (!scientificImport || !scientificDataset || !onSaveScientificField ||
        scientificDataset.semanticType !== "complex-scalar-field" || scientificDataset.shape.length !== 3)
      throw new TypeError("A verified 3D complex field is required.");
    const real = createGraph2DFieldReference(scientificImport.manifestJson, scientificImport.fingerprint,
      scientificImport.locator, scientificDataset.id, "real");
    const imaginary = createGraph2DFieldReference(scientificImport.manifestJson, scientificImport.fingerprint,
      scientificImport.locator, scientificDataset.id, "imaginary");
    const source = { reference: real, paired: { imaginary, line },
      quantity: { name: scientificDataset.quantity.name, unit: scientificDataset.quantity.unit },
      display: { view: "plane" as const, normalAxis: line.normalAxis,
        fixedIndex: line.planeFixedIndex, transfer: { mode: "data" as const } } };
    const saved = savedScientificFields.find(item => item.source.reference.id === real.id && item.source.paired);
    const workspace = saved ? reviseScientificFieldDocument(saved, source) :
      createScientificFieldDocument(source, { stableKey: real.id,
        title: scientificDataset.quantity.name + " · 3D complex field" });
    if (saved) invalidateVerifiedScientificFieldResults(saved.identity.id);
    onSaveScientificField(workspace);
    setScientificFieldDocument(workspace);
    setFieldStatuses(current => ({ ...current, [real.id]: "current" }));
  };
  const saveScientificVectorFieldReference = async () => {
    if (!scientificImport || !scientificSelected || !scientificVectorPlane || !onAuthoringCommit ||
        !window.scientificScenes?.previewVectorPlane || scientificImportBusy ||
        scientificVectorPlane[0].datasetId !== scientificSelected.datasetId) return;
    const source = scientificImport, datasetId = scientificSelected.datasetId;
    const components: [string, string] = [scientificVectorPlane[0].component, scientificVectorPlane[1].component];
    const epoch = ++scientificPreviewEpoch.current;
    setScientificImportBusy(true); setScientificImportError(""); setScientificVectorPlane(null);
    try {
      const planes = await window.scientificScenes.previewVectorPlane({ fingerprint: source.fingerprint,
        datasetId, components });
      const verified = verifyGraph2DScientificVectorPlane(source.manifestJson, source.fingerprint, planes);
      if (scientificPreviewEpoch.current !== epoch) return;
      const reference = createGraph2DVectorFieldReference(source.manifestJson, source.fingerprint,
        source.locator, datasetId);
      const quantity = scientificDataset?.quantity;
      if (!quantity) throw new TypeError("Vector quantity metadata is unavailable.");
      const workspace = createVectorField2DDocument({ reference,
        quantity: { name: quantity.name, unit: quantity.unit },
        display: { density: [17, 17], maxGlyphs: 512, magnitudeScale: 1 } },
      { stableKey: reference.id, title: quantity.name + " · 2D vector field" });
      onAuthoringCommit({ type: "save-vector-field-reference", reference });
      onSaveVectorField2D?.(workspace);
      setVectorField2DDocument(workspace);
      setScientificVectorPlane(verified);
      setFieldStatuses(current => ({ ...current, [reference.id]: "current" }));
    } catch (error) { if (scientificPreviewEpoch.current === epoch) setScientificImportError((error as Error).message); }
    finally { if (scientificPreviewEpoch.current === epoch) setScientificImportBusy(false); }
  };
  const openSavedVectorField2DWorkspace = async (reference: Graph2DVectorFieldReference) => {
    if (scientificImportBusy) return;
    if (savedVectorField2D?.source.reference.id === reference.id &&
        savedVectorField2D.source.reference.components[0]?.sceneFingerprint === reference.components[0]?.sceneFingerprint) {
      setVectorField2DDocument(savedVectorField2D); setVectorField2DOpen(true); return;
    }
    if (!window.scientificScenes?.openGraphDatasetReference) return;
    setScientificImportBusy(true); setScientificImportError("");
    let fingerprint: string | null = null;
    try {
      const first = reference.components[0]!;
      const opened = await window.scientificScenes.openGraphDatasetReference({
        locator: first.locator, sceneFingerprint: first.sceneFingerprint });
      if (!opened.ok) throw new Error("Saved source " + opened.status + ": " + opened.error);
      fingerprint = opened.source.fingerprint;
      if (inspectGraph2DVectorFieldReference(reference, opened.source.manifestJson) !== "current")
        throw new Error("Saved vector components, axes, shape or checksums changed.");
      const parsed = parseScientificSceneManifest(opened.source.manifestJson);
      if (!parsed.ok) throw new Error(parsed.errors.join(" "));
      const quantity = parsed.value.datasets.find(item => item.id === first.datasetId)?.quantity;
      if (!quantity) throw new TypeError("Saved vector quantity metadata is unavailable.");
      const workspace = createVectorField2DDocument({ reference,
        quantity: { name: quantity.name, unit: quantity.unit },
        display: { density: [17, 17], maxGlyphs: 512, magnitudeScale: 1 } },
      { stableKey: reference.id, title: quantity.name + " · 2D vector field" });
      onSaveVectorField2D?.(workspace);
      setVectorField2DDocument(workspace); setVectorField2DOpen(true);
    } catch (error) { setScientificImportError((error as Error).message); }
    finally { if (fingerprint) await window.scientificScenes.closeGraphDataset(fingerprint);
      setScientificImportBusy(false); }
  };
  const openExplorerSceneDataset = async (datasetId: string,
    sourceOverride?: ExplorerSceneSource) => {
    const source = sourceOverride ?? scientificImport ?? explorerScene;
    if (!source || scientificImportBusy) return;
    setScientificImportBusy(true); setScientificImportError("");
    try {
      const parsed = parseScientificSceneManifest(source.manifestJson);
      if (!parsed.ok) throw new TypeError(parsed.errors.join(" "));
      if (scientificImport) onSaveScientificScene?.(scientificSceneReferenceFromManifest(parsed.value,
        source.fingerprint, source.locator));
      const dataset = parsed.value.datasets.find(item => item.id === datasetId);
      if (!dataset || dataset.shape.length !== 3)
        throw new TypeError("The selected 3D dataset is unavailable.");
      const coordinate = parsed.value.coordinates.find(item => item.id === dataset.coordinateSystem);
      if (!coordinate || coordinate.kind !== "cartesian" || coordinate.axes.length !== 3 ||
          dataset.shape.some(size => size < 2))
        throw new TypeError("The selected field requires a regular 3D Cartesian grid.");
      setExplorerScene({ manifestJson: source.manifestJson, fingerprint: source.fingerprint,
        locator: source.locator });
      if (dataset.semanticType !== "vector-field") {
        const reference = createGraph2DFieldReference(source.manifestJson, source.fingerprint,
          source.locator, dataset.id, dataset.semanticType === "complex-scalar-field" ? "real" : "scalar");
        const paired = dataset.semanticType === "complex-scalar-field" ? {
          imaginary: createGraph2DFieldReference(source.manifestJson, source.fingerprint,
            source.locator, dataset.id, "imaginary"),
          line: { normalAxis: 2 as const, planeFixedIndex: Math.floor(dataset.shape[2]! / 2),
            varyingAxis: 0 as const, fixedIndex: Math.floor(dataset.shape[1]! / 2) } } : undefined;
        const field = createScientificFieldDocument({ reference, ...(paired ? { paired } : {}),
          quantity: { name: dataset.quantity.name, unit: dataset.quantity.unit },
          display: { view: paired ? "plane" : "volume", normalAxis: 2,
            fixedIndex: Math.floor(dataset.shape[2]! / 2), transfer: { mode: "data" } } },
        { stableKey: reference.id, title: `${dataset.quantity.name} · ${paired ? "3D complex field" : "scalar"}` });
        if (scientificImport) await window.scientificScenes?.closeGraphDataset(source.fingerprint);
        setScientificImport(null); setExplorerFieldLayer(field); setVectorField3DOpen(true);
        return;
      }
      const eligibility = scientificExplorerEligibility(parsed.value, dataset);
      if (!eligibility.ready || !eligibility.timeUnit) throw new TypeError(eligibility.reason);
      const refs = dataset.components!.map(part => createGraph2DFieldReference(
        source.manifestJson, source.fingerprint, source.locator,
        dataset.id, part.name)) as [Graph2DFieldReference, Graph2DFieldReference, Graph2DFieldReference];
      const axes = coordinate.axes.map((axis, index) => ({ role: (["x", "y", "z"] as const)[index]!,
        label: axis.name, unit: axis.unit, min: coordinate.origin[index]!,
        max: coordinate.origin[index]! + coordinate.spacing[index]! *
          (dataset.shape[index]! - 1) })) as unknown as VectorField3DSource["axes"];
      const vectorSource: VectorField3DSource = { axes, timeUnit: eligibility.timeUnit, field: { kind: "scientific-bundle",
        componentUnits: [dataset.quantity.unit, dataset.quantity.unit,
          dataset.quantity.unit], references: refs }, seeds: [],
        display: { density: [5, 5, 5], maxGlyphs: 512, magnitudeScale: 1, colorBy: "speed" },
        solver: { absoluteTolerance: 1e-6, relativeTolerance: 1e-6, maxSteps: 10000, maxTime: 20 } };
      const next = createVectorField3DDocument(vectorSource, { stableKey: `${source.fingerprint}:${dataset.id}`,
        title: `${parsed.value.title} · ${dataset.quantity.name}` });
      if (scientificImport) await window.scientificScenes?.closeGraphDataset(source.fingerprint);
      setVectorField3DDocument(next); setExplorerFieldLayer(null);
      setVectorField3DOpen(true); setScientificImport(null);
    } catch (error) { setScientificImportError((error as Error).message); }
    finally { setScientificImportBusy(false); }
  };
  const openScientificVectorField3D = () => scientificDataset &&
    openExplorerSceneDataset(scientificDataset.id);
  const browseExplorerScene = async (example?: BuiltinExplorerSceneId) => {
    const bridge = window.scientificScenes;
    if (!bridge?.openGraphDataset || !bridge.openGraphDatasetPreset || scientificImportBusy) return;
    setScientificImportBusy(true); setScientificImportError("");
    let fingerprint: string | null = null;
    let selected: { source: ExplorerSceneSource; datasetId: string } | null = null;
    try {
      const opened = example ? await bridge.openGraphDatasetPreset(example) :
        await bridge.openGraphDataset();
      if (!opened.ok) { if (!opened.canceled) setScientificImportError(opened.error); return; }
      fingerprint = opened.source.fingerprint;
      const parsed = parseScientificSceneManifest(opened.source.manifestJson);
      if (!parsed.ok) throw new TypeError(parsed.errors.join(" "));
      const source = { manifestJson: opened.source.manifestJson,
        fingerprint: opened.source.fingerprint, locator: opened.source.locator };
      onSaveScientificScene?.(scientificSceneReferenceFromManifest(parsed.value,
        source.fingerprint, source.locator));
      setExplorerScene(source);
      if (example) {
        const dataset = parsed.value.datasets.find(item => item.shape.length === 3);
        if (!dataset) throw new TypeError("This example has no 3D field for Explorer.");
        selected = { source, datasetId: dataset.id };
      }
    } catch (error) { setScientificImportError((error as Error).message); }
    finally {
      if (fingerprint) try { await bridge.closeGraphDataset(fingerprint); }
        catch (error) { setScientificImportError((error as Error).message); }
      setScientificImportBusy(false);
    }
    if (selected) await openExplorerSceneDataset(selected.datasetId, selected.source);
  };
  const recheckExplorerLibraryScene = async (entry: ExplorerLibraryEntry, openDataset = false) => {
    const scene = savedScientificScenes.find(item => scientificSceneLibraryKey(item) === entry.sceneKey);
    const bridge = window.scientificScenes;
    if (!scene || !bridge?.checkGraphDatasetReference || scientificImportBusy) return;
    const key = sceneStatusKey(scene);
    setSceneSourceStatuses(current => ({ ...current, [key]: "checking" }));
    setScientificImportError("");
    let source: ExplorerSceneSource | null = null;
    try {
      const opened = await bridge.checkGraphDatasetReference({ locator: scene.locator,
        sceneFingerprint: scene.fingerprint });
      if (!opened.ok) {
        setSceneSourceStatuses(current => ({ ...current, [key]: opened.status }));
        return;
      }
      const parsed = parseScientificSceneManifest(opened.source.manifestJson);
      const status = parsed.ok && parsed.value.sceneId === scene.sceneId ? "current" : "error";
      setSceneSourceStatuses(current => ({ ...current, [key]: status }));
      if (status === "current") source = { manifestJson: opened.source.manifestJson,
        fingerprint: opened.source.fingerprint, locator: opened.source.locator };
    } catch (error) {
      setSceneSourceStatuses(current => ({ ...current, [key]: "error" }));
      setScientificImportError((error as Error).message);
    }
    if (source && openDataset) await openExplorerSceneDataset(entry.datasetId, source);
  };
  const openExplorerLibraryEntry = (entry: ExplorerLibraryEntry) => {
    if (!entry.ready) return;
    setScientificImportError("");
    if (entry.sceneKey) { void recheckExplorerLibraryScene(entry, true); return; }
    if (entry.origin === "scene") { void openExplorerSceneDataset(entry.datasetId); return; }
    if (entry.kind === "vector") {
      const vector = [vectorField3DDocument, savedVectorField3D].find(item =>
        item?.identity.id === entry.documentId);
      if (vector) { setVectorField3DDocument(vector); setExplorerFieldLayer(null);
        setLinkedExplorerProbe(current => current ?? vector.workspace?.linkedProbe ?? null);
        setVectorField3DOpen(true); }
      return;
    }
    const field = savedScientificFields.find(item => item.identity.id === entry.documentId);
    if (field) setExplorerFieldLayer(field);
  };
  const openSavedFieldReference = async (reference: Graph2DFieldReference) => {
    if (!window.scientificScenes?.openGraphDatasetReference || scientificImportBusy) return;
    const savedScientificField = savedScientificFields.find(item => item.source.reference.id === reference.id &&
      item.source.reference.sceneFingerprint === reference.sceneFingerprint && !item.source.derivation);
    if (savedScientificField) {
      resetScientificSlice(); setScientificImport(null);
      setScientificFieldDocument(savedScientificField); setScientificFieldOpen(true); return;
    }
    setScientificImportBusy(true); setScientificImportError("");
    resetScientificSlice();
    setScientificImport(null);
    let fingerprint: string | null = null;
    try {
      const opened = await window.scientificScenes.openGraphDatasetReference({ locator: reference.locator,
        sceneFingerprint: reference.sceneFingerprint });
      if (!opened.ok) { setFieldStatuses(current => ({ ...current, [reference.id]: opened.status })); return; }
      fingerprint = opened.source.fingerprint;
      const status = inspectGraph2DFieldReference(reference, opened.source.manifestJson);
      setFieldStatuses(current => ({ ...current, [reference.id]: status }));
      if (status !== "current") return;
      const parsed = parseScientificSceneManifest(opened.source.manifestJson);
      if (!parsed.ok) throw new TypeError(parsed.errors.join(" "));
      const quantity = parsed.value.datasets.find(item => item.id === reference.datasetId)?.quantity;
      if (!quantity) throw new TypeError("Saved field quantity metadata is unavailable.");
      const threeDimensional = reference.shape.length === 3;
      const axis = threeDimensional ? 2 : null;
      const workspace = createScientificFieldDocument({ reference,
        quantity: { name: quantity.name, unit: quantity.unit },
        display: { view: "plane", normalAxis: axis,
          fixedIndex: axis === null ? null : Math.floor(reference.shape[axis]! / 2),
          transfer: DEFAULT_SCIENTIFIC_FIELD_TRANSFER } },
      { stableKey: reference.id, title: `${quantity.name} · ${reference.component}` });
      onSaveScientificField?.(workspace);
      setScientificFieldDocument(workspace); setScientificFieldOpen(true);
    } catch (error) { setFieldStatuses(current => ({ ...current, [reference.id]: "error" }));
      setScientificImportError((error as Error).message); }
    finally { if (fingerprint) await window.scientificScenes.closeGraphDataset(fingerprint);
      setScientificImportBusy(false); }
  };
  const openSavedVectorFieldReference = async (reference: Graph2DVectorFieldReference) => {
    if (!window.scientificScenes?.openGraphDatasetReference || !window.scientificScenes.previewVectorPlane ||
        scientificImportBusy) return;
    resetScientificSlice(); setScientificImport(null); setScientificImportBusy(true);
    const epoch = scientificPreviewEpoch.current;
    const saved = reference.components[0]!;
    let activeFingerprint: string | null = null;
    try {
      const opened = await window.scientificScenes.openGraphDatasetReference({ locator: saved.locator,
        sceneFingerprint: saved.sceneFingerprint });
      if (opened.ok) activeFingerprint = opened.source.fingerprint;
      if (scientificPreviewEpoch.current !== epoch) return;
      if (!opened.ok) {
        setFieldStatuses(current => ({ ...current, [reference.id]: opened.status }));
        return;
      }
      if (inspectGraph2DVectorFieldReference(reference, opened.source.manifestJson) !== "current")
        throw new Error("Saved vector components, axes, shape or checksums changed.");
      const datasetId = saved.datasetId;
      const components: [string, string] = [reference.components[0]!.component, reference.components[1]!.component];
      const planes = await window.scientificScenes.previewVectorPlane({ fingerprint: opened.source.fingerprint,
        datasetId, components });
      const verified = verifyGraph2DScientificVectorPlane(opened.source.manifestJson, opened.source.fingerprint, planes);
      if (scientificPreviewEpoch.current !== epoch) return;
      const selected = opened.source.datasets.find(item => item.datasetId === datasetId &&
        item.component === components[0]);
      if (!selected) throw new Error("Saved vector components are absent from the verified source.");
      setScientificImport(opened.source);
      setScientificDatasetId(datasetId + ":" + components[0]);
      selectDefaultScientificSlice(selected.shape);
      setScientificVectorPlane(verified);
      setFieldStatuses(current => ({ ...current, [reference.id]: "current" }));
      activeFingerprint = null;
    } catch (error) {
      if (scientificPreviewEpoch.current === epoch) {
        const message = (error as Error).message;
        setFieldStatuses(current => ({ ...current, [reference.id]:
          /ENOENT|not found|does not exist|missing/i.test(message) ? "missing" : "changed" }));
        setScientificImportError(message);
      }
    } finally {
      if (activeFingerprint) void window.scientificScenes.closeGraphDataset(activeFingerprint);
      if (scientificPreviewEpoch.current === epoch) setScientificImportBusy(false);
    }
  };
  const chooseFieldRelink = async (reference: Graph2DFieldReference) => {
    if (!window.scientificScenes?.chooseGraphDatasetRelink || scientificImportBusy) return;
    setVectorFieldRelink(null);
    setScientificImportBusy(true); setFieldRelinkError("");
    try {
      const picked = await window.scientificScenes.chooseGraphDatasetRelink();
      if (!picked.ok) { if (!picked.canceled) setFieldRelinkError(picked.error); return; }
      const preferred = picked.source.datasets.find(item => item.datasetId === reference.datasetId &&
        item.component === reference.component) ?? picked.source.datasets[0]!;
      setFieldRelink({ referenceId: reference.id, source: picked.source,
        selectedKey: `${preferred.datasetId}:${preferred.component}` });
    } catch (error) { setFieldRelinkError((error as Error).message); }
    finally { setScientificImportBusy(false); }
  };
  const acceptFieldRelink = async () => {
    if (!fieldRelink || !relinkSaved || !relinkSelected || !relinkReview?.eligible ||
        !onAuthoringCommit || !window.scientificScenes?.openGraphDatasetReference || scientificImportBusy) return;
    setScientificImportBusy(true); setFieldRelinkError("");
    try {
      // A fresh bundle read closes the time-of-check/time-of-use gap after the comparison was displayed.
      const opened = await window.scientificScenes.openGraphDatasetReference({
        locator: fieldRelink.source.locator, sceneFingerprint: fieldRelink.source.fingerprint });
      if (!opened.ok) throw new Error(`Replacement ${opened.status}: ${opened.error}`);
      try {
        const replacement = createGraph2DFieldReference(opened.source.manifestJson, opened.source.fingerprint,
          opened.source.locator, relinkSelected.datasetId, relinkSelected.component);
        if (!reviewGraph2DFieldRelink(relinkSaved, replacement).eligible)
          throw new Error("Replacement component, axes, shape or checksum changed during verification.");
        const parsed = parseScientificSceneManifest(opened.source.manifestJson);
        if (!parsed.ok) throw new Error(parsed.errors.join(" "));
        const quantity = parsed.value.datasets.find(item => item.id === replacement.datasetId)?.quantity;
        if (!quantity) throw new Error("Replacement field quantity metadata is unavailable.");
        const savedWorkspace = savedScientificFields.find(item => item.source.reference.id === relinkSaved.id &&
          !item.source.derivation);
        const revisedWorkspace = savedWorkspace ? reviseScientificFieldDocument(savedWorkspace, {
          ...savedWorkspace.source, reference: { ...replacement, id: relinkSaved.id },
          quantity: { name: quantity.name, unit: quantity.unit } }) : null;
        onAuthoringCommit({ type: "relink-field-reference", referenceId: relinkSaved.id, replacement });
        if (revisedWorkspace) { invalidateVerifiedScientificFieldResults(revisedWorkspace.identity.id);
          onSaveScientificField?.(revisedWorkspace);
          setScientificFieldDocument(revisedWorkspace); setScientificFieldOpen(false); }
        setFieldStatuses(current => ({ ...current, [relinkSaved.id]: "current" }));
        setFieldRelink(null);
      } finally { await window.scientificScenes.closeGraphDataset(opened.source.fingerprint); }
    } catch (error) { setFieldRelinkError((error as Error).message); }
    finally { setScientificImportBusy(false); }
  };
  const chooseVectorFieldRelink = async (reference: Graph2DVectorFieldReference) => {
    if (!window.scientificScenes?.chooseGraphDatasetRelink || scientificImportBusy) return;
    setFieldRelink(null); setVectorFieldRelinkError(""); setScientificImportBusy(true);
    try {
      const picked = await window.scientificScenes.chooseGraphDatasetRelink();
      if (!picked.ok) { if (!picked.canceled) setVectorFieldRelinkError(picked.error); return; }
      const parsed = parseScientificSceneManifest(picked.source.manifestJson);
      const candidates = parsed.ok ? parsed.value.datasets.filter(item =>
        item.semanticType === "vector-field" && item.shape.length === 2 && item.components?.length === 2) : [];
      if (!candidates.length) throw new TypeError("Replacement has no complete two-component 2D vector field.");
      const preferred = candidates.find(item => item.id === reference.components[0]!.datasetId) ?? candidates[0]!;
      setVectorFieldRelink({ referenceId: reference.id, source: picked.source, datasetId: preferred.id });
    } catch (error) { setVectorFieldRelinkError((error as Error).message); }
    finally { setScientificImportBusy(false); }
  };
  const acceptVectorFieldRelink = async () => {
    if (!vectorFieldRelink || !vectorRelinkSaved || !vectorRelinkReview?.eligible || !onAuthoringCommit ||
        !window.scientificScenes?.openGraphDatasetReference || !window.scientificScenes.previewVectorPlane ||
        scientificImportBusy) return;
    setScientificImportBusy(true); setVectorFieldRelinkError("");
    try {
      const opened = await window.scientificScenes.openGraphDatasetReference({
        locator: vectorFieldRelink.source.locator, sceneFingerprint: vectorFieldRelink.source.fingerprint });
      if (!opened.ok) throw new Error(`Replacement ${opened.status}: ${opened.error}`);
      try {
        const replacement = createGraph2DVectorFieldReference(opened.source.manifestJson, opened.source.fingerprint,
          opened.source.locator, vectorFieldRelink.datasetId);
        if (!reviewGraph2DVectorFieldRelink(vectorRelinkSaved, replacement).eligible)
          throw new Error("Replacement vector components, axes, shape or checksums changed during verification.");
        const components: [string, string] = [replacement.components[0]!.component, replacement.components[1]!.component];
        const planes = await window.scientificScenes.previewVectorPlane({ fingerprint: opened.source.fingerprint,
          datasetId: vectorFieldRelink.datasetId, components });
        verifyGraph2DScientificVectorPlane(opened.source.manifestJson, opened.source.fingerprint, planes);
        const parsed = parseScientificSceneManifest(opened.source.manifestJson);
        if (!parsed.ok) throw new Error(parsed.errors.join(" "));
        const quantity = parsed.value.datasets.find(item => item.id === vectorFieldRelink.datasetId)?.quantity;
        if (!quantity) throw new Error("Replacement vector quantity metadata is unavailable.");
        const revisedWorkspace = savedVectorField2D?.source.reference.id === vectorRelinkSaved.id ?
          reviseVectorField2DDocument(savedVectorField2D, { ...savedVectorField2D.source, reference: {
            ...replacement, id: vectorRelinkSaved.id }, quantity: { name: quantity.name, unit: quantity.unit } }) : null;
        onAuthoringCommit({ type: "relink-vector-field-reference", referenceId: vectorRelinkSaved.id, replacement });
        if (revisedWorkspace) { onSaveVectorField2D?.(revisedWorkspace);
          setVectorField2DDocument(revisedWorkspace); setVectorField2DOpen(false); }
        resetScientificSlice(); setScientificImport(null);
        setFieldStatuses(current => ({ ...current, [vectorRelinkSaved.id]: "current" }));
        setVectorFieldRelink(null);
      } finally { await window.scientificScenes.closeGraphDataset(opened.source.fingerprint); }
    } catch (error) { setVectorFieldRelinkError((error as Error).message); }
    finally { setScientificImportBusy(false); }
  };
  const commitScientificDataset = () => {
    if (!scientificPreview || !scientificImport || !onAuthoringCommit || scientificLineAlreadyImported) return;
    try {
      const table = pointTableStore.publish(scientificPreview.rows);
      onAuthoringCommit({ type: "create-point-series", draft: { label: scientificPreview.label,
        table, mode: "line", domain: scientificPreview.domain,
        origin: { ...scientificPreview.origin, locator: scientificImport.locator },
        style: { color: scientificSelected?.shape ? SCIENTIFIC_GRID_LINE_COLORS[scientificImportedLines.length % SCIENTIFIC_GRID_LINE_COLORS.length] : "#2563eb",
          lineWidth: 2, lineStyle: "solid", visible: true } } });
      if (scientificSelected?.shape) {
        scientificPreviewEpoch.current += 1;
        setScientificSlicePreview(null);
        const fixedAxis = 1 - scientificPreview.origin.slice!.varyingAxis;
        const count = scientificSelected.shape[fixedAxis]!;
        const nextIndex = Array.from({ length: count }, (_, offset) => (scientificPreview.origin.slice!.fixedIndex + offset + 1) % count)
          .find(index => index !== scientificPreview.origin.slice!.fixedIndex &&
            !scientificImportedLines.some(item => item.kind === "point-series" &&
            item.origin?.slice?.varyingAxis === scientificPreview.origin.slice!.varyingAxis &&
            item.origin?.slice?.fixedIndex === index));
        setScientificFixedIndex(nextIndex ?? null);
      } else {
        const remaining = scientificImport?.datasets.filter(item => `${item.datasetId}:${item.component}` !== scientificDatasetId) ?? [];
        if (remaining.length && scientificImport) {
          setScientificImport({ ...scientificImport, datasets: remaining });
          setScientificDatasetId(`${remaining[0]!.datasetId}:${remaining[0]!.component}`);
        } else { if (scientificImport) void window.scientificScenes?.closeGraphDataset(scientificImport.fingerprint);
          setScientificImport(null); }
        resetScientificSlice();
      }
      setScientificImportError("");
      setToolHint(`Imported ${scientificPreview.rows.length} checked samples. Use Fit to view the full line.`);
    } catch (error) { setScientificImportError((error as Error).message); }
  };
  const toolsOpener = useRef<HTMLButtonElement>(null);
  const [editRequest, setEditRequest] = useState<{ objectId: string; sequence: number } | null>(null);
  const closeTools = () => { setToolsOpen(false); toolsOpener.current?.focus(); };
  const [exportOpen, setExportOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSelectionEpoch, setReportSelectionEpoch] = useState(0);
  const [reportLocation, setReportLocation] = useState<GraphReportPlotLocation | null>(null);
  const reportOpener = useRef<HTMLButtonElement | null>(null);
  const [criticalAnalysisBudget, setCriticalAnalysisBudget] = useState<Graph2DAnalysisBudget>(12000);
  const [intersectionAnalysisBudget, setIntersectionAnalysisBudget] = useState<Graph2DAnalysisBudget>(12000);
  const [areaAnalysisBudget, setAreaAnalysisBudget] = useState<Graph2DAnalysisBudget>(12000);
  const [arcAnalysisBudget, setArcAnalysisBudget] = useState<Graph2DAnalysisBudget>(12000);
  const [polarAreaAnalysisBudget, setPolarAreaAnalysisBudget] = useState<Graph2DAnalysisBudget>(12000);
  const [polarArcAnalysisBudget, setPolarArcAnalysisBudget] = useState<Graph2DAnalysisBudget>(12000);
  const [phaseAnalysisBudget, setPhaseAnalysisBudget] = useState<Graph2DAnalysisBudget>(6000);
  const [vectorFieldAnalysisBudget, setVectorFieldAnalysisBudget] = useState<Graph2DAnalysisBudget>(2000);
  const [focusedInterval, setFocusedInterval] = useState<{ resultId: string; intervalId: string } | null>(null);
  const [showDerivativeCurve, setShowDerivativeCurve] = useState(false);
  const [savedDerivativeOrder, setSavedDerivativeOrder] = useState<1 | 2>(2);
  const [savedDerivativeFallback, setSavedDerivativeFallback] = useState(true);
  const [parametersOpen, setParametersOpen] = useState(false);
  const [parameterCards, setParameterCards] = useState(false);
  const [scalesOpen, setScalesOpen] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const [gridPreview, setGridPreview] = useState<Graph2DDocument["display"]["axes"] | null>(null);
  useEffect(() => { setGridPreview(null); setGridOpen(false); }, [document.identity.id]);
  const gridOpener = useRef<HTMLButtonElement | null>(null);
  const commitGrid = (axes: Graph2DDocument["display"]["axes"]) => {
    if (!onAxesCommit) throw new Error("Grid settings are unavailable.");
    if (structuralHash(axes) !== structuralHash(document.display.axes)) onAxesCommit(axes);
    setGridPreview(null);
  };
  const closeGrid = (save = false, focus = true) => {
    if (save && gridPreview) commitGrid(gridPreview);
    setGridPreview(null); setGridOpen(false); if (focus) gridOpener.current?.focus();
  };
  const [regression, setRegression] = useState<Graph2DRegression | null>(null), [regressionModel, setRegressionModel] = useState<Graph2DRegressionModel>("linear");
  const [focusedNumericalPoint, setFocusedNumericalPoint] = useState<
    { origin: "regression"; resultId: string; point: { objectId: string; x: number; y: number } } |
    { origin: "phase"; artifact: Graph2DPhasePortraitArtifact; point: { objectId: string; x: number; y: number } } | null>(null);
  const [parameterEpoch, setParameterEpoch] = useState(0);
  const parametersOpener = useRef<HTMLButtonElement | null>(null);
  const scalesOpener = useRef<HTMLButtonElement | null>(null);
  const parameterKey = graph2DParameterSessionKey(document);
  const [parameterPreview, setParameterPreview] = useState<{ key: string; values: Record<string, number> } | null>(null);
  const [previewAnalysisEnabled, setPreviewAnalysisEnabled] = useState(false);
  const [curveColorSettings, setCurveColorSettings] = useState<{ documentId: string; settings: ReadonlyMap<string, GraphColorSetting> } | null>(null);
  const [linkedViewsOpen, setLinkedViewsOpen] = useState(false);
  const linkedProbeAnchor = useRef<{ documentId: string; sourceHash: string; probe: Graph2DProbe } | null>(null);
  const parameterPreviewActive = parameterPreview?.key === parameterKey;
  const plottedParameterValue = (name: string) => (parameterPreviewActive ? parameterPreview.values[name] : undefined)
    ?? document.source.variables.find(variable => variable.name === name)?.value;
  const parameterSpaceRoots = parameterSpaceOpen && !presentation && parameterSpacePlotSlice &&
    parameterSpacePlotSlice.documentId === document.identity.id &&
    parameterSpacePlotSlice.documentHash === document.identity.structuralHash &&
    parameterSpacePlotSlice.objectId === document.selection.objectId &&
    parameterSpacePlotSlice.parameterValue === plottedParameterValue(parameterSpacePlotSlice.parameterName) &&
    (!parameterSpacePlotSlice.second || parameterSpacePlotSlice.second.value === plottedParameterValue(parameterSpacePlotSlice.second.name)) &&
    document.display.objects.some(style => style.objectId === parameterSpacePlotSlice.objectId && style.visible)
    ? parameterSpacePlotSlice.roots : undefined;
  const cancelParameter = () => { setParameterPreview(null); setPreviewAnalysisEnabled(false);
    setParameterEpoch(value => value + 1); };
  const exportOpener = useRef<HTMLButtonElement | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const galleryOpener = useRef<HTMLButtonElement | null>(null);
  const galleryFocusFrame = useRef<number | null>(null);
  const closeGallery = () => { setGalleryOpen(false); galleryFocusFrame.current = requestAnimationFrame(() => {
    galleryFocusFrame.current = null; galleryOpener.current?.focus();
  }); };
  const viewerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const {size,openInspector,jumpGraph}=useGraphLayout(viewerRef,toolbarRef,setCalculusOpen,setToolHint)
  const [viewportPreview, setViewportPreview] = useState<Graph2DViewportPreview | null>(null);
  const previewRef = useRef<Graph2DViewport | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; viewport: Graph2DViewport; moved: boolean } | null>(null);
  const pointDragRef = useRef<{ pointerId: number; id: string; x: number; y: number; start: number;
    parameter: number; moved: boolean; sourceHash: string; documentId: string } | null>(null);
  const [pointDragPreview, setPointDragPreview] = useState<{ id: string; parameter: number } | null>(null);
  const cancelPointDrag = () => { const active = pointDragRef.current; pointDragRef.current = null; setPointDragPreview(null);
    if (active && viewerRef.current?.hasPointerCapture(active.pointerId)) viewerRef.current.releasePointerCapture(active.pointerId); };
  const [phaseSeedPlacement, setPhaseSeedPlacement] = useState<string | null>(null);
  const [selectedPhaseSeed, setSelectedPhaseSeed] = useState<{ objectId: string; index: number } | null>(null);
  const phaseSeedDrag = useRef<{ pointerId: number; objectId: string; index: number; x: number; y: number;
    start: { x: number; y: number }; point: { x: number; y: number }; moved: boolean; sourceHash: string; documentId: string } | null>(null);
  const [phaseSeedPreview, setPhaseSeedPreview] = useState<{ objectId: string; index: number; point: { x: number; y: number } } | null>(null);
  const cancelPhaseSeedDrag = () => { const active = phaseSeedDrag.current; phaseSeedDrag.current = null; setPhaseSeedPreview(null);
    if (active && viewerRef.current?.hasPointerCapture(active.pointerId)) viewerRef.current.releasePointerCapture(active.pointerId); };
  const sampledDocument = useMemo(() => {
    const parameterDocument = parameterPreview?.key === parameterKey ? previewGraph2DParameterValues(document, parameterPreview.values) : document;
    if (!phaseSeedPreview || phaseSeedDrag.current?.documentId !== document.identity.id) return parameterDocument;
    try { return previewGraph2DPhaseSeed(parameterDocument, phaseSeedPreview.objectId, phaseSeedPreview.index, phaseSeedPreview.point); }
    catch { return parameterDocument; }
  }, [document, parameterPreview, parameterKey, phaseSeedPreview]);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewportFrameRef = useRef<number | null>(null);
  const hoverFrameRef = useRef<number | null>(null);
  const wheelHandlerRef = useRef<(event: globalThis.WheelEvent) => void>(() => {});
  const [hoverSelection, setHoverSelection] = useState<Graph2DSelection | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const [lockedInspectionPoint, setLockedInspectionPoint] = useState<{x: number; y: number} | null>(null);
  const [touchInspectionPoint, setTouchInspectionPoint] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => setTouchInspectionPoint(null), [document.identity.id, document.identity.structuralHash]);
  const [areaDraft, setAreaDraft] = useState({ min: "-1", max: "1", mode: "signed" as Graph2DIntegralMode });
  const [areaSaveError, setAreaSaveError] = useState("");
  const [areaRequest, setAreaRequest] = useState<{ objectId: string; min: number; max: number;
    mode: Graph2DIntegralMode } | null>(null);
  const [arcRequest, setArcRequest] = useState<{ objectId: string; min: number; max: number } | null>(null);
  const [polarDraft, setPolarDraft] = useState({ objectId: "", min: "", max: "" });
  const [polarAreaRequest, setPolarAreaRequest] = useState<{ objectId: string; min: number; max: number } | null>(null);
  const [polarArcRequest, setPolarArcRequest] = useState<{ objectId: string; min: number; max: number } | null>(null);
  const [intersectionDraft, setIntersectionDraft] = useState({ secondId: "", intervalMode: "visible" as "visible" | "custom",
    min: "-1", max: "1" });
  const [intersectionRequest, setIntersectionRequest] = useState<{ firstId: string; secondId: string;
    intervalMode: "visible" | "custom"; min: number; max: number } | null>(null);
  const queueViewportPreview = (viewport: Graph2DViewport, gesture: Graph2DViewportPreview["gesture"]) => {
    previewRef.current = viewport;
    if (viewportFrameRef.current !== null) return;
    viewportFrameRef.current = requestAnimationFrame(() => {
      viewportFrameRef.current = null;
      if (previewRef.current) setViewportPreview({ viewport: previewRef.current, gesture });
    });
  };
  const clearPreview = () => {
    if (viewportFrameRef.current !== null) cancelAnimationFrame(viewportFrameRef.current);
    viewportFrameRef.current = null;
    previewRef.current = null;
    setViewportPreview(null);
  };
  const clearNavigationInspection = () => {
    if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current);
    hoverFrameRef.current = null;
    setHoverSelection(null);
    setHoverPoint(null);
    setLockedInspectionPoint(null);
    setTouchInspectionPoint(null);
  };
  const finishWheel = () => {
    if (wheelTimerRef.current === null) return;
    clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = null;
    const viewport = previewRef.current;
    if (viewport) onViewportCommit?.(viewport);
    clearPreview();
  };
  const toggleScienceLab = (id: GraphScienceLab) => {
    finishWheel();
    closeGrid(true, false);
    cancelParameter();
    setToolsOpen(false);
    setCalculusOpen(false);
    setParameterSpaceOpen(false);
    setParametersOpen(false);
    setParameterCards(false);
    setScienceLab(current => current === id ? null : id);
  };
  const closeScienceLab = (id: GraphScienceLab) => {
    setScienceLab(null);
    scienceLabShortcuts.current[id]?.focus();
  };
  useEffect(() => () => { if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    if (viewportFrameRef.current !== null) cancelAnimationFrame(viewportFrameRef.current);
    if (galleryFocusFrame.current !== null) cancelAnimationFrame(galleryFocusFrame.current);
    if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current); }, []);
  useEffect(() => {
    const element = viewerRef.current; if (!element) return;
    const wheel = (event: globalThis.WheelEvent) => wheelHandlerRef.current(event);
    // React's delegated wheel listener is passive: preventDefault there cannot
    // stop native scrolling/browser zoom, which moves the apparent focal point.
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);
  const showLeft = !presentation && !dockLayout.viewerMaximized && !dockLayout.leftCollapsed;
  const showRight = !presentation && !calculusOpen && !dockLayout.viewerMaximized && !dockLayout.rightCollapsed;
  useParameterCardLayout(viewerRef, parameterCards, parametersOpen,
    [showLeft, showRight, toolsOpen, calculusOpen, parameterSpaceOpen, scienceLab].join(":"));
  const guided = getGraph2DGuidedDocumentGuidance(document);
  const viewport = viewportPreview?.viewport ?? document.display.viewport;
  const hasBufferedCurves = useMemo(() => graph2DVisibleCurveDomains(document).length > 0, [document]);
  // Cartesian curves reuse stable samples during a drag and request only newly exposed edges.
  const reprojecting = viewportPreview?.gesture === "wheel" || (viewportPreview?.gesture === "pan" && hasBufferedCurves);
  const samplingViewport = reprojecting ? document.display.viewport : viewport;
  const samplingInteraction = (!reprojecting && viewportPreview?.gesture === "pan") || phaseSeedPreview !== null;
  const displayAxes = gridPreview ?? document.display.axes;
  const gridWarnings = useMemo(() => !displayAxes.grid ? [] : displayAxes.gridMode === "polar" ?
    (displayAxes.gridOptions ? projectGraph2DPolarGrid(viewport, size, displayAxes.gridOptions).warnings : []) :
    (projectGraph2DGrid(viewport, size, displayAxes.gridOptions).warnings ?? []), [displayAxes, viewport, size]);
  const manualGrid = displayAxes.gridOptions?.xStep != null || displayAxes.gridOptions?.yStep != null;
  const renderedDisplay = useMemo(() => ({ ...document.display, axes: displayAxes, viewport, ...(parameterPreviewActive ? { pinnedProbes: [] } : {}) }), [document.display, displayAxes, viewport, parameterPreviewActive]);
  useEffect(() => {
    let active = true;
    const linked = document.source.objects.filter((object): object is Graph2DPointSeriesObject =>
      object.kind === "point-series" && !!object.linkedOrigin);
    const legacy = linked.filter(object =>
      !isCombinedRegionKind(object.linkedOrigin?.kind ?? "") &&
      !isVectorDerivedRegionOrigin(object.linkedOrigin));
    const combined = linked.filter(object =>
      isCombinedRegionKind(object.linkedOrigin?.kind ?? ""));
    const vectorDerived = linked.filter(object =>
      isVectorDerivedRegionOrigin(object.linkedOrigin));
    const pairIds = [...new Set(legacy.map(object => object.linkedOrigin!.pairId))];
    const combinedIds = [...new Set(combined.map(object => object.linkedOrigin!.pairId))];
    const vectorDerivedIds = [...new Set(vectorDerived.map(object =>
      object.linkedOrigin!.pairId))];
    setLinkedPairVerification({ document,
      states: Object.fromEntries(linked.map(object => [
        linkedVerificationKey(object.linkedOrigin!), "Verifying saved source…"])) });
    const verifyPairs = async () => { for (const id of pairIds) {
      if (!active) break;
      try {
        const pair = legacy.filter(object => object.linkedOrigin?.pairId === id);
        const vector = pair.find(object => object.linkedOrigin?.series === "vector");
        const scalar = pair.find(object => object.linkedOrigin?.series === "scalar" ||
          object.linkedOrigin?.series === "complex");
        if (pair.length !== 2 || !vector || !scalar || !vector.linkedOrigin || !scalar.linkedOrigin ||
            vector.linkedOrigin.kind !== scalar.linkedOrigin.kind ||
            canonicalJsonStringify({ ...vector.linkedOrigin, series: "vector", yUnit: "", rowsSha256: "" }) !==
              canonicalJsonStringify({ ...scalar.linkedOrigin, series: "vector", yUnit: "", rowsSha256: "" }))
          throw new TypeError("Saved linked Graphs pair is incomplete or misaligned.");
        const vectorRows = pointTableStore.resolve(vector.table);
        const scalarRows = pointTableStore.resolve(scalar.table);
        if (!vectorRows || !scalarRows ||
            structuralHash(vectorRows) !== vector.linkedOrigin.rowsSha256 ||
            structuralHash(scalarRows) !== scalar.linkedOrigin.rowsSha256 ||
            vectorRows.length !== scalarRows.length ||
            vectorRows.some((row, index) => row.x !== scalarRows[index]?.x))
          throw new TypeError("Saved linked Graphs tables changed or lost alignment.");
        if (vector.linkedOrigin.kind === "vector-scalar-linked-region/v1" ||
            vector.linkedOrigin.kind === "vector-complex-linked-region/v1")
          await reverifyLinkedOverlayRegionGraphPair(vector.linkedOrigin,
            scalar.linkedOrigin as Graph2DLinkedRegionOrigin);
        else await reverifyLinkedOverlayGraphPair(vector.linkedOrigin as Graph2DLinkedLineOrigin,
          scalar.linkedOrigin as Graph2DLinkedLineOrigin);
        if (active) setLinkedPairVerification(previous => previous.document === document ?
          { ...previous, states: { ...previous.states, [id]: "Verified both sources." } } : previous);
      } catch (cause) { if (active) setLinkedPairVerification(previous => previous.document === document ?
        { ...previous, states: { ...previous.states, [id]: cause instanceof Error ? cause.message : String(cause) } } : previous); }
    }
    for (const id of combinedIds) {
      if (!active) break;
      const kind = combined.find(object => object.linkedOrigin?.pairId === id)?.linkedOrigin?.kind ?? "";
      const group = seriesForCombinedRegion(kind).map(series => combined.find(object =>
        object.linkedOrigin?.pairId === id && object.linkedOrigin.series === series));
      const origins = group.map(object => object?.linkedOrigin as
        Graph2DLinkedCombinedRegionOrigin | undefined);
      const rows = group.map(object => object ? pointTableStore.resolve(object.table) : null);
      try {
        if (origins.some(origin => !origin) || rows.some(table => !table))
          throw new TypeError("Saved combined region plots are incomplete.");
        validateCombinedRegionGraphGroup(origins as Graph2DLinkedCombinedRegionOrigin[],
          rows as NonNullable<typeof rows[number]>[]);
        const session = createCombinedRegionVerificationSession();
        for (let index = 0; index < group.length; index++) {
          if (!active) break;
          const origin = origins[index]!;
          const status = await checkCombinedRegionGraphSeries(origin, undefined, session);
          if (active) setLinkedPairVerification(previous => previous.document === document ?
            { ...previous, states: { ...previous.states,
              [linkedVerificationKey(origin)]: status === "current" ?
                "Verified source." : `${status} source; values withheld.` } } : previous);
        }
      } catch (cause) {
        if (active) setLinkedPairVerification(previous => previous.document === document ?
          { ...previous, states: { ...previous.states,
            ...Object.fromEntries(origins.filter((origin): origin is
              Graph2DLinkedCombinedRegionOrigin => !!origin).map(origin => [
                linkedVerificationKey(origin), cause instanceof Error ? cause.message :
                  String(cause)])) } } : previous);
      }
    }
    for (const id of vectorDerivedIds) {
      if (!active) break;
      const group = vectorDerivedRegionSeries.map(series => vectorDerived.find(object =>
        object.linkedOrigin?.pairId === id && object.linkedOrigin.series === series));
      const origins = group.map(object => object?.linkedOrigin as
        Graph2DLinkedVectorRegionOrigin | undefined);
      const rows = group.map(object => object ? pointTableStore.resolve(object.table) : null);
      try {
        if (origins.some(origin => !origin) || rows.some(table => !table))
          throw new TypeError("Saved vector-derived region plots are incomplete.");
        validateVectorDerivedRegionGraphGroup(origins as Graph2DLinkedVectorRegionOrigin[],
          rows as NonNullable<typeof rows[number]>[]);
        const session: VectorDerivedRegionVerificationSession = {};
        for (const origin of origins as Graph2DLinkedVectorRegionOrigin[]) {
          if (!active) break;
          const status = await checkVectorDerivedRegionGraphSeries(origin, undefined, session);
          if (active) setLinkedPairVerification(previous => previous.document === document ?
            { ...previous, states: { ...previous.states,
              [linkedVerificationKey(origin)]: status === "current" ?
                "Verified source." : `${status} source; values withheld.` } } : previous);
        }
      } catch (cause) { if (active) setLinkedPairVerification(previous =>
        previous.document === document ? { ...previous, states: { ...previous.states,
          ...Object.fromEntries(origins.filter((origin): origin is
            Graph2DLinkedVectorRegionOrigin => !!origin).map(origin => [
              linkedVerificationKey(origin), cause instanceof Error ? cause.message :
                String(cause)])) } } : previous); }
    } };
    linkedVerificationQueue.current = linkedVerificationQueue.current.then(verifyPairs, verifyPairs);
    return () => { active = false; };
  }, [document]);
  const projectProfileStates = useMemo(() => Object.fromEntries(document.source.objects.flatMap(object =>
    object.kind === "point-series" && object.projectProfileOrigin ? [[object.id,
      projectProfileGraphStatus(project, object.projectProfileOrigin, verifiedProfileSource)]] : [])),
    [document, project, derivedProfiles.records]);
  const comparisonProfileStates = useMemo(() => Object.fromEntries(document.source.objects.flatMap(object =>
    object.kind === "point-series" && object.comparisonProfileOrigin ? [[object.id,
      projectComparisonProfileGraphStatus(project, object.comparisonProfileOrigin,
        verifiedComparisonSource)]] : [])), [document, project, comparisonVerified]);
  const spectrumStates = useMemo(() => Object.fromEntries(document.source.objects.flatMap(object =>
    object.kind === "point-series" && object.temporalSpectrumOrigin ? [[object.id,
      projectTemporalSpectrumGraphStatus(project, object.temporalSpectrumOrigin,
        pointTableStore.resolve(object.table),
        spectrumVerified[object.temporalSpectrumOrigin.resultId])]] : [])),
    [document, project, spectrumVerified]);
  const ftleStates = useMemo(() => Object.fromEntries(document.source.objects.flatMap(object =>
    object.kind === "point-series" && object.temporalFtleOrigin ? [[object.id,
      projectTemporalFtleGraphStatus(project, object.temporalFtleOrigin,
        pointTableStore.resolve(object.table),
        ftleVerified[object.temporalFtleOrigin.resultId])]] : [])),
    [document, project, ftleVerified]);
  const poincareStates = useMemo(() => Object.fromEntries(document.source.objects.flatMap(object =>
    object.kind === "point-series" && object.poincareOrigin ? [[object.id,
      projectPoincareGraphStatus(project, object.poincareOrigin,
        pointTableStore.resolve(object.table))]] : [])), [document, project]);
  const parameterStudyStates = useMemo(() => Object.fromEntries(document.source.objects.flatMap(object =>
    object.kind === "point-series" && object.parameterStudyOrigin ? [[object.id,
      graph2DParameterStudyStatus(document, object.parameterStudyOrigin,
        pointTableStore.resolve(object.table))]] : [])), [document]);
  const samplingRequest = useMemo(() => ({ document: sampledDocument, viewport: samplingViewport, width: size.width, height: size.height,
    interaction: samplingInteraction,
    separatePhaseAnalysis: true,
    bufferCurves: !parameterPreviewActive,
    nativeNumericPreview: nativeNumericPreviewEnabled,
    pointTables: Object.fromEntries(document.source.objects.flatMap((object) =>
      object.kind === "point-series" ? [[object.table.id,
        object.projectProfileOrigin && (projectProfileStates[object.id]?.status !== "current" ||
          (() => { const rows = pointTableStore.resolve(object.table);
            return !rows || structuralHash(rows) !== object.projectProfileOrigin.rowsSha256; })()) ||
        object.comparisonProfileOrigin &&
          (comparisonProfileStates[object.id]?.status !== "current" ||
            (() => { const rows = pointTableStore.resolve(object.table);
              return !rows || structuralHash(rows) !==
                object.comparisonProfileOrigin.rowsSha256; })()) ||
        object.temporalSpectrumOrigin && spectrumStates[object.id]?.status !== "current" ||
        object.temporalFtleOrigin && ftleStates[object.id]?.status !== "current" ||
        object.poincareOrigin && poincareStates[object.id]?.status !== "current" ||
        object.parameterStudyOrigin && parameterStudyStates[object.id]?.status !== "current" ||
        object.linkedOrigin && (linkedPairVerification.document !== document ||
          linkedPairVerification.states[linkedVerificationKey(object.linkedOrigin)] !==
            linkedVerified(object.linkedOrigin)) ?
          null : pointTableStore.resolve(object.table)]] : [])),
  }), [sampledDocument, size, samplingViewport, samplingInteraction, parameterPreviewActive, linkedPairVerification,
    projectProfileStates, comparisonProfileStates, spectrumStates, ftleStates, poincareStates,
    parameterStudyStates]);
  const samples = useGraph2DSampling(samplingRequest, parameterPreviewActive || phaseSeedPreview ? document.identity : undefined);
  const curveExtensions = useGraph2DCurveExtensions(samples.frame, reprojecting ? viewportPreview : null, size);
  const sampling = reprojecting ? { ...samples, ready: false, settled: false, retained: samples.series.length > 0 } : samples;
  const pointPreviewDocument = useMemo(() => {
    if (!pointDragPreview || pointDragRef.current?.documentId !== document.identity.id) return null;
    try { return previewGraph2DConstrainedPoint(document, pointDragPreview.id, pointDragPreview.parameter); }
    catch { return null; }
  }, [document, pointDragPreview]);
  const pointPreviewConstructions = useMemo(() => pointPreviewDocument ? resolveGraph2DConstructions(pointPreviewDocument) : null,
    [pointPreviewDocument]);
  const shownConstructions = pointPreviewConstructions ?? sampling.constructions;
  useEffect(() => { if (pointDragRef.current && (pointDragRef.current.sourceHash !== document.identity.structuralHash ||
    pointDragRef.current.documentId !== document.identity.id)) cancelPointDrag(); },
    [document.identity.id, document.identity.structuralHash]);
  useEffect(() => { if (phaseSeedDrag.current && (phaseSeedDrag.current.sourceHash !== document.identity.structuralHash ||
    phaseSeedDrag.current.documentId !== document.identity.id)) cancelPhaseSeedDrag();
    const placingObject = document.source.objects.find(item => item.id === phaseSeedPlacement);
    if (phaseSeedPlacement && (document.selection.objectId !== phaseSeedPlacement ||
      placingObject?.kind !== "phase-portrait" || placingObject.seeds.length >= 8 ||
      !document.display.objects.find(item => item.objectId === phaseSeedPlacement)?.visible)) setPhaseSeedPlacement(null);
  }, [document.identity.id, document.identity.structuralHash, document.selection.objectId, document.display.objects, phaseSeedPlacement]);
  const series = sampling.series;
  const incompletePaths = useMemo(() => {
    const objects = new Map(document.source.objects.map(object => [object.id, object]));
    return series.flatMap(item => {
      const object = objects.get(item.objectId);
      return object && (object.kind === "parametric" || object.kind === "polar") && !item.artifact.converged ?
        [{ label: object.label, diagnostics: item.artifact.diagnostics }] : [];
    });
  }, [series, document.source.objects]);
  const probeContext = useMemo(() => ({ pointTables: samplingRequest.pointTables,
    series: sampling.ready && !sampling.retained && !parameterPreviewActive ? series : undefined }),
  [samplingRequest.pointTables, sampling.ready, sampling.retained, parameterPreviewActive, series]);
  const inspectionPoint = lockedInspectionPoint ?? hoverPoint ?? touchInspectionPoint;
  useEffect(() => setLockedInspectionPoint(null), [document.identity.structuralHash, document.identity.id, viewport.xMin, viewport.xMax, viewport.yMin, viewport.yMax, viewport.xScale, viewport.yScale, size.width, size.height]);
  const hoverX = inspectionPoint ? graph2DScreenToWorld(viewport, size, inspectionPoint).x : null;
  const hoverValues = hoverX !== null && sampling.ready && !sampling.retained && !parameterPreviewActive ?
    graph2DUnifiedHoverValues(document, series, hoverX) : [];
  const spatialHoverIndex = useMemo(() => graph2DSpatialHoverIndex(document,
    sampling.ready && !sampling.retained && !parameterPreviewActive ? series : [], viewport, size),
  [document, series, viewport, size, sampling.ready, sampling.retained, parameterPreviewActive]);
  const spatialKinds = useMemo(() => new Set(spatialHoverIndex.edges.map(edge => edge.kind)), [spatialHoverIndex]);
  const spatialHoverValues = inspectionPoint ? graph2DNearbySpatialValues(spatialHoverIndex, inspectionPoint) : [];
  const spatialOnly = !document.source.objects.some((object, index) => document.display.objects[index]?.visible &&
    (object.kind === "explicit-cartesian" || object.kind === "derivative-curve" || object.kind === "piecewise"));
  const phaseHoverValues = spatialHoverValues.filter(value => value.kind === "phase-portrait");
  const otherSpatialValues = spatialHoverValues.filter(value => value.kind !== "phase-portrait");
  const pick = (x: number, y: number, previous?: Graph2DSelection): Graph2DSelection => {
    if (!sampling.ready || parameterPreviewActive) return document.selection;
    const selection = pickGraph2DProbe({ document, series, viewport, size, screen: { x, y }, previous }).selection;
    if (selection.objectId) return selection;
    const nearest = graph2DNearbySpatialValues(spatialHoverIndex, { x, y })[0];
    return nearest ? { objectId: nearest.objectId, probe: null } : selection;
  };
  const pinTarget = (target: Graph2DProbeTarget | null, selection = document.selection) => {
    if (!onProbesCommit || !target || !sampling.ready || parameterPreviewActive) return;
    try {
      onProbesCommit(editGraph2DProbes({ ...document, selection }, { type: "pin",
        label: `Probe ${(document.display.pinnedProbes?.length ?? 0) + 1}`, target }, probeContext));
      setToolHint("Point pinned. Compare saved probes in the Inspector.");
    } catch (error) { setToolHint((error as Error).message); }
  };
  const pinSelection = (selection: Graph2DSelection) => pinTarget(selection.probe, selection);
  const localPoint = (event: { clientX: number; clientY: number }) => {
    const plot = viewerRef.current?.querySelector<SVGSVGElement>('[data-testid="graph2d-plot"]');
    return plot ? graph2DLocalPointer(event, size, plot.getBoundingClientRect()) : null;
  };
  const fitBounds = (bounds: ReturnType<typeof graph2DSceneFitBounds>) => {
    if (!sampling.ready || parameterPreviewActive || !bounds) return;
    onViewportCommit?.(fitGraph2DViewport(bounds, size, viewport.aspect, .12, viewport));
  };
  const fitSelection = () => fitBounds(graph2DSceneFitBounds(series, null, "selection", document.selection.objectId));
  const fitVisible = () => fitBounds(graph2DSceneFitBounds(series, sampling.constructions, "all", null));
  const fitConstruction = (id: string) => fitBounds(graph2DConstructionFitBounds(sampling.constructions, id));
  const [rangeDrag,previewRange]=useState<{id:number;start:number;end:number;key:string}|null>(null);
  const rangeKey=JSON.stringify([document.identity,document.selection.objectId,viewport,size]);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!localPoint(event)) return;
    if (event.button !== 0 || (event.target as HTMLElement).closest("button,summary,details,input,select,textarea,label,form")) return;
    if (event.pointerType === "touch") { setTouchInspectionPoint(null); setHoverPoint(null); }
    if(functionInspector.armed){
      if(rangeDrag||!event.isPrimary)return;
      const start=graph2DScreenToWorld(viewport,size,localPoint(event)!).x;
      event.currentTarget.setPointerCapture(event.pointerId);
      previewRange({id:event.pointerId,start,end:start,key:rangeKey});return;
    }
    const phaseTarget = (event.target as Element).closest("[data-graph2d-phase-seed]")?.getAttribute("data-graph2d-phase-seed");
    if (phaseTarget && onAuthoringCommit && sampling.ready && !parameterPreviewActive && !graph2DHasLogScale(viewport)) {
      const split = phaseTarget.lastIndexOf("-");
      const objectId = phaseTarget.slice(0, split), index = Number(phaseTarget.slice(split + 1));
      const object = document.source.objects.find(item => item.id === objectId);
      const style = document.display.objects.find(item => item.objectId === objectId);
      if (object?.kind === "phase-portrait" && style?.visible && Number.isInteger(index) && object.seeds[index]) {
        finishWheel(); clearNavigationInspection(); setSelectedPhaseSeed({ objectId, index });
        phaseSeedDrag.current = { pointerId: event.pointerId, objectId, index, x: event.clientX, y: event.clientY,
          start: object.seeds[index], point: object.seeds[index], moved: false,
          sourceHash: document.identity.structuralHash, documentId: document.identity.id };
        event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus();
        return;
      }
    }
    const pointId = (event.target as Element).closest("[data-graph2d-draggable-point]")?.getAttribute("data-graph2d-draggable-point");
    if (pointId && onConstructionCommit && sampling.ready && !parameterPreviewActive) {
      const definition = document.source.constructions?.objects.find(item => item.id === pointId);
      const resolved = sampling.constructions?.objects.find(item => item.id === pointId);
      if (definition?.kind === "point-on-curve" && resolved?.state === "ready" && resolved.style.visible) {
        finishWheel(); setHoverSelection(null);
        pointDragRef.current = { pointerId: event.pointerId, id: pointId, x: event.clientX, y: event.clientY,
          start: definition.anchor.value, parameter: definition.anchor.value, moved: false,
          sourceHash: document.identity.structuralHash, documentId: document.identity.id };
        event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus();
        return;
      }
    }
    cancelParameter();
    const startingViewport = previewRef.current ?? document.display.viewport;
    finishWheel();
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      viewport: startingViewport, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const pointer = localPoint(event);
    if(rangeDrag){
      if(pointer&&event.pointerId===rangeDrag.id)previewRange({...rangeDrag,end:graph2DScreenToWorld(viewport,size,pointer).x});
      return;
    }
    if (!pointer) {
      if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current);
      hoverFrameRef.current = null;
      setHoverSelection(null);
      setHoverPoint(null);
      return;
    }
    const seedDrag = phaseSeedDrag.current;
    if (seedDrag) {
      if (seedDrag.pointerId !== event.pointerId) return;
      if (!seedDrag.moved && Math.hypot(event.clientX - seedDrag.x, event.clientY - seedDrag.y) < 3) return;
      const point = graph2DPhaseSeedAtScreen(document, seedDrag.objectId, viewport, size, pointer, "drag");
      if (point) { seedDrag.moved = true; seedDrag.point = point;
        setPhaseSeedPreview({ objectId: seedDrag.objectId, index: seedDrag.index, point }); }
      return;
    }
    const pointDrag = pointDragRef.current;
    if (pointDrag) {
      if (pointDrag.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - pointDrag.x, event.clientY - pointDrag.y) < 3 && !pointDrag.moved) return;
      pointDrag.moved = true;
      const projection = projectGraph2DConstrainedPoint(document, pointDrag.id, viewport, size,
        pointer, pointDrag.parameter);
      if (projection) { pointDrag.parameter = projection.parameter;
        setPointDragPreview({ id: pointDrag.id, parameter: projection.parameter }); }
      return;
    }
    const drag = dragRef.current;
    if (!drag) {
      if (wheelTimerRef.current !== null || lockedInspectionPoint) return;
      // The inspection overlay can cover a seed between hover and pointer down.
      if (phaseSeedPlacement || (event.target as Element).closest("[data-graph2d-phase-seed]")) {
        clearNavigationInspection();
        return;
      }
      const point = pointer;
      if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current);
      hoverFrameRef.current = requestAnimationFrame(() => { hoverFrameRef.current = null;
        setHoverPoint(point);
        if (!spatialOnly) { setHoverSelection(pick(point.x, point.y)); return; }
        const nearest = graph2DNearbySpatialValues(spatialHoverIndex, point)[0];
        setHoverSelection(nearest && (nearest.kind === "parametric" || nearest.kind === "polar") &&
          nearest.parameter !== undefined || nearest?.kind === "point-series" && nearest.rowId ?
          { objectId: nearest.objectId, probe: { objectId: nearest.objectId, x: nearest.x, y: nearest.y,
            ...(nearest.parameter === undefined ? {} : { parameter: nearest.parameter }),
            ...(nearest.rowId === undefined ? {} : { rowId: nearest.rowId }) } } : null); });
      return;
    }
    if (drag.pointerId !== event.pointerId) return;
    let dx = event.clientX - drag.x;
    let dy = event.clientY - drag.y;
    if (event.shiftKey) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
    const displaced = Math.abs(dx) + Math.abs(dy) >= 1;
    if (!drag.moved) {
      if (!displaced) return;
      drag.moved = true;
      clearNavigationInspection();
    }
    queueViewportPreview(displaced ? panGraph2DViewport(drag.viewport, size, { x: dx, y: dy }) : drag.viewport, "pan");
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const pointer = localPoint(event);
    if(rangeDrag){
      if(event.pointerId!==rangeDrag.id)return;
      previewRange(null);
      const {object,mode,second,third,armed}=functionInspector;
      if(pointer&&armed&&object&&rangeDrag.key===rangeKey&&(mode==="interval"||mode==="region")){
        const interval=dragBounds(rangeDrag.start,graph2DScreenToWorld(viewport,size,pointer).x,object.domain);
        if(interval)functionInspector.analyze({mode,objectId:object.id,...(mode==="region"&&second?{secondObjectId:second,...(third&&{thirdObjectId:third})}:{}),interval});
      }
      return;
    }
    if (!pointer) {
      if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current);
      hoverFrameRef.current = null;
      setHoverSelection(null);
      cancelPointDrag(); cancelPhaseSeedDrag(); dragRef.current = null; clearPreview();
      return;
    }
    const seedDrag = phaseSeedDrag.current;
    if (seedDrag && seedDrag.pointerId === event.pointerId) {
      if (seedDrag.moved) {
        const point = graph2DPhaseSeedAtScreen(document, seedDrag.objectId, viewport, size, pointer, "drag");
        if (point) seedDrag.point = point;
      }
      const canCommit = seedDrag.moved && seedDrag.sourceHash === document.identity.structuralHash &&
        seedDrag.documentId === document.identity.id &&
        Math.hypot(seedDrag.point.x - seedDrag.start.x, seedDrag.point.y - seedDrag.start.y) > 1e-9;
      cancelPhaseSeedDrag();
      if (canCommit) onAuthoringCommit?.(graph2DPhaseSeedAction(document, seedDrag.objectId, seedDrag.index, seedDrag.point));
      return;
    }
    const pointDrag = pointDragRef.current;
    if (pointDrag && pointDrag.pointerId === event.pointerId) {
      if (pointDrag.moved) {
        const projection = projectGraph2DConstrainedPoint(document, pointDrag.id, viewport, size,
          pointer, pointDrag.parameter);
        if (projection) pointDrag.parameter = projection.parameter;
      }
      const definition = document.source.constructions?.objects.find(item => item.id === pointDrag.id);
      const canCommit = pointDrag.moved && pointDrag.sourceHash === document.identity.structuralHash &&
        pointDrag.documentId === document.identity.id &&
        definition?.kind === "point-on-curve" && Math.abs(pointDrag.parameter - pointDrag.start) > 1e-9;
      cancelPointDrag();
      if (canCommit && definition?.kind === "point-on-curve") onConstructionCommit?.({ type: "update",
        object: { ...definition, anchor: { ...definition.anchor, value: pointDrag.parameter } } });
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (drag.moved && previewRef.current && previewRef.current !== drag.viewport) onViewportCommit?.(previewRef.current);
    else if (!drag.moved && !gridOpen && !scalesOpen && !parametersOpen) {
      const point = pointer;
      if (phaseSeedPlacement && onAuthoringCommit && sampling.ready && !parameterPreviewActive && !graph2DHasLogScale(viewport)) {
        const seed = graph2DPhaseSeedAtScreen(document, phaseSeedPlacement, viewport, size, point, "place");
        if (seed) { onAuthoringCommit(graph2DPhaseSeedAction(document, phaseSeedPlacement, null, seed));
          setPhaseSeedPlacement(null); setToolHint(""); }
        else setToolHint("Tap inside the selected phase portrait domain to place an initial point.");
      } else {
        setLockedInspectionPoint(point);
        const selection = pick(point.x, point.y, document.selection);
        if (event.pointerType === "touch") setTouchInspectionPoint(point);
        const pickedRegion = document.source.objects.find(item => item.id === selection.objectId);
        if (pickedRegion?.kind === "point-series" && pickedRegion.linkedOrigin &&
            (isCombinedRegionKind(pickedRegion.linkedOrigin.kind) ||
              pickedRegion.linkedOrigin.kind === "vector-scalar-linked-region/v1" ||
              pickedRegion.linkedOrigin.kind === "vector-complex-linked-region/v1")) {
          setLinkedRegionSelectionMode({ pairId: pickedRegion.linkedOrigin.pairId, kind: "point" });
          setLinkedRegionColumn(null);
        }
        setReportSelectionEpoch(value => value + 1);
        onSelectionCommit?.(keepIntersectionForSelection(selection));
        if (event.shiftKey && selection.probe) pinSelection(selection);
      }
    }
    clearPreview();
  };
  const onPlotDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button,summary,details,input,select,textarea,label,form")) return;
    const point = localPoint(event);
    if (point) pinSelection(pick(point.x, point.y, document.selection));
  };
  wheelHandlerRef.current = (event: globalThis.WheelEvent) => {
    if (galleryOpen || exportOpen || (event.target as Element).closest(".graph2d-toolbar,.graph2d-compact-panels,.graph2d-viewer-message")) return;
    const anchor = localPoint(event);
    if (!anchor) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.height : 1);
    if (!delta || dragRef.current || pointDragRef.current || phaseSeedDrag.current) return;
    const current = previewRef.current ?? document.display.viewport;
    const next = zoomGraph2DViewport(current, size, anchor,
      Math.exp(-Math.max(-1000, Math.min(1000, delta)) * 0.0015));
    if (next === current) return;
    if (wheelTimerRef.current === null) {
      cancelParameter();
      clearNavigationInspection();
    } else clearTimeout(wheelTimerRef.current);
    queueViewportPreview(next, "wheel");
    wheelTimerRef.current = setTimeout(finishWheel, 120);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && lockedInspectionPoint) { event.preventDefault(); setLockedInspectionPoint(null); viewerRef.current?.focus(); return; }
    if (event.key === "Escape" && phaseSeedDrag.current) { event.preventDefault(); event.stopPropagation(); cancelPhaseSeedDrag(); return; }
    if (event.key === "Escape" && phaseSeedPlacement) { event.preventDefault(); event.stopPropagation(); setPhaseSeedPlacement(null); setToolHint(""); return; }
    if (event.key === "Escape" && pointDragRef.current) { event.preventDefault(); event.stopPropagation(); cancelPointDrag(); return; }
    if (event.key === "Escape" && presentation) { event.preventDefault(); event.stopPropagation(); exitPresentation(); return; }
    if (event.key === "Escape" && calculusOpen) { event.preventDefault(); event.stopPropagation(); closeCalculus(); return; }
    if (event.key === "Escape" && toolsOpen) { event.preventDefault(); event.stopPropagation(); closeTools(); return; }
    if (event.key === "Escape" && gridOpen) { event.preventDefault(); event.stopPropagation(); closeGrid(); return; }
    if ((event.target as HTMLElement).closest("input,select,textarea,[contenteditable='true']")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault(); finishWheel(); if (event.shiftKey) onRedo?.(); else onUndo?.(); return;
    }
    if ((event.ctrlKey || event.metaKey) && key === "y") { event.preventDefault(); finishWheel(); onRedo?.(); return; }
    // Toolbar/compact-panel focus is not a request to change the plot selection or viewport.
    if (event.target !== event.currentTarget) return;
    if (key === "escape") { event.preventDefault(); onSelectionCommit?.({ objectId: null, probe: null }); return; }
    if (key === "[" || key === "]") {
      event.preventDefault();
      if (parameterPreviewActive || !sampling.ready) return;
      const visible = document.source.objects.filter((object) => document.display.objects.find((entry) => entry.objectId === object.id)?.visible &&
        series.some((entry) => entry.objectId === object.id && entry.artifact.segments.length));
      if (visible.length) {
        const current = visible.findIndex((object) => object.id === document.selection.objectId);
        const next = current < 0 ? 0 : (current + (key === "]" ? 1 : visible.length - 1)) % visible.length;
        onSelectionCommit?.(keepIntersectionForSelection(selectionForGraph2DObject(
          document, series, visible[next]!.id, document.selection.probe?.x)));
      }
      return;
    }
    if (key === "p") { event.preventDefault();
      const integrated = spatialHoverValues.find(value => value.objectId === document.selection.objectId && (value.kind === "trajectory" || value.kind === "time-ode"));
      if (integrated) pinTarget(integrated); else pinSelection(document.selection); return; }
    if (key === "," || key === ".") {
      event.preventDefault();
      const object = document.source.objects.find(item => item.id === document.selection.objectId);
      if (!sampling.ready || parameterPreviewActive || !object) return;
      if (object.kind === "trajectory" || object.kind === "time-ode") {
        const points = series.find(item => item.objectId === object.id)?.artifact.segments.flatMap(segment => segment.points) ?? [];
        if (!points.length) return;
        const currentX = lockedInspectionPoint ? graph2DScreenToWorld(viewport, size, lockedInspectionPoint).x : undefined;
        const next = key === "." ? points.find(point => currentX === undefined || point.x > currentX + 1e-10) ?? points[0]! :
          points.slice().reverse().find(point => currentX === undefined || point.x < currentX - 1e-10) ?? points.at(-1)!;
        setLockedInspectionPoint(graph2DWorldToScreen(viewport, size, next));
        setToolHint(`Sampled integration coordinate ${next.x.toPrecision(6)}. P to pin; Escape to dismiss.`);
        return;
      }
      if (object.kind !== "parametric" && object.kind !== "polar") return;
      const points = series.find(item => item.objectId === object.id)?.artifact.segments
        .flatMap(segment => segment.points).filter(point => point.parameter !== undefined) ?? [];
      if (!points.length) return;
      const current = document.selection.probe?.parameter;
      const next = key === "." ? points.find(point => current === undefined || point.parameter! > current + 1e-10) ?? points[0]! :
        points.slice().reverse().find(point => current === undefined || point.parameter! < current - 1e-10) ?? points.at(-1)!;
      const variables = Object.fromEntries(document.source.variables.map(variable => [variable.name, variable.value]));
      const exact = object.kind === "parametric" ? evaluateGraph2DParametric(object, variables, next.parameter!) :
        evaluateGraph2DPolar(object, variables, next.parameter!);
      if (exact) {
        onSelectionCommit?.({ objectId: object.id, probe: { objectId: object.id,
          x: exact.x, y: exact.y, parameter: next.parameter! } });
        setHoverPoint(null);
        setTouchInspectionPoint(graph2DWorldToScreen(viewport, size, exact));
        setLockedInspectionPoint(graph2DWorldToScreen(viewport, size, exact));
      }
      return;
    }
    const delta = key === "arrowleft" ? { x: -40, y: 0 } : key === "arrowright" ? { x: 40, y: 0 } :
      key === "arrowup" ? { x: 0, y: -40 } : key === "arrowdown" ? { x: 0, y: 40 } : null;
    if (delta) {
      event.preventDefault();
      const current = previewRef.current ?? viewport;
      finishWheel();
      onViewportCommit?.(panGraph2DViewport(current, size, delta));
      return;
    }
    if (key === "+" || key === "=" || key === "-" || key === "_") {
      event.preventDefault();
      const current = previewRef.current ?? viewport;
      const factor = key === "+" || key === "=" ? 1.2 : 1 / 1.2;
      finishWheel();
      onViewportCommit?.(zoomGraph2DViewport(current, size, { x: size.width / 2, y: size.height / 2 }, factor));
      return;
    }
    if (key === "home") { event.preventDefault(); finishWheel(); onViewportCommit?.({ ...GRAPH2D_DEFAULT_VIEWPORT }); return; }
    if (key === "f") { event.preventDefault(); fitVisible(); }
  };
  const selectedSeries = series.find((item) => item.objectId === document.selection.objectId);
  const {selectedObject, fieldCursorProjection, curveCursorProjection, selectedGraphCurve, selectedProjectProfile,
    selectedComparisonProfile, selectedSpectrum, selectedFtle, selectedPoincare} =
    useGraphSelection(document, project, fieldCursor, curveCursor, vectorField3DDocument, savedVectorField3D);
  const selectedProjectProfileState = selectedProjectProfile && selectedObject ?
    projectProfileStates[selectedObject.id] : null;
  const selectedProjectProfileRowsReady = selectedProjectProfile && selectedObject?.kind === "point-series" ?
    (() => { const rows = pointTableStore.resolve(selectedObject.table);
      return !!rows && structuralHash(rows) === selectedProjectProfile.rowsSha256; })() : true;
  const refreshProjectProfile = async () => {
    if (!project || !selectedProjectProfile || selectedObject?.kind !== "point-series" ||
        !onAuthoringCommit) return;
    try {
      setProfileActionError("");
      const result = await derivedProfiles.compute(selectedProjectProfile.profileId);
      if (!result) throw new Error("The verified profile did not produce a current result.");
      if (projectProfileRef.current?.identity.structuralHash !== project.identity.structuralHash)
        throw new Error("The Project changed while the profile was computing.");
      const origin = createProjectProfileGraphOrigin(project, selectedProjectProfile.profileId,
        result, verifiedProfileSource);
      const display = document.display.objects.find(item => item.objectId === selectedObject.id)!;
      onAuthoringCommit({ type: "edit-point-series", objectId: selectedObject.id, draft: {
        label: selectedObject.label, table: pointTableStore.publish(projectProfileGraphRows(result)),
        mode: "line", domain: { min: result.axis.min, max: result.axis.max,
          includeMin: true, includeMax: true }, projectProfileOrigin: origin,
        style: { color: display.color, lineWidth: display.lineWidth,
          lineStyle: display.lineStyle, visible: display.visible },
      } });
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const locateProjectProfileSelection = () => {
    if (!project || !selectedProjectProfile) return;
    const source = project.workspace.entries.find(entry => entry.module === "vector3d" &&
      entry.expected.id === selectedProjectProfile.source.documentId);
    if (!source || source.checkpoint.format !== "math3d.vector-field3d-document") return;
    setVectorField3DDocument(source.checkpoint);
    setExplorerFieldLayer(null);
    setSelectionFocus(previous => ({ id: selectedProjectProfile.selection.id,
      token: (previous?.token ?? 0) + 1 }));
    setVectorField3DOpen(true);
  };
  const profileGraphInspector = selectedProjectProfile && <section aria-label="Saved Project profile"
    data-testid="gf07-graph-profile-status">
    <h3>Project profile · {selectedProjectProfileState?.status === "current" &&
      selectedProjectProfileRowsReady ? "current" : "values withheld"}</h3>
    {selectedProjectProfileState?.reason && <p role="status">Values withheld: {
      selectedProjectProfileState.reason.replaceAll("-", " ")}. Reverify the source and recipe before refreshing.</p>}
    {!selectedProjectProfileRowsReady && <p role="status">Values withheld: saved profile samples are missing or changed. Refresh the verified profile.</p>}
    <dl><dt>Source</dt><dd>{selectedProjectProfile.source.documentId} · revision {
      selectedProjectProfile.source.revision} · {selectedProjectProfile.source.structuralHash}</dd>
      <dt>Recipe</dt><dd>{selectedProjectProfile.recipe.map(item =>
        `${item.documentId} r${item.revision} ${item.structuralHash}`).join(" → ")}</dd>
      <dt>Selection</dt><dd>{selectedProjectProfile.selection.id} · {
        selectedProjectProfile.selection.structuralHash}</dd>
      <dt>Method</dt><dd>{selectedProjectProfile.method}</dd>
      <dt>Physical axis</dt><dd>{selectedProjectProfile.axis.name} {
        selectedProjectProfile.axis.min}…{selectedProjectProfile.axis.max} {
        selectedProjectProfile.axis.unit} · {selectedProjectProfile.unit}</dd></dl>
    <button type="button" data-testid="gf07-locate-selection" onClick={locateProjectProfileSelection}
      disabled={!project?.workspace.entries.some(item => item.module === "vector3d" &&
        item.expected.id === selectedProjectProfile.source.documentId)}>
      Locate selection in Field Explorer</button>
    <button type="button" data-testid="gf07-refresh-profile" onClick={() => void refreshProjectProfile()}
      disabled={!onAuthoringCommit || derivedProfiles.busyId !== null ||
        !derivedProfiles.records.some(record => record.profileId === selectedProjectProfile.profileId &&
          (record.status === "current" || ["not-computed", "source-unverified"].includes(record.reason ?? "")) &&
          !!project && !!findProjectProfileSelection(project, record.profileId))}>Refresh profile row</button>
  </section>;
  const comparisonResult = selectedComparisonProfile ? project?.workspace.results.find(
    result => result.resultId === selectedComparisonProfile.resultId) : undefined;
  const comparisonSourceId = comparisonResult?.provenance.source.documentId;
  const comparisonCheckpoint = comparisonSourceId && project?.workspace.entries.find(
    entry => entry.module === "vector3d" && entry.expected.id === comparisonSourceId)?.checkpoint;
  const comparisonGraphInspector = selectedComparisonProfile && <section
    aria-label="Saved field comparison profile" data-testid="gf24-graph-profile-status">
    <h3>Field comparison profile · {comparisonProfileStates[selectedObject!.id]?.status ===
      "current" ? "current" : "values withheld"}</h3>
    {comparisonProfileStates[selectedObject!.id]?.reason && <p role="status">Values withheld: {
      comparisonProfileStates[selectedObject!.id]?.reason}. Reverify both sources and export again.</p>}
    <p>Saved Project result {selectedComparisonProfile.resultId} · physical axis {
      selectedComparisonProfile.axis.name} {selectedComparisonProfile.axis.min}…{
      selectedComparisonProfile.axis.max} {selectedComparisonProfile.axis.unit} · {
      selectedComparisonProfile.unit}</p>
    {comparisonResult?.provenance.operation.type===FIELD_REGION && comparisonProfileStates[selectedObject!.id]?.status==="current" &&
      <FieldTransectBrush result={comparisonResult} brush={fieldBrush} onBrush={setFieldBrush}/>}
    {comparisonCheckpoint && comparisonCheckpoint.format === "math3d.vector-field3d-document" &&
      <button type="button" disabled={comparisonProfileStates[selectedObject!.id]?.status !== "current"}
        onClick={() => {
          const active = vectorField3DDocument?.identity;
          const source = active && active.id === comparisonCheckpoint.identity.id &&
            active.revision === comparisonCheckpoint.identity.revision &&
            active.structuralHash === comparisonCheckpoint.identity.structuralHash ?
            vectorField3DDocument! : comparisonCheckpoint;
          setExplorerFieldLayer(null);
          setLinkedExplorerProbe(source.workspace?.linkedProbe ?? null);
          setVectorField3DDocument(project && comparisonResult ? returnToRegion(project,source,comparisonResult) : source);
          setVectorField3DOpen(true);
        }}>Return to Field Explorer</button>}
  </section>;
  const refreshTemporalSpectrum = async () => {
    if (!project || !selectedSpectrum || !onAuthoringCommit) return;
    try {
      setProfileActionError("");
      const original = project.workspace.results.find(item => item.resultId === selectedSpectrum.resultId);
      if (!original) throw new TypeError("The saved spectrum result is missing.");
      const originalTemporal = (original.provenance.operation.parameters.temporal as
        { id?: string } | undefined)?.id;
      const recipeHash = structuralHash(original.provenance.operation.parameters.recipe);
      const result = [...project.workspace.results].reverse().find(item =>
        item.provenance.operation.type === "vector3d.temporal-spectrum" &&
        (item.provenance.operation.parameters.temporal as { id?: string } | undefined)?.id ===
          originalTemporal &&
        structuralHash(item.provenance.operation.parameters.recipe) === recipeHash &&
        projectTemporalSpectrumStatus(project, item).status !== "stale");
      if (!result) throw new TypeError("Recompute this recipe from the verified replacement " +
        "temporal source in Field Explorer before refreshing Graphs.");
      const { computed, transfers } = await verifiedSpectrum(result);
      const members = document.source.objects.filter(item => item.kind === "point-series" &&
        item.temporalSpectrumOrigin?.resultId === original.resultId);
      if (members.length !== 2 || !members.some(item => item.kind === "point-series" &&
          item.temporalSpectrumOrigin?.series === "psd") ||
          !members.some(item => item.kind === "point-series" &&
            item.temporalSpectrumOrigin?.series === "autocorrelation"))
        throw new TypeError("Both saved spectral Graph rows are required for one refresh edit.");
      const edits = members.map(item => {
        if (item.kind !== "point-series" || !item.temporalSpectrumOrigin)
          throw new TypeError("Invalid temporal series.");
        const display = document.display.objects.find(view => view.objectId === item.id)!;
        return { objectId: item.id, draft: spectrumDraft(computed, transfers,
          item.temporalSpectrumOrigin.series, { color: display.color,
            lineWidth: display.lineWidth, lineStyle: display.lineStyle,
            visible: display.visible }) };
      }) as [
        { objectId: string; draft: Graph2DPointSeriesDraft },
        { objectId: string; draft: Graph2DPointSeriesDraft }];
      onAuthoringCommit({ type: "edit-point-series-pair", edits });
      setSpectrumVerified(previous => ({ ...previous, [result.resultId]: transfers }));
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const spectrumGraphInspector = selectedSpectrum && selectedObject && <section
    aria-label="Saved temporal spectral series" data-testid="gf32-graph-spectrum-status">
    <h3>{selectedSpectrum.series === "psd" ? "Power spectral density" :
      "Autocorrelation"} · {spectrumStates[selectedObject.id]?.status === "current" ?
        "current" : "values withheld"}</h3>
    {spectrumStates[selectedObject.id]?.reason && <p role="status">Values withheld: {
      spectrumStates[selectedObject.id]?.reason}. Recompute a changed temporal source in
      Field Explorer, then verify and refresh both rows.</p>}
    <p>Project result {selectedSpectrum.resultId} · {selectedSpectrum.sampleCount} samples ·
      {" "}{selectedSpectrum.window} window · {selectedSpectrum.detrend} detrend ·
      {" "}{selectedSpectrum.interpolation} interpolation · {selectedSpectrum.axisUnit} →
      {" "}{selectedSpectrum.valueUnit}</p>
    <button type="button" data-testid="gf32-refresh-spectrum"
      disabled={!onAuthoringCommit} onClick={() => void refreshTemporalSpectrum()}>
      Verify and refresh spectral rows</button>
  </section>;
  const refreshTemporalFtleProfile = async () => {
    if (!project || !selectedFtle || !onAuthoringCommit ||
        selectedObject?.kind !== "point-series") return;
    try {
      setProfileActionError("");
      const original = project.workspace.results.find(item => item.resultId === selectedFtle.resultId);
      if (!original) throw new TypeError("The saved FTLE profile is missing.");
      const candidates = [...project.workspace.results].reverse().filter(item =>
        item.provenance.operation.type === "vector3d.temporal-ftle-profile" &&
        (item.provenance.operation.parameters.recipe as
          { profileRow?: number; convergenceTolerance?: number } | undefined)?.profileRow ===
          selectedFtle.profileRow &&
        (item.provenance.operation.parameters.recipe as
          { convergenceTolerance?: number } | undefined)?.convergenceTolerance ===
          selectedFtle.convergenceTolerance &&
        item.provenance.operation.parameters.temporalId ===
          original.provenance.operation.parameters.temporalId);
      let verified: Awaited<ReturnType<typeof verifiedFtleProfile>> | null = null;
      for (const candidate of candidates) {
        try { verified = await verifiedFtleProfile(candidate); break; }
        catch { /* A stale generation cannot supply this row. */ }
      }
      if (!verified) throw new TypeError("Recompute this profile from the verified " +
        "replacement time source in Field Explorer before refreshing Graphs.");
      const { computed, transfers } = verified;
      const display = document.display.objects.find(item => item.objectId === selectedObject.id)!;
      onAuthoringCommit({ type: "edit-point-series", objectId: selectedObject.id,
        draft: ftleDraft(computed, transfers, { color: display.color,
          lineWidth: display.lineWidth, lineStyle: display.lineStyle,
          visible: display.visible }) });
      setFtleVerified(previous => ({ ...previous,
        [computed.publication!.resultId]: transfers }));
    } catch (cause) { setProfileActionError(String((cause as Error).message ?? cause)); }
  };
  const ftleGraphInspector = selectedFtle && selectedObject && <section
    aria-label="Saved finite-time Lyapunov profile" data-testid="gf53-graph-profile-status">
    <h3>Finite-time Lyapunov profile · {ftleStates[selectedObject.id]?.status === "current" ?
      "current" : "values withheld"}</h3>
    {ftleStates[selectedObject.id]?.reason && <p role="status">Values withheld: {
      ftleStates[selectedObject.id]?.reason}. Verify the pinned frames and explicitly refresh.</p>}
    <p>Project result {selectedFtle.resultId} · {String(project?.workspace.results.find(item =>
      item.resultId === selectedFtle.resultId)?.summary.convergedCount ?? "unknown")} converged
      {" "}samples · {selectedFtle.axisUnit} → {selectedFtle.valueUnit} · tolerance {
      selectedFtle.convergenceTolerance}</p>
    <button type="button" data-testid="gf53-refresh-profile"
      disabled={!onAuthoringCommit} onClick={() => void refreshTemporalFtleProfile()}>
      Verify and refresh FTLE profile</button>
  </section>;
  const poincareGraphInspector = selectedPoincare && selectedObject && <section
    aria-label="Saved Poincaré series" data-testid="gf42-graph-section-status">
    <h3>{selectedPoincare.kind === "project-poincare-return/v1" ?
      "Poincaré return map" : "Poincaré crossings"} · {poincareStates[selectedObject.id]?.status === "current" ?
      "current" : "values withheld"}</h3>
    {poincareStates[selectedObject.id]?.reason && <p role="status">Values withheld: {
      poincareStates[selectedObject.id]?.reason}. Recompute the saved recipe from the current source and open a new row.</p>}
    <p>Project result {selectedPoincare.resultId} · {selectedPoincare.crossingCount}
      {" "}crossings · {selectedPoincare.axisUnit} → {selectedPoincare.valueUnit}</p>
  </section>;
  const [sectionOpen,setSectionOpen]=useState(false);
  const [experiments,showExperiments]=useState(false);
  const [latestExperiment,setExperiment]=useState<Experiment>();
  const [computing,showCompute]=useState(false);
  const [computeEngine,setComputeEngine]=useState<Choice>("");
  const [calculation,setCalculation]=useState<CalculationReport>();
  const selectedSageExpression = selectedObject?.kind === "explicit-cartesian"
    ? selectedObject.expression.source : undefined;
  const selectedSageSource = selectedObject?.kind === "explicit-cartesian"
    ? graphSageSource(document, selectedObject.id) ?? undefined : undefined;
  const sageSourceStatus = (() => {
    const source = sageRecord?.source;
    if (!source || source.id.startsWith("sage-input:")) return "unlinked" as const;
    const prefix = `${document.identity.id}:`;
    if (source.module !== "graphs" || !source.id.startsWith(prefix)) return "unavailable" as const;
    const current = graphSageSource(document, source.id.slice(prefix.length));
    if (!current) return "unavailable" as const;
    return resolveWorkbookSageFreshness(source, current) === "current" ? "current" as const : "stale" as const;
  })();
  const onGraphSageResult = (record: SymbolicResultRecord) => {
    setSageRecord({ ...record, source: record.source ?? { module: "graphs", id: "sage-input:graphs", revision: 0,
      expression: record.expression, fingerprint: structuralHash(record.request.params) } });
  };
  const selectedLinkedVectorField = selectedObject?.kind === "point-series" && selectedObject.linkedOrigin ?
    parseVectorField3DDocument(selectedObject.linkedOrigin.vectorDocumentJson).source.field : null;
  const selectedLinkedReady = selectedObject?.kind !== "point-series" ||
    (!selectedObject.projectProfileOrigin || projectProfileStates[selectedObject.id]?.status === "current" &&
      (() => { const rows = pointTableStore.resolve(selectedObject.table);
        return !!rows && structuralHash(rows) === selectedObject.projectProfileOrigin.rowsSha256; })()) &&
    (!selectedObject.comparisonProfileOrigin ||
      comparisonProfileStates[selectedObject.id]?.status === "current" &&
      (() => { const rows = pointTableStore.resolve(selectedObject.table);
        return !!rows && structuralHash(rows) ===
          selectedObject.comparisonProfileOrigin.rowsSha256; })()) &&
    (!selectedObject.temporalSpectrumOrigin || spectrumStates[selectedObject.id]?.status === "current") &&
    (!selectedObject.temporalFtleOrigin || ftleStates[selectedObject.id]?.status === "current") &&
    (!selectedObject.poincareOrigin || poincareStates[selectedObject.id]?.status === "current") &&
    (!selectedObject.linkedOrigin ||
    linkedPairVerification.document === document &&
    linkedPairVerification.states[linkedVerificationKey(selectedObject.linkedOrigin)] ===
      linkedVerified(selectedObject.linkedOrigin)) &&
    (!selectedObject.parameterStudyOrigin || parameterStudyStates[selectedObject.id]?.status === "current");
  const selectedRegionOrigin = selectedObject?.kind === "point-series" && selectedObject.linkedOrigin &&
    "region" in selectedObject.linkedOrigin &&
    !isVectorDerivedRegionOrigin(selectedObject.linkedOrigin) ?
    selectedObject.linkedOrigin : null;
  const regionProfileAxis = selectedRegionOrigin?.kind ===
    "vector-scalar-complex-linked-region/v2" || selectedRegionOrigin?.kind ===
    "vector-scalar-complex-curl-row-linked-region/v5" ?
      selectedRegionOrigin.profileAxis ?? 0 : 0;
  const regionPositionName = (selectedObject?.kind === "point-series" &&
    isVectorDerivedRegionOrigin(selectedObject.linkedOrigin) ?
      selectedObject.linkedOrigin.profileAxis ?? 0 : regionProfileAxis) === 1 ?
    "row" : "column";
  const regionPair = selectedRegionOrigin ? document.source.objects.filter((item): item is Graph2DPointSeriesObject =>
    item.kind === "point-series" && item.linkedOrigin?.pairId === selectedRegionOrigin.pairId) : [];
  const regionVector = regionPair.find(item => item.linkedOrigin?.series === "vector");
  const regionOverlay = selectedRegionOrigin && isCombinedRegionKind(selectedRegionOrigin.kind) &&
    selectedRegionOrigin.series !== "vector" ?
    regionPair.find(item => item.linkedOrigin?.series === selectedRegionOrigin.series) :
    regionPair.find(item => item.linkedOrigin?.series === "scalar" ||
      item.linkedOrigin?.series === "complex");
  const regionVectorReady = regionVector?.linkedOrigin &&
    linkedPairVerification.states[linkedVerificationKey(regionVector.linkedOrigin)] ===
      linkedVerified(regionVector.linkedOrigin);
  const regionOverlayReady = regionOverlay?.linkedOrigin &&
    linkedPairVerification.states[linkedVerificationKey(regionOverlay.linkedOrigin)] ===
      linkedVerified(regionOverlay.linkedOrigin);
  const regionVectorRows = regionVectorReady && regionVector ?
    pointTableStore.resolve(regionVector.table) : null;
  const regionOverlayRows = regionOverlayReady && regionOverlay ?
    pointTableStore.resolve(regionOverlay.table) : null;
  const regionRowsCurrent = !!regionVectorRows && !!regionOverlayRows &&
    regionVectorRows.length === 17 && regionOverlayRows.length === 17 &&
    structuralHash(regionVectorRows) === regionVector?.linkedOrigin?.rowsSha256 &&
    structuralHash(regionOverlayRows) === regionOverlay?.linkedOrigin?.rowsSha256;
  const graphProbe = document.selection.probe;
  const graphProbeX = graphProbe && graphProbe.objectId === selectedObject?.id ? graphProbe.x : undefined;
  const colorSource = graphMetricSource(selectedObject) ? selectedObject : null;
  const linkedSource = colorSource && colorSource.kind !== "implicit" &&
    document.display.objects.some(style => style.objectId === colorSource.id && style.visible) ? colorSource : null;
  const currentColorSettings = curveColorSettings?.documentId === document.identity.id ? curveColorSettings.settings : null;
  const activeColorSetting = colorSource ? currentColorSettings?.get(colorSource.id) : undefined;
  const colors = useMemo(() => {
    const result = new Map<string, GraphCurveColor>();
    if (!currentColorSettings || !sampling.ready || sampling.retained) return result;
    for (const item of series) {
      const setting = currentColorSettings.get(item.objectId);
      if (!setting || !item.style.visible) continue;
      const color = graphCurveColor(sampledDocument, item, setting, series);
      if (color) result.set(item.objectId, color);
    }
    return result;
  }, [currentColorSettings, sampledDocument, sampling.ready, sampling.retained, series]);
  const changeColor = (setting: GraphColorSetting | undefined) => {
    if (!colorSource) return;
    const settings = new Map(currentColorSettings);
    if (setting) settings.set(colorSource.id, setting);
    else settings.delete(colorSource.id);
    setCurveColorSettings({ documentId: document.identity.id, settings });
  };
  const linkedFrame = samples.frame;
  const sampledSourceHash = sampledDocument.identity.structuralHash;
  const linkedProfile = useMemo(() => {
    if (!linkedViewsOpen || !linkedSource || !linkedFrame) return null;
    const { document: frameDocument } = linkedFrame.request;
    // Parameter previews can reuse plot geometry from a different source generation.
    if (frameDocument.identity.structuralHash !== sampledSourceHash) return null;
    const linkedSeries = linkedFrame.series.find(item => item.objectId === linkedSource.id);
    if (!linkedSeries) return null;
    const scope = Object.fromEntries(frameDocument.source.variables.map(entry => [entry.name, entry.value]));
    return { objectId: linkedSource.id, project: prepareGraph2DLinkedViews(linkedSource, scope),
      segments: graphMetricSegments(linkedSeries) };
  }, [linkedViewsOpen, linkedSource, linkedFrame, sampledSourceHash]);
  // Cartesian profiles and the main plot use the same animation-frame viewport.
  const linkedViewport = linkedSource?.kind === "explicit-cartesian" ? viewport : undefined;
  const linkedSize = linkedViewport ? size : undefined;
  const linkedEdges = linkedViewport ? curveExtensions : undefined;
  const linkedModel = useMemo(() => {
    if (!linkedProfile) return null;
    const bounds = linkedViewport && linkedSize ? resolveGraph2DViewport(linkedViewport, linkedSize) : null;
    const extensions = linkedEdges?.flatMap(edge => edge.objectId === linkedProfile.objectId ? edge.segments : []);
    return linkedProfile.project(linkedProfile.segments,
      bounds ? { min: bounds.xMin, max: bounds.xMax, scale: bounds.xScale } : undefined, extensions);
  }, [linkedProfile, linkedViewport, linkedSize, linkedEdges]);
  const anchoredProbe = linkedProbeAnchor.current;
  const linkedProbe = graphProbe ?? (anchoredProbe?.documentId === document.identity.id &&
    anchoredProbe.sourceHash !== document.identity.structuralHash &&
    anchoredProbe.probe.objectId === linkedSource?.id ? anchoredProbe.probe : null);
  useEffect(() => {
    const previous = linkedProbeAnchor.current;
    if (!linkedViewsOpen || !linkedSource) { linkedProbeAnchor.current = null; return; }
    if (graphProbe?.objectId === linkedSource.id) {
      linkedProbeAnchor.current = { documentId: document.identity.id, sourceHash: document.identity.structuralHash, probe: graphProbe };
    } else if (previous?.documentId !== document.identity.id || previous.probe.objectId !== linkedSource.id ||
      previous.sourceHash === document.identity.structuralHash) linkedProbeAnchor.current = null;
  }, [linkedViewsOpen, linkedSource, graphProbe, document.identity.id, document.identity.structuralHash]);
  const linkedCoordinate = linkedProbe?.objectId === linkedSource?.id && linkedProbe
    ? linkedSource?.kind === "explicit-cartesian" ? linkedProbe.x : linkedProbe.parameter : undefined;
  const linkedPlotProbe = linkedCoordinate === undefined ? null : linkedModel?.probeAt(linkedCoordinate);
  const savedRegionPhysical = selectedRegionOrigin &&
    document.selection.linkedRegion?.pairId === selectedRegionOrigin.pairId ?
    document.selection.linkedRegion.physical : null;
  const selectedPhysicalX = savedRegionPhysical?.kind === "point" ?
    savedRegionPhysical.x : savedRegionPhysical?.kind === "interval" ?
      savedRegionPhysical.min : graphProbeX;
  const nearestRegionColumn = regionVectorRows?.reduce((best, row, index) =>
    selectedPhysicalX !== undefined && Math.abs(row.x - selectedPhysicalX) <
      Math.abs(regionVectorRows[best]!.x - selectedPhysicalX) ? index : best, 0) ?? 0;
  const activeRegionColumn = selectedRegionOrigin && linkedRegionColumn?.pairId === selectedRegionOrigin.pairId &&
    linkedRegionSelectionMode?.kind === "point" &&
    (linkedRegionColumn.probeX === graphProbeX || graphProbeX === undefined) ?
    linkedRegionColumn.index : nearestRegionColumn;
  const regionIntervalDraft = selectedRegionOrigin && linkedRegionInterval?.pairId === selectedRegionOrigin.pairId ?
    linkedRegionInterval : { pairId: selectedRegionOrigin?.pairId ?? "",
      min: String(savedRegionPhysical?.kind === "interval" ? savedRegionPhysical.min :
        selectedRegionOrigin?.region.bounds[regionProfileAxis][0] ?? ""),
      max: String(savedRegionPhysical?.kind === "interval" ? savedRegionPhysical.max :
        selectedRegionOrigin?.region.bounds[regionProfileAxis][1] ?? "") };
  const combinedRegionGroup = (() => {
    if (!selectedRegionOrigin || !isCombinedRegionKind(selectedRegionOrigin.kind) ||
        linkedPairVerification.document !== document) return null;
    const members = seriesForCombinedRegion(selectedRegionOrigin.kind).map(series => regionPair.find(item =>
      item.linkedOrigin?.kind === selectedRegionOrigin.kind &&
      item.linkedOrigin.series === series));
    if (members.some(item => !item?.linkedOrigin || linkedPairVerification.states[
      linkedVerificationKey(item.linkedOrigin)] !== linkedVerified(item.linkedOrigin))) return null;
    try {
      const origins = members.map(item => item!.linkedOrigin as Graph2DLinkedCombinedRegionOrigin);
      const rows = members.map(item => pointTableStore.resolve(item!.table));
      if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
        return null;
      validateCombinedRegionGraphGroup(origins, rows);
      return { members: members as Graph2DPointSeriesObject[], origins,
        rows };
    } catch { return null; }
  })();
  const matchingSixRegionGroup = (kind: "vector-scalar-complex-curl-linked-region/v4" |
    "vector-scalar-complex-curl-row-linked-region/v5") => {
    if (!selectedRegionOrigin || !isCombinedRegionKind(selectedRegionOrigin.kind) ||
        linkedPairVerification.document !== document) return null;
    const vectors = document.source.objects.filter((item): item is Graph2DPointSeriesObject =>
      item.kind === "point-series" && item.linkedOrigin?.kind === kind &&
      item.linkedOrigin.series === "vector" &&
      item.linkedOrigin.vectorSourceHash === selectedRegionOrigin.vectorSourceHash &&
      canonicalJsonStringify(item.linkedOrigin.region) ===
        canonicalJsonStringify(selectedRegionOrigin.region));
    const savedPairId = kind === "vector-scalar-complex-curl-linked-region/v4" ?
      document.selection.linkedRegionIntersection?.columnPairId :
      document.selection.linkedRegionIntersection?.rowPairId;
    for (const vector of vectors.reverse().sort((left, right) =>
      Number(right.linkedOrigin?.pairId === savedPairId) -
      Number(left.linkedOrigin?.pairId === savedPairId))) {
      const members = seriesForCombinedRegion(kind).map(series =>
        document.source.objects.find((item): item is Graph2DPointSeriesObject =>
          item.kind === "point-series" && item.linkedOrigin?.kind === kind &&
          item.linkedOrigin.pairId === vector.linkedOrigin?.pairId &&
          item.linkedOrigin.series === series));
      if (members.some(item => !item?.linkedOrigin || linkedPairVerification.states[
        linkedVerificationKey(item.linkedOrigin)] !== linkedVerified(item.linkedOrigin))) continue;
      try {
        const origins = members.map(item => item!.linkedOrigin as Graph2DLinkedCombinedRegionOrigin);
        const rows = members.map(item => pointTableStore.resolve(item!.table));
        if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null)) continue;
        validateCombinedRegionGraphGroup(origins, rows);
        return { members: members as Graph2DPointSeriesObject[], origins, rows };
      } catch { /* Another saved revision may still be current. */ }
    }
    return null;
  };
  const columnSixGroup = matchingSixRegionGroup("vector-scalar-complex-curl-linked-region/v4");
  const rowSixGroup = matchingSixRegionGroup("vector-scalar-complex-curl-row-linked-region/v5");
  const selectedVectorRegionOrigin = selectedObject?.kind === "point-series" &&
    isVectorDerivedRegionOrigin(selectedObject.linkedOrigin) ?
    selectedObject.linkedOrigin : null;
  const vectorRegionMembers = selectedVectorRegionOrigin ?
    vectorDerivedRegionSeries.map(series => document.source.objects.find((object):
      object is Graph2DPointSeriesObject => object.kind === "point-series" &&
      object.linkedOrigin?.pairId === selectedVectorRegionOrigin.pairId &&
      object.linkedOrigin.series === series)) : [];
  const vectorRegionGroup = (() => {
    if (!selectedVectorRegionOrigin || linkedPairVerification.document !== document ||
        vectorRegionMembers.length !== 3 || vectorRegionMembers.some(member =>
          !member?.linkedOrigin || linkedPairVerification.states[
            linkedVerificationKey(member.linkedOrigin)] !==
            linkedVerified(member.linkedOrigin))) return null;
    try {
      const origins = vectorRegionMembers.map(member =>
        member!.linkedOrigin as Graph2DLinkedVectorRegionOrigin);
      const rows = vectorRegionMembers.map(member => pointTableStore.resolve(member!.table));
      if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
        return null;
      validateVectorDerivedRegionGraphGroup(origins, rows);
      return { members: vectorRegionMembers as Graph2DPointSeriesObject[], origins, rows };
    } catch { return null; }
  })();
  const matchingVectorRegionGroup = (profileAxis: 0 | 1) => {
    if (!selectedVectorRegionOrigin || linkedPairVerification.document !== document)
      return null;
    const candidates = document.source.objects.filter((object):
      object is Graph2DPointSeriesObject => object.kind === "point-series" &&
      isVectorDerivedRegionOrigin(object.linkedOrigin) &&
      object.linkedOrigin.series === "vector" &&
      (object.linkedOrigin?.profileAxis ?? 0) === profileAxis &&
      object.linkedOrigin.vectorSourceHash === selectedVectorRegionOrigin.vectorSourceHash &&
      canonicalJsonStringify(object.linkedOrigin.region) ===
        canonicalJsonStringify(selectedVectorRegionOrigin.region));
    const savedId = profileAxis === 0 ?
      document.selection.linkedRegionIntersection?.columnPairId :
      document.selection.linkedRegionIntersection?.rowPairId;
    for (const candidate of candidates.reverse().sort((left, right) =>
      Number(right.linkedOrigin?.pairId === savedId) -
      Number(left.linkedOrigin?.pairId === savedId))) {
      const members = vectorDerivedRegionSeries.map(series =>
        document.source.objects.find((object): object is Graph2DPointSeriesObject =>
          object.kind === "point-series" &&
          object.linkedOrigin?.pairId === candidate.linkedOrigin?.pairId &&
          object.linkedOrigin?.series === series));
      if (members.some(member => !member?.linkedOrigin ||
          linkedPairVerification.states[linkedVerificationKey(member.linkedOrigin)] !==
            linkedVerified(member.linkedOrigin))) continue;
      try {
        const origins = members.map(member =>
          member!.linkedOrigin as Graph2DLinkedVectorRegionOrigin);
        const rows = members.map(member => pointTableStore.resolve(member!.table));
        if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
          continue;
        validateVectorDerivedRegionGraphGroup(origins, rows);
        return { members: members as Graph2DPointSeriesObject[], origins, rows };
      } catch { /* Another saved revision may still be current. */ }
    }
    return null;
  };
  const columnVectorGroup = matchingVectorRegionGroup(0);
  const rowVectorGroup = matchingVectorRegionGroup(1);
  const vectorRegionRows = vectorRegionGroup?.rows[0];
  const savedVectorPhysical = selectedVectorRegionOrigin &&
    document.selection.linkedRegion?.pairId === selectedVectorRegionOrigin.pairId ?
    document.selection.linkedRegion.physical : null;
  const vectorPhysicalX = savedVectorPhysical?.kind === "point" ?
    savedVectorPhysical.x : savedVectorPhysical?.kind === "interval" ?
      savedVectorPhysical.min : graphProbeX;
  const vectorNearestColumn = vectorRegionRows?.reduce((best, row, index) =>
    vectorPhysicalX !== undefined && Math.abs(row.x - vectorPhysicalX) <
      Math.abs(vectorRegionRows[best]!.x - vectorPhysicalX) ? index : best, 0) ?? 0;
  const vectorActiveColumn = selectedVectorRegionOrigin &&
    linkedRegionColumn?.pairId === selectedVectorRegionOrigin.pairId &&
    linkedRegionSelectionMode?.kind === "point" ?
    linkedRegionColumn.index : vectorNearestColumn;
  const vectorIntervalDraft = selectedVectorRegionOrigin &&
    linkedRegionInterval?.pairId === selectedVectorRegionOrigin.pairId ?
    linkedRegionInterval : { pairId: selectedVectorRegionOrigin?.pairId ?? "",
      min: String(savedVectorPhysical?.kind === "interval" ?
        savedVectorPhysical.min : selectedVectorRegionOrigin?.region.bounds[
          selectedVectorRegionOrigin.profileAxis ?? 0][0] ?? ""),
      max: String(savedVectorPhysical?.kind === "interval" ?
        savedVectorPhysical.max : selectedVectorRegionOrigin?.region.bounds[
          selectedVectorRegionOrigin.profileAxis ?? 0][1] ?? "") };
  const vectorRegionSelection = vectorRegionGroup && selectedVectorRegionOrigin ? (() => {
    const mode = linkedRegionSelectionMode?.pairId === selectedVectorRegionOrigin.pairId ?
      linkedRegionSelectionMode.kind : null;
    const physical = mode === "interval" ? { kind: "interval" as const,
      min: Number(vectorIntervalDraft.min), max: Number(vectorIntervalDraft.max) } :
      mode === "point" ? { kind: "point" as const,
        x: vectorRegionRows![vectorActiveColumn]!.x } :
        savedVectorPhysical ?? { kind: "point" as const,
          x: vectorRegionRows![vectorActiveColumn]!.x };
    try { return linkedVectorDerivedRegionGraphFocus(vectorRegionGroup.origins,
      vectorRegionGroup.rows, physical); }
    catch { return null; }
  })() : null;
  const sharedRegionSelection = selectedRegionOrigin &&
    isCombinedRegionKind(selectedRegionOrigin.kind) && combinedRegionGroup ? (() => {
      const localMode = linkedRegionSelectionMode?.pairId === selectedRegionOrigin.pairId ?
        linkedRegionSelectionMode.kind : null;
      const localInterval = localMode === "interval" &&
        linkedRegionInterval?.pairId === selectedRegionOrigin.pairId;
      const localPoint = localMode === "point" &&
        linkedRegionColumn?.pairId === selectedRegionOrigin.pairId;
      const physical = localInterval ? { kind: "interval" as const,
        min: regionIntervalDraft.min.trim() ? Number(regionIntervalDraft.min) : NaN,
        max: regionIntervalDraft.max.trim() ? Number(regionIntervalDraft.max) : NaN } :
        localPoint ? { kind: "point" as const,
          x: combinedRegionGroup.rows[0]![activeRegionColumn]!.x } :
          savedRegionPhysical ?? { kind: "point" as const,
            x: combinedRegionGroup.rows[0]![activeRegionColumn]!.x };
      try { return linkedCombinedRegionGraphFocus(combinedRegionGroup.origins,
        combinedRegionGroup.rows, physical); }
      catch { return null; }
    })() : null;
  const savedIntersection = document.selection.linkedRegionIntersection;
  const sharedVectorIntersection = savedIntersection?.kind ===
    "vector-region-intersection/v1" && columnVectorGroup && rowVectorGroup &&
    savedIntersection.columnPairId === columnVectorGroup.origins[0]!.pairId &&
    savedIntersection.rowPairId === rowVectorGroup.origins[0]!.pairId ? (() => {
      try { return linkedVectorDerivedRegionIntersectionFocus(
        columnVectorGroup.origins, columnVectorGroup.rows,
        rowVectorGroup.origins, rowVectorGroup.rows,
        savedIntersection.bounds.map(([min, max]) => ({ kind: "interval" as const,
          min, max })) as [{ kind: "interval"; min: number; max: number },
            { kind: "interval"; min: number; max: number }],
        selectedVectorRegionOrigin?.profileAxis ?? 0); }
      catch { return null; }
    })() : null;
  const sharedIntersection = savedIntersection && columnSixGroup && rowSixGroup &&
    savedIntersection.columnPairId === columnSixGroup.origins[0]!.pairId &&
    savedIntersection.rowPairId === rowSixGroup.origins[0]!.pairId ? (() => {
      try { return linkedCombinedRegionIntersectionFocus(columnSixGroup.origins,
        columnSixGroup.rows, rowSixGroup.origins, rowSixGroup.rows,
        savedIntersection.bounds.map(([min, max]) => ({ kind: "interval" as const,
          min, max })) as [{ kind: "interval"; min: number; max: number },
            { kind: "interval"; min: number; max: number }],
        selectedRegionOrigin?.kind === "vector-scalar-complex-curl-row-linked-region/v5" ?
          1 : 0); }
      catch { return null; }
    })() : null;
  const joinWithPriorAxis = (currentAxis: 0 | 1,
    current: Graph2DLinkedRegionSelection["physical"]): LinkedRegionGraphFocus | null => {
    if (!columnSixGroup || !rowSixGroup) return null;
    const otherPairId = currentAxis === 0 ? rowSixGroup.origins[0]!.pairId :
      columnSixGroup.origins[0]!.pairId;
    const prior = document.selection.linkedRegion?.pairId === otherPairId ?
      document.selection.linkedRegion.physical :
      savedIntersection?.columnPairId === columnSixGroup.origins[0]!.pairId &&
      savedIntersection.rowPairId === rowSixGroup.origins[0]!.pairId ? (() => {
        const [min, max] = savedIntersection.bounds[currentAxis === 0 ? 1 : 0];
        return { kind: "interval" as const, min, max };
      })() : null;
    if (!prior) return null;
    return linkedCombinedRegionIntersectionFocus(columnSixGroup.origins,
      columnSixGroup.rows, rowSixGroup.origins, rowSixGroup.rows,
      currentAxis === 0 ? [current, prior] : [prior, current], currentAxis);
  };
  const selectCombinedIntersection = async (bounds: readonly [readonly [number, number],
    readonly [number, number]]) => {
    if (!columnSixGroup || !rowSixGroup || !onSelectionCommit || linkedRegionOpenBusy)
      throw new TypeError("Six verified row and column profiles are required.");
    const focus = linkedCombinedRegionIntersectionFocus(columnSixGroup.origins,
      columnSixGroup.rows, rowSixGroup.origins, rowSixGroup.rows,
      bounds.map(([min, max]) => ({ kind: "interval" as const, min, max })) as [
        { kind: "interval"; min: number; max: number },
        { kind: "interval"; min: number; max: number }],
      selectedRegionOrigin?.kind === "vector-scalar-complex-curl-row-linked-region/v5" ?
        1 : 0);
    setLinkedRegionOpenBusy(true); setLinkedRegionOpenError("");
    try {
      const session = createCombinedRegionVerificationSession();
      const statuses = await Promise.all([...columnSixGroup.origins,
        ...rowSixGroup.origins].map(origin => checkCombinedRegionGraphSeries(
          origin, undefined, session)));
      if (statuses.some(status => status !== "current"))
        throw new TypeError(`Subrectangle source checks: ${statuses.join(", ")}.`);
      const intersection = focus.intersection!;
      const activeAxis = selectedRegionOrigin?.kind ===
        "vector-scalar-complex-curl-row-linked-region/v5" ? 1 : 0;
      onSelectionCommit({ objectId: (activeAxis === 1 ? rowSixGroup :
        columnSixGroup).members[0]!.id, probe: null,
        linkedRegion: { pairId: activeAxis === 1 ? intersection.rowPairId :
          intersection.columnPairId,
          physical: { kind: "interval", min: bounds[activeAxis][0],
            max: bounds[activeAxis][1] } },
        linkedRegionIntersection: { kind: "combined-region-intersection/v1",
          columnPairId: intersection.columnPairId,
          rowPairId: intersection.rowPairId, bounds: intersection.bounds } });
      setLinkedRegionFocus(previous => ({ focus, token: (previous?.token ?? 0) + 1 }));
      setToolHint("Linked the verified row and column strips as one physical subrectangle.");
    } catch (cause) {
      setLinkedRegionOpenError(cause instanceof Error ? cause.message : String(cause));
    } finally { setLinkedRegionOpenBusy(false); }
  };
  const selectVectorIntersection = async (bounds: readonly [readonly [number, number],
    readonly [number, number]]) => {
    if (!columnVectorGroup || !rowVectorGroup || !onSelectionCommit ||
        linkedRegionOpenBusy)
      throw new TypeError("Three verified vector row and column profiles are required.");
    const activeAxis = selectedVectorRegionOrigin?.profileAxis ?? 0;
    setLinkedRegionOpenBusy(true); setLinkedRegionOpenError("");
    try {
      const focus = linkedVectorDerivedRegionIntersectionFocus(
        columnVectorGroup.origins, columnVectorGroup.rows,
        rowVectorGroup.origins, rowVectorGroup.rows,
        bounds.map(([min, max]) => ({ kind: "interval" as const,
          min, max })) as [{ kind: "interval"; min: number; max: number },
            { kind: "interval"; min: number; max: number }], activeAxis);
      const session: VectorDerivedRegionVerificationSession = {};
      const statuses: string[] = [];
      for (const origin of [...columnVectorGroup.origins, ...rowVectorGroup.origins])
        statuses.push(await checkVectorDerivedRegionGraphSeries(origin,
          undefined, session));
      if (statuses.some(status => status !== "current"))
        throw new TypeError(`Vector subrectangle source checks: ${statuses.join(", ")}.`);
      const intersection = focus.intersection!;
      onSelectionCommit({ objectId: (activeAxis === 1 ? rowVectorGroup :
        columnVectorGroup).members[0]!.id, probe: null,
        linkedRegion: { pairId: activeAxis === 1 ? intersection.rowPairId :
          intersection.columnPairId,
          physical: { kind: "interval", min: intersection.bounds[activeAxis][0],
            max: intersection.bounds[activeAxis][1] } },
        linkedRegionIntersection: { kind: "vector-region-intersection/v1",
          columnPairId: intersection.columnPairId,
          rowPairId: intersection.rowPairId, bounds: intersection.bounds } });
      setLinkedRegionFocus(previous => ({ focus, token: (previous?.token ?? 0) + 1 }));
      setToolHint("Linked six verified vector profiles as one physical subrectangle.");
    } catch (cause) { setLinkedRegionOpenError(cause instanceof Error ?
      cause.message : String(cause)); }
    finally { setLinkedRegionOpenBusy(false); }
  };
  const sharedRegionHighlight = sharedVectorIntersection && columnVectorGroup &&
    rowVectorGroup ? {
    xBounds: sharedVectorIntersection.intersection!.bounds[0],
    bands: sharedVectorIntersection.intersection!.bounds,
    points: ([{ group: columnVectorGroup,
      indices: sharedVectorIntersection.intersection!.columns, axis: "column" },
    { group: rowVectorGroup, indices: sharedVectorIntersection.intersection!.rows,
      axis: "row" }] as const).flatMap(({ group, indices, axis }) =>
      group.rows.flatMap((rows, seriesIndex) =>
        rows.slice(indices[0], indices[1] + 1)
          .filter((row): row is Graph2DPointRow & { y: number } => row.y !== null)
          .map(row => ({ x: row.x, y: row.y,
            series: `${axis}:${vectorDerivedRegionSeries[seriesIndex]!}`,
            color: document.display.objects.find(style =>
              style.objectId === group.members[seriesIndex]!.id)?.color ??
              "#ffffff" }))))
  } : sharedIntersection && columnSixGroup && rowSixGroup ? {
    xBounds: sharedIntersection.intersection!.bounds[0],
    bands: sharedIntersection.intersection!.bounds,
    points: ([{ group: columnSixGroup, indices: sharedIntersection.intersection!.columns,
      axis: "column" }, { group: rowSixGroup, indices: sharedIntersection.intersection!.rows,
      axis: "row" }] as const).flatMap(({ group, indices, axis }) =>
      group.rows.flatMap((rows, seriesIndex) => rows.slice(indices[0], indices[1] + 1)
        .filter((row): row is Graph2DPointRow & { y: number } => row.y !== null)
        .map(row => ({ x: row.x, y: row.y,
          series: `${axis}:${seriesForCombinedRegion(group.origins[0]!.kind)[seriesIndex]!}`,
          color: document.display.objects.find(style =>
            style.objectId === group.members[seriesIndex]!.id)?.color ?? "#ffffff" }))))
  } : savedIntersection?.kind === "vector-region-intersection/v1" ? null :
  sharedRegionSelection && combinedRegionGroup ? {
    xBounds: sharedRegionSelection.xBounds,
    points: combinedRegionGroup.rows.flatMap((rows, seriesIndex) =>
      rows.slice(sharedRegionSelection.columns[0], sharedRegionSelection.columns[1] + 1)
        .filter((row): row is Graph2DPointRow & { y: number } => row.y !== null)
        .map(row => ({ x: row.x, y: row.y,
          series: seriesForCombinedRegion(combinedRegionGroup.origins[0]!.kind)[seriesIndex]!,
          color: document.display.objects.find(style =>
            style.objectId === combinedRegionGroup.members[seriesIndex]!.id)?.color ?? "#ffffff" })))
  } : vectorRegionSelection && vectorRegionGroup ? {
    xBounds: vectorRegionSelection.xBounds,
    points: vectorRegionGroup.rows.flatMap((rows, seriesIndex) =>
      rows.slice(vectorRegionSelection.columns[0], vectorRegionSelection.columns[1] + 1)
        .filter((row): row is Graph2DPointRow & { y: number } => row.y !== null)
        .map(row => ({ x: row.x, y: row.y,
          series: vectorDerivedRegionSeries[seriesIndex]!,
          color: document.display.objects.find(style =>
            style.objectId === vectorRegionGroup.members[seriesIndex]!.id)?.color ??
            "#ffffff" })))
  } : null;
  const focusExplorerRegionInGraphs = async (explorer: VectorField3DDocument,
    region: NonNullable<VectorField3DDocument["workspace"]>["overlayRegion"],
    physical: Graph2DLinkedRegionSelection["physical"], profileAxis: 0 | 1 = 0) => {
    if (!onSelectionCommit || !region || !region.visible || !explorer.workspace ||
        canonicalJsonStringify(explorer.workspace.overlayRegion) !==
          canonicalJsonStringify(region))
      throw new TypeError("Select a saved physical rectangle first.");
    if (!explorer.workspace.scalarOverlay?.visible &&
        !explorer.workspace.complexOverlay?.visible) {
      const groups = new Map<string, Graph2DPointSeriesObject[]>();
      for (const object of document.source.objects) if (object.kind === "point-series" &&
          isVectorDerivedRegionOrigin(object.linkedOrigin)) {
        const id = object.linkedOrigin.pairId;
        groups.set(id, [...(groups.get(id) ?? []), object]);
      }
      for (const [pairId, group] of groups) {
        const members = vectorDerivedRegionSeries.map(series => group.find(object =>
          object.linkedOrigin?.series === series));
        if (members.some(member => !member?.linkedOrigin)) continue;
        const origins = members.map(member =>
          member!.linkedOrigin as Graph2DLinkedVectorRegionOrigin);
        const vectorOrigin = origins[0]!;
        if ((vectorOrigin.profileAxis ?? 0) !== profileAxis ||
            vectorOrigin.vectorSourceHash !== explorer.identity.structuralHash ||
            parseVectorField3DDocument(vectorOrigin.vectorDocumentJson).identity.id !==
              explorer.identity.id ||
            canonicalJsonStringify(vectorOrigin.region) !== canonicalJsonStringify(region))
          continue;
        const rows = members.map(member => pointTableStore.resolve(member!.table));
        if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
          throw new TypeError("Saved vector region point tables are unavailable.");
        validateVectorDerivedRegionGraphGroup(origins, rows);
        const focus = linkedVectorDerivedRegionGraphFocus(origins, rows, physical);
        const session: VectorDerivedRegionVerificationSession = {};
        const checks: string[] = [];
        for (const origin of origins)
          checks.push(await checkVectorDerivedRegionGraphSeries(origin, undefined, session));
        if (checks.some(check => check !== "current"))
          throw new TypeError(`Vector region source checks: ${checks.map((check, index) =>
            `${vectorDerivedRegionSeries[index]} ${check}`).join(", ")}.`);
        const snapped: Graph2DLinkedRegionSelection["physical"] =
          physical.kind === "point" ? { kind: "point", x: rows[0]![focus.columns[0]]!.x } :
          physical;
        onSelectionCommit({ objectId: members[0]!.id, probe: null,
          linkedRegion: { pairId, physical: snapped } });
        setLinkedRegionSelectionMode({ pairId, kind: snapped.kind });
        setLinkedRegionColumn(null); setLinkedRegionInterval(null);
        setLinkedRegionFocus(previous => ({ focus, token: (previous?.token ?? 0) + 1 }));
        setVectorField3DOpen(false);
        setToolHint(`Focused ${focus.columns[0] + 1}–${focus.columns[1] + 1} of 17 verified vector ${
          profileAxis === 1 ? "rows" : "columns"} in Graphs.`);
        return;
      }
      throw new TypeError(`Send this vector rectangle's three aligned ${
        profileAxis === 1 ? "row" : "column"} profiles to Graphs first.`);
    }
    if (!explorer.workspace.scalarOverlay?.visible ||
        !explorer.workspace.complexOverlay?.visible)
      throw new TypeError("Save a combined vector, scalar and complex rectangle first.");
    const groups = new Map<string, Graph2DPointSeriesObject[]>();
    for (const object of document.source.objects) if (object.kind === "point-series" &&
        isCombinedRegionOrigin(object.linkedOrigin)) {
      const id = object.linkedOrigin.pairId;
      groups.set(id, [...(groups.get(id) ?? []), object]);
    }
    for (const [pairId, group] of groups) {
      const kind = group[0]?.linkedOrigin?.kind ?? "";
      const members = seriesForCombinedRegion(kind).map(series => group.find(object =>
        object.linkedOrigin?.series === series));
      if (members.some(object => !object?.linkedOrigin)) continue;
      const origins = members.map(object => object!.linkedOrigin as Graph2DLinkedCombinedRegionOrigin);
      const vectorOrigin = origins[0]!;
      if ((vectorOrigin.profileAxis ?? 0) !== profileAxis ||
          vectorOrigin.vectorSourceHash !== explorer.identity.structuralHash ||
          parseVectorField3DDocument(vectorOrigin.vectorDocumentJson).identity.id !==
            explorer.identity.id ||
          canonicalJsonStringify(vectorOrigin.region) !== canonicalJsonStringify(region) ||
          canonicalJsonStringify(vectorOrigin.scalarReference) !==
            canonicalJsonStringify(explorer.workspace.scalarOverlay.reference) ||
          canonicalJsonStringify([vectorOrigin.realReference, vectorOrigin.imaginaryReference]) !==
            canonicalJsonStringify([explorer.workspace.complexOverlay.real,
              explorer.workspace.complexOverlay.imaginary])) continue;
      const rows = members.map(object => pointTableStore.resolve(object!.table));
      if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
        throw new TypeError("Saved combined region point tables are unavailable.");
      validateCombinedRegionGraphGroup(origins, rows);
      const focus = linkedCombinedRegionGraphFocus(origins, rows, physical);
      const session = createCombinedRegionVerificationSession();
      const statuses = await Promise.all(origins.map(origin =>
        checkCombinedRegionGraphSeries(origin, undefined, session)));
      if (statuses.some(status => status !== "current"))
        throw new TypeError(`Saved region source checks: ${statuses.map((status, index) =>
          `${seriesForCombinedRegion(kind)[index]} ${status}`).join(", ")}. Repair or relink the changed source.`);
      let activeFocus = focus;
      if (kind === "vector-scalar-complex-curl-linked-region/v4" ||
          kind === "vector-scalar-complex-curl-row-linked-region/v5") {
        const priorLink = document.selection.linkedRegion;
        const saved = document.selection.linkedRegionIntersection;
        const otherPairId = priorLink?.pairId !== pairId ? priorLink?.pairId :
          saved ? profileAxis === 0 ? saved.rowPairId : saved.columnPairId : undefined;
        const otherGroup = otherPairId ? groups.get(otherPairId) : undefined;
        const otherKind = profileAxis === 0 ?
          "vector-scalar-complex-curl-row-linked-region/v5" :
          "vector-scalar-complex-curl-linked-region/v4";
        if (otherGroup?.[0]?.linkedOrigin?.kind === otherKind) {
          const otherMembers = seriesForCombinedRegion(otherKind).map(series =>
            otherGroup.find(item => item.linkedOrigin?.series === series));
          if (otherMembers.every(item => !!item?.linkedOrigin)) {
            const otherOrigins = otherMembers.map(item =>
              item!.linkedOrigin as Graph2DLinkedCombinedRegionOrigin);
            const otherRows = otherMembers.map(item => pointTableStore.resolve(item!.table));
            if (otherRows.every((table): table is readonly Graph2DPointRow[] => table !== null)) {
              validateCombinedRegionGraphGroup(otherOrigins, otherRows);
              const prior = priorLink && priorLink.pairId === otherPairId ? priorLink.physical :
                saved ? (() => { const [min, max] = saved.bounds[profileAxis === 0 ? 1 : 0];
                  return { kind: "interval" as const, min, max }; })() : null;
              if (prior) {
                const otherChecks = await Promise.all(otherOrigins.map(origin =>
                  checkCombinedRegionGraphSeries(origin, undefined, session)));
                if (otherChecks.some(status => status !== "current"))
                  throw new TypeError(`Subrectangle source checks: ${otherChecks.join(", ")}.`);
                activeFocus = profileAxis === 0 ? linkedCombinedRegionIntersectionFocus(
                  origins, rows, otherOrigins, otherRows, [physical, prior], 0) :
                  linkedCombinedRegionIntersectionFocus(otherOrigins, otherRows,
                    origins, rows, [prior, physical], 1);
              }
            }
          }
        }
      }
      const snapped: Graph2DLinkedRegionSelection["physical"] = physical.kind === "point" ?
        { kind: "point", x: rows[0]![focus.columns[0]]!.x } : physical;
      onSelectionCommit({ objectId: members[0]!.id, probe: null,
        linkedRegion: { pairId, physical: snapped },
        ...(activeFocus.intersection ? { linkedRegionIntersection: {
          kind: "combined-region-intersection/v1" as const,
          columnPairId: activeFocus.intersection.columnPairId,
          rowPairId: activeFocus.intersection.rowPairId,
          bounds: activeFocus.intersection.bounds } } : {}) });
      setLinkedRegionSelectionMode({ pairId, kind: snapped.kind });
      setLinkedRegionColumn(null);
      setLinkedRegionInterval(null);
      setLinkedRegionFocus(previous => ({ focus: activeFocus,
        token: (previous?.token ?? 0) + 1 }));
      setVectorField3DOpen(false);
      setToolHint(`Focused ${focus.columns[0] + 1}–${focus.columns[1] + 1} of 17 verified physical ${
        profileAxis === 1 ? "rows" : "columns"} in Graphs.`);
      return;
    }
    throw new TypeError("Send this rectangle's aligned profiles to Graphs first.");
  };
  const focusExplorerSubrectangleInGraphs = async (explorer: VectorField3DDocument,
    region: NonNullable<VectorField3DDocument["workspace"]>["overlayRegion"],
    bounds: readonly [readonly [number, number], readonly [number, number]]) => {
    if (!explorer.workspace?.scalarOverlay?.visible &&
        !explorer.workspace?.complexOverlay?.visible) {
      if (!onSelectionCommit || !region?.visible || !explorer.workspace ||
          canonicalJsonStringify(explorer.workspace.overlayRegion) !==
            canonicalJsonStringify(region))
        throw new TypeError("Select a saved vector-only physical rectangle first.");
      const findGroup = (profileAxis: 0 | 1) => {
        const groups = new Map<string, Graph2DPointSeriesObject[]>();
        for (const object of document.source.objects) if (object.kind === "point-series" &&
            isVectorDerivedRegionOrigin(object.linkedOrigin)) {
          const origin = object.linkedOrigin;
          if ((origin.profileAxis ?? 0) !== profileAxis ||
              origin.vectorSourceHash !== explorer.identity.structuralHash ||
              parseVectorField3DDocument(origin.vectorDocumentJson).identity.id !==
                explorer.identity.id ||
              canonicalJsonStringify(origin.region) !== canonicalJsonStringify(region))
            continue;
          groups.set(origin.pairId, [...(groups.get(origin.pairId) ?? []), object]);
        }
        const savedId = profileAxis === 0 ?
          document.selection.linkedRegionIntersection?.columnPairId :
          document.selection.linkedRegionIntersection?.rowPairId;
        const candidates = [...groups.entries()].reverse().sort(([left], [right]) =>
          Number(right === savedId) - Number(left === savedId));
        for (const [, group] of candidates) {
          const members = vectorDerivedRegionSeries.map(series => group.find(object =>
            object.linkedOrigin?.series === series));
          if (members.some(member => !member?.linkedOrigin)) continue;
          const origins = members.map(member =>
            member!.linkedOrigin as Graph2DLinkedVectorRegionOrigin);
          const rows = members.map(member => pointTableStore.resolve(member!.table));
          if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
            continue;
          try {
            validateVectorDerivedRegionGraphGroup(origins, rows);
            return { members: members as Graph2DPointSeriesObject[], origins, rows };
          } catch { /* A different saved revision may still be current. */ }
        }
        return null;
      };
      const column = findGroup(0), row = findGroup(1);
      if (!column || !row)
        throw new TypeError("Send this vector rectangle's three column and three row profiles to Graphs first.");
      const focus = linkedVectorDerivedRegionIntersectionFocus(
        column.origins, column.rows, row.origins, row.rows,
        bounds.map(([min, max]) => ({ kind: "interval" as const, min, max })) as [
          { kind: "interval"; min: number; max: number },
          { kind: "interval"; min: number; max: number }]);
      const session: VectorDerivedRegionVerificationSession = {};
      const checks: string[] = [];
      for (const origin of [...column.origins, ...row.origins])
        checks.push(await checkVectorDerivedRegionGraphSeries(origin, undefined, session));
      if (checks.some(check => check !== "current"))
        throw new TypeError(`Vector subrectangle source checks: ${checks.join(", ")}.`);
      const intersection = focus.intersection!;
      onSelectionCommit({ objectId: column.members[0]!.id, probe: null,
        linkedRegion: { pairId: intersection.columnPairId,
          physical: { kind: "interval", min: intersection.bounds[0][0],
            max: intersection.bounds[0][1] } },
        linkedRegionIntersection: { kind: "vector-region-intersection/v1",
          columnPairId: intersection.columnPairId,
          rowPairId: intersection.rowPairId, bounds: intersection.bounds } });
      setLinkedRegionSelectionMode({ pairId: intersection.columnPairId, kind: "interval" });
      setLinkedRegionColumn(null); setLinkedRegionInterval(null);
      setLinkedRegionFocus(previous => ({ focus, token: (previous?.token ?? 0) + 1 }));
      setVectorField3DOpen(false);
      setToolHint("Focused the verified vector subrectangle across six Graphs profiles.");
      return;
    }
    if (!onSelectionCommit || !region?.visible || !explorer.workspace?.scalarOverlay?.visible ||
        !explorer.workspace.complexOverlay?.visible ||
        canonicalJsonStringify(explorer.workspace.overlayRegion) !== canonicalJsonStringify(region))
      throw new TypeError("Save a visible combined vector, scalar and complex rectangle first.");
    const findGroup = (kind: Graph2DLinkedCombinedRegionOrigin["kind"]) => {
      const grouped = new Map<string, Graph2DPointSeriesObject[]>();
      for (const object of document.source.objects) if (object.kind === "point-series" &&
          object.linkedOrigin?.kind === kind) {
        const origin = object.linkedOrigin as Graph2DLinkedCombinedRegionOrigin;
        if (origin.vectorSourceHash !== explorer.identity.structuralHash ||
            parseVectorField3DDocument(origin.vectorDocumentJson).identity.id !== explorer.identity.id ||
            canonicalJsonStringify(origin.region) !== canonicalJsonStringify(region) ||
            canonicalJsonStringify(origin.scalarReference) !==
              canonicalJsonStringify(explorer.workspace!.scalarOverlay!.reference) ||
            canonicalJsonStringify([origin.realReference, origin.imaginaryReference]) !==
              canonicalJsonStringify([explorer.workspace!.complexOverlay!.real,
                explorer.workspace!.complexOverlay!.imaginary])) continue;
        grouped.set(origin.pairId, [...(grouped.get(origin.pairId) ?? []), object]);
      }
      for (const group of grouped.values()) {
        const members = seriesForCombinedRegion(kind).map(series =>
          group.find(object => object.linkedOrigin?.series === series));
        if (members.some(member => !member?.linkedOrigin)) continue;
        const origins = members.map(member =>
          member!.linkedOrigin as Graph2DLinkedCombinedRegionOrigin);
        const rows = members.map(member => pointTableStore.resolve(member!.table));
        if (!rows.every((table): table is readonly Graph2DPointRow[] => table !== null))
          throw new TypeError("Saved combined region point tables are unavailable.");
        validateCombinedRegionGraphGroup(origins, rows);
        return { members: members as Graph2DPointSeriesObject[], origins, rows };
      }
      return null;
    };
    const column = findGroup("vector-scalar-complex-curl-linked-region/v4");
    const row = findGroup("vector-scalar-complex-curl-row-linked-region/v5");
    if (!column || !row)
      throw new TypeError("Send all six column and six row profiles from this rectangle to Graphs first.");
    const focus = linkedCombinedRegionIntersectionFocus(column.origins, column.rows,
      row.origins, row.rows, bounds.map(([min, max]) => ({ kind: "interval" as const,
        min, max })) as [{ kind: "interval"; min: number; max: number },
          { kind: "interval"; min: number; max: number }]);
    const session = createCombinedRegionVerificationSession();
    const statuses = await Promise.all([...column.origins, ...row.origins].map(origin =>
      checkCombinedRegionGraphSeries(origin, undefined, session)));
    if (statuses.some(status => status !== "current"))
      throw new TypeError(`Subrectangle source checks: ${statuses.join(", ")}. Repair or relink the changed source.`);
    const intersection = focus.intersection!;
    onSelectionCommit({ objectId: column.members[0]!.id, probe: null,
      linkedRegion: { pairId: intersection.columnPairId,
        physical: { kind: "interval", min: bounds[0][0], max: bounds[0][1] } },
      linkedRegionIntersection: { kind: "combined-region-intersection/v1",
        columnPairId: intersection.columnPairId, rowPairId: intersection.rowPairId,
        bounds: intersection.bounds } });
    setLinkedRegionSelectionMode({ pairId: intersection.columnPairId, kind: "interval" });
    setLinkedRegionColumn(null); setLinkedRegionInterval(null);
    setLinkedRegionFocus(previous => ({ focus, token: (previous?.token ?? 0) + 1 }));
    setVectorField3DOpen(false);
    setToolHint("Focused the verified physical subrectangle across twelve Graphs profiles.");
  };
  const publishVectorSubrectangle = async (field: VectorField3DDocument,
    region: NonNullable<VectorField3DDocument["workspace"]>["overlayRegion"],
    focus: LinkedRegionGraphFocus) => {
    if (!onSaveVectorField3DRegionResult || !region || !focus.intersection ||
        focus.sourceHash !== field.identity.structuralHash ||
        canonicalJsonStringify(field.workspace?.overlayRegion) !==
          canonicalJsonStringify(region))
      throw new TypeError("Open a verified vector subrectangle before publishing.");
    const { columnPairId, rowPairId, bounds } = focus.intersection;
    const result = await verifiedVectorSubrectangleResult(field, [document], region,
      bounds, { columnPairId, rowPairId });
    onSaveVectorField3DRegionResult(field, result);
    setToolHint("Published verified vector subrectangle statistics to Project.");
  };
  const publishCombinedSubrectangle = async (field: VectorField3DDocument,
    region: NonNullable<VectorField3DDocument["workspace"]>["overlayRegion"],
    focus: LinkedRegionGraphFocus) => {
    if (!onSaveVectorField3DRegionResult || !region || !focus.intersection ||
        focus.sourceHash !== field.identity.structuralHash ||
        canonicalJsonStringify(field.workspace?.overlayRegion) !==
          canonicalJsonStringify(region))
      throw new TypeError("Open a verified combined subrectangle before publishing.");
    const { columnPairId, rowPairId, bounds } = focus.intersection;
    const checked = await inspectCombinedSubrectangle(field, [document], region,
      bounds, { columnPairId, rowPairId }, window.scientificScenes);
    if (!checked.result)
      throw new TypeError("Combined subrectangle statistics are unavailable.");
    onSaveVectorField3DRegionResult(field, checked.result);
    setToolHint("Published six verified subrectangle statistics to Project.");
  };
  const publishDirectCombinedSubrectangle = async (field: VectorField3DDocument,
    region: NonNullable<VectorField3DDocument["workspace"]>["overlayRegion"],
    bounds: VectorField3DOverlayRegion["bounds"],
    inspection: CombinedRegionInspection,
    vectorSamples: readonly Readonly<{ name: string; sampleSha256: string }>[],
    scalarSampleSha256: string, realSampleSha256: string,
    imaginarySampleSha256: string) => {
    if (!region || !onAuthoringCommit || !onSelectionCommit ||
        !onSaveVectorField3DRegionResult || !window.scientificScenes)
      throw new TypeError("Graph authoring and Project saving are required.");
    const prepared = await prepareCombinedSubrectanglePublication(field, document,
      region, bounds, inspection, vectorSamples, scalarSampleSha256,
      realSampleSha256, imaginarySampleSha256, window.scientificScenes);
    for (const action of prepared.actions) onAuthoringCommit(action);
    const intersection = prepared.focus.intersection!;
    onSelectionCommit({ objectId: prepared.selectionObjectId, probe: null,
      linkedRegion: { pairId: intersection.columnPairId,
        physical: { kind: "interval", min: intersection.bounds[0][0],
          max: intersection.bounds[0][1] } },
      linkedRegionIntersection: { kind: "combined-region-intersection/v1",
        columnPairId: intersection.columnPairId,
        rowPairId: intersection.rowPairId, bounds: intersection.bounds } });
    setLinkedRegionSelectionMode({ pairId: intersection.columnPairId,
      kind: "interval" });
    setVectorField3DDocument(field);
    setLinkedRegionFocus(previous => ({ focus: prepared.focus,
      token: previous?.token ?? 0 }));
    onSaveVectorField3DRegionResult(field, prepared.result);
    setToolHint("Published six verified subrectangle statistics and twelve Graphs profiles.");
  };
  const publishDirectVectorSubrectangle = async (field: VectorField3DDocument,
    region: VectorField3DOverlayRegion,
    bounds: VectorField3DOverlayRegion["bounds"]) => {
    if (!onAuthoringCommit || !onSelectionCommit ||
        !onSaveVectorField3DRegionResult || !window.scientificScenes)
      throw new TypeError("Graph authoring and Project saving are required.");
    const prepared = await prepareVectorSubrectanglePublication(field, document,
      region, bounds, window.scientificScenes);
    for (const action of prepared.actions) onAuthoringCommit(action);
    const intersection = prepared.focus.intersection!;
    onSelectionCommit({ objectId: prepared.selectionObjectId, probe: null,
      linkedRegion: { pairId: intersection.columnPairId,
        physical: { kind: "interval", min: intersection.bounds[0][0],
          max: intersection.bounds[0][1] } },
      linkedRegionIntersection: { kind: "vector-region-intersection/v1",
        columnPairId: intersection.columnPairId,
        rowPairId: intersection.rowPairId, bounds: intersection.bounds } });
    setLinkedRegionSelectionMode({ pairId: intersection.columnPairId,
      kind: "interval" });
    setVectorField3DDocument(field);
    setLinkedRegionFocus(previous => ({ focus: prepared.focus,
      token: previous?.token ?? 0 }));
    onSaveVectorField3DRegionResult(field, prepared.result);
    setToolHint("Published three verified vector statistics and six Graphs profiles.");
  };
  const openLinkedRegionInExplorer = async (selection: { kind: "point"; x: number } |
    { kind: "interval"; min: number; max: number }) => {
    if (!selectedLinkedReady || !regionRowsCurrent || !selectedRegionOrigin || !regionVector?.linkedOrigin ||
        !regionOverlay?.linkedOrigin || !regionVectorRows || !regionOverlayRows || linkedRegionOpenBusy ||
        isCombinedRegionKind(selectedRegionOrigin.kind) && !combinedRegionGroup)
      return;
    const vectorOrigin = regionVector.linkedOrigin as Graph2DLinkedRegionOrigin |
      Graph2DLinkedCombinedRegionOrigin;
    const overlayOrigin = regionOverlay.linkedOrigin as Graph2DLinkedRegionOrigin |
      Graph2DLinkedCombinedRegionOrigin;
    let focus: LinkedRegionGraphFocus;
    try { focus = combinedRegionGroup ? linkedCombinedRegionGraphFocus(
      combinedRegionGroup.origins, combinedRegionGroup.rows, selection) :
      linkedRegionGraphFocus(vectorOrigin, overlayOrigin,
        regionVectorRows, regionOverlayRows, selection); }
    catch (cause) { setLinkedRegionOpenError(cause instanceof Error ? cause.message : String(cause)); return; }
    setLinkedRegionOpenBusy(true); setLinkedRegionOpenError("");
    try {
      if (combinedRegionGroup) {
        const session = createCombinedRegionVerificationSession();
        const checks = await Promise.all(combinedRegionGroup.origins.map(origin =>
          checkCombinedRegionGraphSeries(origin, undefined, session)));
        if (checks.some(status => status !== "current"))
          throw new TypeError(`Region source checks: ${checks.map((status, index) =>
            `${seriesForCombinedRegion(combinedRegionGroup.origins[0]!.kind)[index]} ${status}`).join(", ")}.`);
      } else await reverifyLinkedOverlayRegionGraphPair(
        vectorOrigin as Graph2DLinkedRegionOrigin,
        overlayOrigin as Graph2DLinkedRegionOrigin);
      const joined = combinedRegionGroup && selectedRegionOrigin &&
        (selectedRegionOrigin.kind === "vector-scalar-complex-curl-linked-region/v4" ||
          selectedRegionOrigin.kind === "vector-scalar-complex-curl-row-linked-region/v5") ?
        joinWithPriorAxis(selectedRegionOrigin.profileAxis ?? 0, selection) : null;
      if (joined && columnSixGroup && rowSixGroup) {
        const session = createCombinedRegionVerificationSession();
        const checks = await Promise.all([...columnSixGroup.origins,
          ...rowSixGroup.origins].map(origin => checkCombinedRegionGraphSeries(
            origin, undefined, session)));
        if (checks.some(status => status !== "current"))
          throw new TypeError(`Subrectangle source checks: ${checks.join(", ")}.`);
      }
      const activeFocus = joined ?? focus;
      const originDocument = parseVectorField3DDocument(vectorOrigin.vectorDocumentJson);
      const source = [vectorField3DDocument, savedVectorField3D].find(candidate => candidate &&
        candidate.identity.id === focus.documentId &&
        candidate.identity.structuralHash === focus.sourceHash &&
        candidate.workspace?.overlayRegion &&
        canonicalJsonStringify(candidate.workspace.overlayRegion) ===
          canonicalJsonStringify(focus.region) &&
        structuralHash({ scalarOverlay: candidate.workspace.scalarOverlay ?? null,
          complexOverlay: candidate.workspace.complexOverlay ?? null,
          sliceChannel: candidate.workspace.sliceChannel }) === focus.recipeHash) ?? originDocument;
      const workspace = source.workspace ?? defaultVectorField3DWorkspace(source.source);
      const axis = vectorOrigin.region.normalAxis;
      const layer = ({ 0: "yz", 1: "xz", 2: "xy" } as const)[axis];
      const sliceCoordinates = [...workspace.sliceCoordinates] as [number, number, number];
      sliceCoordinates[axis] = vectorOrigin.region.fixedCoordinate;
      if (combinedRegionGroup && onSelectionCommit && selectedObject) {
        const physical: Graph2DLinkedRegionSelection["physical"] = selection.kind === "point" ?
          { kind: "point", x: combinedRegionGroup.rows[0]![focus.columns[0]]!.x } : selection;
        onSelectionCommit({ objectId: selectedObject.id, probe: null,
          linkedRegion: { pairId: vectorOrigin.pairId, physical },
          ...(joined?.intersection ? { linkedRegionIntersection: {
            kind: "combined-region-intersection/v1" as const,
            columnPairId: joined.intersection.columnPairId,
            rowPairId: joined.intersection.rowPairId,
            bounds: joined.intersection.bounds } } : {}) });
      }
      setVectorField3DDocument(reviseVectorField3DWorkspace(source,
        { ...workspace, selectedLayer: layer, sliceCoordinates }));
      setExplorerFieldLayer(null);
      setLinkedRegionFocus(previous => ({ focus: activeFocus,
        token: (previous?.token ?? 0) + 1 }));
      setVectorField3DOpen(true);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setLinkedRegionOpenError(message);
      setLinkedPairVerification(previous => previous.document === document ?
        { ...previous, states: { ...previous.states, [vectorOrigin.pairId]: message } } : previous);
    } finally { setLinkedRegionOpenBusy(false); }
  };
  const openVectorRegionInExplorer = async (selection: Graph2DLinkedRegionSelection["physical"],
    openIntersection = false) => {
    if (!vectorRegionGroup || !selectedVectorRegionOrigin || linkedRegionOpenBusy) return;
    const intersection = openIntersection ? sharedVectorIntersection : null;
    let focus: LinkedRegionGraphFocus;
    try {
      if (openIntersection && !intersection)
        throw new TypeError("Vector subrectangle withheld until all six profiles verify.");
      focus = intersection ?? linkedVectorDerivedRegionGraphFocus(vectorRegionGroup.origins,
        vectorRegionGroup.rows, selection);
    }
    catch (cause) { setLinkedRegionOpenError(cause instanceof Error ? cause.message :
      String(cause)); return; }
    setLinkedRegionOpenBusy(true); setLinkedRegionOpenError("");
    try {
      const session: VectorDerivedRegionVerificationSession = {};
      const checks: string[] = [];
      const checkedOrigins = intersection && columnVectorGroup && rowVectorGroup ?
        [...columnVectorGroup.origins, ...rowVectorGroup.origins] :
        vectorRegionGroup.origins;
      for (const origin of checkedOrigins)
        checks.push(await checkVectorDerivedRegionGraphSeries(origin, undefined, session));
      setLinkedPairVerification(previous => previous.document === document ?
        { ...previous, states: { ...previous.states,
          ...Object.fromEntries(checkedOrigins.map((origin, index) => [
            linkedVerificationKey(origin), checks[index] === "current" ?
              "Verified source." : `${checks[index]} source; values withheld.`])) } } : previous);
      if (checks.some(check => check !== "current"))
        throw new TypeError(`Vector region source checks: ${checks.map((check, index) =>
          `${vectorDerivedRegionSeries[index % 3]} ${check}`).join(", ")}.`);
      const originDocument = parseVectorField3DDocument(
        selectedVectorRegionOrigin.vectorDocumentJson);
      const source = [vectorField3DDocument, savedVectorField3D].find(candidate =>
        candidate && candidate.identity.id === focus.documentId &&
        candidate.identity.structuralHash === focus.sourceHash &&
        candidate.workspace?.overlayRegion &&
        canonicalJsonStringify(candidate.workspace.overlayRegion) ===
          canonicalJsonStringify(focus.region) &&
        structuralHash({ scalarOverlay: candidate.workspace.scalarOverlay ?? null,
          complexOverlay: candidate.workspace.complexOverlay ?? null,
          sliceChannel: candidate.workspace.sliceChannel }) === focus.recipeHash) ??
        originDocument;
      const workspace = source.workspace ?? defaultVectorField3DWorkspace(source.source);
      const axis = focus.region.normalAxis;
      const layer = ({ 0: "yz", 1: "xz", 2: "xy" } as const)[axis];
      const sliceCoordinates = [...workspace.sliceCoordinates] as [number, number, number];
      sliceCoordinates[axis] = focus.region.fixedCoordinate;
      const snapped: Graph2DLinkedRegionSelection["physical"] = selection.kind === "point" ?
        { kind: "point", x: vectorRegionGroup.rows[0]![focus.columns[0]]!.x } : selection;
      onSelectionCommit?.({ objectId: selectedObject?.id ?? vectorRegionGroup.members[0]!.id,
        probe: null, linkedRegion: { pairId: focus.pairId, physical: snapped },
        ...(intersection?.intersection ? { linkedRegionIntersection: {
          kind: "vector-region-intersection/v1" as const,
          columnPairId: intersection.intersection.columnPairId,
          rowPairId: intersection.intersection.rowPairId,
          bounds: intersection.intersection.bounds } } : {}) });
      setVectorField3DDocument(reviseVectorField3DWorkspace(source,
        { ...workspace, selectedLayer: layer, sliceCoordinates }));
      setExplorerFieldLayer(null);
      setLinkedRegionFocus(previous => ({ focus, token: (previous?.token ?? 0) + 1 }));
      setVectorField3DOpen(true);
    } catch (cause) { setLinkedRegionOpenError(cause instanceof Error ? cause.message :
      String(cause)); }
    finally { setLinkedRegionOpenBusy(false); }
  };
  const selectedFieldOrigin = selectedObject?.kind === "point-series" ? selectedObject.origin : undefined;
  const selectedSavedField = savedScientificFields.find(item =>
    item.identity.id === selectedFieldOrigin?.fieldDocument?.id);
  const selectedFieldVerification = selectedSavedField ?
    fieldStatuses[selectedSavedField.source.reference.id] : undefined;
  const phaseObject = sampledDocument.source.objects.find((item) => item.id === document.selection.objectId);
  const phaseVisible = sampledDocument.display.objects.some(style =>
    style.objectId === phaseObject?.id && style.visible);
  const phaseRequest = useMemo(() => phaseVisible && phaseObject?.kind === "phase-portrait" ? {
    object: phaseObject,
    variables: Object.fromEntries(sampledDocument.source.variables.map(entry => [entry.name, entry.value])),
    viewport: samplingViewport, width: size.width, height: size.height, maxEvaluations: phaseAnalysisBudget,
  } : null, [phaseVisible, phaseObject, sampledDocument.source.variables, samplingViewport, size, phaseAnalysisBudget]);
  const phaseAnalysis = useGraph2DPhaseAnalysis(phaseRequest);
  const vectorFieldRequest = useMemo(() => phaseRequest ? {
    object: { id: phaseRequest.object.id,
      xDerivative: phaseRequest.object.xDerivative, yDerivative: phaseRequest.object.yDerivative,
      domain: phaseRequest.object.domain, yDomain: phaseRequest.object.yDomain },
    variables: phaseRequest.variables, viewport: phaseRequest.viewport,
    maxEvaluations: vectorFieldAnalysisBudget,
  } : null, [phaseRequest, vectorFieldAnalysisBudget]);
  const vectorFieldAnalysis = useGraph2DVectorFieldAnalysis(vectorFieldRequest);
  const phaseArtifact = useMemo<Graph2DPhasePortraitArtifact | null>(() => selectedSeries?.artifact &&
    "kind" in selectedSeries.artifact && selectedSeries.artifact.kind === "phase-portrait" ?
    (samples.ready && phaseAnalysis.result ? { ...selectedSeries.artifact, ...phaseAnalysis.result } :
      selectedSeries.artifact) as Graph2DPhasePortraitArtifact : null,
  [selectedSeries?.artifact, samples.ready, phaseAnalysis.result]);
  const phaseSeries = useMemo(() => phaseArtifact ? series.map(item =>
    item.objectId === document.selection.objectId ? { ...item, artifact: phaseArtifact } : item) : series,
  [series, phaseArtifact, document.selection.objectId]);
  const activePolarDraft = selectedObject?.kind === "polar" && polarDraft.objectId !== selectedObject.id ?
    { objectId: selectedObject.id, min: String(selectedObject.domain.min), max: String(selectedObject.domain.max) } : polarDraft;
  const polarMin = activePolarDraft.min.trim() ? Number(activePolarDraft.min) : NaN;
  const polarMax = activePolarDraft.max.trim() ? Number(activePolarDraft.max) : NaN;
  const polarValid = selectedObject?.kind === "polar" && Number.isFinite(polarMin) && Number.isFinite(polarMax) &&
    polarMin < polarMax && polarMin >= selectedObject.domain.min && polarMax <= selectedObject.domain.max;
  const areaUnavailable = graph2DIntervalAnalysisUnavailable(document, document.selection.objectId, "area");
  const arcUnavailable = graph2DIntervalAnalysisUnavailable(document, document.selection.objectId, "arc-length");
  const toolRowsAvailable = selectedLinkedReady &&
    (selectedObject?.kind !== "point-series" || !!pointTableStore.resolve(selectedObject.table));
  const routeTool = (tool: Graph2DTool) => {
    const reason = graph2DToolUnavailable(document, tool, toolRowsAvailable);
    if (reason) { setToolHint(reason); return; }
    finishWheel(); closeGrid(true, false); cancelParameter(); setToolsOpen(false);
    if (tool === "slider") { setParametersOpen(true); return; }
    setToolHint(tool === "probe" ? "Click a curve to commit a probe. Saved probes are source-linked observations." :
      tool === "move" ? "Drag to move; click a curve to select." : "Approximate bounded observations; review confidence and interval before using a result.");
    const target = tool === "roots" || tool === "extrema" ? '[data-testid="graph2d-critical-points"]' :
      tool === "intersections" ? '[data-testid="graph2d-intersections"]' : tool === "regression" ? '[data-testid="graph2d-regression"]' :
      tool === "tangent" ? '[data-testid="graph2d-local-differential"]' : null;
    if (!target) { viewerRef.current?.focus(); return; }
    galleryFocusFrame.current = requestAnimationFrame(() => {
      galleryFocusFrame.current = null;
      const root = viewerRef.current?.closest(".graph2d-workspace");
      const compact = root?.querySelector<HTMLDetailsElement>(".graph2d-compact-panels > details:last-child");
      if (compact && compact.getBoundingClientRect().width > 0) compact.open = true;
      const compactSection = compact?.open ? compact.querySelector<HTMLElement>(target) : null;
      const section = compactSection ?? Array.from(root?.querySelectorAll<HTMLElement>(target) ?? []).find(el => el.getBoundingClientRect().width > 0);
      if (section) { section.tabIndex = -1; section.focus(); section.scrollIntoView({ block: "nearest" }); }
    });
  };
  const currentRegression = selectedLinkedReady && regression && regression.model === regressionModel && regression.objectId === selectedObject?.id &&
    isGraph2DRegressionCurrent(regression, document) ? regression : null;
  const focusedNumericalProbe = focusedNumericalPoint?.origin === "regression" &&
    focusedNumericalPoint.resultId === currentRegression?.publication.resultId ? focusedNumericalPoint.point :
    focusedNumericalPoint?.origin === "phase" && focusedNumericalPoint.artifact === phaseArtifact &&
      selectedObject?.id === focusedNumericalPoint.point.objectId && !phaseSeedPreview && !parameterPreviewActive ?
      focusedNumericalPoint.point : null;
  // Same-source retained samples are an explicitly labelled previous observation, not current analysis evidence.
  const inspected = queryGraph2DInspector(document, parameterPreviewActive ? undefined : selectedSeries);
  const traceCoverage = samples.ready && !parameterPreviewActive && !reprojecting &&
    selectedObject?.kind === "explicit-cartesian" && selectedSeries?.artifact &&
    "unresolvedIntervals" in selectedSeries.artifact ? selectedSeries.artifact : null;
  const criticalPoints = useMemo(() => {
    if (!selectedObject || selectedObject.kind !== "explicit-cartesian") return null;
    const bounds = resolveGraph2DViewport(document.display.viewport, size);
    return analyzeGraph2DCriticalPoints({ document, objectId: selectedObject.id,
      interval: { min: bounds.xMin, max: bounds.xMax }, maxEvaluations: criticalAnalysisBudget });
  }, [document, size, selectedObject, criticalAnalysisBudget]);
  const previewCriticalPoints = useMemo(() => {
    if (!previewAnalysisEnabled || !parameterPreviewActive || !sampling.settled ||
        selectedObject?.kind !== "explicit-cartesian") return null;
    const bounds = resolveGraph2DViewport(sampledDocument.display.viewport, size);
    return analyzeGraph2DCriticalPoints({ document: sampledDocument, objectId: selectedObject.id,
      interval: { min: bounds.xMin, max: bounds.xMax }, maxEvaluations: 2000 });
  }, [previewAnalysisEnabled, parameterPreviewActive, sampling.settled, sampledDocument, selectedObject, size]);
  const intervals = useMemo(() => criticalPoints ? analyzeGraph2DIntervals({ document,
    objectId: criticalPoints.objectId, interval: criticalPoints.interval, criticalPoints }) : null,
  [document, criticalPoints]);
  const area = useMemo(() => !areaUnavailable && areaRequest && areaRequest.objectId === document.selection.objectId ?
    analyzeGraph2DIntegral({ document, objectId: areaRequest.objectId,
      interval: { min: areaRequest.min, max: areaRequest.max }, mode: areaRequest.mode,
      maxEvaluations: areaAnalysisBudget }) : null,
  [document, areaRequest, areaUnavailable, areaAnalysisBudget]);
  const arcLength = useMemo(() => !arcUnavailable && arcRequest && arcRequest.objectId === document.selection.objectId ?
    analyzeGraph2DArcLength({ document, objectId: arcRequest.objectId,
      interval: { min: arcRequest.min, max: arcRequest.max }, maxEvaluations: arcAnalysisBudget }) : null,
  [document, arcRequest, arcUnavailable, arcAnalysisBudget]);
  const polarArea = useMemo(() => selectedObject?.kind === "polar" && polarAreaRequest?.objectId === selectedObject.id &&
    polarAreaRequest.min >= selectedObject.domain.min && polarAreaRequest.max <= selectedObject.domain.max ?
    analyzeGraph2DPolarMeasurement({ document, objectId: selectedObject.id, kind: "swept-area",
      interval: { min: polarAreaRequest.min, max: polarAreaRequest.max },
      maxEvaluations: polarAreaAnalysisBudget }) : null,
  [document, selectedObject, polarAreaRequest, polarAreaAnalysisBudget]);
  const polarArcLength = useMemo(() => selectedObject?.kind === "polar" && polarArcRequest?.objectId === selectedObject.id &&
    polarArcRequest.min >= selectedObject.domain.min && polarArcRequest.max <= selectedObject.domain.max ?
    analyzeGraph2DPolarMeasurement({ document, objectId: selectedObject.id, kind: "arc-length",
      interval: { min: polarArcRequest.min, max: polarArcRequest.max },
      maxEvaluations: polarArcAnalysisBudget }) : null,
  [document, selectedObject, polarArcRequest, polarArcAnalysisBudget]);
  const areaMin = areaDraft.min.trim() === "" ? NaN : Number(areaDraft.min);
  const areaMax = areaDraft.max.trim() === "" ? NaN : Number(areaDraft.max);
  const areaValid = Number.isFinite(areaMin) && Number.isFinite(areaMax) && areaMin < areaMax;
  const otherFunctions = document.source.objects.filter((entry) => entry.kind === "explicit-cartesian" &&
    selectedObject?.kind === "explicit-cartesian" && entry.id !== document.selection.objectId);
  const secondId = otherFunctions.some((entry) => entry.id === intersectionDraft.secondId) ?
    intersectionDraft.secondId : otherFunctions[0]?.id ?? "";
  const intersectionMin = intersectionDraft.min.trim() === "" ? NaN : Number(intersectionDraft.min);
  const intersectionMax = intersectionDraft.max.trim() === "" ? NaN : Number(intersectionDraft.max);
  const intersectionValid = !!secondId && (intersectionDraft.intervalMode === "visible" ||
    Number.isFinite(intersectionMin) && Number.isFinite(intersectionMax) && intersectionMin < intersectionMax);
  const intersections = useMemo(() => {
    if (!intersectionRequest || selectedObject?.kind !== "explicit-cartesian" ||
      intersectionRequest.firstId !== selectedObject.id ||
      !document.source.objects.some((entry) => entry.id === intersectionRequest.secondId && entry.kind === "explicit-cartesian")) return null;
    const bounds = resolveGraph2DViewport(document.display.viewport, size);
    return analyzeGraph2DIntersections({ document, firstObjectId: intersectionRequest.firstId,
      secondObjectId: intersectionRequest.secondId, interval: intersectionRequest.intervalMode === "visible" ?
        { min: bounds.xMin, max: bounds.xMax } :
        { min: intersectionRequest.min, max: intersectionRequest.max },
      maxEvaluations: intersectionAnalysisBudget });
  }, [document, size, intersectionRequest, selectedObject, intersectionAnalysisBudget]);
  const differential = useMemo(() => analyzeGraph2DLocalDifferential(document), [document]);
  const functionInspector = useGraph2DFunctionInspector(document, selectedObject, showRight && !parameterPreviewActive);
  const inspectedArea = functionInspector.range?.mode === "region" ? functionInspector.range.area : null;
  const inspectedRange = functionInspector.range?.mode === "interval" || functionInspector.range?.mode === "global"
    ? functionInspector.range : null;
  const plotIntervals = inspectedRange?.partitions ?? intervals;
  const plotCriticalPoints = inspectedRange?.critical ?? criticalPoints;
  const plotArea = inspectedArea ?? area;
  const polarDifferential = useMemo(() => analyzeGraph2DPolarLocalDifferential(document), [document]);
  const parametricDifferential = useMemo(() => analyzeGraph2DParametricLocalDifferential(document), [document]);
  const derivatives = differential?.derivatives ?? null;
  const derivativeCurve = useMemo(() => selectedObject?.kind === "explicit-cartesian" &&
    !graph2DHasLogScale(document.display.viewport) ?
    sampleGraph2DDerivativeCurve(document, selectedObject.id, size) : null,
  [selectedObject, document, size]);
  const extendedDerivativeAvailable = selectedObject?.kind === "explicit-cartesian" &&
    differentiateGraph2DExpression(selectedObject.expression.ast,
      savedDerivativeOrder).ok;
  const differentialOverlays = useMemo(() => [
    ...(differential && isGraph2DLocalDifferentialCurrent(differential, document) ? differential.overlays : []),
    ...(polarDifferential && isGraph2DPolarLocalDifferentialCurrent(polarDifferential, document) ? polarDifferential.overlays : []),
    ...(parametricDifferential && isGraph2DParametricLocalDifferentialCurrent(parametricDifferential, document) ? parametricDifferential.overlays : []),
  ], [differential, polarDifferential, parametricDifferential, document]);
  const inspectorOverlays = functionInspector.pointActive ?
    functionInspector.point?.differential?.overlays.filter(overlay => functionInspector.lines[overlay.kind]) ?? [] :
    differentialOverlays;
  const probeMarkers = useMemo(() => parameterPreviewActive ? [] :
    projectGraph2DProbeMarkers({ ...document, display: renderedDisplay }, size, probeContext),
  [document, renderedDisplay, size, parameterPreviewActive, probeContext]);
  const locateReportResult = (result: Pick<GraphReportResult, "source" | "method" | "segments"> | GraphReportResult, target: GraphReportTarget) => {
    if (!graphReportResultCurrent(document, result)) { setToolHint("Report result is historical; recompute before locating."); return; }
    const object = document.source.objects.find(o => o.id === target.objectId);
    if (!object) { setToolHint("Report source object is missing."); return; }
    const singularityResult = "operation" in result && result.operation === "parametric-singularities" ? result : null;
    const event = singularityResult ? graphReportSingularityEvents(document, singularityResult)[singularityResult.targets.indexOf(target)] : null;
    const inspection = singularityResult && event ? inspectGraphReportSingularity(document, singularityResult, event.id) : null;
    if (singularityResult && !inspection) { setToolHint("Singularity evidence is unavailable, hidden or requires recomputation."); return; }
    const sourcePoints = series.find(s => s.objectId === target.objectId)?.artifact.segments.flatMap(s => s.points) ?? [];
    const points = inspection?.event.kind === "retraced-segment" ? inspection.paths.flatMap(p => p.points).filter(p => (viewport.xScale !== "log10" || p.x > 0) && (viewport.yScale !== "log10" || p.y > 0)) :
      target.point ? [target.point] : result.segments.length ? result.segments.flatMap(s => s.points) :
      sourcePoints.filter(p => !target.interval || (object.kind === "polar" || object.kind === "parametric" ? p.parameter !== undefined && p.parameter >= target.interval.min && p.parameter <= target.interval.max : p.x >= target.interval.min && p.x <= target.interval.max));
    if (!points.length) { setToolHint("No current sampled region is available for this report result."); return; }
    try {
      const xMin = Math.min(...points.map(p => p.x)), xMax = Math.max(...points.map(p => p.x)),
        yMin = Math.min(...points.map(p => p.y)), yMax = Math.max(...points.map(p => p.y));
      const padX = Math.max((xMax - xMin) * .1, (viewport.xMax - viewport.xMin) * .04),
        padY = Math.max((yMax - yMin) * .1, (viewport.yMax - viewport.yMin) * .04);
      // Log axes cannot frame nonpositive coordinates or pad across zero.
      const bounds = { xMin: viewport.xScale === "log10" ? Math.max(xMin / 1.15, 1e-100) : xMin-padX,
        xMax: viewport.xScale === "log10" ? Math.min(xMax * 1.15, 1e100) : xMax+padX,
        yMin: viewport.yScale === "log10" ? Math.max(yMin / 1.15, 1e-100) : yMin-padY,
        yMax: viewport.yScale === "log10" ? Math.min(yMax * 1.15, 1e100) : yMax+padY };
      onViewportCommit?.(fitGraph2DViewport(bounds, size, viewport.aspect, .1, viewport));
      onSelectionCommit?.(target.point && object.kind === "explicit-cartesian" ? { objectId: object.id, probe: { objectId: object.id, ...target.point } } : { objectId: object.id, probe: null });
      setReportLocation({ source: result.source, target, segments: result.segments, method: result.method, ...(singularityResult && inspection ? { singularity: { result: singularityResult, inspection } } : {}) });
      setLockedInspectionPoint(null); setHoverPoint(null); setTouchInspectionPoint(null);
      requestAnimationFrame(() => viewerRef.current?.focus());
    } catch (e) { setToolHint(`Cannot frame report result with these axis policies: ${(e as Error).message}`); }
  };
  const exportAnalyses = useMemo(() => {
    const tables = graph2DPublicationAnalysisTables(!(exportOpen || reportOpen) ? [] : [criticalPoints, intervals, area, arcLength, polarArea, polarArcLength, intersections,
      differential, polarDifferential, parametricDifferential, ...(derivatives ?? [])].filter(result => !!result) as { publication: import("@math3d/core").AnalysisResultEnvelope }[]);
    if ((exportOpen || reportOpen) && currentRegression) {
      tables.analyses.push(graph2DPublicationAnalysisTable({ publication: currentRegression.publication, summary: currentRegression.publication.summary } as { publication: import("@math3d/core").AnalysisResultEnvelope }),
        graph2DRegressionResidualTable(currentRegression), graph2DRegressionCurveTable(currentRegression));
      if (currentRegression.n > 2048) tables.analysisNotes.push(`Regression residual table includes first 2048 of ${currentRegression.n} rows; full data and model are unchanged.`);
    }
    return tables;
  }, [exportOpen, reportOpen, criticalPoints, intervals, area, arcLength, polarArea, polarArcLength, intersections, differential, polarDifferential, parametricDifferential, derivatives, currentRegression]);
  const locateSelected = () => {
    if (!document.selection.probe) return;
    const screen = graph2DWorldToScreen(viewport, size, document.selection.probe);
    onViewportCommit?.(panGraph2DViewport(viewport, size, { x: size.width / 2 - screen.x, y: size.height / 2 - screen.y }));
  };
  const functionList = (placement: "desktop" | "compact" | "modal-only") => <Graph2DAuthoringPanel document={document} onCommit={onAuthoringCommit}
    placement={placement} editRequest={editRequest}
    palette={leftPalette} onPaletteChange={changeLeftPalette}
    onBrowsePhasePortraits={opener => { galleryOpener.current = opener; setGalleryStartCategory("Differential equations"); setGalleryError(null); setGalleryOpen(true); }}
    onSelect={(objectId) => onSelectionCommit?.(keepIntersectionForSelection(
      parameterPreviewActive || !sampling.ready ? { objectId, probe: null } :
        selectionForGraph2DObject(document, series, objectId,
          document.selection.probe?.x)))} />;
  const savedProbes = <Graph2DProbesPanel document={document} context={probeContext} onAction={action => {
    if (!onProbesCommit) throw new Error("Probe storage unavailable.");
    onProbesCommit(editGraph2DProbes(document, action, probeContext));
  }} onLocate={id => {
    const p = document.display.pinnedProbes?.find(p => p.id === id);
    if (!p || graph2DPinnedProbeState(document, p, probeContext) !== "current") return;
    onSelectionCommit?.({ objectId: p.objectId, probe: p.seedIndex !== undefined || document.source.objects.some(o => o.id === p.objectId && (o.kind === "trajectory" || o.kind === "time-ode")) ? null : { objectId: p.objectId, x: p.x, y: p.y,
      ...(p.parameter === undefined || p.seedIndex !== undefined ? {} : { parameter: p.parameter }),
      ...(p.rowId === undefined ? {} : { rowId: p.rowId }) } });
    const screen = graph2DWorldToScreen(viewport, size, p);
    onViewportCommit?.(panGraph2DViewport(viewport, size, { x: size.width / 2 - screen.x, y: size.height / 2 - screen.y }));
  }} />;
  const constructions = <Graph2DConstructionsPanel document={pointPreviewDocument ?? document}
    artifact={parameterPreviewActive ? null : shownConstructions}
    onAction={onConstructionCommit} onBatchAction={onConstructionBatchCommit} onFitConstruction={fitConstruction} />;
  const savedFields = !!(document.source.fieldReferences?.length || document.source.vectorFieldReferences?.length) &&
    <section className="graph2d-saved-fields"
    data-testid="graph2d-saved-fields" aria-label="Saved scientific fields">
    <h3>Saved scientific fields</h3>
    <p>References contain source metadata only. Verify the original .sscene before viewing field values.</p>
    {document.source.fieldReferences?.map(reference => <article key={reference.id}>
      <strong>{reference.datasetId} · {reference.component}</strong>
      <small>{reference.shape.join(" × ")} · {reference.axes.map(axis => `${axis.name} (${axis.unit})`).join(" / ")}</small>
      <small>Source {reference.locator.kind === "preset" ? `preset ${reference.locator.value}` : reference.locator.value}</small>
      <small role="status">{fieldStatuses[reference.id] === "current" ? "Source verified on last opening" :
        fieldStatuses[reference.id] === "changed" ? "Changed source — values withheld" :
        fieldStatuses[reference.id] === "missing" ? "Missing source — values unavailable" :
        fieldStatuses[reference.id] === "error" ? "Reverification failed — values unavailable" :
          "Not reverified on this opening"}</small>
      <div><button type="button" disabled={scientificImportBusy || !window.scientificScenes?.openGraphDatasetReference}
        onClick={() => void openSavedFieldReference(reference)}>Open field workspace</button>
        <button type="button" disabled={scientificImportBusy || !onAuthoringCommit || !window.scientificScenes?.chooseGraphDatasetRelink}
          onClick={() => void chooseFieldRelink(reference)}>Find replacement…</button>
        <button type="button" disabled={!onAuthoringCommit}
          onClick={() => onAuthoringCommit?.({ type: "remove-field-reference", referenceId: reference.id })}>
          Remove reference</button></div>
    </article>)}
    {document.source.vectorFieldReferences?.map(reference => {
      const first = reference.components[0], second = reference.components[1];
      return <article key={reference.id} data-testid="graph2d-saved-vector-field">
        <strong>{first.datasetId} · 2D vector field · {first.component} + {second.component}</strong>
        <small>{first.shape.join(" × ")} · {first.axes.map(axis => `${axis.name} (${axis.unit})`).join(" / ")}</small>
        <small>Source {first.locator.kind === "preset" ? `preset ${first.locator.value}` : first.locator.value}</small>
        <small>Component checksums: {first.resourceSha256}, {second.resourceSha256}</small>
        <small role="status">{fieldStatuses[reference.id] === "current" ? "Both components verified on last opening" :
          fieldStatuses[reference.id] === "changed" ? "Changed source — arrows withheld" :
          fieldStatuses[reference.id] === "missing" ? "Missing source — arrows unavailable" :
          fieldStatuses[reference.id] === "error" ? "Reverification failed — arrows unavailable" :
            "Not reverified on this opening"}</small>
        <div><button type="button" disabled={scientificImportBusy || !window.scientificScenes?.openGraphDatasetReference}
          onClick={() => void openSavedVectorFieldReference(reference)}>Reverify and view vector field</button>
          <button type="button" disabled={scientificImportBusy}
            onClick={() => void openSavedVectorField2DWorkspace(reference)}>Open 2D field workspace</button>
          <button type="button" disabled={scientificImportBusy || !onAuthoringCommit || !window.scientificScenes?.chooseGraphDatasetRelink}
            onClick={() => void chooseVectorFieldRelink(reference)}>Find vector replacement…</button>
          <button type="button" disabled={!onAuthoringCommit}
            onClick={() => onAuthoringCommit?.({ type: "remove-vector-field-reference", referenceId: reference.id })}>
            Remove vector reference</button></div>
      </article>;
    })}
    {fieldRelinkError && !fieldRelink && <p role="alert">{fieldRelinkError}</p>}
    {vectorFieldRelinkError && !vectorFieldRelink && <p role="alert">{vectorFieldRelinkError}</p>}
  </section>;
  const saveTangentButton = (available: boolean) => <button type="button"
    disabled={!available || !document.selection.probe || !onConstructionBatchCommit ||
      (document.source.constructions?.objects.length ?? 0) > GRAPH2D_MAX_CONSTRUCTIONS - 2}
    onClick={() => { try {
      if (!document.selection.probe || !onConstructionBatchCommit) return;
      onConstructionBatchCommit(graph2DLineConstructionActionsFromProbe(document, document.selection.probe, "tangent"));
      setToolHint("Saved point and tangent as dependent constructions. The line recomputes from source and is approximate.");
    } catch (caught) { setToolHint((caught as Error).message); } }}>
    Save tangent as construction</button>;
  const labScope=document.identity.id
  const [labMode,openLab]=useState<"Fields"|"3D Graph"|null>(null)
  useEffect(()=>{
    if(new URLSearchParams(location.search).has("graphMode"))return
    try{
      const saved=localStorage.getItem("math3d.graph-mode.v1."+labScope)
      openLab(saved==="Fields"||(!twoDimensionalOnly&&saved==="3D Graph")?saved:null)
    }catch{openLab(null)}
  },[labScope,twoDimensionalOnly])
  const rememberLab=(mode:"Fields"|"3D Graph"|null)=>{
    openLab(mode)
    try{
      const key="math3d.graph-mode.v1."+labScope
      if(mode)localStorage.setItem(key,mode)
      else localStorage.removeItem(key)
    }catch{ /* Navigation also works without storage. */ }
  }
  const {activeMode, routeMode}=graphRoutes({
    labMode,openLab:rememberLab,explorerOpen:vectorField3DOpen,
    twoDimensionalOnly, scientificImportAvailable, fieldOpen:vectorField2DOpen||vectorField3DOpen,
    hasPlane:!!(vectorField2DDocument||savedVectorField2D), scienceLab,
    dataOpen:galleryOpen&&galleryStartCategory==="Piecewise and data",
    close:()=>{rememberLab(null);finishWheel();setGalleryOpen(false);setVectorField2DOpen(false);setVectorField3DOpen(false);setScienceLab(null)},
    lab:id=>{if(scienceLab===id)setScienceLab(id);else toggleScienceLab(id)},
    plane:()=>{setVectorField2DDocument(vectorField2DDocument??savedVectorField2D??null);setVectorField2DOpen(true)},
    explorer:()=>{setVectorField3DDocument(current=>current??savedVectorField3D??null);setVectorField3DOpen(true)},
    data:()=>{setGalleryStartCategory("Piecewise and data");setGalleryError(null);setGalleryOpen(true)}
  })
  const computationEvidence=calculation ? <GraphEvidence report={calculation} stale={!isCurrent(calculation.source,graphGeneration(document)) || parameterPreviewActive}/> : null;
  const inspector = inspected ? <div className="graph2d-inspector">
    <InspectorNavigation key={JSON.stringify([document.identity,document.selection.objectId])}
      doc={document} preview={parameterPreviewActive} jump={jumpGraph}
      parameters={()=>routeTool("slider")} report={()=>setReportOpen(true)} services={()=>setLeftSection("services")}/>
    {computationEvidence}
    <header data-testid="gux-properties" className="graph2d-inspector-current" aria-label="Selected graph result" tabIndex={-1}>
      <strong>{inspected.label}</strong>
      <span>{inspected.probe ? `Probe (${inspected.probe.x.toPrecision(5)}, ${inspected.probe.y.toPrecision(5)})` :
        "Select a point or run an analysis below."}</span>
      {fieldCursorProjection && <span data-testid="graph2d-linked-field-cursor" role="status">{
        fieldCursorProjection.status === "matched" ?
          `Linked Field row ${fieldCursorProjection.value.rowId}: (${fieldCursorProjection.value.x}, ${fieldCursorProjection.value.y})` :
          `Linked Field point withheld: ${fieldCursorProjection.reason}`}</span>}
      {curveCursorProjection && <span data-testid="graph2d-linked-curve-cursor" role="status">{
        curveCursorProjection.status === "matched" ?
          `Linked Curve parameter on ${selectedObject?.label}: (${curveCursorProjection.value.x.toPrecision(5)}, ${curveCursorProjection.value.y.toPrecision(5)})` :
          `Linked Curve parameter withheld: ${curveCursorProjection.reason}`}</span>}
      {selectedGraphCurve && <button type="button" data-testid="graph2d-return-curve-cursor"
        disabled={!document.selection.probe || document.selection.probe.objectId !== selectedGraphCurve.object.id}
        onClick={() => {
          const probe = document.selection.probe;
          if (!project || !probe) return;
          const draft = graphProbeCurveCursorDraft(project, document.identity.id,
            selectedGraphCurve.curve.identity.id, probe, "graphs-promoted-curve");
          if (draft.status !== "matched") { setGraphCursorError(draft.reason); return; }
          try {
            scientificCursorBus.publishProject(draft.value, draft.value.source);
            setGraphCursorError("");
          } catch (cause) { setGraphCursorError(cause instanceof Error ? cause.message : String(cause)); }
        }}>Share Graph probe with promoted Curve</button>}
      <button type="button" disabled={!selectedObject || !onAuthoringCommit} onClick={() => {
        if (selectedObject) setEditRequest(previous => ({ objectId: selectedObject.id, sequence: (previous?.sequence ?? 0) + 1 }));
      }}>Edit graph</button>
      {selectedObject?.kind === "point-series" && selectedObject.analyticOrigin && <button type="button"
        data-testid="graph2d-return-field-cursor" disabled={!document.selection.probe?.rowId ||
          !(vectorField3DDocument ?? savedVectorField3D)} onClick={() => {
          if (selectedObject.kind !== "point-series" || !selectedObject.analyticOrigin || !document.selection.probe) return;
          const currentField = readFieldExplorerSession() ?? vectorField3DDocument ?? savedVectorField3D;
          if (!currentField) { setGraphCursorError("Open the current Field source before returning this point."); return; }
          const draft = graphAnalyticRowCursorDraft(document.selection.probe, selectedObject.id,
            selectedObject.analyticOrigin, pointTableStore.resolve(selectedObject.table), currentField);
          if (!draft.ok) { setGraphCursorError(draft.errors.join(" ")); return; }
          try {
            scientificCursorBus.publishProject(draft.value, draft.value.source);
            setGraphCursorError(""); setVectorField3DDocument(currentField); setVectorField3DOpen(true);
          } catch (cause) { setGraphCursorError(cause instanceof Error ? cause.message : String(cause)); }
        }}>Return row to Field probe</button>}
      {graphCursorError && <span role="alert" data-testid="graph2d-return-field-cursor-error">{graphCursorError}</span>}
      {selectedObject?.kind === "point-series" && selectedObject.derivedOrigin &&
        <><button type="button" data-testid="graph2d-reverify-derived-line"
          onClick={() => { const selected = selectedObject;
            setDerivedLineStatus({ id: selected.id, message: "Verifying…" });
            void reverifyVectorField3DDerivedLine(selected.derivedOrigin!).then(fresh => {
              const stored = pointTableStore.resolve(selected.table);
              if (!stored || canonicalJsonStringify(stored) !== canonicalJsonStringify(fresh.rows))
                throw new Error("Saved Graphs line differs from the verified source.");
              setDerivedLineStatus({ id: selected.id, message: "Verified against saved source." });
            }).catch(cause => setDerivedLineStatus({ id: selected.id,
              message: cause instanceof Error ? cause.message : String(cause) }));
          }}>Reverify derived line</button>
          {derivedLineStatus?.id === selectedObject.id &&
            <span role="status">{derivedLineStatus.message}</span>}</>}
    </header>
    {functionInspector.enabled && selectedObject && (selectedObject.kind==="polar" || selectedObject.kind==="parametric" || selectedObject.kind==="implicit") &&
      <>
      <div data-testid="gux-visit"><GraphVisitInspector key={JSON.stringify([document.identity,selectedObject.id])} document={document}
        kind={selectedObject.kind} objectId={selectedObject.id}
        initial={selectedObject.kind==="implicit"?0:document.selection.probe?.parameter??selectedObject.domain.min}
        select={probe=>onSelectionCommit?.({objectId:probe.objectId,probe})}/>
      {selectedObject.kind==="parametric" && <TraceInspector doc={document} id={selectedObject.id}/>}
      {selectedObject.kind==="implicit" && <PlaneCurveEvidence equation={selectedObject.expression.source} revision={JSON.stringify([document.identity,selectedObject.id])}/>}</div></>}
    {functionInspector.object && <Graph2DFunctionInspector key={functionInspector.object.id} model={functionInspector}
      functionVisible={document.display.objects.some(style => style.objectId === functionInspector.object?.id && style.visible)}
      overlaysAvailable={!graph2DHasLogScale(document.display.viewport)}
      linesVisible={plotLayers.tangents}
      onLine={line => {
        if (plotLayers.tangents || !functionInspector.pointActive || !functionInspector.lines[line]) functionInspector.toggleLine(line);
        if (!plotLayers.tangents) setPlotLayers(current => ({ ...current, tangents: true }));
      }}
      derivativeVisible={showDerivativeCurve && plotLayers.derivatives}
      onDerivative={() => {
        setShowDerivativeCurve(!showDerivativeCurve || !plotLayers.derivatives);
        setPlotLayers(current => ({ ...current, derivatives: true }));
      }} onFocus={part => {
        setPlotLayers(current => ({ ...current, intervals: true }));
        setFocusedInterval({ resultId: part.resultId, intervalId: part.intervalId });
      }} />}
    {constructions}
    {selectedObject?.kind === "point-series" && selectedLinkedReady && <Graph2DRegressionPanel document={document} model={regressionModel} onModel={setRegressionModel} result={regression} onResult={setRegression}
      onResidualFocus={(row, result) => setFocusedNumericalPoint({ origin: "regression", resultId: result.publication.resultId,
        point: { objectId: result.objectId, x: row.x, y: row.observed } })} />}
    {selectedObject?.kind === "point-series" && selectedLinkedReady && <Graph2DFourierPanel document={document} />}
    {(selectedObject?.kind === "parametric" || selectedObject?.kind === "explicit-cartesian" ||
      selectedObject?.kind === "point-series" && selectedObject.origin?.component === "real" && !!selectedObject.origin.slice) &&
      <Graph2DComplexMappingPanel document={document} onPlace={onComplexContourPlace} />}
    {parameterPreviewActive && <p role="status">Inspector and analyses refer to the committed source, not the parameter preview.</p>}
    {differential && <section className="graph2d-local-differential" data-testid="graph2d-local-differential" aria-label="Local differential">
      <h3>Local differential</h3>
      <p>Signed curvature is f''(x)/(1+f'(x)²)^(3/2); positive bends upward as x increases. Values have no certified error bound.</p>
      <dl className="graph2d-inspector-details">
        <dt>State</dt><dd data-testid="graph2d-differentiability">{differential.state}</dd>
        <dt>Point</dt><dd>{differential.point ? `(${differential.point.x.toPrecision(6)}, ${differential.point.y.toPrecision(6)})` : "Unavailable"}</dd>
        <dt>Slope</dt><dd>{differential.slope === null ? "Unavailable" : differential.slope.toPrecision(8)}</dd>
        <dt>Signed curvature κ</dt><dd data-testid="graph2d-signed-curvature">{differential.curvature === null ? "Unavailable" : differential.curvature.toPrecision(8)}</dd>
        <dt>Curvature method</dt><dd>{differential.curvatureMethod === "symbolic-rules" ? "Symbolic rules; floating point value" :
          differential.curvatureMethod === "finite-difference" ? "Finite difference; no certified error bound" : "Unavailable"}</dd>
        <dt>Slope method</dt><dd>{differential.slopeMethod === "symbolic-rules" ? "Symbolic rules; floating point value" :
          differential.slopeMethod === "finite-difference" ? "Richardson finite difference" : "Unavailable"}</dd>
        <dt>Tangent</dt><dd data-testid="graph2d-tangent-equation">{differential.tangent?.equation ?? "Unavailable"}</dd>
        <dt>Normal</dt><dd data-testid="graph2d-normal-equation">{differential.normal?.equation ?? "Unavailable"}</dd>
      </dl>
      {saveTangentButton(!!differential.tangent)}
      {differential.diagnostics.length > 0 && <ul className="graph2d-derivative-diagnostics">
        {differential.diagnostics.map((diagnostic) => <li key={diagnostic.code}>{diagnostic.message}</li>)}
      </ul>}
    </section>}
    {polarDifferential && <section className="graph2d-local-differential" data-testid="graph2d-local-differential" aria-label="Local differential">
      <h3>Local differential</h3>
      <p>Polar tangent and normal follow increasing θ. Signed curvature is (r² + 2r′² − rr″)/(r² + r′²)^(3/2); positive turns counterclockwise. Values have no certified error bound.</p>
      <dl className="graph2d-inspector-details">
        <dt>State</dt><dd data-testid="graph2d-differentiability">{polarDifferential.state}</dd>
        <dt>Angle θ (radians)</dt><dd>{polarDifferential.theta.toPrecision(8)}</dd>
        <dt>Signed radius</dt><dd>{polarDifferential.signedRadius === null ? "Unavailable" : polarDifferential.signedRadius.toPrecision(8)}</dd>
        <dt>Point</dt><dd>{polarDifferential.point ? `(${polarDifferential.point.x.toPrecision(6)}, ${polarDifferential.point.y.toPrecision(6)})` : "Unavailable"}</dd>
        <dt>Signed curvature κ</dt><dd data-testid="graph2d-signed-curvature">{polarDifferential.curvature === null ? "Unavailable" : polarDifferential.curvature.toPrecision(8)}</dd>
        <dt>Curvature method</dt><dd>{polarDifferential.curvatureMethod === "symbolic-rules" ? "Symbolic rules; floating point value" :
          polarDifferential.curvatureMethod === "finite-difference" ? "Finite difference; no certified error bound" : "Unavailable"}</dd>
        <dt>Tangent</dt><dd data-testid="graph2d-tangent-equation">{polarDifferential.tangent ?? "Unavailable"}</dd>
        <dt>Normal</dt><dd data-testid="graph2d-normal-equation">{polarDifferential.normal ?? "Unavailable"}</dd>
      </dl>
      {saveTangentButton(!!polarDifferential.tangent)}
      {polarDifferential.diagnostics.length > 0 && <ul className="graph2d-derivative-diagnostics">
        {polarDifferential.diagnostics.map((diagnostic) => <li key={diagnostic.code}>{diagnostic.message}</li>)}
      </ul>}
    </section>}
    {parametricDifferential && <section className="graph2d-local-differential" data-testid="graph2d-local-differential" aria-label="Local differential">
      <h3>Local differential</h3>
      <p>Parametric tangent and normal follow increasing t. Signed curvature is (x′y″ − y′x″)/(x′² + y′²)^(3/2); positive turns counterclockwise. Values have no certified error bound.</p>
      <dl className="graph2d-inspector-details">
        <dt>State</dt><dd data-testid="graph2d-differentiability">{parametricDifferential.state}</dd>
        <dt>Parameter t</dt><dd>{parametricDifferential.parameter.toPrecision(8)}</dd>
        <dt>Point</dt><dd>{parametricDifferential.point ? `(${parametricDifferential.point.x.toPrecision(6)}, ${parametricDifferential.point.y.toPrecision(6)})` : "Unavailable"}</dd>
        <dt>Speed</dt><dd>{parametricDifferential.speed === null ? "Unavailable" : parametricDifferential.speed.toPrecision(8)}</dd>
        <dt>Signed curvature κ</dt><dd data-testid="graph2d-signed-curvature">{parametricDifferential.curvature === null ? "Unavailable" : parametricDifferential.curvature.toPrecision(8)}</dd>
        <dt>Curvature method</dt><dd>{parametricDifferential.curvatureMethod === "symbolic-rules" ? "Symbolic rules; floating point value" :
          parametricDifferential.curvatureMethod === "finite-difference" ? "Finite difference; no certified error bound" : "Unavailable"}</dd>
        <dt>Tangent</dt><dd data-testid="graph2d-tangent-equation">{parametricDifferential.tangent ?? "Unavailable"}</dd>
        <dt>Normal</dt><dd data-testid="graph2d-normal-equation">{parametricDifferential.normal ?? "Unavailable"}</dd>
      </dl>
      {saveTangentButton(!!parametricDifferential.tangent)}
      {parametricDifferential.diagnostics.length > 0 && <ul className="graph2d-derivative-diagnostics">
        {parametricDifferential.diagnostics.map((diagnostic) => <li key={diagnostic.code}>{diagnostic.message}</li>)}
      </ul>}
    </section>}
    {derivatives && <section className="graph2d-derivatives" data-testid="graph2d-derivatives" aria-label="Derivatives">
      <h3>Derivatives at x = {derivatives[0].x.toPrecision(6)}</h3>
      {derivatives.map((result) => <div className="graph2d-derivative-result" key={result.order}>
        <strong>{result.order === 1 ? "First derivative" : "Second derivative"}</strong>
        <dl className="graph2d-inspector-details">
          <dt>Value</dt><dd data-testid={result.order === 1 ? "graph2d-first-derivative" : "graph2d-second-derivative"}>
            {result.value === null ? "Unavailable" : result.value.toPrecision(8)}</dd>
          <dt>Method</dt><dd>{result.method === "symbolic-rules" ? "Symbolic rules; floating point evaluation" :
            result.method === "finite-difference" ? "Richardson finite difference" : "Unavailable"}</dd>
          <dt>Domain</dt><dd>{result.domain.includeMin ? "[" : "("}{result.domain.min}, {result.domain.max}{result.domain.includeMax ? "]" : ")"}</dd>
          <dt>Step</dt><dd>{result.step === null ? "Not applicable" : result.step.toExponential(3)}</dd>
          <dt>Tolerance</dt><dd>{result.tolerance.toExponential(1)}</dd>
          <dt>Error</dt><dd>{result.errorEstimate === null ? "No certified bound" : `Estimated ~ ${result.errorEstimate.toExponential(2)} (not certified)`}</dd>
        </dl>
        {result.diagnostics.length > 0 && <ul className="graph2d-derivative-diagnostics">
          {result.diagnostics.map((diagnostic) => <li key={diagnostic.code}>{diagnostic.message}</li>)}
        </ul>}
        {result.formula && <details className="graph2d-inspector-more"><summary>Derivative expression</summary>
          <code>{result.formula}</code></details>}
      </div>)}
    </section>}
    {selectedObject?.kind === "explicit-cartesian" && <section className="graph2d-calculus-overlays"
      data-testid="graph2d-calculus-overlays" aria-label="Calculus overlays">
      <h3>Calculus overlays</h3>
      <button type="button" aria-pressed={showDerivativeCurve} onClick={() => setShowDerivativeCurve(value => !value)}>
        {showDerivativeCurve ? "Hide derivative plot" : "Show derivative plot"}</button>
      {!selectedObject.derivativeOrigin && <button type="button"
        data-testid="gf36-save-derivative-curve"
        disabled={!onAuthoringCommit || parameterPreviewActive ||
          graph2DHasLogScale(document.display.viewport) ||
          (derivativeCurve?.status === "unavailable")}
        onClick={() => onAuthoringCommit?.({ type: "create-derivative-curve",
          sourceObjectId: selectedObject.id })}>Save linked derivative curve</button>}
      {!selectedObject.derivativeOrigin && derivativeCurve?.status === "unavailable" &&
        <small role="status">Saved derivative unavailable: {derivativeCurve.reason}</small>}
      {!selectedObject.derivativeOrigin && <div data-testid="gf40-saved-derivative">
        <label>Saved derivative order <select value={savedDerivativeOrder}
          onChange={event => setSavedDerivativeOrder(Number(event.target.value) as 1 | 2)}>
          <option value={1}>First</option><option value={2}>Second</option></select></label>
        <label><input type="checkbox" checked={savedDerivativeFallback}
          onChange={event => setSavedDerivativeFallback(event.target.checked)} />
          Allow approximate numerical fallback</label>
        <button type="button" disabled={!onAuthoringCommit || parameterPreviewActive ||
          !extendedDerivativeAvailable && !savedDerivativeFallback}
          onClick={() => onAuthoringCommit?.({ type: "create-saved-derivative",
            sourceObjectId: selectedObject.id, order: savedDerivativeOrder,
            fallback: savedDerivativeFallback ? "finite-difference" : "none",
            tolerance: 1e-5 })}>Save extended derivative curve</button>
        <small role="status">{extendedDerivativeAvailable ?
          "Symbolic derivative; current parameters recompute it." :
          savedDerivativeFallback ?
            "Approximate finite differences; undefined or nonconvergent positions become gaps. At most 129 positions per plot." :
            "Unavailable: this source has no supported symbolic derivative."}</small>
      </div>}
      {showDerivativeCurve && <small>{graph2DHasLogScale(document.display.viewport) ?
        "Derivative plot is unavailable on log axes." : derivativeCurve?.status === "unavailable" ?
          derivativeCurve.reason : derivativeCurve ?
            `${derivativeCurve.status === "incomplete" ? "Incomplete" : "Approximate"} sampled first derivative · ${derivativeCurve.artifact?.samplesEvaluated ?? 0} evaluations. Gaps and rapid changes may be missed.` :
            "Derivative plot is unavailable."}</small>}
    </section>}
    {parameterPreviewActive && previewAnalysisEnabled && <div data-testid="graph2d-preview-analysis">
      {previewCriticalPoints ? <Graph2DCriticalResultsPanel analysis={previewCriticalPoints}
        document={sampledDocument} analysisBudget={2000} onAnalysisBudgetChange={() => {}}
        readOnlyPreview /> : <p role="status">Waiting for the preview frame to settle before analyzing it.</p>}
    </div>}
    {criticalPoints && !(parameterPreviewActive && previewAnalysisEnabled) &&
      <Graph2DCriticalResultsPanel analysis={criticalPoints} document={document}
      analysisBudget={criticalAnalysisBudget} onAnalysisBudgetChange={setCriticalAnalysisBudget}
      onSelectionCommit={onSelectionCommit} onConstructionBatchCommit={onConstructionBatchCommit} />}
    {intervals && <Graph2DIntervalResultsPanel analysis={intervals} document={document}
      focusedId={focusedInterval?.resultId === intervals.resultId ? focusedInterval.intervalId : null}
      onFocus={part => setFocusedInterval({ resultId: intervals.resultId, intervalId: part.intervalId })} />}
    {selectedObject?.kind === "polar" ? <section className="graph2d-polar-measurements" data-testid="graph2d-polar-measurements" aria-label="Polar measurements">
      <h3>Polar measurements</h3>
      <p>Angular bounds are in radians. Swept area counts repeated traversal, including loops.</p>
      <div className="graph2d-area-controls graph2d-polar-controls">
        <label>From θ (radians) <input aria-label="Polar angle from" type="number" value={activePolarDraft.min}
          onChange={event => { setPolarDraft({ ...activePolarDraft, min: event.target.value }); setPolarAreaRequest(null); setPolarArcRequest(null); }} /></label>
        <label>To θ (radians) <input aria-label="Polar angle to" type="number" value={activePolarDraft.max}
          onChange={event => { setPolarDraft({ ...activePolarDraft, max: event.target.value }); setPolarAreaRequest(null); setPolarArcRequest(null); }} /></label>
      </div>
      {!polarValid && <div role="status"><p>Choose increasing angles within the authored angular domain.</p>
        <button type="button" onClick={() => { setPolarDraft({ objectId: selectedObject.id,
          min: String(selectedObject.domain.min), max: String(selectedObject.domain.max) });
          setPolarAreaRequest(null); setPolarArcRequest(null); }}>Use source angle range</button></div>}
      <div className="graph2d-area-controls">
        <Graph2DAnalysisBudgetControl label="Polar area evaluation budget"
          value={polarAreaAnalysisBudget} onChange={setPolarAreaAnalysisBudget} />
        <button type="button" disabled={!polarValid} title={!polarValid ? "Choose increasing angles within the authored angular domain." : undefined} onClick={() => polarValid && selectedObject.kind === "polar" &&
          setPolarAreaRequest({ objectId: selectedObject.id, min: polarMin, max: polarMax })}>Measure swept area</button>
        <Graph2DAnalysisBudgetControl label="Polar arc length evaluation budget"
          value={polarArcAnalysisBudget} onChange={setPolarArcAnalysisBudget} />
        <button type="button" disabled={!polarValid} title={!polarValid ? "Choose increasing angles within the authored angular domain." : undefined} onClick={() => polarValid && selectedObject.kind === "polar" &&
          setPolarArcRequest({ objectId: selectedObject.id, min: polarMin, max: polarMax })}>Measure polar arc length</button>
      </div>
      {[polarArea, polarArcLength].filter((result): result is Graph2DPolarMeasurement =>
        result !== null && isGraph2DPolarMeasurementCurrent(result, document)).map(result =>
        <div key={result.resultId} data-testid={result.kind === "swept-area" ? "graph2d-polar-area-result" : "graph2d-polar-arc-result"}
          data-result-id={result.resultId}>
          <p>{result.kind === "swept-area" ? "Swept area" : "Polar arc length"}: {result.value === null ?
            "Unavailable over full angular interval" : result.value.toPrecision(9)}</p>
          <small>{result.method} · tolerance {result.tolerance.toExponential(1)} · estimated error {result.errorEstimate === null ?
            "unavailable" : result.errorEstimate.toExponential(2)} · {result.evaluations.toLocaleString()} of
            {" "}{(result.kind === "swept-area" ? polarAreaAnalysisBudget : polarArcAnalysisBudget).toLocaleString()} evaluations</small>
          {result.unresolvedCells > 0 && <p>{result.unresolvedCells} unresolved cells; partial value {result.partialValue.toPrecision(7)}.</p>}
          {result.publication.diagnostics.filter(entry => entry.code === "evaluation-limit")
            .map(entry => <p key={entry.code} role="status">{entry.message}</p>)}
        </div>)}
    </section> : areaUnavailable && arcUnavailable ? <section className="graph2d-measurement-unavailable" aria-label="Measurements unavailable">
      <h3>Measurements</h3><p>{areaUnavailable}</p><p>{arcUnavailable}</p>
    </section> : <><section className="graph2d-area" data-testid="graph2d-area" aria-label="Interval area">
      <h3>Interval area</h3>
      <div className="graph2d-area-controls">
        <label>From x <input aria-label="Area from x" type="number" value={areaDraft.min}
          onChange={(event) => { setAreaDraft({ ...areaDraft, min: event.target.value }); setAreaRequest(null); setArcRequest(null); }} /></label>
        <label>To x <input aria-label="Area to x" type="number" value={areaDraft.max}
          onChange={(event) => { setAreaDraft({ ...areaDraft, max: event.target.value }); setAreaRequest(null); setArcRequest(null); }} /></label>
        <label>Measure <select aria-label="Area measure" value={areaDraft.mode}
          onChange={(event) => { setAreaDraft({ ...areaDraft, mode: event.target.value as Graph2DIntegralMode }); setAreaRequest(null); }}>
          <option value="signed">Signed area</option><option value="absolute">Absolute area</option>
        </select></label>
        <Graph2DAnalysisBudgetControl label="Area evaluation budget"
          value={areaAnalysisBudget} onChange={setAreaAnalysisBudget} />
        <button type="button" disabled={!areaValid || !!areaUnavailable} onClick={() => !areaUnavailable && document.selection.objectId &&
          setAreaRequest({ objectId: document.selection.objectId, min: areaMin, max: areaMax, mode: areaDraft.mode })}>
          Integrate interval</button>
      </div>
      {area && <div data-testid="graph2d-area-result" data-result-id={area.resultId}>
        <p>{area.mode} area: {area.value === null ? "Unavailable over full interval" : area.value.toPrecision(9)}</p>
        <small>Adaptive Simpson · tolerance {area.tolerance.toExponential(1)} · estimated error {area.errorEstimate === null ?
          "unavailable" : area.errorEstimate.toExponential(2)} · {area.evaluations.toLocaleString()} of
          {" "}{areaAnalysisBudget.toLocaleString()} evaluations</small>
        {area.skippedCells > 0 && <p>{area.skippedCells} undefined or unresolved cells skipped; partial area {area.partialValue.toPrecision(7)}.</p>}
        {area.publication.diagnostics.filter(entry => entry.code === "evaluation-limit")
          .map(entry => <p key={entry.code} role="status">{entry.message}</p>)}
        <button type="button" data-testid="gf08-save-integral"
          disabled={!onConstructionCommit || area.status !== "complete" ||
            (document.source.constructions?.objects.length ?? 0) >= GRAPH2D_MAX_CONSTRUCTIONS ||
            document.source.constructions?.objects.some(item => item.kind === "definite-integral" &&
              item.inputs[0]?.objectId === area.objectId && item.anchor.mode === area.mode &&
              item.anchor.interval.min === area.interval.min && item.anchor.interval.max === area.interval.max)}
          onClick={() => { try { onConstructionCommit?.({ type: "create",
            object: graph2DIntegralConstructionFromAnalysis(document, area, areaAnalysisBudget) });
            setAreaSaveError(""); } catch (cause) { setAreaSaveError(String((cause as Error).message ?? cause)); } }}>
          Save definite integral</button>
        {areaSaveError && <p role="alert">{areaSaveError}</p>}
      </div>}
    </section>
    <section className="graph2d-arc-length" data-testid="graph2d-arc-length" aria-label="Arc length">
      <h3>Arc length</h3>
      <p>Measure the selected function over the x interval above.</p>
      <Graph2DAnalysisBudgetControl label="Arc length evaluation budget"
        value={arcAnalysisBudget} onChange={setArcAnalysisBudget} />
      <button type="button" disabled={!areaValid || !!arcUnavailable} onClick={() => !arcUnavailable && document.selection.objectId &&
        setArcRequest({ objectId: document.selection.objectId, min: areaMin, max: areaMax })}>
        Measure arc length</button>
      {arcLength && <div data-testid="graph2d-arc-length-result" data-result-id={arcLength.resultId}>
        <p>Length: {arcLength.value === null ? "Unavailable over full interval" : arcLength.value.toPrecision(9)}</p>
        <small>{arcLength.method} · tolerance {arcLength.tolerance.toExponential(1)} · estimated error
          {" "}{arcLength.errorEstimate === null ? "unavailable" : arcLength.errorEstimate.toExponential(2)} ·
          {" "}{arcLength.evaluations.toLocaleString()} of {arcAnalysisBudget.toLocaleString()} evaluations</small>
        {arcLength.unresolvedCells > 0 && <p>{arcLength.unresolvedCells} unresolved cells; partial length
          {" "}{arcLength.partialValue.toPrecision(7)}.</p>}
        {arcLength.publication.diagnostics.filter(entry => entry.code === "evaluation-limit")
          .map(entry => <p key={entry.code} role="status">{entry.message}</p>)}
      </div>}
    </section></>}
    {selectedObject?.kind === "explicit-cartesian" && <section className="graph2d-intersections" data-testid="graph2d-intersections" aria-label="Pairwise intersections">
      <h3>Pairwise intersections</h3>
      {otherFunctions.length ? <div className="graph2d-intersection-controls">
        <label>Second function <select aria-label="Intersect with function" value={secondId}
          onChange={(event) => { setIntersectionDraft({ ...intersectionDraft, secondId: event.target.value }); setIntersectionRequest(null); }}>
          {otherFunctions.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select></label>
        <label>Interval <select aria-label="Intersection interval" value={intersectionDraft.intervalMode}
          onChange={(event) => { setIntersectionDraft({ ...intersectionDraft,
            intervalMode: event.target.value as "visible" | "custom" }); setIntersectionRequest(null); }}>
          <option value="visible">Visible x range</option><option value="custom">Custom [a,b]</option>
        </select></label>
        {intersectionDraft.intervalMode === "custom" && <>
          <label>From x <input aria-label="Intersection from x" type="number" value={intersectionDraft.min}
            onChange={(event) => { setIntersectionDraft({ ...intersectionDraft, min: event.target.value }); setIntersectionRequest(null); }} /></label>
          <label>To x <input aria-label="Intersection to x" type="number" value={intersectionDraft.max}
            onChange={(event) => { setIntersectionDraft({ ...intersectionDraft, max: event.target.value }); setIntersectionRequest(null); }} /></label>
        </>}
        <Graph2DAnalysisBudgetControl label="Intersection evaluation budget"
          value={intersectionAnalysisBudget} onChange={setIntersectionAnalysisBudget} />
        <button type="button" disabled={!intersectionValid} onClick={() => selectedObject.kind === "explicit-cartesian" &&
          setIntersectionRequest({ firstId: selectedObject.id, secondId,
            intervalMode: intersectionDraft.intervalMode, min: intersectionMin, max: intersectionMax })}>
          Solve intersections</button>
      </div> : <p>Add another function to compare.</p>}
      {intersections && <div data-testid="graph2d-intersection-result" data-result-id={intersections.resultId}>
        <p><strong>{intersections.quality === "incomplete" ? "Incomplete" :
          intersections.quality === "approximate" ? "Approximate enumeration" : "Unavailable"}</strong>
          {" "}· {intersections.candidates.length} candidates · x ∈
          [{intersections.interval.min.toPrecision(5)}, {intersections.interval.max.toPrecision(5)}]
          {" "}· {intersections.evaluations.toLocaleString()} of {intersectionAnalysisBudget.toLocaleString()} evaluations</p>
        <Graph2DUnresolvedCoverage intervals={intersections.unresolvedIntervals} />
        <Graph2DIntersectionResultsTable analysis={intersections} document={document}
          onSelectionCommit={onSelectionCommit}
          canSave={!!onConstructionCommit &&
            (document.source.constructions?.objects.length ?? 0) < GRAPH2D_MAX_CONSTRUCTIONS}
          onSave={candidate => onConstructionCommit?.({ type: "create",
            object: graph2DConstructionFromCandidate(document, intersections, candidate) })}
          onSaveBatch={onConstructionBatchCommit ? candidates => onConstructionBatchCommit(
            graph2DConstructionActionsFromIntersectionCandidates(document, intersections, candidates)) : undefined} />
        {(intersections.invalidCells > 0 || intersections.unresolvedBrackets > 0 || intersections.coincidentCells > 0) &&
          <small>{intersections.invalidCells} undefined cells · {intersections.unresolvedBrackets} unresolved brackets ·
            {" "}{intersections.coincidentCells} coincident cells</small>}
        <small>Refined means a bracket solver met residual tolerance 1e−7. A small residual does not prove a unique intersection or complete enumeration. Tangencies are possible candidates; narrow intersections may be missed.</small>
        <Graph2DAnalysisQualityGuide />
      </div>}
    </section>}
    {onPromotionCreate && onPromotionLocate && onPromotionRegenerate && <Graph2DPromotionPanel document={document}
      promotions={promotions} onCreate={onPromotionCreate} onLocate={onPromotionLocate} onRegenerate={onPromotionRegenerate}
      onRevolutionSave={onRevolutionSave} existingStudy={existingRevolutionStudy} />}
    <section className="graph2d-inspector-source" aria-label="Source and sampling details">
      <h3>Source and sampling</h3>
      <dl className="graph2d-inspector-details">
        <dt>Graph object</dt><dd>{inspected.label}</dd>
        <dt>Source</dt><dd><code>{inspected.kind === "explicit-cartesian" ? `y = ${inspected.expression}` : inspected.expression}</code></dd>
        {selectedObject?.kind === "point-series" && selectedObject.origin && <>
          {selectedObject.origin.fieldDocument && <><dt>Saved field result</dt><dd>
            <ScientificFieldGraphResultControls graph={document} object={selectedObject}
              fields={savedScientificFields} sourceStatus={selectedFieldVerification}
              onCommit={onAuthoringCommit}
              onVerificationStatus={status => {
                if (selectedSavedField) setFieldStatuses(current => ({ ...current,
                  [selectedSavedField.source.reference.id]: status }));
              }} />
          </dd></>}
          <dt>Scientific source</dt><dd>{selectedObject.origin.sourceProducer}/{selectedObject.origin.sourceId} ·
            {" "}{selectedObject.origin.sceneId}/{selectedObject.origin.datasetId}</dd>
          <dt>Units</dt><dd>{selectedObject.origin.xName} ({selectedObject.origin.xUnit}) →
            {" "}{selectedObject.origin.yName} ({selectedObject.origin.yUnit})</dd>
          {selectedObject.origin.slice && <><dt>Grid line</dt><dd>Vary axis {selectedObject.origin.slice.varyingAxis};
            {" "}{selectedObject.origin.slice.fixedName} = {selectedObject.origin.slice.fixedCoordinate} {selectedObject.origin.slice.fixedUnit}
            {" "}(index {selectedObject.origin.slice.fixedIndex})</dd>
            {"plane" in selectedObject.origin.slice && selectedObject.origin.slice.plane &&
              <><dt>Source plane</dt><dd>Normal axis {selectedObject.origin.slice.plane.normalAxis};
                {" "}{selectedObject.origin.slice.plane.fixedName} = {selectedObject.origin.slice.plane.fixedCoordinate}
                {" "}{selectedObject.origin.slice.plane.fixedUnit}
                {" "}(index {selectedObject.origin.slice.plane.fixedIndex})</dd></>}</>}
          <dt>Source hashes</dt><dd><code>manifest {selectedObject.origin.sceneFingerprint}<br />resource {selectedObject.origin.resourceSha256}</code></dd>
        </>}
        {selectedObject?.kind === "point-series" && selectedObject.analyticOrigin && <>
          <dt>Analytic field source</dt><dd>{selectedObject.analyticOrigin.documentId} · revision
            {" "}{selectedObject.analyticOrigin.revision}</dd>
          <dt>Line coordinates</dt><dd>Vary {selectedObject.analyticOrigin.xName} (axis
            {" "}{selectedObject.analyticOrigin.varyingAxis}); {selectedObject.analyticOrigin.fixedCoordinates.map(
              (value, index) => index === selectedObject.analyticOrigin!.varyingAxis ? null :
                `${["x", "y", "z"][index]} = ${value}`).filter(Boolean).join(" · ")}</dd>
          <dt>Component and units</dt><dd>{selectedObject.analyticOrigin.component.toUpperCase()};
            {" "}{selectedObject.analyticOrigin.xUnit} → {selectedObject.analyticOrigin.yUnit}</dd>
          <dt>Field expressions</dt><dd>{selectedObject.analyticOrigin.expressions.join("; ")}</dd>
          <dt>Source hash</dt><dd><code>{selectedObject.analyticOrigin.structuralHash}</code></dd>
        </>}
        {selectedObject?.kind === "point-series" && selectedObject.derivedOrigin && <>
          <dt>Derived operation</dt><dd>{selectedObject.derivedOrigin.operation}</dd>
          <dt>Stencil grid</dt><dd>{selectedObject.derivedOrigin.stencilGrid === "source" ?
            "Source grid" : "Bounded preview grid"}</dd>
          <dt>Physical line</dt><dd>Vary {selectedObject.derivedOrigin.xName} (axis {selectedObject.derivedOrigin.varyingAxis});
            {" "}plane axis {selectedObject.derivedOrigin.normalAxis} = {selectedObject.derivedOrigin.fixedCoordinate};
            {" "}other axis = {selectedObject.derivedOrigin.profileFixedCoordinate}</dd>
          <dt>Units</dt><dd>{selectedObject.derivedOrigin.xUnit} → {selectedObject.derivedOrigin.yUnit}</dd>
          <dt>Verified source samples</dt><dd>{selectedObject.derivedOrigin.verifiedSamples.map(part =>
            <div key={part.name}>{part.name}: <code>{part.sampleSha256}</code></div>)}</dd>
          <dt>Source and line hashes</dt><dd><code>{selectedObject.derivedOrigin.sourceHash}<br />
            {selectedObject.derivedOrigin.lineSha256}</code></dd>
        </>}
        {selectedObject?.kind === "point-series" && selectedObject.linkedOrigin && <>
          <dt>Linked series</dt><dd>{selectedObject.linkedOrigin.series} · group
            {" "}<code>{selectedObject.linkedOrigin.pairId}</code></dd>
          {"region" in selectedObject.linkedOrigin ?
            <><dt>Physical region profile</dt><dd>Mean along {selectedObject.linkedOrigin.xName}
              {" "}over 17 aligned samples per {regionPositionName}; bounds
              {" "}{selectedObject.linkedOrigin.region.bounds.map(bounds =>
                `[${bounds[0]}, ${bounds[1]}]`).join(" × ")}; fixed coordinate
              {" "}{selectedObject.linkedOrigin.region.fixedCoordinate}.</dd></> :
            <><dt>Physical line</dt><dd>Vary {selectedObject.linkedOrigin.xName} (axis
              {" "}{selectedObject.linkedOrigin.profile.varyingAxis}); probe
              {" "}{selectedObject.linkedOrigin.profile.point.join(", ")}.</dd></>}
          <dt>Units</dt><dd>{selectedObject.linkedOrigin.xUnit} → {selectedObject.linkedOrigin.yUnit}</dd>
          {(isCombinedRegionOrigin(selectedObject.linkedOrigin) ||
            isVectorDerivedRegionOrigin(selectedObject.linkedOrigin)) &&
            selectedLinkedReady && <><dt>Coverage gaps</dt><dd>{
              pointTableStore.resolve(selectedObject.table)?.filter(row => row.y === null).length ?? 17
            } of 17 physical {regionPositionName}s.</dd></>}
          {isVectorDerivedRegionOrigin(selectedObject.linkedOrigin) ?
            <><dt>Derived source</dt><dd>Vector speed and bounded divergence/curl stencil.</dd></> :
           isCombinedRegionOrigin(selectedObject.linkedOrigin) ?
            <><dt>Scalar source</dt><dd>{selectedObject.linkedOrigin.scalarReference.sceneId} /
              {" "}{selectedObject.linkedOrigin.scalarReference.datasetId}</dd>
              <dt>Complex source</dt><dd>{selectedObject.linkedOrigin.realReference.sceneId} /
                {" "}{selectedObject.linkedOrigin.realReference.datasetId}</dd></> :
           selectedObject.linkedOrigin.kind === "vector-scalar-linked-line/v1" ||
           selectedObject.linkedOrigin.kind === "vector-scalar-linked-region/v1" ?
            <><dt>Scalar source</dt><dd>{selectedObject.linkedOrigin.scalarReference.sceneId} /
              {" "}{selectedObject.linkedOrigin.scalarReference.datasetId} /
              {" "}{selectedObject.linkedOrigin.scalarReference.component}</dd></> :
            <><dt>Complex mode</dt><dd>{selectedObject.linkedOrigin.mode}</dd>
              <dt>Complex real source</dt><dd>{selectedObject.linkedOrigin.realReference.sceneId} /
                {" "}{selectedObject.linkedOrigin.realReference.datasetId} /
                {" "}{selectedObject.linkedOrigin.realReference.component}</dd>
              <dt>Complex imaginary source</dt><dd>{selectedObject.linkedOrigin.imaginaryReference.sceneId} /
                {" "}{selectedObject.linkedOrigin.imaginaryReference.datasetId} /
                {" "}{selectedObject.linkedOrigin.imaginaryReference.component}</dd></>}
          <dt>Vector source</dt><dd>{selectedLinkedVectorField?.kind === "scientific-bundle" ?
            `${selectedLinkedVectorField.references[0].sceneId} / ${selectedLinkedVectorField.references[0].datasetId}` :
            "Authored expression field"}</dd>
          <dt>Verified samples</dt><dd>{selectedObject.linkedOrigin.vectorSamples.map(part =>
            <div key={part.name}>{part.name}: <code>{part.sampleSha256}</code></div>)}
            {(isVectorDerivedRegionOrigin(selectedObject.linkedOrigin) ||
              selectedObject.linkedOrigin.kind ===
              "vector-scalar-complex-divergence-linked-region/v3" ||
              selectedObject.linkedOrigin.kind ===
                "vector-scalar-complex-curl-linked-region/v4" ||
              selectedObject.linkedOrigin.kind ===
                "vector-scalar-complex-curl-row-linked-region/v5") &&
              selectedObject.linkedOrigin.derivedSamples?.map(part =>
                <div key={`derived-${part.name}`}>Derived vector stencil {part.name}: {
                  <code>{part.sampleSha256}</code>}</div>)}
            {(selectedObject.linkedOrigin.kind === "vector-complex-linked-line/v1" ||
              selectedObject.linkedOrigin.kind === "vector-complex-linked-region/v1" ||
              isCombinedRegionOrigin(selectedObject.linkedOrigin)) && <>
              <div>Real: <code>{selectedObject.linkedOrigin.realSampleSha256}</code></div>
              <div>Imaginary: <code>{selectedObject.linkedOrigin.imaginarySampleSha256}</code></div></>}
            {!isVectorDerivedRegionOrigin(selectedObject.linkedOrigin) && <div>{
              selectedObject.linkedOrigin.kind === "vector-complex-linked-line/v1" ||
              selectedObject.linkedOrigin.kind === "vector-complex-linked-region/v1" ?
              "Complex pair" : "Scalar"}: <code>{selectedObject.linkedOrigin.scalarSampleSha256}</code></div>}</dd>
          <dt>Source and row hashes</dt><dd><code>{selectedObject.linkedOrigin.vectorSourceHash}<br />
            {selectedObject.linkedOrigin.rowsSha256}</code></dd>
          <dt>Project source check</dt><dd role={linkedPairVerification.states[
            linkedVerificationKey(selectedObject.linkedOrigin)] ===
            linkedVerified(selectedObject.linkedOrigin) ? "status" : "alert"}>
            {linkedPairVerification.document === document ?
              linkedPairVerification.states[linkedVerificationKey(selectedObject.linkedOrigin)] ??
                "Verifying saved source…" : "Verifying saved source…"}</dd>
          {selectedVectorRegionOrigin && <><dt>Field Explorer selection</dt><dd
            data-testid="graph2d-vector-region-selection">
            <p>The 17 physical {selectedVectorRegionOrigin.profileAxis === 1 ? "rows" : "columns"} run along {selectedVectorRegionOrigin.xName}
              {" "}({selectedVectorRegionOrigin.xUnit}). Each derived curve keeps its own
              {" "}unit and coverage gaps.</p>
            {columnVectorGroup && rowVectorGroup && <form
              data-testid="graph2d-vector-intersection-controls"
              onSubmit={event => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                const coordinate = (name: string) => {
                  const value = values.get(name);
                  return typeof value === "string" && value.trim() ? Number(value) : NaN;
                };
                void selectVectorIntersection([
                  [coordinate("vector-axis0-min"), coordinate("vector-axis0-max")],
                  [coordinate("vector-axis1-min"), coordinate("vector-axis1-max")]]);
              }}>
              <p>Link a vector column strip and row strip as one physical subrectangle.</p>
              {([0, 1] as const).map(axis => {
                const sourceAxis = parseVectorField3DDocument(
                  selectedVectorRegionOrigin.vectorDocumentJson).source.axes[
                  [0, 1, 2].filter(value => value !==
                    selectedVectorRegionOrigin.region.normalAxis)[axis]!]!;
                const bounds = savedIntersection?.kind ===
                  "vector-region-intersection/v1" ? savedIntersection.bounds[axis] :
                  selectedVectorRegionOrigin.region.bounds[axis];
                return <div key={axis}>
                  <label>{sourceAxis.label} from ({sourceAxis.unit}) <input type="number"
                    step="any" required name={`vector-axis${axis}-min`}
                    aria-label={`Vector subrectangle axis ${axis + 1} from`}
                    defaultValue={bounds[0]} /></label>
                  <label>to ({sourceAxis.unit}) <input type="number" step="any" required
                    name={`vector-axis${axis}-max`}
                    aria-label={`Vector subrectangle axis ${axis + 1} to`}
                    defaultValue={bounds[1]} /></label>
                </div>;
              })}
              <button type="submit" disabled={linkedRegionOpenBusy}>{
                linkedRegionOpenBusy ? "Verifying six profiles…" :
                "Link vector subrectangle"}</button>
            </form>}
            {savedIntersection?.kind === "vector-region-intersection/v1" &&
              (sharedVectorIntersection ? <div role="status"
                data-testid="graph2d-vector-intersection">
                <p>Linked vector subrectangle: columns {
                  sharedVectorIntersection.intersection!.columns[0] + 1}–{
                  sharedVectorIntersection.intersection!.columns[1] + 1}, rows {
                  sharedVectorIntersection.intersection!.rows[0] + 1}–{
                  sharedVectorIntersection.intersection!.rows[1] + 1}.</p>
                <ul>{(["column", "row"] as const).flatMap(axis =>
                  (axis === "column" ? sharedVectorIntersection.intersection!.columnProfiles :
                    sharedVectorIntersection.intersection!.rowProfiles).map(item =>
                    <li key={`${axis}-${item.series}`} data-series={`${axis}:${item.series}`}>
                      {axis} {item.series}: {item.values.length - item.gaps}/{
                        item.values.length} positions available ({item.gaps} gaps), {
                        item.unit}.</li>))}</ul>
                <button type="button" data-testid="graph2d-open-vector-intersection"
                  disabled={linkedRegionOpenBusy} onClick={() => {
                    const axis = selectedVectorRegionOrigin.profileAxis ?? 0;
                    const [min, max] = sharedVectorIntersection.intersection!.bounds[axis];
                    void openVectorRegionInExplorer({ kind: "interval", min, max }, true);
                  }}>Open vector subrectangle in Field Explorer</button>
              </div> : <p role="alert" data-testid="graph2d-vector-intersection-withheld">
                Subrectangle withheld until all six saved profile rows and the vector
                source verify.</p>)}
            {vectorRegionGroup && vectorRegionRows && vectorRegionSelection ? <>
              <label>Region {selectedVectorRegionOrigin.profileAxis === 1 ? "row" : "column"} <select aria-label={`Vector region ${
                selectedVectorRegionOrigin.profileAxis === 1 ? "row" : "column"}`}
                value={vectorActiveColumn} onChange={event => {
                  setLinkedRegionColumn({ pairId: selectedVectorRegionOrigin.pairId,
                    index: Number(event.target.value), probeX: graphProbeX });
                  setLinkedRegionSelectionMode({ pairId: selectedVectorRegionOrigin.pairId,
                    kind: "point" });
                }}>
                {vectorRegionRows.map((row, index) => <option key={row.id} value={index}>
                  {index + 1}: {row.x.toPrecision(6)} {selectedVectorRegionOrigin.xUnit}
                  {vectorRegionGroup.rows.map((series, seriesIndex) => series[index]?.y === null ?
                    ` · ${vectorDerivedRegionSeries[seriesIndex]} gap` : "").join("")}
                </option>)}
              </select></label>
              <div role="status" data-testid="graph2d-vector-region-columns">
                <p>Physical {selectedVectorRegionOrigin.profileAxis === 1 ? "rows" : "columns"} {vectorRegionSelection.columns[0] + 1}–{
                  vectorRegionSelection.columns[1] + 1}: {
                  vectorRegionSelection.xBounds[0].toPrecision(6)} to {
                  vectorRegionSelection.xBounds[1].toPrecision(6)} {
                  vectorRegionSelection.xUnit}.</p>
                <ul>{vectorRegionSelection.combined?.map(item => <li key={item.series}
                  data-series={item.series}>{item.series}: {item.values.length - item.gaps}/{
                    item.values.length} {selectedVectorRegionOrigin.profileAxis === 1 ? "rows" : "columns"} available ({item.gaps} gaps), {item.unit}{
                    item.values.length === 1 ? `; ${item.values[0] === null ? "gap" :
                      `value ${item.values[0]} ${item.unit}`}` : ""}.</li>)}</ul>
              </div>
              <button type="button" data-testid="graph2d-open-vector-region-point"
                disabled={linkedRegionOpenBusy} onClick={() => {
                  setLinkedRegionSelectionMode({ pairId: selectedVectorRegionOrigin.pairId,
                    kind: "point" });
                  void openVectorRegionInExplorer({ kind: "point",
                    x: vectorRegionRows[vectorActiveColumn]!.x });
                }}>{linkedRegionOpenBusy ? "Verifying sources…" :
                  `Open selected vector ${selectedVectorRegionOrigin.profileAxis === 1 ?
                    "row" : "column"} in Field Explorer`}</button>
              <div><label>Interval from ({selectedVectorRegionOrigin.xUnit})
                {" "}<input type="number" step="any" aria-label="Vector region interval from"
                  value={vectorIntervalDraft.min} onChange={event => {
                    setLinkedRegionInterval({ ...vectorIntervalDraft, min: event.target.value });
                    setLinkedRegionSelectionMode({ pairId: selectedVectorRegionOrigin.pairId,
                      kind: "interval" });
                  }} /></label>
                <label>to ({selectedVectorRegionOrigin.xUnit})
                  {" "}<input type="number" step="any" aria-label="Vector region interval to"
                    value={vectorIntervalDraft.max} onChange={event => {
                      setLinkedRegionInterval({ ...vectorIntervalDraft, max: event.target.value });
                      setLinkedRegionSelectionMode({ pairId: selectedVectorRegionOrigin.pairId,
                        kind: "interval" });
                    }} /></label>
                <button type="button" data-testid="graph2d-open-vector-region-interval"
                  disabled={linkedRegionOpenBusy} onClick={() => {
                    setLinkedRegionSelectionMode({ pairId: selectedVectorRegionOrigin.pairId,
                      kind: "interval" });
                    void openVectorRegionInExplorer({ kind: "interval",
                      min: vectorIntervalDraft.min.trim() ? Number(vectorIntervalDraft.min) : NaN,
                      max: vectorIntervalDraft.max.trim() ? Number(vectorIntervalDraft.max) : NaN });
                  }}>{linkedRegionOpenBusy ? "Verifying sources…" :
                    `Open vector ${selectedVectorRegionOrigin.profileAxis === 1 ?
                      "row strip" : "interval"} in Field Explorer`}</button></div>
            </> : <p role="alert" data-testid="graph2d-vector-region-withheld">
              Vector selection withheld until all three sources and point tables verify. {
                vectorDerivedRegionSeries.map((series, index) => {
                  const origin = vectorRegionMembers[index]?.linkedOrigin;
                  return `${series}: ${origin ? linkedPairVerification.states[
                    linkedVerificationKey(origin)] ?? "checking" : "missing"}`;
                }).join(" · ")}.
            </p>}
            {linkedRegionOpenError && <p role="alert"
              data-testid="graph2d-vector-region-open-error">{linkedRegionOpenError}</p>}
          </dd></>}
          {selectedRegionOrigin && <><dt>Field Explorer selection</dt><dd
            data-testid="graph2d-linked-region-selection">
            <p>The 17 physical {regionPositionName}s run along {selectedRegionOrigin.xName}
              {" "}({selectedRegionOrigin.xUnit}). Graph gaps remain gaps in the source strip.</p>
            {isCombinedRegionKind(selectedRegionOrigin.kind) && columnSixGroup && rowSixGroup &&
              <form data-testid="graph2d-combined-intersection-controls"
                onSubmit={event => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  const coordinate = (name: string) => {
                    const value = values.get(name);
                    return typeof value === "string" && value.trim() ? Number(value) : NaN;
                  };
                  const bounds = [[coordinate("axis0-min"), coordinate("axis0-max")],
                    [coordinate("axis1-min"), coordinate("axis1-max")]] as const;
                  void selectCombinedIntersection(bounds);
                }}>
                <p>Link a column strip and row strip as one physical subrectangle.</p>
                {([0, 1] as const).map(axis => {
                  const sourceAxis = parseVectorField3DDocument(
                    selectedRegionOrigin.vectorDocumentJson).source.axes[
                    [0, 1, 2].filter(value => value !==
                      selectedRegionOrigin.region.normalAxis)[axis]!]!;
                  return <div key={axis}>
                    <label>{sourceAxis.label} from ({sourceAxis.unit}) <input type="number"
                      step="any" required name={`axis${axis}-min`}
                      aria-label={`Subrectangle axis ${axis + 1} from`}
                      defaultValue={savedIntersection?.bounds[axis][0] ??
                        selectedRegionOrigin.region.bounds[axis][0]} /></label>
                    <label>to ({sourceAxis.unit}) <input type="number" step="any" required
                      name={`axis${axis}-max`}
                      aria-label={`Subrectangle axis ${axis + 1} to`}
                      defaultValue={savedIntersection?.bounds[axis][1] ??
                        selectedRegionOrigin.region.bounds[axis][1]} /></label>
                  </div>;
                })}
                <button type="submit" disabled={linkedRegionOpenBusy}>
                  {linkedRegionOpenBusy ? "Verifying twelve profiles…" :
                    "Link physical subrectangle"}</button>
              </form>}
            {regionRowsCurrent && regionVectorRows && regionOverlayRows &&
              (!isCombinedRegionKind(selectedRegionOrigin.kind) ||
                combinedRegionGroup) ? <>
              <label>Region {regionPositionName} <select aria-label={`Linked region ${regionPositionName}`}
                value={activeRegionColumn} onChange={event => {
                  setLinkedRegionColumn({ pairId: selectedRegionOrigin.pairId,
                    index: Number(event.target.value), probeX: graphProbeX });
                  setLinkedRegionSelectionMode({ pairId: selectedRegionOrigin.pairId,
                    kind: "point" });
                }}>
                {regionVectorRows.map((row, index) => <option key={row.id} value={index}>
                  {index + 1}: {row.x.toPrecision(6)} {selectedRegionOrigin.xUnit}
                  {row.y === null ? " · vector gap" : ""}
                  {regionOverlayRows[index]?.y === null ? " · overlay gap" : ""}
                </option>)}
              </select></label>
              <p data-testid="graph2d-linked-region-column-status">
                Vector {regionVectorRows[activeRegionColumn]?.y === null ? "gap" :
                  `${regionVectorRows[activeRegionColumn]?.y} ${regionVector?.linkedOrigin?.yUnit}`};
                {" "}overlay {regionOverlayRows[activeRegionColumn]?.y === null ? "gap" :
                  `${regionOverlayRows[activeRegionColumn]?.y} ${regionOverlay?.linkedOrigin?.yUnit}`}.
              </p>
              {combinedRegionGroup && sharedRegionSelection && <div
                data-testid="graph2d-combined-region-selection" role="status">
                <p>Shared physical {regionPositionName}s {sharedRegionSelection.columns[0] + 1}–{
                  sharedRegionSelection.columns[1] + 1}: {
                  sharedRegionSelection.xBounds[0].toPrecision(6)} to {
                  sharedRegionSelection.xBounds[1].toPrecision(6)} {sharedRegionSelection.xUnit}.
                  Gaps remain gaps on each curve.</p>
                <ul>{sharedRegionSelection.combined?.map((item, index) => {
                  const rows = combinedRegionGroup.rows[index]!.slice(
                    sharedRegionSelection.columns[0], sharedRegionSelection.columns[1] + 1);
                  const value = rows.length === 1 && rows[0]!.y !== null ?
                    `; value ${rows[0]!.y!.toPrecision(6)} ${item.unit}` : "";
                  return <li key={item.series} data-series={item.series}>{item.series}: {
                    rows.length - item.gaps}/{rows.length} {regionPositionName}s available ({item.gaps} gaps),
                    {" "}{item.unit}{value}.</li>;
                })}</ul>
              </div>}
              {document.selection.linkedRegionIntersection &&
                (sharedIntersection ? <div data-testid="graph2d-combined-intersection"
                  role="status">
                  <p>Linked physical subrectangle: columns {
                    sharedIntersection.intersection!.columns[0] + 1}–{
                    sharedIntersection.intersection!.columns[1] + 1}, rows {
                    sharedIntersection.intersection!.rows[0] + 1}–{
                    sharedIntersection.intersection!.rows[1] + 1}. Bounds {
                    sharedIntersection.intersection!.bounds.map((bounds, axis) =>
                      `${bounds[0].toPrecision(6)}–${bounds[1].toPrecision(6)} ${
                        selectedRegionOrigin.region.bounds[axis] ?
                          parseVectorField3DDocument(selectedRegionOrigin.vectorDocumentJson)
                            .source.axes[[0, 1, 2].filter(value => value !==
                              selectedRegionOrigin.region.normalAxis)[axis]!]!.unit : ""}`).join(" × ")}.</p>
                  <ul>{(["column", "row"] as const).flatMap(axis =>
                    (axis === "column" ? sharedIntersection.intersection!.columnProfiles :
                      sharedIntersection.intersection!.rowProfiles).map(item =>
                      <li key={`${axis}-${item.series}`} data-series={`${axis}:${item.series}`}>
                        {axis} {item.series}: {item.values.length - item.gaps}/{
                          item.values.length} positions available ({item.gaps} gaps), {
                          item.unit}.</li>))}</ul>
                  <button type="button" data-testid="graph2d-open-intersection"
                    disabled={linkedRegionOpenBusy} onClick={() => {
                      const axis = selectedRegionOrigin.kind ===
                        "vector-scalar-complex-curl-row-linked-region/v5" ? 1 : 0;
                      const [min, max] = sharedIntersection.intersection!.bounds[axis];
                      void openLinkedRegionInExplorer({ kind: "interval", min, max });
                    }}>Open subrectangle in Field Explorer</button>
                </div> : <p role="status" data-testid="graph2d-intersection-withheld">
                  Subrectangle withheld until all twelve saved profiles and sources verify.
                </p>)}
              <button type="button" data-testid="graph2d-open-region-point"
                disabled={linkedRegionOpenBusy} onClick={() => {
                  setLinkedRegionSelectionMode({ pairId: selectedRegionOrigin.pairId, kind: "point" });
                  void openLinkedRegionInExplorer({ kind: "point",
                    x: regionVectorRows[activeRegionColumn]!.x });
                }}>
                {linkedRegionOpenBusy ? "Verifying sources…" :
                  `Open selected ${regionPositionName} in Field Explorer`}</button>
              <div>
                <label>Interval from ({selectedRegionOrigin.xUnit}) <input type="number" step="any"
                  aria-label="Linked region interval from" value={regionIntervalDraft.min}
                  onChange={event => { setLinkedRegionInterval({ ...regionIntervalDraft,
                    min: event.target.value }); setLinkedRegionSelectionMode({
                      pairId: selectedRegionOrigin.pairId, kind: "interval" }); }} /></label>
                <label>to ({selectedRegionOrigin.xUnit}) <input type="number" step="any"
                  aria-label="Linked region interval to" value={regionIntervalDraft.max}
                  onChange={event => { setLinkedRegionInterval({ ...regionIntervalDraft,
                    max: event.target.value }); setLinkedRegionSelectionMode({
                      pairId: selectedRegionOrigin.pairId, kind: "interval" }); }} /></label>
                <button type="button" data-testid="graph2d-open-region-interval"
                  disabled={linkedRegionOpenBusy} onClick={() => {
                    setLinkedRegionSelectionMode({ pairId: selectedRegionOrigin.pairId,
                      kind: "interval" });
                    void openLinkedRegionInExplorer({ kind: "interval",
                      min: regionIntervalDraft.min.trim() ? Number(regionIntervalDraft.min) : NaN,
                      max: regionIntervalDraft.max.trim() ? Number(regionIntervalDraft.max) : NaN });
                  }}>
                  {linkedRegionOpenBusy ? "Verifying sources…" : "Open interval in Field Explorer"}</button>
              </div>
            </> : <p role="status" data-testid="graph2d-shared-region-withheld">{
              isCombinedRegionKind(selectedRegionOrigin.kind) ?
                `Shared selection withheld until all ${seriesForCombinedRegion(selectedRegionOrigin.kind).length} sources and point tables verify. ${
                  seriesForCombinedRegion(selectedRegionOrigin.kind).map(series => {
                    const item = regionPair.find(candidate => candidate.linkedOrigin?.series === series);
                    return `${series}: ${item?.linkedOrigin ?
                      linkedPairVerification.states[linkedVerificationKey(item.linkedOrigin)] ??
                        "checking" : "missing"}`;
                  }).join(" · ")}.` :
                "Linked region values are withheld until both sources and point tables verify."}</p>}
            {document.selection.linkedRegionIntersection && !sharedIntersection &&
              !combinedRegionGroup && <p role="alert"
                data-testid="graph2d-intersection-withheld">
                Subrectangle withheld until all twelve saved profiles, point tables,
                and pinned sources verify.</p>}
            {linkedRegionOpenError && <p role="alert" data-testid="graph2d-linked-region-open-error">
              {linkedRegionOpenError}</p>}
          </dd></>}
        </>}
        <dt>{inspected.kind === "parametric" ? "Parameter t" : inspected.kind === "polar" ? "Angle θ" : inspected.kind === "time-ode" ? "Time domain" : "X domain"}</dt>
        <dd>{inspected.domain.includeMin ? "[" : "("}{inspected.domain.min}, {inspected.domain.max}{inspected.domain.includeMax ? "]" : ")"}</dd>
        {(selectedObject?.kind === "implicit" || selectedObject?.kind === "inequality" || selectedObject?.kind === "slope-field" || selectedObject?.kind === "phase-portrait") && <><dt>Y domain</dt>
          <dd>{selectedObject.yDomain.min}, {selectedObject.yDomain.max}</dd></>}
        {!parameterPreviewActive && (selectedObject?.kind === "implicit" || selectedObject?.kind === "phase-portrait") && <>
          <dt>Native Cartesian field</dt><dd><GraphNativeCartesianFieldInspector document={document} objectId={selectedObject.id}
            probePoint={document.selection.probe?.objectId === selectedObject.id ? [document.selection.probe.x, document.selection.probe.y] : undefined}/></dd></>}
        {selectedObject?.kind === "phase-portrait" && <>
          <dt>System</dt><dd>x′ = {selectedObject.xDerivative.source}; y′ = {selectedObject.yDerivative.source}</dd>
          <dt>Time horizon</dt><dd>±{selectedObject.timeSpan}</dd>
          <dt>Field settings</dt><dd>{selectedObject.fieldDensity ?? 12} arrows per longest side ·
            x {selectedObject.fieldUnits?.x || "unitless"}, y {selectedObject.fieldUnits?.y || "unitless"},
            time {selectedObject.fieldUnits?.time || "unitless"}</dd>
          <dt>Initial points</dt><dd data-testid="graph2d-phase-seed-list">
            {selectedObject.seeds.length === 0 && <span>No initial points. Place one on the graph.</span>}
            {selectedObject.seeds.map((seed, index) => {
              const orbit = selectedSeries?.artifact && "kind" in selectedSeries.artifact &&
                selectedSeries.artifact.kind === "phase-portrait" ?
                (selectedSeries.artifact as Graph2DPhasePortraitArtifact).orbits[index] : undefined;
              return <div className="graph2d-phase-seed-row" key={index}>
                <button type="button" aria-pressed={selectedPhaseSeed?.objectId === selectedObject.id && selectedPhaseSeed.index === index}
                  onClick={() => setSelectedPhaseSeed({ objectId: selectedObject.id, index })}>
                  Point {index + 1} ({seed.x.toPrecision(5)}, {seed.y.toPrecision(5)})</button>
                <button type="button" aria-label={`Remove initial point ${index + 1}`} disabled={!onAuthoringCommit || parameterPreviewActive}
                  onClick={() => { onAuthoringCommit?.(graph2DPhaseSeedRemovalAction(document, selectedObject.id, index));
                    setSelectedPhaseSeed(null); setPhaseSeedPlacement(null); }}>Remove</button>
                {orbit && <small>Backward {orbit.backward}; forward {orbit.forward} · {orbit.acceptedSteps} accepted, {orbit.rejectedSteps} rejected</small>}
              </div>;
            })}
            <button type="button" data-testid="graph2d-phase-clear-seeds" disabled={!onAuthoringCommit || !selectedObject.seeds.length || parameterPreviewActive}
              onClick={() => { onAuthoringCommit?.(graph2DPhaseSeedRemovalAction(document, selectedObject.id, null));
                setSelectedPhaseSeed(null); setPhaseSeedPlacement(null); }}>Clear all initial points</button>
          </dd>
          <dt>Explore</dt><dd><button type="button" data-testid="graph2d-phase-place-seed"
            disabled={!onAuthoringCommit || !sampling.ready || !selectedSeries?.style.visible || selectedObject.seeds.length >= 8 ||
              parameterPreviewActive || graph2DHasLogScale(viewport)}
            aria-pressed={phaseSeedPlacement === selectedObject.id}
            onClick={() => { clearNavigationInspection(); setPhaseSeedPlacement(current => current === selectedObject.id ? null : selectedObject.id); setToolHint(""); }}>
            {phaseSeedPlacement === selectedObject.id ? "Cancel placement" : "Place initial point"}</button>
            <span> Drag a marked initial point to update its orbit. Release saves one undo step.</span></dd>
          {phaseArtifact && <>
            <dt>Orbits</dt><dd data-testid="graph2d-phase-orbits">{phaseArtifact.orbits.map((orbit, index) =>
              <span key={index}>{index + 1}: backward {orbit.backward}, forward {orbit.forward}; {orbit.acceptedSteps} accepted, {orbit.rejectedSteps} rejected<br /></span>)}</dd>
            <dt>Field</dt><dd>{phaseArtifact.fieldSegments.length} direction arrows · adaptive RK4, local tolerance 10⁻⁶.
              {(() => { const speeds = phaseArtifact.fieldMagnitudes;
                return speeds.length ? ` Sampled speed ${Math.min(...speeds).toPrecision(3)}–${Math.max(...speeds).toPrecision(3)} coordinate units per time unit; arrow length is median-relative.` : " No finite nonzero vectors sampled."; })()}</dd>
            <dt>Field diagnostics</dt><dd data-testid="graph2d-vector-field-analysis"
              data-result-id={vectorFieldAnalysis.result?.resultId ?? ""}>
              <Graph2DAnalysisBudgetControl label="Vector field analysis evaluation budget"
                value={vectorFieldAnalysisBudget} onChange={setVectorFieldAnalysisBudget} />
              <small>Separate sampled grid; changing this budget does not resample arrows, orbits or equilibria.</small>
              {vectorFieldAnalysis.error && <span role="alert"> {vectorFieldAnalysis.error}</span>}
              {!vectorFieldAnalysis.ready && !vectorFieldAnalysis.error && <span role="status"> Computing field diagnostics…</span>}
              {vectorFieldAnalysis.result && <div role="status">
                {vectorFieldAnalysis.result.status === "complete" ? "Sampled grid complete" :
                  vectorFieldAnalysis.result.status === "partial" ? "Partial sampled grid" : "Field scan unavailable"}
                {" "}· {vectorFieldAnalysis.result.gridSize}×{vectorFieldAnalysis.result.gridSize} cells
                {" "}· {vectorFieldAnalysis.result.validCells} valid, {vectorFieldAnalysis.result.invalidCells} undefined
                {" "}· {vectorFieldAnalysis.result.evaluations.toLocaleString("en-US")} / {vectorFieldAnalysisBudget.toLocaleString("en-US")} evaluations
                {vectorFieldAnalysis.result.speed && <>
                  <br />Speed {vectorFieldAnalysis.result.speed.min.toPrecision(4)}–{vectorFieldAnalysis.result.speed.max.toPrecision(4)}
                  {" "}· mean divergence {vectorFieldAnalysis.result.divergence?.mean.toPrecision(4)}
                  {" "}· mean scalar curl {vectorFieldAnalysis.result.curl?.mean.toPrecision(4)}</>}
                {vectorFieldAnalysis.result.status === "partial" && <> · {vectorFieldAnalysis.result.reason}; results not exhaustive</>}
              </div>}
              <small>Finite-difference estimates on sampled cells only; extrema and full-domain behavior are not certified. Scalar curl assumes compatible x/y coordinate units.</small>
            </dd>
            <dt>Analysis budget</dt><dd><Graph2DAnalysisBudgetControl label="Phase equilibrium evaluation budget"
              value={phaseAnalysisBudget} onChange={setPhaseAnalysisBudget} />
              <small>Independent of field and orbit rendering · {phaseArtifact.analysis.evaluations.toLocaleString()} evaluations</small>
              {phaseAnalysis.error && <span role="alert"> {phaseAnalysis.error}</span>}
              {!phaseAnalysis.ready && !phaseAnalysis.error && <span role="status"> Computing nullclines and equilibria…</span>}</dd>
            <dt>Nullclines</dt><dd data-testid="graph2d-phase-nullclines">x′=0 orange dashed;
              {" "}y′=0 cyan dotted · {phaseArtifact.analysis.status}</dd>
          <dt>Equilibria</dt><dd data-testid="graph2d-phase-equilibria">
            {phaseAnalysis.ready && sampling.ready && <Graph2DPhaseEquilibriaTable artifact={phaseArtifact}
              budget={phaseAnalysisBudget}
              document={document} objectId={selectedObject.id}
              onHighlight={point => setFocusedNumericalPoint({ origin: "phase",
                artifact: phaseArtifact,
                point: { objectId: selectedObject.id, x: point.x, y: point.y } })}
              readOnlyPreview={!sampling.ready || !!phaseSeedPreview || parameterPreviewActive} />}
          </dd>
            <dt>Method</dt><dd>Marching squares contour crossings, then up to five Newton steps.
              {" "}{phaseArtifact.analysis.candidates} candidates;
              {" "}{phaseArtifact.analysis.unresolved} unresolved.
              {" "}Grid scale ≈ {phaseArtifact.analysis.gridScale?.toPrecision(3) ?? "unavailable"} world units.
              {" "}Residual tolerance 10⁻⁷(1+|position|); no certified error bound.</dd>
          </>}
        </>}
        {selectedObject?.kind === "trajectory" && <>
          <dt>Linked field</dt><dd>{document.source.objects.find(object => object.id === selectedObject.sourceFieldId)?.label ?? selectedObject.sourceFieldId}</dd>
          <dt>Initial value</dt><dd>y({selectedObject.seed.x}) = {selectedObject.seed.y}</dd>
          {selectedSeries?.artifact && "kind" in selectedSeries.artifact && selectedSeries.artifact.kind === "trajectory" && <>
            <dt>Integration</dt><dd data-testid="graph2d-trajectory-stops">Backward: {(selectedSeries.artifact as Graph2DTrajectoryArtifact).stops.backward};
              {" "}forward: {(selectedSeries.artifact as Graph2DTrajectoryArtifact).stops.forward}</dd>
            <dt>Steps</dt><dd>{(selectedSeries.artifact as Graph2DTrajectoryArtifact).acceptedSteps} accepted,
              {" "}{(selectedSeries.artifact as Graph2DTrajectoryArtifact).rejectedSteps} rejected · local tolerance 10⁻⁶</dd>
          </>}
        </>}
        {selectedObject?.kind === "time-ode" && <>
          <dt>Equation</dt><dd>x′ = {selectedObject.expression.source}</dd>
          <dt>Axes</dt><dd>Horizontal: time t; vertical: state x. Linear scales only.</dd>
          <dt>State bounds</dt><dd>{selectedObject.stateDomain.min}, {selectedObject.stateDomain.max}</dd>
          <dt>Initial value</dt><dd>x({selectedObject.seed.t}) = {selectedObject.seed.x}</dd>
          {selectedSeries?.artifact && "kind" in selectedSeries.artifact && selectedSeries.artifact.kind === "time-ode" && (() => {
            const ode = selectedSeries.artifact as Graph2DTimeOdeArtifact;
            return <><dt>Integration</dt><dd data-testid="graph2d-time-ode-stops">
              {ode.backward && ode.forward ? <>Backward: {ode.backward.stop} at ({ode.backward.last.t.toPrecision(6)}, {ode.backward.last.x.toPrecision(6)}) · {ode.backward.acceptedSteps} accepted, {ode.backward.rejectedSteps} rejected;
                {" "}forward: {ode.forward.stop} at ({ode.forward.last.t.toPrecision(6)}, {ode.forward.last.x.toPrecision(6)}) · {ode.forward.acceptedSteps} accepted, {ode.forward.rejectedSteps} rejected.</> :
                "Unavailable on logarithmic axes."}</dd>
              <dt>Method</dt><dd>Adaptive RK4 step doubling, local tolerance 10⁻⁶. Paths are numerical approximations.</dd></>;
          })()}
        </>}
        <dt>Style</dt><dd><span className="graph2d-inspector-swatch" style={{ background: inspected.style.color }} />
          {inspected.style.lineStyle}, {inspected.style.lineWidth} px · {inspected.style.visible ? "visible" : "hidden"}</dd>
        <dt>Probe</dt><dd>{inspected.probe ? <span data-testid="graph2d-probe-coordinates">
          ({inspected.probe.x.toPrecision(6)}, {inspected.probe.y.toPrecision(6)})</span> : "No point selected"}</dd>
        {inspected.probe?.parameter !== undefined && <><dt>{inspected.kind === "polar" ? "Angle θ" : "Parameter t"}</dt>
          <dd data-testid="graph2d-probe-parameter">{inspected.probe.parameter.toPrecision(8)}</dd></>}
        {inspected.signedRadius !== null && <><dt>Signed radius</dt>
          <dd data-testid="graph2d-probe-radius">{inspected.signedRadius.toPrecision(8)}</dd></>}
        {inspected.probe?.rowId && <><dt>Row</dt><dd data-testid="graph2d-probe-row">{inspected.probe.rowId}</dd></>}
        <dt>Probe method</dt><dd>{inspected.probeMethod === "direct-expression-floating-point" ?
          "Direct expression evaluation (floating point)" : inspected.probeMethod === "sampled-contour" ?
            "Sampled contour projection" : inspected.probeMethod === "table-row" ? "Table row" : "Unavailable"}</dd>
        <dt>Sampling</dt><dd className="graph2d-sampling-observation-status" data-testid="graph2d-sampling-status">{!parameterPreviewActive && !sampling.ready ?
          sampling.retained ? "Updating — previous observation" : "Updating — no observation yet" :
            `${inspected.sampling.method === "bounded-direction-grid" ? "Bounded direction grid" :
              inspected.sampling.method === "adaptive-initial-value-trajectory" ? "Adaptive initial-value trajectory" :
              inspected.sampling.method === "adaptive-phase-portrait" ? "Adaptive phase portrait" :
              inspected.sampling.method === "adaptive-time-ode" ? "Adaptive time-dependent ODE" :
                "Adaptive bounded polyline"} · ${inspected.sampling.status}`}</dd>
        {inspected.regionState && <><dt>Region</dt><dd data-testid="graph2d-region-status">{inspected.regionState}</dd></>}
        {inspected.pointState && <><dt>Table</dt><dd data-testid="graph2d-table-status">{inspected.pointState}</dd></>}
        <dt>Budget</dt><dd>{inspected.sampling.policy.maxSamples.toLocaleString()} samples, depth {inspected.sampling.policy.maxDepth},
          {" "}{inspected.sampling.policy.tolerancePx} px tolerance</dd>
        <dt>Observed</dt><dd className="graph2d-sampling-observation-count" data-testid="graph2d-observed-sampling">{inspected.sampling.samplesEvaluated === null ? "Unavailable" :
          `${inspected.sampling.samplesEvaluated.toLocaleString()} evaluations · ${inspected.sampling.segmentCount} segments`}</dd>
        <dt>Jumps</dt><dd>{inspected.sampling.suspectedJumpCount} suspected · {inspected.sampling.invalidSampleCount} invalid samples</dd>
      </dl>
      {traceCoverage?.unresolvedIntervals?.length ? <section aria-label="Plot sampling gaps" data-testid="graph2d-trace-coverage">
        <strong>Plot sampling</strong>
        <Graph2DUnresolvedCoverage intervals={traceCoverage.unresolvedIntervals} />
        {traceCoverage.unresolvedIntervalsTruncated && <small>Only the first 64 intervals are shown.</small>}
      </section> : null}
      {inspected.sampling.diagnostics.length > 0 && <details className="graph2d-inspector-more"><summary>Sampling diagnostics</summary>
        <ul>{inspected.sampling.diagnostics.map((diagnostic) => <li key={diagnostic.code}>{diagnostic.code}: {diagnostic.count}</li>)}</ul>
      </details>}
      <details className="graph2d-inspector-more"><summary>Provenance</summary>
        <dl className="graph2d-inspector-details">
          <dt>Document</dt><dd>{inspected.provenance.documentId}</dd>
          <dt>Revision</dt><dd>{inspected.provenance.revision}</dd>
          <dt>Source hash</dt><dd><code>{inspected.provenance.structuralHash}</code></dd>
          <dt>Expression AST</dt><dd>{inspected.provenance.expressionAstVersion === null ? "N/A" :
            `v${inspected.provenance.expressionAstVersion}`}</dd>
          <dt>Sampler</dt><dd>{inspected.provenance.samplerVersion === null ? "Unavailable" : `v${inspected.provenance.samplerVersion}`}</dd>
        </dl>
      </details>
    </section>
    <div className="graph2d-inspector-actions">
      <button type="button" disabled={!inspected.probe} onClick={locateSelected}>Locate</button>
      <button type="button" disabled={!sampling.ready || parameterPreviewActive || !selectedSeries?.artifact.segments.length} onClick={fitSelection}>Fit selection</button>
      <button type="button" onClick={() => onSelectionCommit?.({ objectId: null, probe: null })}>Clear selection</button>
    </div>
    {savedProbes}
  </div> : <div className="graph2d-inspector"><p className="graph2d-muted">Select a graph object to inspect it.</p>{constructions}{savedProbes}</div>;
  return (
    <section data-testid="graphs-workspace" aria-label="Graphs workspace" className="graph2d-workspace"
      data-left={showLeft} data-right={showRight} data-presentation={presentation}
      data-services={leftSection === "services"}
      data-field-explorer={vectorField3DOpen}
      style={{ "--graph2d-left-width": showLeft ? `${dockLayout.left}px` : "0px",
        "--graph2d-right-width": showRight ? `${dockLayout.right}px` : "0px" } as CSSProperties}>
      {(showLeft || leftSection === "services" && !presentation) && <aside className="graph2d-panel graph2d-left" data-palette={leftPalette} aria-label="Graph functions">
        <nav aria-label="Graph workspace sections" style={{ display: "flex", gap: 6, padding: "6px 8px" }}>
          <button type="button" data-testid="graph2d-objects-tab" aria-pressed={leftSection === "objects"}
            onClick={() => setLeftSection("objects")}>Objects</button>
          <button type="button" data-testid="graph2d-services-tab" aria-pressed={leftSection === "services"}
            onClick={() => setLeftSection("services")}>Services</button>
          {leftSection === "services" && <button type="button" aria-label="Close Graph Services"
            onClick={() => setLeftSection("objects")}>Close</button>}
        </nav>
        {leftSection === "objects" ? functionList("desktop") :
          <div style={{ padding: 8 }}><ScientificServicesPanel context="graphs" sourceExpression={selectedSageExpression}
            sourceProvenance={selectedSageSource}
            sourceLabel="Use selected graph y(x)" sourceVariables="x" onResult={onGraphSageResult}
            onOpenRuntimes={onOpenSageRuntimes} /></div>}
      </aside>}
      {!showLeft && functionList("modal-only")}
      <div className="graph2d-view-stack" data-testid="graph2d-view-stack" data-tools-open={toolsOpen || calculusOpen || parameterSpaceOpen || !!scienceLab}
        data-calculus-open={calculusOpen} data-parameter-space-open={parameterSpaceOpen} data-science-lab-open={!!scienceLab}>
        {!presentation && <><header className="graph2d-chart-header">
          <div><span className="graph2d-chart-eyebrow">GRAPH WORKSPACE</span>
            <h2>{document.metadata.title}</h2></div>
          <GraphMode route={routeMode} active={activeMode}/>
          <GraphActions actions={[
            {group:"Create",label:"Input",run:()=>viewerRef.current?.closest(".graph2d-workspace")?.querySelector<HTMLElement>('[data-testid="graph2d-math-input"]')?.focus(),reason:onMathInputCommit?null:"Input is unavailable in this host."},
            {group:"Construct",label:"Dependencies",run:()=>jumpGraph("graph2d-constructions"),reason:onConstructionCommit?null:"Requires editable constructions."},
            {group:"Measure",label:"Probe",run:()=>routeTool("probe"),reason:graph2DToolUnavailable(document,"probe",toolRowsAvailable)},
            selectedObject?.kind==="point-series"?
            {group:"Analyze",label:"Regression",run:()=>routeTool("regression"),reason:graph2DToolUnavailable(document,"regression",toolRowsAvailable)}:
            {group:"Analyze",label:selectedObject?.kind==="explicit-cartesian"?"Roots":"Inspect",run:()=>selectedObject?.kind==="explicit-cartesian"?routeTool("roots"):openInspector(),reason:!selectedObject?"Select an object.":parameterPreviewActive?"Finish the preview first.":null},
            {group:"Transform",label:"Promote",run:()=>jumpGraph("graph2d-promotions"),reason:!onPromotionCreate?"Open full Math3D.":!selectedObject?"Select an object.":null},
            {group:"Explore",label:selectedObject?.kind==="slope-field"?"Dynamics":"Linked views",run:()=>{if(selectedObject?.kind==="slope-field")routeMode("Dynamics");else setLinkedViewsOpen(v=>!v)}},
            {group:"View",label:"Fit all",run:()=>{finishWheel();fitVisible()},reason:!sampling.ready||parameterPreviewActive?"Wait for current samples.":null},
            {group:"Study",label:"Sections",run:()=>setSectionOpen(true),reason:parameterPreviewActive?"Finish the preview first.":null},
            {group:"Study",label:"Experiments",run:()=>showExperiments(true),reason:parameterPreviewActive?"Finish the preview first.":null},
            {group:"Calculate",label:"Compare engines",run:()=>showCompute(true),reason:parameterPreviewActive?"Finish the preview first.":null},
            {group:"Compute",label:"Services",run:()=>setLeftSection("services")},
            {group:"Project",label:"Report",run:()=>setReportOpen(true)}
          ]}/>
          {sampling.ready && !sampling.retained && !parameterPreviewActive && incompletePaths.length > 0 ?
            <details className="graph2d-path-sampling-warning" data-testid="graph2d-path-sampling-warning" aria-label="Curve sampling diagnostics">
              <summary className="graph2d-chart-state"><span role="status" data-testid="graph2d-sampling-status">Sampling incomplete</span></summary>
              <div><p>Unresolved parameter cells are gaps. Narrow the parameter interval or adjust sampling quality within its limits. Finite sampling is approximate, not certification.</p>
                <ul>{incompletePaths.map((item, index) => <li key={index}>{item.label}: {item.diagnostics.map(d => `${d.code} (${d.count})`).join(", ")}</li>)}</ul></div>
            </details> :
          <span className="graph2d-chart-state" role="status" data-testid="graph2d-sampling-status">{parameterPreviewActive ? "Parameter preview" :
            !sampling.ready ? sampling.error ? "Sampling error" : "Updating" :
              sampling.retained ? "Retained samples" : "Ready"}</span>}
        </header>
        {labMode&&<section className="gux-lab" aria-label="Linked Graph lab" onKeyDown={e=>e.stopPropagation()}>
          {labMode==="3D Graph"&&<SurfaceLab key={labScope} scope={labScope}/>}
          {labMode==="Fields"&&<>
            <div className="gux-controls">
              <button type="button" onClick={()=>{setVectorField2DDocument(vectorField2DDocument??savedVectorField2D??null);setVectorField2DOpen(true)}} disabled={!vectorField2DDocument&&!savedVectorField2D}>Open saved vector plane</button>
              <button type="button" disabled={!scientificImportAvailable} onClick={()=>{setVectorField3DDocument(current=>current??savedVectorField3D??null);setVectorField3DOpen(true)}}>Open Scientific Field Explorer</button>
              <button type="button" disabled={!scientificFieldDocument&&!selectedSavedField} onClick={()=>{setScientificFieldDocument(scientificFieldDocument??selectedSavedField??null);setScientificFieldOpen(true)}}>Saved scalar or complex field</button>
            </div>
            {!scientificImportAvailable&&<small>Verified datasets and Explorer require desktop services. Complex functions are available in Complex mode.</small>}
            <PlanarLab key={labScope} scope={labScope} commit={parameterPreviewActive?undefined:onAuthoringCommit}/>
          </>}
        </section>}
        <Graph2DSeriesLegend document={document} selectedId={document.selection.objectId}
          onSelect={objectId => onSelectionCommit?.(keepIntersectionForSelection(
            parameterPreviewActive || !sampling.ready ? { objectId, probe: null } :
              selectionForGraph2DObject(document, series, objectId, document.selection.probe?.x)))}
          onToggle={onAuthoringCommit ? objectId => onAuthoringCommit({ type: "visibility", objectId }) : undefined} />
        </>}
        <div className="graph2d-toolbar" ref={toolbarRef} onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={event => {
            if (event.key !== "Escape" || !gridOpen) return;
            event.preventDefault();
            event.stopPropagation();
            closeGrid();
          }}>
          <div className="graph2d-toolbar-primary" role="group" aria-label="Graph view essentials">
            <button type="button" ref={reportOpener} data-testid="graph2d-report-open" onClick={() => setReportOpen(true)}>Graph Report</button>
            <button type="button" disabled={!sampling.ready || !selectedSeries?.artifact.segments.length || parameterPreviewActive}
              onClick={() => { finishWheel(); fitSelection(); }}>Fit selection</button>
            <button type="button" disabled={!sampling.ready || parameterPreviewActive}
              onClick={() => { finishWheel(); fitVisible(); }}>Fit all</button>
            <button type="button" onClick={() => { finishWheel(); onViewportCommit?.({ ...GRAPH2D_DEFAULT_VIEWPORT }); }}>Reset view</button>
            <button type="button" aria-label="Zoom in" onClick={() => {
              const current = previewRef.current ?? document.display.viewport;
              finishWheel(); onViewportCommit?.(zoomGraph2DViewport(current, size,
                { x: size.width / 2, y: size.height / 2 }, 1.2));
            }}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => {
              const current = previewRef.current ?? document.display.viewport;
              finishWheel(); onViewportCommit?.(zoomGraph2DViewport(current, size,
                { x: size.width / 2, y: size.height / 2 }, 1 / 1.2));
            }}>−</button>
          </div>
          <div className="graph2d-toolbar-secondary">
            <button type="button" data-testid="graph-gallery-open" title="Preview curated scenes before opening one" onClick={event => { galleryOpener.current = event.currentTarget; setGalleryStartCategory("All"); finishWheel(); closeGrid(true, false); setScalesOpen(false); setParametersOpen(false); setParameterPreview(null); setGalleryError(null); setGalleryOpen(true); }}>Gallery</button>
            <div className="graph2d-toolbar-group" role="group" aria-label="Construction tools">
              <button type="button" ref={toolsOpener} aria-expanded={toolsOpen} onClick={() => {
                finishWheel(); closeGrid(true, false); cancelParameter(); setCalculusOpen(false); setParameterSpaceOpen(false); setScienceLab(null); setToolsOpen(!toolsOpen);
              }}>Tools</button>
            </div>
            <button type="button" ref={calculusOpener} aria-expanded={calculusOpen} onClick={() => {
              finishWheel(); closeGrid(true, false); cancelParameter(); setToolsOpen(false); setParameterSpaceOpen(false); setScienceLab(null); setCalculusOpen(!calculusOpen);
            }}>Calculus Explorer</button>
            {!presentation && <>
              <Graph2DColorControls document={document} source={colorSource} setting={activeColorSetting}
                current={colorSource ? colors.get(colorSource.id) : undefined} onChange={changeColor} />
              <button type="button" aria-expanded={linkedViewsOpen} data-testid="graph2d-linked-views-toggle"
                onClick={() => setLinkedViewsOpen(open => !open)}>Linked views</button>
              <div className="graph2d-toolbar-group graph2d-explorer-shortcuts" role="group" aria-label="Graph explorers">
                <button type="button" ref={parameterSpaceOpener} aria-expanded={parameterSpaceOpen}
                  data-testid="graph2d-parameter-space-toggle" onClick={() => {
                    finishWheel(); closeGrid(true, false); cancelParameter(); setToolsOpen(false);
                    setCalculusOpen(false); setParametersOpen(false); setParameterCards(false); setScienceLab(null); setParameterSpaceOpen(open => !open);
                  }}>Parameter Space</button>
                {GRAPH2D_SCIENCE_LABS.map(({ id, label, panelId }) => (
                  <button type="button" key={id} ref={button => { scienceLabShortcuts.current[id] = button; }}
                    data-testid={`graph2d-${id}-lab-shortcut`} aria-expanded={scienceLab === id}
                    aria-controls={scienceLab === id ? panelId : undefined}
                    onClick={() => toggleScienceLab(id)}>{label}</button>
                ))}
              </div>
            </>}
            <details className="graph2d-layer-menu"><summary>Layers</summary><div className="graph2d-layer-options" aria-label="Plot overlays">
              {([['tangents', 'Tangents and normals'], ['derivatives', 'Derivative analysis'],
                ['critical', 'Critical points'], ['intervals', 'Intervals'], ['intersections', 'Intersections'],
                ['area', 'Area']] as const).map(([key, label]) =>
                <label key={key}><input type="checkbox" checked={plotLayers[key]}
                  onChange={event => setPlotLayers(previous => ({ ...previous, [key]: event.target.checked }))} />{label}</label>)}
              <small>Plot visibility only. Saved results and authored series remain available.</small>
            </div></details>
            <div className="graph2d-toolbar-group" role="group" aria-label="Services">
              <button type="button" data-testid="graph2d-toolbar-services" aria-pressed={leftSection === "services"}
                onClick={() => { finishWheel(); setLeftSection("services"); }}>Services</button>
            </div>
            <details className="graph2d-toolbar-menu"><summary>More</summary><div className="graph2d-toolbar-menu-content">
              {!presentation && <div className="graph2d-toolbar-group" role="group" aria-label="Scientific labs">
                <span>Scientific labs</span>
                <RegionStudyDialog />
                {GRAPH2D_SCIENCE_LABS.map(({ id, label, panelId }) =>
                  <button type="button" key={id} aria-expanded={scienceLab === id} data-testid={`graph2d-${id}-lab-open`}
                    aria-controls={scienceLab === id ? panelId : undefined}
                    onClick={event => {
                      event.currentTarget.closest("details")?.removeAttribute("open");
                      toggleScienceLab(id);
                      scienceLabShortcuts.current[id]?.focus();
                    }}>{label}</button>)}
              </div>}
              <div className="graph2d-toolbar-group" role="group" aria-label="Navigation">
                <span>Navigate</span>
                {!presentation && onRevolutionDemo && <button type="button" onClick={event => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  onRevolutionDemo(); openInspector();
                }}>Load torus profile</button>}
                <button type="button" title="Focus the Graph inspector" onClick={event => {
                  event.currentTarget.closest("details")?.removeAttribute("open"); finishWheel(); openInspector();
                }}>Inspector</button>
              </div>
              <div className="graph2d-toolbar-group" role="group" aria-label="Authoring">
                <span>Author</span>
                <button type="button" disabled={!scientificImportAvailable || !onAuthoringCommit || scientificImportBusy}
                  title={!scientificImportAvailable ? "Available in the desktop app" : undefined}
                  onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); void openScientificDataset(); }}>Import scientific dataset</button>
                <button type="button" disabled={!scientificImportAvailable || !onAuthoringCommit || scientificImportBusy}
                  title={!scientificImportAvailable ? "Available in the desktop app" : undefined}
                  onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open");
                    setScientificPresetOpen(true); }}>Scientific field presets</button>
                <button type="button" disabled={!scientificImportAvailable}
                  onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open");
                    setVectorField3DDocument(current => current ?? savedVectorField3D ?? null);
                    setVectorField3DOpen(true); }}>Scientific Field Explorer</button>
                {vectorField3DDocument?.source.field.kind === "scientific-bundle" &&
                  <small data-testid="scientific-explorer-current-source">Current Explorer source:
                    {" "}{vectorField3DDocument.source.field.references[0].sceneId} ·
                    {" "}{vectorField3DDocument.source.field.references[0].datasetId}</small>}
                <button type="button" data-testid="graph2d-parameters-open" disabled={status !== "ready"} onClick={event => {
                  parametersOpener.current = event.currentTarget; finishWheel(); setParametersOpen(value => !value); setParameterPreview(null);
                  setScalesOpen(false); closeGrid(true, false);
                  if (!parametersOpen) galleryFocusFrame.current = requestAnimationFrame(() => { galleryFocusFrame.current = null;
                    parametersOpener.current?.closest(".graph2d-workspace")?.querySelector<HTMLButtonElement>('[data-testid="graph2d-parameters-close"]')?.focus(); });
                }}>Parameters</button>
                <button type="button" aria-pressed={parameterCards} onClick={() => { finishWheel(); cancelParameter(); setParametersOpen(false); setParameterCards(!parameterCards); }}>Parameter cards</button>
              </div>
              <div className="graph2d-toolbar-group" role="group" aria-label="View settings">
                <span>View</span>
                <button type="button" ref={gridOpener} aria-expanded={gridOpen} disabled={status !== "ready"} onClick={() => {
                  finishWheel(); cancelParameter(); setParametersOpen(false); setScalesOpen(false);
                  if (gridOpen) closeGrid(true); else setGridOpen(true);
                }}>Grid</button>
                <button type="button" ref={scalesOpener} onClick={() => { finishWheel(); cancelParameter(); closeGrid(true, false); setParametersOpen(false); setScalesOpen(!scalesOpen); }}>Scales</button>
                <button type="button" aria-pressed={viewport.continuation ?? false} onClick={() => { finishWheel(); cancelParameter(); onViewportCommit?.({ ...document.display.viewport, continuation: !document.display.viewport.continuation }); }}>Show continuation</button>
                <button type="button" aria-label="Toggle polar grid" aria-pressed={(document.display.axes.gridMode ?? "cartesian") === "polar"}
                  disabled={graph2DHasLogScale(viewport) || manualGrid} title={graph2DHasLogScale(viewport) ? "Polar grid needs linear axes" : manualGrid ? "Set both grid spacings to Auto before switching to polar" : undefined}
                  onClick={() => onGridModeCommit?.((document.display.axes.gridMode ?? "cartesian") === "polar" ? "cartesian" : "polar")}>
                  {(document.display.axes.gridMode ?? "cartesian") === "polar" ? "Cartesian grid" : "Polar grid"}</button>
              </div>
              <div className="graph2d-toolbar-group" role="group" aria-label="Export and presentation">
                <span>Share</span>
                <button type="button" data-testid="graph2d-export-open" disabled={status !== "ready" || parameterPreviewActive} onClick={event => {
                  exportOpener.current = event.currentTarget; finishWheel(); closeGrid(true, false);
                  dragRef.current = null; clearPreview(); setExportOpen(true);
                }}>Export</button>
                <button type="button" ref={presentationOpener} data-testid="graph2d-presentation-open" onClick={() => {
                  finishWheel(); closeGrid(true, false); cancelParameter(); setParametersOpen(false); setScalesOpen(false);
                  setToolsOpen(false); setCalculusOpen(false); setParameterSpaceOpen(false); setScienceLab(null);
                  setParameterCards(false); setPresentation(true);
                  requestAnimationFrame(() => viewerRef.current?.querySelector<HTMLButtonElement>('[data-testid="graph2d-presentation-exit"]')?.focus());
                }}>Present</button>
              </div>
            </div></details>
          </div>
        </div>
      <div data-testid="main-viewer" className="graph2d-viewer" aria-label="Graph scene. Hover or tap to inspect. Double-click, Shift-click, or press P to pin an inspected curve point. Use comma and period to step along a selected parametric or polar curve." aria-keyshortcuts="P" ref={viewerRef}
        data-point-dragging={!!pointDragPreview} data-phase-seed-dragging={!!phaseSeedPreview}
        tabIndex={0} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onDoubleClick={onPlotDoubleClick}
        onPointerCancel={() => { previewRange(null);cancelPointDrag(); cancelPhaseSeedDrag(); dragRef.current = null; clearPreview(); setHoverSelection(null); setTouchInspectionPoint(null); }}
        onLostPointerCapture={event => { if(rangeDrag?.id===event.pointerId)previewRange(null);if (pointDragRef.current?.pointerId === event.pointerId) cancelPointDrag();
          if (phaseSeedDrag.current?.pointerId === event.pointerId) cancelPhaseSeedDrag();
          if (dragRef.current?.pointerId === event.pointerId) { dragRef.current = null; clearPreview(); } }}
        onPointerLeave={() => { setHoverSelection(null); setHoverPoint(null); }} onKeyDown={onKeyDown}>
        {presentation && <div className="graph2d-presentation-controls" onPointerDown={event => event.stopPropagation()}>
          <span>Presentation · {document.metadata.title}</span>
          <button type="button" onClick={() => { finishWheel(); fitVisible(); }}>Fit</button>
          <button type="button" onClick={event => { exportOpener.current = event.currentTarget; finishWheel(); setExportOpen(true); }}>Export</button>
          <button type="button" data-testid="graph2d-presentation-exit" onClick={exitPresentation}>Exit presentation</button>
        </div>}
        {scientificImportBusy && <p className="graph2d-tool-hint" role="status">Verifying scientific dataset…</p>}
        {scientificImportError && !scientificImport && <p className="graph2d-tool-hint" role="alert">{scientificImportError}</p>}
        {!twoDimensionalOnly && vectorField3DOpen && <VectorField3DPanel key={`${vectorField3DDocument?.identity.id ?? "new"}:${
          linkedRegionFocus?.token ?? 0}`}
          mount={viewerRef.current?.closest<HTMLElement>(".graph2d-workspace") ?? undefined}
          initialDocument={vectorField3DDocument ?? undefined} savedDocument={savedVectorField3D}
          project={project}
          focusSelectionRequest={selectionFocus}
          derivedProfiles={derivedProfiles.records.filter(record => record.source.documentId ===
            (vectorField3DDocument ?? savedVectorField3D)?.identity.id)}
          onComputeDerivedProfile={derivedProfiles.compute} derivedProfileBusyId={derivedProfiles.busyId}
          onOpenDerivedProfileInGraphs={async id => {
            if (await openProjectProfile(id)) setVectorField3DOpen(false);
          }}
          derivedProfileProgress={derivedProfiles.progress} derivedProfileError={derivedProfiles.error}
          linkedRegionFocus={linkedRegionFocus?.focus ?? null}
          onFocusRegionInGraphs={focusExplorerRegionInGraphs}
          onFocusSubrectangleInGraphs={focusExplorerSubrectangleInGraphs}
          onPublishVectorSubrectangle={publishVectorSubrectangle}
          onPublishCombinedSubrectangle={publishCombinedSubrectangle}
          onPublishDirectCombinedSubrectangle={publishDirectCombinedSubrectangle}
          onPublishDirectVectorSubrectangle={publishDirectVectorSubrectangle}
          savedPointResults={savedVectorField3DPointResults}
          onSavePointResult={onSaveVectorField3DPointResult}
          savedRegionResults={savedVectorField3DRegionResults}
          regionResultStatuses={vectorField3DRegionStatuses}
          onSaveRegionResult={onSaveVectorField3DRegionResult}
          onSaveLineIntegralSelection={onSaveVectorField3DLineIntegralSelection}
          onSaveLineIntegralResult={onSaveVectorField3DLineIntegralResult}
          onSaveRegionIntegralSelection={onSaveVectorField3DRegionIntegralSelection}
          onSaveRegionIntegralResult={onSaveVectorField3DRegionIntegralResult}
          onSaveTrajectorySeeds={onSaveVectorField3DTrajectorySeeds}
          onPromoteTrajectoryCurve={onPromoteVectorField3DTrajectoryCurve}
          onPromoteLocalSeparatrix={onPromoteVectorField3DLocalSeparatrix}
          linkedBrush={{brush:fieldBrush,onBrush:setFieldBrush}}
          onSaveComparisonResult={onSaveVectorField3DComparisonResult}
          onOpenComparisonProfile={result => void openComparisonProfile(result)}
          onSaveTopologyStudy={onSaveVectorField3DTopologyStudy}
          onOpenPoincare={openPoincareSection}
          onSavePoincareReturn={onSaveVectorField3DPoincareReturn}
          onOpenPoincareReturn={openPoincareReturnMap}
          onSaveLyapunov={onSaveVectorField3DLyapunov}
          onPromoteManifoldPatch={onPromoteVectorField3DManifoldPatch}
          onPromoteManifoldContinuation={onPromoteVectorField3DManifoldContinuation}
          onPromoteExtendedManifold={onPromoteVectorField3DExtendedManifold}
          onPromoteManifoldAtlas={onPromoteVectorField3DManifoldAtlas}
          onValidateAtlasCoverage={onValidateVectorField3DManifoldCoverage}
          onValidateAtlasSeams={onValidateVectorField3DAtlasSeams}
          onValidateAtlasRefinement={onValidateVectorField3DAtlasRefinement}
          onSaveTemporalSource={onSaveVectorField3DTemporalSource}
          onSaveTemporalPathline={onSaveVectorField3DTemporalPathline}
          onSaveTemporalStreakline={onSaveVectorField3DTemporalStreakline}
          onSaveTemporalSpectrum={onSaveVectorField3DTemporalSpectrum}
          onSaveTemporalFtLeField={onSaveVectorField3DTemporalFtLeField}
          onSaveTemporalSurfaceEvents={onSaveVectorField3DTemporalSurfaceEvents}
          onSaveTemporalSurfaceLinkage={onSaveVectorField3DTemporalSurfaceLinkage}
          onSaveTemporalSurfaceTransport={onSaveVectorField3DTemporalSurfaceTransport}
          onSaveTemporalSurfaceIdentity={onSaveVectorField3DTemporalSurfaceIdentity}
          onSaveTemporalFtleProfile={onSaveVectorField3DTemporalFtleProfile}
          onOpenTemporalFtleProfile={result => void openTemporalFtleProfile(result)}
          onOpenTemporalSpectrum={result => void openTemporalSpectrum(result)}
          onRebaseDerivedSource={onRebaseVectorField3DDerivedSource}
          onAppendDerivedOperation={onAppendVectorField3DDerivedOperation}
          onSaveTensorGlyphs={onSaveVectorField3DTensorGlyphs}
          onPromoteDerivedIsosurface={onPromoteVectorField3DDerivedIsosurface}
          onOpenProjectResults={onOpenVectorField3DProjectResults}
          onPromoteIsosurface={onPromoteVectorField3DIsosurface}
          isGraphLineImported={(selection, vectorDocument) => {
            const field = vectorDocument.source.field;
            if (field.kind !== "scientific-bundle") return false;
            return document.source.objects.some(item => item.kind === "point-series" &&
              item.origin?.sceneFingerprint === field.references[0].sceneFingerprint &&
              item.origin.datasetId === field.references[0].datasetId &&
              vectorField3DGraphLineMatches(selection, item.origin));
          }}
          onAddGraphLine={(preview, selection) => {
            if (!onAuthoringCommit) throw new Error("Graph authoring is unavailable.");
            if (document.source.objects.some(item => item.kind === "point-series" &&
              item.origin?.sceneFingerprint === preview.origin.sceneFingerprint &&
              item.origin.datasetId === preview.origin.datasetId &&
              vectorField3DGraphLineMatches(selection, item.origin)))
              throw new Error("This vector line is already in Graphs.");
            const matching = document.source.objects.filter(item => item.kind === "point-series" &&
              item.origin?.sceneFingerprint === preview.origin.sceneFingerprint &&
              item.origin.datasetId === preview.origin.datasetId);
            const table = pointTableStore.publish(preview.rows);
            onAuthoringCommit({ type: "create-point-series", draft: { label: preview.label,
              table, mode: "line", domain: preview.domain, origin: preview.origin,
              style: { color: SCIENTIFIC_GRID_LINE_COLORS[matching.length % SCIENTIFIC_GRID_LINE_COLORS.length],
                lineWidth: 2, lineStyle: "solid", visible: true } } });
            setToolHint(`Added ${preview.rows.length} verified vector samples to Graphs. Use Fit to view the full line.`);
          }}
          onAddAnalyticLine={line => {
            if (!onAuthoringCommit) throw new Error("Graph authoring is unavailable.");
            if (document.source.objects.some(item => item.kind === "point-series" &&
              item.analyticOrigin?.documentId === line.origin.documentId &&
              item.analyticOrigin.structuralHash === line.origin.structuralHash &&
              item.analyticOrigin.component === line.origin.component &&
              item.analyticOrigin.varyingAxis === line.origin.varyingAxis &&
              item.analyticOrigin.fixedCoordinates.every((value, index) =>
                value === line.origin.fixedCoordinates[index])))
              throw new Error("This analytic line is already in Graphs.");
            const table = pointTableStore.publish(line.rows);
            const count = document.source.objects.filter(item => item.kind === "point-series" &&
              item.analyticOrigin).length;
            onAuthoringCommit({ type: "create-point-series", draft: { label: line.label,
              table, mode: "line", domain: line.domain, analyticOrigin: line.origin,
              style: { color: SCIENTIFIC_GRID_LINE_COLORS[count % SCIENTIFIC_GRID_LINE_COLORS.length],
                lineWidth: 2, lineStyle: "solid", visible: true } } });
            setToolHint(`Added ${line.finiteCount} analytic line samples to Graphs. Use Fit to view the full line.`);
          }}
          onAddDerivedLine={(line: VectorField3DDerivedLine) => {
            if (!onAuthoringCommit) throw new Error("Graph authoring is unavailable.");
            if (document.source.objects.some(item => item.kind === "point-series" &&
              item.derivedOrigin?.sourceHash === line.origin.sourceHash &&
              item.derivedOrigin.operation === line.origin.operation &&
              item.derivedOrigin.normalAxis === line.origin.normalAxis &&
              item.derivedOrigin.fixedCoordinate === line.origin.fixedCoordinate &&
              item.derivedOrigin.varyingAxis === line.origin.varyingAxis &&
              item.derivedOrigin.profileFixedCoordinate === line.origin.profileFixedCoordinate))
              throw new Error("This derived line is already in Graphs.");
            const count = document.source.objects.filter(item => item.kind === "point-series" &&
              item.derivedOrigin).length;
            const table = pointTableStore.publish(line.rows);
            onAuthoringCommit({ type: "create-point-series", draft: { label: line.label,
              table, mode: "line", domain: line.domain, derivedOrigin: line.origin,
              style: { color: SCIENTIFIC_GRID_LINE_COLORS[count % SCIENTIFIC_GRID_LINE_COLORS.length],
                lineWidth: 2, lineStyle: "solid", visible: true } } });
            setToolHint(`Added ${line.rows.length} verified ${line.origin.operation} samples to Graphs.`);
          }}
          onAddLinkedOverlayLine={(pair: readonly [LinkedOverlayGraphSeries,
            LinkedOverlayGraphSeries] | CombinedRegionGraphGroup |
            VectorDerivedRegionGraphGroup) => {
            if (!onAuthoringCommit) throw new Error("Graph authoring is unavailable.");
            if (document.source.objects.length > GRAPH2D_MAX_OBJECTS - pair.length)
              throw new TypeError("Graph object limit reached.");
            if (document.source.objects.some(item => item.kind === "point-series" &&
              item.linkedOrigin?.pairId === pair[0].origin.pairId))
              throw new TypeError("This linked profile is already in Graphs.");
            const drafts = pair.map((series, index) => ({ label: series.label,
              table: pointTableStore.publish(series.rows), mode: "line" as const,
              domain: series.domain, linkedOrigin: series.origin,
              style: { color: ["#fde047", "#38bdf8", "#fb7185", "#a78bfa", "#34d399",
                "#f97316"][index]!,
                lineWidth: 2, lineStyle: "solid" as const, visible: true } }));
            if (pair.length >= 3) {
              onAuthoringCommit({ type: "create-point-series-group", drafts });
              setToolHint(`Added ${pair.length} aligned region profiles with independent source checks.`);
            } else {
              onAuthoringCommit({ type: "create-point-series-pair",
                drafts: drafts as [Graph2DPointSeriesDraft, Graph2DPointSeriesDraft] });
              setToolHint(`Added ${pair[0].rows.length} aligned vector and ${
                pair[1].origin.series} samples to Graphs.`);
            }
          }}
          libraryEntries={explorerLibrary} libraryBusy={scientificImportBusy || sceneLibraryChecking}
          libraryError={scientificImportError}
          onBrowseLibraryScene={scientificImportAvailable ? () => void browseExplorerScene() : undefined}
          onOpenLibraryExample={scientificImportAvailable ? id => void browseExplorerScene(id) : undefined}
          onOpenLibraryEntry={openExplorerLibraryEntry}
          onRecheckLibraryScene={entry => void recheckExplorerLibraryScene(entry)}
          onRemoveLibraryScene={entry => {
            const scene = savedScientificScenes.find(item => scientificSceneLibraryKey(item) === entry.sceneKey);
            if (scene) {
              if (explorerScene?.locator.kind === scene.locator.kind &&
                  explorerScene.locator.value === scene.locator.value) setExplorerScene(null);
              onRemoveScientificScene?.(scene);
            }
          }}
          fieldLayer={explorerFieldLayer} overlayFields={savedScientificFields}
          linkedProbe={linkedExplorerProbe}
          onLinkedProbeChange={setLinkedExplorerProbe}
          onReturnToVectorLayer={() => setExplorerFieldLayer(null)}
          onOpenFieldDetails={() => { if (explorerFieldLayer) {
            setScientificFieldDocument(explorerFieldLayer); setScientificFieldOpen(true);
          } }}
          onPinBaseline={onPinVectorField3DBaseline ? field => {
            const next = onPinVectorField3DBaseline(field); setVectorField3DDocument(next); return next;
          } : undefined}
          onSaveDocument={field => { setVectorField3DDocument(field); onSaveVectorField3D?.(field); }}
          onSelectComparisonSource={onSaveVectorField3D ? (next, current) => {
            onSaveVectorField3D(current);
            onSaveVectorField3D(next, true);
            setLinkedExplorerProbe(next.workspace?.linkedProbe ?? null);
            setVectorField3DDocument(next);
          } : undefined}
          onClose={() => { window.sessionStorage.removeItem(fieldExplorerSessionKey);
            setVectorField3DOpen(false); setLinkedRegionFocus(null);
            requestAnimationFrame(() => {
              if (!focusGraphsWorkspaceNavigation())
                viewerRef.current?.querySelector<HTMLElement>(".graph2d-toolbar-menu > summary")?.focus();
            }); }} />}
        {vectorField2DOpen && vectorField2DDocument && <VectorField2DPanel
          key={vectorField2DDocument.identity.id} initialDocument={vectorField2DDocument}
          onSaveDocument={field => { setVectorField2DDocument(field); onSaveVectorField2D?.(field); }}
          onClose={() => setVectorField2DOpen(false)} />}
        {scientificFieldOpen && scientificFieldDocument?.source.paired &&
          <ScientificComplexField3DWorkspacePanel key={scientificFieldDocument.identity.id}
            initialDocument={scientificFieldDocument} graphDocument={document}
            onSaveDocument={field => { setScientificFieldDocument(field);
              setExplorerFieldLayer(current => current?.identity.id === field.identity.id ? field : current);
              onSaveScientificField?.(field); }}
            onAuthoringCommit={onAuthoringCommit}
            onVerificationStatus={status => setFieldStatuses(current => ({ ...current,
              [scientificFieldDocument.source.reference.id]: status }))}
            onClose={() => setScientificFieldOpen(false)} />}
        {scientificFieldOpen && scientificFieldDocument && !scientificFieldDocument.source.paired && <ScientificFieldWorkspacePanel
          key={scientificFieldDocument.identity.id} initialDocument={scientificFieldDocument}
          onSaveDocument={field => { setScientificFieldDocument(field);
            setExplorerFieldLayer(current => current?.identity.id === field.identity.id ? field : current);
            onSaveScientificField?.(field); }}
          isGraphLineImported={selection => document.source.objects.some(item =>
            item.kind === "point-series" && item.origin?.sceneFingerprint === scientificFieldDocument.source.reference.sceneFingerprint &&
            item.origin.datasetId === scientificFieldDocument.source.reference.datasetId &&
            (item.origin.component ?? "scalar") === scientificFieldDocument.source.reference.component &&
            scientificFieldGraphResultState(item.origin, savedScientificFields) === "current" &&
            scientificFieldLineSelectionMatchesSlice(selection, item.origin.slice))}
          onAddGraphLine={(preview, selection) => {
            if (!onAuthoringCommit) throw new Error("Graph authoring is unavailable.");
            const reference = scientificFieldDocument.source.reference;
            if (document.source.objects.some(item => item.kind === "point-series" &&
              item.origin?.sceneFingerprint === preview.origin.sceneFingerprint &&
              item.origin.datasetId === preview.origin.datasetId &&
              (item.origin.component ?? "scalar") === reference.component &&
              scientificFieldGraphResultState(item.origin, savedScientificFields) === "current" &&
              scientificFieldLineSelectionMatchesSlice(selection, item.origin.slice)))
              throw new Error("This field line is already in Graphs.");
            const matching = document.source.objects.filter(item => item.kind === "point-series" &&
              item.origin?.sceneFingerprint === preview.origin.sceneFingerprint &&
              item.origin.datasetId === preview.origin.datasetId &&
              (item.origin.component ?? "scalar") === reference.component);
            const table = pointTableStore.publish(preview.rows);
            onAuthoringCommit({ type: "create-point-series", draft: { label: preview.label,
              table, mode: "line", domain: preview.domain,
              origin: { ...preview.origin, locator: reference.locator,
                fieldDocument: scientificFieldResultBinding(scientificFieldDocument) },
              style: { color: SCIENTIFIC_GRID_LINE_COLORS[matching.length % SCIENTIFIC_GRID_LINE_COLORS.length],
                lineWidth: 2, lineStyle: "solid", visible: true } } });
            setToolHint(`Added ${preview.rows.length} verified field samples to Graphs. Use Fit to view the full line.`);
          }}
          onVerificationStatus={status => setFieldStatuses(current => ({ ...current,
            [scientificFieldDocument.source.reference.id]: status }))}
          onClose={() => setScientificFieldOpen(false)} />}
        {scientificPresetOpen && <div className="graph2d-scientific-import graph2d-scientific-presets" role="dialog"
          aria-label="Scientific field presets" onPointerDown={event => event.stopPropagation()}>
          <h3>Scientific field presets</h3>
          <p>Choose a verified sample dataset. Preview a field, save its reference, or import a line.</p>
          <label>Data type <select aria-label="Preset data type" value={scientificPresetKind}
            onChange={event => setScientificPresetKind(event.target.value as typeof scientificPresetKind)}>
            <option value="all">All data types</option><option value="scalar">Scalar fields</option>
            <option value="vector">Vector fields</option><option value="complex">Complex fields</option>
            <option value="explorer">3D Field Explorer datasets</option>
          </select></label>
          {SCIENTIFIC_FIELD_PRESETS.filter(preset => {
            if (scientificPresetKind === "all") return true;
            if (scientificPresetKind === "explorer") return "explorer" in preset && preset.explorer;
            return preset.kind === scientificPresetKind;
          })
            .map(preset => <div key={preset.id} className="graph2d-scientific-preset-option">
            <button type="button" disabled={scientificImportBusy} onClick={() => void openScientificDataset(preset.id)}>
              {preset.title}</button><small>{preset.detail}</small>
          </div>)}
          <button type="button" onClick={() => setScientificPresetOpen(false)}>Cancel</button>
        </div>}
        {fieldRelink && <div className="graph2d-scientific-import graph2d-field-relink" role="dialog"
          aria-label="Review replacement scientific field" aria-modal="true">
          <h3>Review replacement scientific field</h3>
          <p>The candidate bundle was verified. Compare its metadata before replacing the saved location. No field values are displayed here.</p>
          <label>Replacement component <select aria-label="Replacement component" value={fieldRelink.selectedKey}
            onChange={event => setFieldRelink({ ...fieldRelink, selectedKey: event.target.value })}>
            {fieldRelink.source.datasets.map(item => <option key={`${item.datasetId}:${item.component}`}
              value={`${item.datasetId}:${item.component}`}>{item.datasetId} · {item.component} · {item.shape.join(" × ")}</option>)}
          </select></label>
          {relinkReview ? <>
            <table><thead><tr><th>Property</th><th>Saved</th><th>Replacement</th></tr></thead>
              <tbody>{relinkReview.differences.map(item => <tr key={item.field}
                data-match={item.matches ? "yes" : "no"} data-required={item.required ? "yes" : "no"}>
                <th scope="row">{item.field}{item.required ? " *" : ""}</th>
                <td>{item.saved}</td><td>{item.replacement}</td></tr>)}</tbody></table>
            <p role="status">{relinkReview.eligible ?
              "Required component, field type, shape, axes and resource checksum match. Source details may differ." :
              "Relink unavailable: a required field differs, or this is already the saved source."}</p>
          </> : <p role="alert">This replacement has no valid field component.</p>}
          {fieldRelinkError && <p role="alert">{fieldRelinkError}</p>}
          <div><button type="button" disabled={!relinkReview?.eligible || scientificImportBusy}
            onClick={() => void acceptFieldRelink()}>Accept verified relink</button>
            <button type="button" disabled={scientificImportBusy} onClick={() => { setFieldRelink(null); setFieldRelinkError(""); }}>Cancel</button></div>
          <small>* Required for relinking. Acceptance re-reads and verifies the bundle again; opening it later re-verifies before viewing.</small>
        </div>}
        {vectorFieldRelink && <div className="graph2d-scientific-import graph2d-field-relink" role="dialog"
          aria-label="Review replacement 2D vector field" aria-modal="true">
          <h3>Review replacement 2D vector field</h3>
          <p>The candidate bundle was verified. Compare both ordered components before replacing the saved location.
            No field values are displayed here.</p>
          <label>Replacement vector dataset <select aria-label="Replacement vector dataset"
            value={vectorFieldRelink.datasetId}
            onChange={event => setVectorFieldRelink({ ...vectorFieldRelink, datasetId: event.target.value })}>
            {vectorRelinkDatasets.map(item => <option key={item.id} value={item.id}>
              {item.id} · {item.components?.map(part => part.name).join(" + ")} · {item.shape.join(" × ")}</option>)}
          </select></label>
          {vectorRelinkReview ? <>
            <table><thead><tr><th>Property</th><th>Saved</th><th>Replacement</th></tr></thead>
              <tbody>{vectorRelinkReview.differences.map(item => <tr key={item.field}
                data-match={item.matches ? "yes" : "no"} data-required={item.required ? "yes" : "no"}>
                <th scope="row">{item.field}{item.required ? " *" : ""}</th>
                <td>{item.saved}</td><td>{item.replacement}</td></tr>)}</tbody></table>
            <p role="status">{vectorRelinkReview.eligible ?
              "Both component names, field type, shape, axes and resource checksums match. Source details may differ." :
              "Relink unavailable: a required vector field property differs, or this is already the saved source."}</p>
          </> : <p role="alert">This replacement has no valid paired vector field.</p>}
          {vectorFieldRelinkError && <p role="alert">{vectorFieldRelinkError}</p>}
          <div><button type="button" disabled={!vectorRelinkReview?.eligible || scientificImportBusy}
            onClick={() => void acceptVectorFieldRelink()}>Accept verified vector relink</button>
            <button type="button" disabled={scientificImportBusy} onClick={() => {
              setVectorFieldRelink(null); setVectorFieldRelinkError("");
            }}>Cancel</button></div>
          <small>* Required for relinking. Acceptance re-reads the bundle and verifies both component planes again.</small>
        </div>}
        {scientificImport && <div className="graph2d-scientific-import" role="dialog" aria-label="Import verified scientific dataset"
          onPointerDown={event => event.stopPropagation()}>
          <h3>Import verified scientific dataset</h3>
          {scientificManifest?.ok && <p>{scientificManifest.value.title}</p>}
          <section className="graph2d-scientific-explorer-catalog" aria-label="Available 3D Field Explorer examples">
            <h4>Available 3D Explorer datasets</h4>
            <p>Each example is a separate verified scene. Switch scenes here; the list below describes the opened scene.</p>
            <div>{SCIENTIFIC_EXPLORER_PRESETS.map(preset =>
              <div key={preset.id}>
                <button type="button" disabled={scientificImportBusy ||
                  scientificImport.locator.kind === "preset" && scientificImport.locator.value === preset.id}
                  onClick={() => void openScientificDataset(preset.id)}>
                  {preset.title}</button>
                <small>{preset.detail}</small>
              </div>)}</div>
          </section>
          <section className="graph2d-scientific-explorer-datasets" aria-label="3D Field Explorer datasets">
            <h4>3D datasets in this scene ({scientificExplorerDatasets.length})</h4>
            {scientificExplorerDatasets.length ? scientificExplorerDatasets.map(({ dataset, eligibility }) =>
              <div className="graph2d-scientific-explorer-dataset" key={dataset.id}
                data-testid={`scientific-explorer-dataset-${dataset.id}`}>
                <strong>{dataset.quantity.name}</strong> · {dataset.id} · {dataset.shape.join(" × ")} grid ·
                {" "}{dataset.quantity.unit} · {eligibility.reason}
                {scientificDataset?.id === dataset.id ? " · Selected" : ""}
                {eligibility.ready && scientificDataset?.id !== dataset.id &&
                  <button type="button" disabled={scientificImportBusy} onClick={() => {
                    const first = dataset.components![0]!.name;
                    setScientificDatasetId(`${dataset.id}:${first}`); resetScientificSlice();
                    selectDefaultScientificSlice(dataset.shape);
                  }}>Select for Explorer</button>}
              </div>) : <p>No 3D dataset in this scene. Choose a 3D vector preset or open a 3D scene.</p>}
          </section>
          <label>Dataset component <select value={scientificDatasetId} onChange={event => {
            setScientificDatasetId(event.target.value); resetScientificSlice();
            selectDefaultScientificSlice(scientificImport.datasets.find(item => `${item.datasetId}:${item.component}` === event.target.value)?.shape);
          }}>
            {scientificImport.datasets.map(item => <option key={`${item.datasetId}:${item.component}`}
              value={`${item.datasetId}:${item.component}`}>{item.datasetId} · {item.component} ·
              {" "}{item.shape ? `${item.shape.length}D` : "series"}</option>)}
          </select></label>
          {scientificSelected?.shape && <>
            <p>{scientificSelected.shape.length}D {scientificDataset?.semanticType ?? "field"} grid · {scientificSelected.component} component ·
              {" "}shape [{scientificSelected.shape.join(", ")}] · last axis varies fastest in the source.</p>
            {scientificSelected.shape.length === 2 && <>
            <p>{scientificImportedLines.length} line{scientificImportedLines.length === 1 ? "" : "s"} imported from this grid.
              {scientificImportedLines.length ? " Choose another fixed coordinate and preview again." : ""} Each preview re-verifies the source.</p>
            </>}
            {scientificCoordinate?.axes.map((axis, index) => <p key={index}>Axis {index}: {axis.name} ({axis.unit}) ·
              {" "}{scientificCoordinate.origin[index]} → {scientificCoordinate.origin[index]! +
                scientificCoordinate.spacing[index]! * (scientificSelected.shape![index]! - 1)}
            </p>)}
            {scientificSelected.shape.length === 2 && <><label>Varying axis <select aria-label="Varying axis" value={scientificVaryingAxis ?? ""}
              onChange={event => { scientificPreviewEpoch.current += 1; setScientificSlicePreview(null);
                const axis = event.target.value === "" ? null : Number(event.target.value) as 0 | 1;
                setScientificVaryingAxis(axis);
                setScientificFixedIndex(axis === null ? null : Math.floor(scientificSelected.shape![1 - axis]! / 2));
                setScientificImportError(""); }}>
              <option value="">Choose axis</option>
              {[0, 1].filter(axis => scientificSelected.shape![axis]! >= 2).map(axis =>
                <option key={axis} value={axis}>Axis {axis} · {scientificCoordinate?.axes[axis]?.name ?? axis}</option>)}
            </select></label>
            {scientificVaryingAxis !== null && <label>Fixed index on axis {1 - scientificVaryingAxis}
              <select aria-label="Fixed index" value={scientificFixedIndex ?? ""}
                onChange={event => { scientificPreviewEpoch.current += 1; setScientificSlicePreview(null);
                  setScientificFixedIndex(event.target.value === "" ? null : Number(event.target.value)); setScientificImportError(""); }}>
                <option value="">Choose index</option>
                {Array.from({ length: scientificSelected.shape[1 - scientificVaryingAxis]! }, (_, index) =>
                  <option key={index} value={index}>{index} · {scientificCoordinate?.axes[1 - scientificVaryingAxis]?.name} =
                    {" "}{scientificCoordinate ? scientificCoordinate.origin[1 - scientificVaryingAxis]! +
                      scientificCoordinate.spacing[1 - scientificVaryingAxis]! * index : index}</option>)}
              </select></label>}
            <p>Use the selected fixed coordinate or choose another, then click Preview line to verify it before importing.</p>
            <button type="button" disabled={scientificVaryingAxis === null || scientificFixedIndex === null || scientificImportBusy}
              onClick={previewScientificSlice}>Preview line</button>
            </>}
            {scientificSelected.shape.length === 3 && <>
              <label>Plane normal axis <select aria-label="Plane normal axis" value={scientificNormalAxis}
                onChange={event => { const axis = Number(event.target.value) as 0 | 1 | 2;
                  scientificPreviewEpoch.current += 1; setScientificPlane(null); setScientificNormalAxis(axis);
                  setScientificPlaneIndex(Math.floor(scientificSelected.shape![axis]! / 2)); }}>
                {[0, 1, 2].map(axis => <option key={axis} value={axis}>Axis {axis} · {scientificCoordinate?.axes[axis]?.name ?? axis}</option>)}
              </select></label>
              <label>Plane at {scientificCoordinate?.axes[scientificNormalAxis]?.name} <select aria-label="Plane fixed index"
                value={scientificPlaneIndex} onChange={event => { scientificPreviewEpoch.current += 1;
                  setScientificPlane(null); setScientificPlaneIndex(Number(event.target.value)); }}>
                {Array.from({ length: scientificSelected.shape[scientificNormalAxis]! }, (_, index) =>
                  <option key={index} value={index}>{index} · {scientificCoordinate?.axes[scientificNormalAxis]?.name} =
                    {" "}{scientificCoordinate ? scientificCoordinate.origin[scientificNormalAxis]! +
                      scientificCoordinate.spacing[scientificNormalAxis]! * index : index}</option>)}
              </select></label>
            </>}
            <button type="button" disabled={scientificImportBusy} onClick={() => void previewScientificPlane()}>
              {scientificSelected.shape.length === 2 ? "View verified field" : "View verified plane"}</button>
            {scientificSelected.shape.length === 2 && scientificDataset?.semanticType === "vector-field" &&
              scientificDataset.components?.length === 2 &&
              <button type="button" disabled={scientificImportBusy} onClick={previewScientificVectorPlane}>
                View verified vector field</button>}
            {scientificSelected.shape.length === 3 && <button type="button" disabled={scientificImportBusy}
              onClick={() => void previewScientificVolume()}>View verified volume</button>}
            {scientificPlane && scientificCoordinate && scientificPlane.datasetId === scientificSelected.datasetId &&
              scientificPlane.component === scientificSelected.component &&
              <ScientificFieldPlane plane={scientificPlane} coordinate={scientificCoordinate}
                label={`${scientificDataset?.quantity.name ?? scientificSelected.datasetId} ${scientificSelected.component}`}
                unit={scientificDataset?.quantity.unit ?? ""} transfer={scientificTransfer}
                onApplyTransfer={transfer => void previewScientificPlane(transfer)} />}
            {scientificVectorPlane && scientificCoordinate &&
              scientificVectorPlane[0].datasetId === scientificSelected.datasetId &&
              <ScientificFieldVectorPlane planes={scientificVectorPlane} coordinate={scientificCoordinate}
                label={scientificDataset?.quantity.name ?? scientificSelected.datasetId}
                unit={scientificDataset?.quantity.unit ?? ""} />}
            {scientificVolume && scientificCoordinate && scientificVolume.datasetId === scientificSelected.datasetId &&
              scientificVolume.component === scientificSelected.component &&
              <ScientificFieldVolume volume={scientificVolume} coordinate={scientificCoordinate}
                label={`${scientificDataset?.quantity.name ?? scientificSelected.datasetId} ${scientificSelected.component}`}
                unit={scientificDataset?.quantity.unit ?? ""} transfer={scientificTransfer}
                onApplyTransfer={transfer => void previewScientificVolume(transfer)} />}
            {scientificImport && scientificDataset?.semanticType === "complex-scalar-field" &&
              scientificSelected.shape.length === 3 && scientificCoordinate?.axes.length === 3 &&
              <ScientificComplexVolumeLinesPanel key={`${scientificImport.fingerprint}:${scientificSelected.datasetId}`}
                manifestJson={scientificImport.manifestJson} fingerprint={scientificImport.fingerprint}
                locator={scientificImport.locator} datasetId={scientificSelected.datasetId}
                shape={scientificSelected.shape as [number, number, number]}
                axes={scientificCoordinate.axes as [typeof scientificCoordinate.axes[number],
                  typeof scientificCoordinate.axes[number], typeof scientificCoordinate.axes[number]]}
                origin={scientificCoordinate.origin as [number, number, number]}
                spacing={scientificCoordinate.spacing as [number, number, number]}
                document={document} fieldDocument={scientificFieldDocument?.source.paired &&
                  scientificFieldDocument.source.reference.sceneFingerprint === scientificImport.fingerprint &&
                  scientificFieldDocument.source.reference.datasetId === scientificSelected.datasetId &&
                  canonicalJsonStringify(scientificFieldDocument.source.reference.locator) ===
                    canonicalJsonStringify(scientificImport.locator) ?
                    scientificFieldDocument : undefined}
                disabled={scientificImportBusy} onAuthoringCommit={onAuthoringCommit}
                onSaveWorkspace={onSaveScientificField ? saveScientificComplexField : undefined} />}
          </>}
          {scientificPreview ? <>
            <p>{scientificPreview.rows.length} checked samples · {scientificPreview.origin.xName} ({scientificPreview.origin.xUnit}) →
              {" "}{scientificPreview.origin.yName} ({scientificPreview.origin.yUnit})</p>
            <p>Source {scientificPreview.origin.sourceProducer}/{scientificPreview.origin.sourceId} · scene {scientificPreview.origin.sceneId}</p>
            <small>Manifest {scientificPreview.origin.sceneFingerprint} · resource {scientificPreview.origin.resourceSha256}</small>
            {scientificPreview.origin.slice && <p>Line at {scientificPreview.origin.slice.fixedName} =
              {" "}{scientificPreview.origin.slice.fixedCoordinate} {scientificPreview.origin.slice.fixedUnit} ·
              {" "}first ({scientificPreview.rows[0]?.x}, {scientificPreview.rows[0]?.y}) ·
              {" "}last ({scientificPreview.rows.at(-1)?.x}, {scientificPreview.rows.at(-1)?.y})</p>}
            <p>A new point series copies this verified component. {scientificPreview.origin.slice ?
              "After importing, choose another fixed coordinate and preview it separately." :
              "Select another component to import it separately."}</p>
          </> : !scientificSelected?.shape ? <p role="alert">Dataset verification failed.</p> :
            scientificSelected.shape.length === 2 ?
              <p role="status">No verified line is ready yet. Click Preview line; then Import as point series becomes available.</p> : null}
          {scientificLineAlreadyImported && <p role="status">This grid line is already imported. Choose a different fixed coordinate.</p>}
          {scientificImportError && <p role="alert">{scientificImportError}</p>}
          <div>{scientificSelected?.shape?.length !== 3 && <button type="button"
            disabled={!scientificPreview || scientificLineAlreadyImported || scientificImportBusy}
            onClick={commitScientificDataset}>Import as point series</button>}
            {scientificSelected?.shape && <button type="button" disabled={!scientificFieldViewed || scientificFieldAlreadySaved ||
              scientificImportBusy || !onAuthoringCommit} onClick={saveScientificFieldReference}>
              Save field reference</button>}
            {scientificDataset?.semanticType === "vector-field" && scientificDataset.shape.length === 2 &&
              scientificDataset.components?.length === 2 &&
              <button type="button" disabled={!scientificVectorPlane || scientificVectorFieldAlreadySaved ||
                scientificImportBusy || !onAuthoringCommit} onClick={saveScientificVectorFieldReference}>
                Save 2D vector field reference</button>}
            {scientificDataset && scientificManifest?.ok &&
              scientificExplorerEligibility(scientificManifest.value, scientificDataset).ready &&
              <button type="button" disabled={scientificImportBusy}
                onClick={() => void openScientificVectorField3D()}>Open in Field Explorer</button>}
            <button type="button" onClick={() => { resetScientificSlice();
              void window.scientificScenes?.closeGraphDataset(scientificImport.fingerprint); setScientificImport(null); }}>Cancel</button></div>
        </div>}
        {functionInspector.armed&&<p className="graph2d-tool-hint" style={{pointerEvents:"none"}} role="status">{rangeDrag?
          "Preview x = "+rangeDrag.start.toPrecision(6)+" to "+rangeDrag.end.toPrecision(6):"Drag across the plot to set x bounds. Release to analyze."}</p>}
        {toolHint && <p className="graph2d-tool-hint" role="status">{toolHint}</p>}
        <div className="graph2d-compact-panels">
          {showLeft && <details><summary>Graph objects ({document.source.objects.length})</summary>{functionList("compact")}</details>}
          {showRight && <details><summary>Inspector</summary>
            {sageRecord && <SageSymbolicAnalysisCard record={sageRecord} sourceStatus={sageSourceStatus}
              onSaveWorkbook={onSaveSageResult ? () => onSaveSageResult(sageRecord) : undefined} />}
            {inspector}{profileGraphInspector}{comparisonGraphInspector}{spectrumGraphInspector}{ftleGraphInspector}{poincareGraphInspector}{profileActionError && <p role="alert">{profileActionError}</p>}
            {profileCards}{studyPanel}{savedFields}</details>}
        </div>
        {status === "ready" && <Graph2DPlot display={renderedDisplay} size={size} series={phaseSeries}
          curveExtensions={curveExtensions}
          curveColors={colors}
          calculus={calculusOpen && !presentation && !parameterPreviewActive && calculusPlot &&
            calculusPlot.sourceHash === document.identity.structuralHash &&
            document.display.objects.some(style => style.objectId === calculusPlot.objectId && style.visible) ? calculusPlot.preview : null}
          onCalculusBoundaryDrag={calculusPlot?.onBoundaryDrag}
          selectedObjectId={document.selection.objectId}
          criticalPoints={plotLayers.critical && !parameterPreviewActive && plotCriticalPoints &&
            isGraph2DCriticalAnalysisCurrent(plotCriticalPoints, document) ? plotCriticalPoints : null}
          selectedPhaseSeed={selectedPhaseSeed}
          linkedRegionHighlight={sharedRegionHighlight}
          constructions={parameterPreviewActive ? null : shownConstructions}
          probeMarkers={probeMarkers}
          parameterSpaceRoots={parameterSpaceRoots}
          regression={!parameterPreviewActive && document.display.objects.find(s => s.objectId === currentRegression?.objectId)?.visible ? currentRegression : null}
          selectedProbe={linkedViewsOpen && !presentation && linkedSource ? linkedPlotProbe : parameterPreviewActive ? null : focusedNumericalProbe ??
            (functionInspector.pointActive ? functionInspector.plotPoint : document.selection.probe)}
          linkedCursorProbe={fieldCursorProjection?.status === "matched" ? fieldCursorProjection.value :
            curveCursorProjection?.status === "matched" ? curveCursorProjection.value : null}
          hoverProbe={parameterPreviewActive ? null : hoverSelection?.probe} overlays={parameterPreviewActive || !plotLayers.tangents ? [] : inspectorOverlays}
          intervals={plotLayers.intervals && !parameterPreviewActive && plotIntervals && isGraph2DIntervalAnalysisCurrent(plotIntervals, document) &&
            document.display.objects.some(style => style.objectId === plotIntervals.objectId && style.visible) ? plotIntervals : null}
          focusedIntervalId={focusedInterval && focusedInterval.resultId === plotIntervals?.resultId ?
            focusedInterval.intervalId : null}
          area={plotLayers.area && !parameterPreviewActive && plotArea && isGraph2DIntegralCurrent(plotArea, document) &&
            document.display.objects.some(style => style.objectId === plotArea.objectId && style.visible) ? plotArea : null}
          derivativeCurve={plotLayers.derivatives && showDerivativeCurve && !parameterPreviewActive && derivativeCurve?.sourceHash === document.identity.structuralHash ? derivativeCurve : null}
          unresolvedIntervals={parameterPreviewActive ? [] : [
            ...(traceCoverage?.unresolvedIntervals ?? []),
            ...(plotLayers.critical ? plotCriticalPoints?.unresolvedIntervals ?? [] : []),
            ...(plotLayers.intersections && intersections && isGraph2DIntersectionCurrent(intersections, document) ? intersections.unresolvedIntervals : []),
          ]}
          intersections={plotLayers.intersections && !parameterPreviewActive && intersections && isGraph2DIntersectionCurrent(intersections, document) ? intersections : null} />}
        {status === "ready" && <Graph2DColorLegends document={document} colors={colors} />}
        {inspectionPoint && !dragRef.current && status === "ready" &&
          <div className="graph2d-hover-crosshair" aria-hidden="true" style={{
            "--crosshair-x": `${inspectionPoint.x}px`, "--crosshair-y": `${inspectionPoint.y}px`,
          } as CSSProperties}><span /><span /><span /></div>}
        {hoverX !== null && !dragRef.current && status === "ready" && hoverValues.slice(0, 8).map(value => {
          const screen = graph2DWorldToScreen(viewport, size, { x: hoverX, y: value.y });
          return Number.isFinite(screen.x) && Number.isFinite(screen.y) && screen.x >= 0 && screen.x <= size.width &&
            screen.y >= 0 && screen.y <= size.height &&
            <span key={value.objectId} className="graph2d-curve-hover-marker" data-testid="graph2d-curve-hover-marker"
              data-object-id={value.objectId} data-complete={value.complete} aria-hidden="true"
              style={{ left: screen.x, top: screen.y, borderColor: value.color }} />;
        })}
        <GraphReportPlotOverlay document={document} location={parameterPreviewActive ? null : reportLocation} size={size} viewport={viewport} onDismiss={() => setReportLocation(null)}
          onSelectEvent={eventId => {
            const result = reportLocation?.singularity?.result;
            if (!result) return;
            const index = graphReportSingularityEvents(document, result).findIndex(e => e.id === eventId);
            if (index >= 0 && result.targets[index]) locateReportResult(result, result.targets[index]!);
          }}
          onSelectBranch={branchIndex => {
            const selected = reportLocation?.singularity;
            if (!selected) return;
            const inspection = inspectGraphReportSingularity(document, selected.result, selected.inspection.event.id, branchIndex);
            if (inspection) setReportLocation(old => old && { ...old, singularity: { result: selected.result, inspection } });
          }} />
        {spatialHoverValues[0] && !dragRef.current && status === "ready" &&
          <span className="graph2d-spatial-hover-marker" data-testid={spatialHoverValues[0].kind === "phase-portrait" ?
            "graph2d-phase-hover-marker" : "graph2d-spatial-hover-marker"} aria-hidden="true"
            style={{ left: spatialHoverValues[0].screenX, top: spatialHoverValues[0].screenY,
              borderColor: spatialHoverValues[0].color }} />}
        {hoverX !== null && (hoverValues.length > 0 || spatialHoverIndex.edges.length > 0) && !dragRef.current && status === "ready" &&
          <aside className="graph2d-hover-values" aria-label="Values at cursor" data-testid="graph2d-hover-values"
            onPointerEnter={() => { if (inspectionPoint) setLockedInspectionPoint(inspectionPoint); }} onFocus={() => { if (inspectionPoint) setLockedInspectionPoint(inspectionPoint); }}
            onPointerDown={event => event.stopPropagation()} onPointerMove={event => event.stopPropagation()}>
            <div className="graph2d-inspection-heading"><strong>{lockedInspectionPoint ? "Selected inspection" : "Inspect"} · x ≈ {hoverX.toPrecision(5)}</strong><button type="button" aria-label="Dismiss inspection" onClick={() => { setLockedInspectionPoint(null); setHoverPoint(null); setTouchInspectionPoint(null); viewerRef.current?.focus(); }}>×</button></div>
            {hoverValues.length > 0 && <ul>{hoverValues.slice(0, 8).map(value => <li key={value.objectId}>
              <span className="graph2d-hover-swatch" style={{ backgroundColor: value.color }} aria-hidden="true" />
              <span>{value.label}</span><b>≈ {value.y.toPrecision(5)}</b>{!value.complete && <small>incomplete</small>}
              {document.source.objects.find(item => item.id === value.objectId)?.kind === "explicit-cartesian" &&
                <button type="button" className="graph2d-hover-pin" onClick={() => pinTarget({ objectId: value.objectId, x: hoverX, y: value.y })}
                  aria-label={`Pin ${value.label} at x ${hoverX.toPrecision(5)}`}>Pin</button>}
            </li>)}</ul>}
            {hoverValues.length > 8 && <small>First 8 of {hoverValues.length} visible x-valued curves</small>}
            {hoverValues.length > 0 && <small>Approximate interpolation of plotted samples; gaps omitted.</small>}
            {[...spatialKinds].some(kind => kind !== "phase-portrait") && <div className="graph2d-phase-hover" data-testid="graph2d-spatial-hover">
              {otherSpatialValues.length > 0 ? <>
                <strong>Nearest plotted geometry</strong>
                {otherSpatialValues.slice(0, 6).map((value, index) => <div className="graph2d-phase-hover-row" key={`${value.objectId}-${value.seedIndex ?? ""}-${value.parameter ?? value.rowId ?? index}`}>
                  <span className="graph2d-hover-swatch" style={{ backgroundColor: value.color }} aria-hidden="true" />
                  <span>{value.label}</span><b>≈ ({value.x.toPrecision(5)}, {value.y.toPrecision(5)})</b>
                  {value.parameter !== undefined && <small>{value.kind === "polar" ? "θ" : value.kind === "trajectory" ? "x" : "t"} ≈ {value.parameter.toPrecision(5)}</small>}
                  {value.rowId && <small>Row {value.rowId}</small>}
                  <small>{value.kind === "slope-field" ? "Nearest sampled direction arrow" :
                    value.kind === "inequality" ? "Nearest sampled region boundary" :
                      "Nearest sampled plotted point"}{!value.complete ? " · incomplete sampling" : ""}</small>
                  <div className="graph2d-hover-actions"><button type="button" onClick={() => {
                    setHoverPoint({ x: value.screenX, y: value.screenY });
                    setTouchInspectionPoint({ x: value.screenX, y: value.screenY });
                    if (value.kind === "parametric" || value.kind === "polar" || value.kind === "point-series")
                      onSelectionCommit?.({ objectId: value.objectId, probe: { objectId: value.objectId,
                        x: value.x, y: value.y, ...(value.parameter === undefined ? {} : { parameter: value.parameter }),
                        ...(value.rowId === undefined ? {} : { rowId: value.rowId }) } });
                    else onSelectionCommit?.({ objectId: value.objectId, probe: null });
                  }}>Inspect branch {index + 1}</button>
                  {(value.kind === "parametric" || value.kind === "polar" || value.kind === "trajectory" || value.kind === "time-ode" || value.kind === "point-series" && !!value.rowId) &&
                    <button type="button" className="graph2d-primary-pin" onClick={() => pinTarget(value)}>Pin branch {index + 1}</button>}</div>
                </div>)}
              </> : <small>Move near a plotted curve, boundary, point, or direction arrow to inspect it.</small>}
            </div>}
            {spatialKinds.has("phase-portrait") && <div className="graph2d-phase-hover" data-testid="graph2d-phase-hover">
              {phaseHoverValues.length > 0 ? <>
                <strong>Nearest plotted orbit</strong>
                {phaseHoverValues.slice(0, 6).map((value, index) => <div className="graph2d-phase-hover-row" key={`${value.objectId}-${value.seedIndex}-${value.parameter ?? index}`}>
                  <span className="graph2d-hover-swatch" style={{ backgroundColor: value.color }} aria-hidden="true" />
                  <span>{value.label}</span><b>≈ ({value.x.toPrecision(5)}, {value.y.toPrecision(5)})</b>
                  {!value.complete && <small>incomplete</small>}
                  {value.parameter !== undefined && <small>Orbit {Number(value.seedIndex) + 1} · t ≈ {value.parameter.toPrecision(5)}</small>}
                  <div className="graph2d-hover-actions"><button type="button" onClick={() => {
                    setHoverPoint({ x: value.screenX, y: value.screenY });
                    setTouchInspectionPoint({ x: value.screenX, y: value.screenY });
                    onSelectionCommit?.({ objectId: value.objectId, probe: null });
                  }}>Inspect branch {index + 1}</button>
                    <button type="button" className="graph2d-primary-pin" onClick={() => pinTarget(value)}>Pin branch {index + 1}</button></div>
                </div>)}
                <small>Nearest position on a sampled orbit, within 14 px of the pointer.</small>
              </> : <small>Move near a phase orbit to inspect its plotted position.</small>}
            </div>}
          </aside>}
        {sampling.error && <div role="alert" className="graph2d-viewer-message"><p>{sampling.error}</p>
          <button type="button" onClick={sampling.retry}>Retry sampling</button></div>}
        {(gridWarnings.length > 0 || viewport.continuation || graph2DHasLogScale(viewport) || parameterPreviewActive || pointDragPreview || phaseSeedPreview || phaseSeedPlacement || !sampling.ready && !sampling.error && document.source.objects.length > 0) && <div role="status" className="graph2d-update-status" data-testid="graph2d-update-status">
          {gridWarnings.join(" ")}
          {pointDragPreview ? ` Dragging saved point: parameter ${pointDragPreview.parameter.toPrecision(7)}. Release to save; Esc to cancel.` : ""}
          {phaseSeedPreview ? ` Dragging initial point (${phaseSeedPreview.point.x.toPrecision(5)}, ${phaseSeedPreview.point.y.toPrecision(5)}). Release to save; Esc to cancel.` : ""}
          {phaseSeedPlacement ? " Tap inside the phase portrait domain to add an initial point; Esc to cancel." : ""}
          {parameterPreviewActive ? "Parameter preview — not saved. Apply or Cancel; committed analyses are hidden on the plot." : ""}
          {!sampling.ready && !sampling.error ? sampling.retained ? " Updating graph… previous preview/same-source samples remain visible." : " Sampling graph…" : ""}
          {viewport.continuation ? " Light dotted continuation: outside authored range; visual only, not analysed/exported. Bounded preview may be incomplete." : ""}
          {graph2DHasLogScale(viewport) ? " Log axes: non-positive coordinates omitted; analysis uses world units, tangent/area/interval overlays hidden." : ""}
          {graph2DHasLogScale(viewport) && document.source.objects.some(object => object.kind === "slope-field" &&
            document.display.objects.some(style => style.objectId === object.id && style.visible)) ? " Slope fields require linear axes." : ""}
        </div>}
        {status === "loading" ? <div className="graph2d-viewer-message" role="status">Loading graph…</div> :
          status === "error" ? <div className="graph2d-viewer-message" role="alert">{errorMessage || "Graph could not be opened."}</div> :
          document.source.objects.length === 0 ? <div className="graph2d-viewer-message" aria-label="Empty graph scene">
            <h2>Graphs</h2>
            <p>{graph2DSceneStatusLabel(document)} is ready. Start with an editable example or create your own graph.</p>
            {quickPresets.length > 0 && <div className="graph2d-quick-examples" aria-label="Quick graph examples">
              {quickPresets.map(preset => <button type="button" key={preset.id} onClick={() => {
                try { onOpenPreset?.(preset); } catch (error) { setGalleryError((error as Error).message); setGalleryOpen(true); }
              }}><strong>{preset.title}</strong><small>{preset.category}</small></button>)}
            </div>}
            <div className="graph2d-empty-actions"><button type="button" onClick={event => { galleryOpener.current = event.currentTarget; setGalleryStartCategory("All"); setGalleryError(null); setGalleryOpen(true); }}>Explore Graph Gallery</button></div>
            <p className="graph2d-empty-hint">{onMathInputCommit ? "Enter a function in the input bar or choose Add Graph in Objects." :
              "To create your own, choose Add Graph in the Objects panel."}</p>
            <small>{document.source.objects.length} graph objects · {GRAPH2D_WORKSPACE_CONTRACT.initialObjectKind} starter source</small>
          </div> : null}
      </div>
      {!presentation && <div className="graph2d-chart-controls">
      {linkedViewsOpen && <Graph2DLinkedViews source={linkedSource} model={linkedModel} probe={linkedProbe}
        onSelect={onSelectionCommit && !parameterPreviewActive ? probe =>
          onSelectionCommit(keepIntersectionForSelection({ objectId: probe.objectId, probe })) : undefined} />}
      {status === "ready" && onMathInputCommit && <Graph2DMathInput document={document} onCommit={input => {
        onMathInputCommit(input);
        if (parameterPreviewActive) cancelParameter();
      }} />}
      <footer className="graph2d-chart-footer">
        <span><strong>{displayAxes.axisLabels?.x || "x"}</strong>
          {displayAxes.axisLabels?.xUnit ? ` · ${displayAxes.axisLabels.xUnit}` : " · unit unspecified"}</span>
        <span className="graph2d-chart-cursor" aria-live="off">{inspectionPoint ? (() => {
          const point = graph2DScreenToWorld(viewport, size, inspectionPoint);
          return Number.isFinite(point.x) && Number.isFinite(point.y) ?
            `x ${point.x.toPrecision(5)} · y ${point.y.toPrecision(5)}` : "Hover or tap the plot to inspect";
        })() : "Hover or tap to inspect · double-click, Shift-click, or P to pin"}</span>
        <span><strong>{displayAxes.axisLabels?.y || "y"}</strong>
          {displayAxes.axisLabels?.yUnit ? ` · ${displayAxes.axisLabels.yUnit}` : " · unit unspecified"}</span>
      </footer></div>}
      {toolsOpen && <Graph2DToolsPanel document={document} rowsAvailable={toolRowsAvailable} onTool={routeTool} onClose={closeTools} />}
      {scienceLab === "ode" && !presentation && <Graph2DOdeLab key={document.identity.id} document={document}
        onClose={() => closeScienceLab("ode")}
        onBifurcations={() => { setScienceLab(null); cancelParameter(); setParameterSpaceOpen(true); }}
        onSelectEvent={point => {
          const screen = graph2DWorldToScreen(viewport, size, point);
          if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y) ||
              screen.x < 0 || screen.y < 0 || screen.x > size.width || screen.y > size.height) {
            setToolHint("The crossing is outside the visible Graph. Fit the selected curve to inspect it.");
            return;
          }
          setLockedInspectionPoint(screen);
          viewerRef.current?.focus();
        }}
        onField={example => {
          if (example === "lorenz") setVectorField3DDocument(createLorenzDynamicsLab());
          else if (example === "selected" && selectedObject) setVectorField3DDocument(liftGraph2DDynamics(document, selectedObject.id));
          else setVectorField3DDocument(current => current ?? savedVectorField3D ?? null);
          setVectorField3DOpen(true);
        }}
        onDemo={onAuthoringCommit ? demo => {
          const domain = (min: number, max: number) => ({ min, max, includeMin: true, includeMax: true });
          const style = { color: "#2563eb", lineWidth: 2, lineStyle: "solid" as const, visible: true };
          if (demo === "phase") {
            onAuthoringCommit({ type: "create-phase-portrait", draft: {
              label: "Damped oscillator", xDerivative: "y", yDerivative: "-x-0.25*y",
              domain: domain(-3, 3), yDomain: domain(-3, 3), timeSpan: 18,
              seeds: [{ x: 2, y: 0 }, { x: 0, y: 1.5 }], style,
            } });
          } else if (demo === "slope") {
            const field: Graph2DAuthoringAction = { type: "create-slope-field", draft: {
              label: "Slope field y′ = x − y", expression: "x-y", domain: domain(-4, 4), yDomain: domain(-4, 4), style,
            } };
            const previewScene = applyGraph2DAuthoring(document, field);
            const trajectory: Graph2DAuthoringAction = { type: "create-trajectory", draft: {
              label: "Solution through (0, 1)", sourceFieldId: previewScene.selection.objectId!, seed: { x: 0, y: 1 },
              style: { ...style, color: "#b45309" },
            } };
            applyGraph2DAuthoring({ ...document, ...previewScene }, trajectory);
            onAuthoringCommit(field);
            onAuthoringCommit(trajectory);
          } else {
            onAuthoringCommit({ type: "create-time-ode", draft: {
              label: "Fast decay toward cos(t)", expression: "-80*(x-cos(t))-sin(t)",
              domain: domain(0, 6), stateDomain: domain(-2, 2), seed: { t: 0, x: 1.25 }, style,
            } });
          }
          if (!document.source.objects.length) onViewportCommit?.(demo === "stiff"
            ? { xMin: -.25, xMax: 6.25, yMin: -1.6, yMax: 1.6, aspect: "free" }
            : { xMin: -4.25, xMax: 4.25, yMin: -4.25, yMax: 4.25, aspect: "equal" });
        } : undefined} />}
      {scienceLab === "complex" && !presentation && <Graph2DComplexFunctionExplorer document={document}
        onOpen={onComplexExplorerOpen} onPlace={onComplexExplorerContour ?? onComplexContourPlace}
        onClose={() => closeScienceLab("complex")} />}
      {parameterSpaceOpen && !presentation && <Graph2DParameterSpace key={document.identity.id} document={document}
        preview={parameterPreviewActive ? parameterPreview.values : undefined}
        onPlotSlice={setParameterSpacePlotSlice}
        onClose={() => {
          setParameterSpaceOpen(false); cancelParameter(); parameterSpaceOpener.current?.focus();
        }}
        onPreview={(name, value) => {
          const values = value === null ? null : { [name]: value };
          if (values) previewGraph2DParameterValues(document, values);
          setParameterPreview(values ? { key: parameterKey, values } : null);
        }}
        onCommit={onAuthoringCommit ? (name, value, anchor) => {
          onAuthoringCommit({ type: "parameter-value", name, value, ...(anchor ? { anchor } : {}) });
          setParameterPreview(null);
        } : undefined}
        onCommitPair={onAuthoringCommit ? values => {
          if (Object.entries(values).some(([name, value]) => document.source.variables.find(variable => variable.name === name)?.value !== value))
            onAuthoringCommit({ type: "parameter-value", values });
          setParameterPreview(null);
        } : undefined}
        onCuspDemo={onAuthoringCommit ? () => {
          const used = new Set(document.source.variables.map(entry => entry.name));
          const unique = (base: string) => {
            let name = base;
            for (let suffix = 2; used.has(name); suffix++) name = `${base}${suffix}`;
            return name;
          };
          const a = unique("a"), b = unique("b");
          const actions: Graph2DAuthoringAction[] = [
            { type: "parameter-create", draft: { name: a, min: -2, max: 4, step: 0.1, value: 2, unit: "" } },
            { type: "parameter-create", draft: { name: b, min: -3, max: 3, step: 0.1, value: 0, unit: "" } },
            { type: "create", draft: {
              label: "Cubic cusp family", expression: `x^3 - ${a}*x + ${b}`,
              domain: { min: -3, max: 3, includeMin: true, includeMax: true },
              style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
            } },
          ];
          let candidate = document;
          for (const action of actions) candidate = { ...candidate, ...applyGraph2DAuthoring(candidate, action) };
          for (const action of actions) onAuthoringCommit(action);
          if (!document.source.objects.length) onViewportCommit?.({ xMin: -3.2, xMax: 3.2, yMin: -7, yMax: 7, aspect: "free" });
          setParameterPreview(null);
          return [a, b];
        } : undefined}
        onDemo={onAuthoringCommit ? () => {
          const used = new Set(document.source.variables.map(entry => entry.name));
          let name = "a";
          for (let suffix = 2; used.has(name); suffix++) name = `a${suffix}`;
          const parameter: Graph2DAuthoringAction = { type: "parameter-create", draft: { name, min: -2, max: 4, step: 0.1, value: 2, unit: "" } };
          const family: Graph2DAuthoringAction = { type: "create", draft: {
            label: "Cubic family", expression: `x^3 - ${name}*x`,
            domain: { min: -3, max: 3, includeMin: true, includeMax: true },
            style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
          } };
          // Validate both authoring operations before creating the slider or its dependent function.
          applyGraph2DAuthoring({ ...document, ...applyGraph2DAuthoring(document, parameter) }, family);
          onAuthoringCommit(parameter);
          onAuthoringCommit(family);
          if (!document.source.objects.length) onViewportCommit?.({ xMin: -3.2, xMax: 3.2, yMin: -7, yMax: 7, aspect: "free" });
          setParameterPreview(null);
          return name;
        } : undefined} />}
      {calculusOpen && !presentation && <Graph2DCalculusExplorer document={document} onPreview={setCalculusPlot}
        onSelect={onSelectionCommit ? objectId => onSelectionCommit({ objectId, probe: null }) : undefined}
        onDemo={onAuthoringCommit ? name => {
          try {
            const isTaylor = name === "taylor";
            onAuthoringCommit({ type: "create", draft: {
              label: isTaylor ? "f" : "g", expression: isTaylor ? "sin(x)" : "x^2",
              domain: { min: -10, max: 10, includeMin: true, includeMax: true },
              style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
            } });
          } catch (error) { setToolHint((error as Error).message); }
        } : undefined} onClose={closeCalculus} />}
      </div>
      {showRight && <aside className="graph2d-panel graph2d-right" aria-label="Graph inspector">
        <h2>Inspector</h2>
        <NativeProjectCursorInspector project={project} document={document} module="graph2d" />
        {sageRecord && <SageSymbolicAnalysisCard record={sageRecord} sourceStatus={sageSourceStatus}
          onSaveWorkbook={onSaveSageResult ? () => onSaveSageResult(sageRecord) : undefined} />}
        {guided && <details className="graph2d-guided-panel" data-testid="graph2d-guided-panel">
          <summary>Guide: {guided.concept.title} · {guided.state}</summary>
          {guided.state === "stale" && <p role="status">Source or marker changed. These steps describe the original example; request fresh analysis before drawing conclusions.</p>}
          <ol>{guided.concept.steps.map(step => <li key={step.heading}><strong>{step.heading}</strong><p>{step.explanation}</p><p>Try this: {step.tryThis}</p></li>)}</ol>
          <small>Markers are saved probes. Numerical results are computed only when requested, with their stated limits.</small>
        </details>}{inspector}{profileGraphInspector}{comparisonGraphInspector}{spectrumGraphInspector}{ftleGraphInspector}{poincareGraphInspector}{profileActionError && <p role="alert">{profileActionError}</p>}
        {profileCards}{studyPanel}{savedFields}
      </aside>}
      {onDockResize && onDockReset && showLeft && <div className="graph2d-dock-resize graph2d-dock-resize-left">
        <WorkspaceDockSeparator side="left" width={dockLayout.left} onChange={(width) => onDockResize("left", width)} onReset={onDockReset} />
      </div>}
      {onDockResize && onDockReset && showRight && <div className="graph2d-dock-resize graph2d-dock-resize-right">
        <WorkspaceDockSeparator side="right" width={dockLayout.right} onChange={(width) => onDockResize("right", width)} onReset={onDockReset} />
      </div>}
      {galleryOpen && <GraphGalleryDialog activeId={document.identity.id} activeTitle={document.metadata.title} error={galleryError} onClose={closeGallery} initialCategory={galleryStartCategory}
        onExportProject={onExportPersonalProject} onCopyDefinition={onCopyGraphDefinition} onPreviewImport={onPreviewPersonalImport}
        onImportProject={preview => { try { if (!onImportPersonalProject) throw new Error("Project import is unavailable.");
          onImportPersonalProject(preview); setGalleryOpen(false); } catch (e) { setGalleryError((e as Error).message); } }}
        onCopy={(id,title) => { try { if (!onCopyProject) throw new Error("Project storage unavailable."); onCopyProject(id,title); setGalleryOpen(false); } catch(e) { setGalleryError((e as Error).message); } }}
        onOpen={preset => { try { if (!onOpenPreset) throw new Error("Project storage is unavailable."); onOpenPreset(preset); setGalleryOpen(false); }
          catch (error) { setGalleryError((error as Error).message); } }}
        onResume={id => { try { if (!onResumeCheckpoint) throw new Error("Project storage is unavailable."); onResumeCheckpoint(id); setGalleryOpen(false); }
          catch (error) { setGalleryError((error as Error).message); } }} />}
      {sectionOpen&&<SectionDialog project={project} undo={onUndo} key={document.identity.id} doc={document} commit={onAuthoringCommit} select={onSelectionCommit} promote={onPromotionCreate} close={()=>setSectionOpen(false)}/>}
      {experiments&&<ExperimentDialog doc={document} initial={latestExperiment?.command} commit={onAuthoringCommit} promote={onPromotionCreate} save={onRevolutionSave} close={()=>showExperiments(false)} onResult={setExperiment}/>}
      {computing&&<GraphComputeDialog doc={document} close={()=>showCompute(false)} scope={{value:computeEngine,set:setComputeEngine}} onReport={setCalculation} commit={onAuthoringCommit}/>}
      <Graph2DReport computationEvidence={latestExperiment?<>{computationEvidence}<ExperimentEvidence run={latestExperiment} stale={latestExperiment.source!==experimentSource(document)||parameterPreviewActive}/></>:computationEvidence} inspectorRange={functionInspector.shared} open={reportOpen} document={document} selectionEpoch={reportSelectionEpoch}
        singularityFocus={reportLocation?.singularity && graphReportResultCurrent(document,reportLocation) ? {resultId:reportLocation.singularity.result.id,eventId:reportLocation.singularity.inspection.event.id}:undefined} analyses={exportAnalyses.analyses} context={probeContext}
        project={project} onSaveReport={onSaveReport} onDeleteReport={onDeleteReport} onLocate={locateReportResult}
        onLocateProbe={id => { const p = document.display.pinnedProbes?.find(p => p.id === id);
          if (p && graph2DPinnedProbeState(document, p, probeContext) === "current") locateReportResult({ source: document.identity, method: "checked saved probe", segments: [] }, { label: p.label, objectId: p.objectId, point: { x: p.x, y: p.y } }); }}
        onDifference={result => {
          if (!graphReportResultCurrent(document, result)) return;
          const a = document.source.objects.find(o => o.id === result.objectId), b = document.source.objects.find(o => o.id === result.settings.secondObjectId);
          if (a?.kind !== "explicit-cartesian" || b?.kind !== "explicit-cartesian" || !onAuthoringCommit) return;
          const min = Math.max(a.domain.min, b.domain.min, result.settings.min), max = Math.min(a.domain.max, b.domain.max, result.settings.max);
          onAuthoringCommit({ type: "create", draft: { label: `${a.label} minus ${b.label}`.slice(0, 160), expression: `(${a.expression.source})-(${b.expression.source})`,
            domain: { min, max, includeMin: (min !== a.domain.min || a.domain.includeMin) && (min !== b.domain.min || b.domain.includeMin), includeMax: (max !== a.domain.max || a.domain.includeMax) && (max !== b.domain.max || b.domain.includeMax) },
            style: { color: "#0f766e", lineWidth: 2.5, lineStyle: "dashed", visible: true } } }); setReportOpen(false);
        }}
        onClose={() => { setReportOpen(false); requestAnimationFrame(() => reportOpener.current?.focus()); }}
        onSelect={id => onSelectionCommit?.({ objectId: id, probe: null })}
        onAnalyze={() => { setReportOpen(false); setCalculusOpen(false); setParameterSpaceOpen(false); setScienceLab(null); setToolsOpen(true); }}
        onExport={() => { setReportOpen(false); setExportOpen(true); }} />
      {exportOpen && <Graph2DExportDialog document={document} analyses={exportAnalyses.analyses} analysisNotes={exportAnalyses.analysisNotes} onClose={() => {
        setExportOpen(false); galleryFocusFrame.current = requestAnimationFrame(() => {
          galleryFocusFrame.current = null; exportOpener.current?.focus();
        });
      }} />}
      {scalesOpen && <Graph2DScalePanel key={document.identity.id} document={document} onCommit={v => onViewportCommit?.(v)} onClose={() => { setScalesOpen(false); scalesOpener.current?.focus(); }} />}
      {gridOpen && <Graph2DGridPanel key={document.identity.id} document={document} onPreview={setGridPreview} onCommit={commitGrid} onClose={() => closeGrid()} />}
      {(parametersOpen || parameterCards) && <Graph2DParametersPanel key={`${parameterKey}:${parameterEpoch}`} document={document} settled={sampling.settled} samplingError={sampling.error}
        compact={!parametersOpen} onExpand={() => setParametersOpen(true)}
        analysisPreviewEnabled={previewAnalysisEnabled} onAnalysisPreviewChange={setPreviewAnalysisEnabled}
        onPreview={values => { if (values) previewGraph2DParameterValues(document, values); setParameterPreview(values ? { key: parameterKey, values } : null); }}
        onCommit={action => { if (!onAuthoringCommit) throw new Error("Parameter authoring is unavailable."); onAuthoringCommit(action); setParameterPreview(null); }}
        onClose={() => { setParametersOpen(false); setParameterCards(false); cancelParameter(); parametersOpener.current?.focus(); }} />}
    </section>
  );
}

