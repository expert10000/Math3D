import React, { useEffect, useMemo, useState } from "react";
import type { VolumeDocument } from "@math3d/core";
import { SharedInspectorShell, type SharedInspectorCategory } from "./SharedInspectorShell";
import type { VolumeDerivedQualification } from "../volume/derivedQualification";
import type { VolumeSegmentationQualification } from "../volume/segmentationQualification";
import type { VolumeAnalysisResultStore } from "../volume/analysis";
import type { VolumeScalarSummary } from "../volume/analysisWorker";
import { VolumeReportsPanel } from "./VolumeReportsPanel";
import { VolumeStreamingPanel } from "./VolumeStreamingPanel";
import { VolumeLineProfilePanel } from "./VolumeLineProfile";
import type { VolumeLineProfile } from "../volume/probes";
import type { VolumeReportView, VolumeReportViewSettings } from "../volume/volumeReportFeatures";
import type { ResultPublication } from "../results/resultPublication";
import type { VolumeReportArrayResolver } from "../volume/volumeScientificReport";
import "./volumeWorkspace.css";
import type { VolumeLabelComparison } from "../volume/comparison";

import type { VolumeDataset } from "../scene/datasets";
import type { VolumeSliceHover, VolumeSliceReport } from "../scene/volume/sliceVolume";
import {
  createVolumeAnalysisIdentity,
  describeVolumeDefinition,
  describeVolumeSource,
  isPinnedVolumeProbeStale,
  VOLUME_TRANSFER_PRESETS,
  volumeGridIndexToWorld,
  volumeProbeGradientLabel,
  type PinnedVolumeProbe,
  type VolumeComputeDiagnostics,
  type VolumeDerivedResult,
  type VolumeObject,
  type VolumeOrientationConvention,
  type VolumeProbeComparison,
  type VolumeProbeReading,
  type VolumeSdfMetadata,
  type VolumeSdfOperation,
  type VolumeSdfSignDiagnostics,
  type VolumeDirectRenderStatus,
  type VolumeAnalysisSummary,
  type VolumeLabelDefinition,
  type VolumeLabelStatistics,
  VOLUME_PEARSON_METHOD_LABEL,
  VOLUME_COMPARISON_NORM_LABELS,
  type VolumeAlignmentPolicy,
  type VolumeComparisonSummary,
  type VolumeComparisonView,
  type VolumeRenderMode,
  type VolumeRenderQuality,
  type VolumeTextureSampling,
  type VolumeTransferFunction,
} from "../volume";

type VolumeInspectorTab = "volume" | "field" | "sampling" | "slice" | "rendering" | "sdf" | "analysis" | "reports" | "segmentation" | "io" | "compare" | "derived" | "diagnostics" | "history";
const volumeAnalysisPresets = [
  { id: "linked-contours", label: "Linked contours", description: "Linked slices, contours, and automatic contrast." },
  { id: "iso-aligned-regions", label: "Iso-aligned regions", description: "Quad view with the region threshold set to the current iso level." },
] as const;
type VolumeAnalysisPresetId = typeof volumeAnalysisPresets[number]["id"];

export type VolumeInspectorPanelProps = {
  dataset: VolumeDataset;
  volumeObject: VolumeObject;
  kernelDocument?: VolumeDocument;
  analysisRequest?: { documentId: string; token: number } | null;
  navigationRequest?: { documentId: string; token: number; view: "analysis" | "reports" } | null;
  valueRange: { min: number; max: number };
  viewMode: "slices" | "3d";
  crosshair: [number, number, number] | null;
  crosshairIndex: [number, number, number];
  crosshairSample: VolumeProbeReading | null;
  paneIndices: Record<"x" | "y" | "z", number>;
  navigationLinked: boolean;
  voxelSnap: boolean;
  coarseStep: number;
  orientationConvention: VolumeOrientationConvention;
  navigationAnnouncement: string;
  probeName: string;
  pinnedProbes: readonly PinnedVolumeProbe[];
  probeCompareIds: readonly string[];
  probeComparison: VolumeProbeComparison | null;
  sliceReport: VolumeSliceReport | null;
  sliceHover: VolumeSliceHover | null;
  contourEnabled: boolean;
  contourCount: number;
  showIsosurface: boolean;
  isoValue: number;
  distanceBusy: boolean;
  distanceError: string | null;
  sdfMetadata: VolumeSdfMetadata | null;
  sdfDiagnostics: VolumeSdfSignDiagnostics | null;
  sdfSignEvidenceStatus: string;
  sdfOperation: VolumeSdfOperation;
  sdfAmount: number;
  sdfSmoothness: number;
  sdfPreviewActive: boolean;
  sdfStatus: string;
  renderMode: VolumeRenderMode;
  transferPresetId: string;
  transferFunction: VolumeTransferFunction;
  renderQuality: VolumeRenderQuality;
  textureSampling: VolumeTextureSampling;
  gradientOpacity: number;
  gradientShading: boolean;
  renderWindow: [number, number];
  directRenderStatus: VolumeDirectRenderStatus | null;
  definitionError: string | null;
  computeDiagnostics: VolumeComputeDiagnostics;
  derivedResults: readonly VolumeDerivedResult[];
  derivedQualifications: Readonly<Record<string, VolumeDerivedQualification>>;
  extractionEvidence?: readonly { derivedResultId: string; status: "current" | "stale" | "snapshot" | "unavailable"; relationId: string; artifactId: string }[];
  derivedBusy: boolean;
  analysisSummary: VolumeAnalysisSummary | null;
  scalarSummary: VolumeScalarSummary | null;
  analysisBusy: boolean;
  analysisProgress?: number;
  analysisMessage?: string;
  onCancelAnalysis?: () => void;
  analysisThreshold: number;
  analysisPresetControls?: { layout: string; apply: (preset: VolumeAnalysisPresetId) => void };
  analysisHistoryCount: number;
  analysisResultStore: VolumeAnalysisResultStore;
  reportViewSettings?: VolumeReportViewSettings;
  readSdfReportEvidence?: () => ResultPublication<unknown>;
  resolveReportArray?: VolumeReportArrayResolver;
  onRunAnalysis: () => void;
  onRunScalarSummary: () => void;
  onExportScalarSummary: () => void;
  onChangeAnalysisThreshold: (value: number) => void;
  onExportAnalysis: (format: "json" | "csv" | "receipt") => void;
  saveThresholdMeasurement?: { disabled: boolean; onSave: () => void };
  segmentationThreshold: number;
  segmentationQualification: VolumeSegmentationQualification;
  segmentationLabels: readonly VolumeLabelDefinition[];
  segmentationStats: readonly VolumeLabelStatistics[];
  segmentationHasPreview: boolean;
  segmentationHistory: { undoDepth: number; redoDepth: number; ownedBytes: number };
  labelComparison?: VolumeLabelComparison | null;
  labelBaselineAvailable?: boolean;
  onCaptureLabels?: () => void;
  onCompareLabels?: () => void;
  onChangeSegmentationThreshold: (value: number) => void;
  onPreviewSegmentation: () => void;
  onApplySegmentation: () => void;
  onCancelSegmentation: () => void;
  onUndoSegmentation: () => void;
  onRedoSegmentation: () => void;
  onUpdateSegmentationLabel: (id: number, patch: Partial<Omit<VolumeLabelDefinition, "id">>) => void;
  onExportSegmentation: (format: "json" | "csv" | "receipt") => void;
  onExportLabelBoundary: (id: number) => void;
  segmentationBoundaryNotice: { message: string; error: boolean } | null;
  ioStatus: string;
  onImportScientificVolume: () => void;
  onLoadStreamedRegion?: (dataset: VolumeDataset) => void;
  onChangeScientificComponent?: (component: number) => void;
  onExportScientificVolume: (format: "raw" | "npy" | "vti") => void;
  comparisonAlignment: VolumeAlignmentPolicy;
  comparisonView: VolumeComparisonView;
  comparisonThreshold: number;
  comparisonBaselineLabel: string | null;
  comparisonSummary: VolumeComparisonSummary | null;
  comparisonError: string | null;
  comparisonHistoryCount: number;
  comparisonSync: { camera: boolean; slices: boolean; crosshair: boolean; window: boolean };
  persistenceStatus: string;
  workspaceHistory: { undoDepth: number; redoDepth: number };
  onSaveWorkspace: () => void;
  onRestoreWorkspace: () => void;
  onUndoWorkspace: () => void;
  onRedoWorkspace: () => void;
  onCaptureComparisonBaseline: () => void;
  onClearComparisonBaseline: () => void;
  onRunComparison: () => void;
  onExportComparison: (format: "json" | "csv" | "receipt") => void;
  onChangeComparisonAlignment: (policy: VolumeAlignmentPolicy) => void;
  onChangeComparisonView: (view: VolumeComparisonView) => void;
  onChangeComparisonThreshold: (threshold: number) => void;
  onChangeComparisonSync: (key: "camera" | "slices" | "crosshair" | "window", enabled: boolean) => void;
  onApplyDerivedResult: () => void;
  onCancelDerivedResult: () => void;
  onRegenerateDerivedResult: (id: string) => void;
  onBakeDerivedResult: (id: string) => void;
  onDetachDerivedResult: (id: string) => void;
  onSendDerivedResultToMesh: (id: string) => void;
  onSendDerivedResultToGeometry: (id: string) => void;
  onOpenDerivedResultInMeshAnalysis: (id: string) => void;
  onDeleteDerivedResult: (id: string) => void;
  onExportDerivedResult: (id: string, format: "json" | "csv" | "receipt") => void;
  onChangeSdfOperation: (operation: VolumeSdfOperation) => void;
  onChangeSdfAmount: (amount: number) => void;
  onChangeSdfSmoothness: (smoothness: number) => void;
  onPreviewSdfOperation: () => void;
  onApplySdfOperation: () => void;
  onExportSdfEvidence: (format: "json" | "csv" | "receipt") => void;
  onCancelSdfPreview: () => void;
  onChangeRenderMode: (mode: VolumeRenderMode) => void;
  onChangeTransferPreset: (id: string) => void;
  onChangeTransferFunction: (transfer: VolumeTransferFunction) => void;
  onChangeRenderQuality: (quality: VolumeRenderQuality) => void;
  onChangeTextureSampling: (sampling: VolumeTextureSampling) => void;
  onChangeGradientOpacity: (opacity: number) => void;
  onChangeGradientShading: (enabled: boolean) => void;
  onChangeRenderWindow: (window: [number, number]) => void;
  onChangeNavigationLinked: (linked: boolean) => void;
  onChangeVoxelSnap: (enabled: boolean) => void;
  onChangeCoarseStep: (step: number) => void;
  onChangeOrientationConvention: (convention: VolumeOrientationConvention) => void;
  onResetCrosshair: () => void;
  onChangeProbeName: (name: string) => void;
  onPinProbe: () => void;
  onReplayProbe: (probe: PinnedVolumeProbe) => void;
  onCopyProbe: (probe?: PinnedVolumeProbe) => void;
  onRemoveProbe: (id: string) => void;
  onToggleProbeCompare: (id: string) => void;
  onExportProbes: () => void;
  onExportLineProfile: (profile: VolumeLineProfile) => void;
};

const tabs: ReadonlyArray<{ id: VolumeInspectorTab; label: string }> = [
  { id: "volume", label: "Volume Details" },
  { id: "field", label: "Field" },
  { id: "sampling", label: "Sampling" },
  { id: "slice", label: "Slice" },
  { id: "rendering", label: "Rendering" },
  { id: "sdf", label: "SDF" },
  { id: "analysis", label: "Analysis" },
  { id: "reports", label: "Reports" },
  { id: "segmentation", label: "Masks & Labels" },
  { id: "io", label: "Import / Export" },
  { id: "compare", label: "Compare" },
  { id: "derived", label: "Derived Surfaces" },
  { id: "diagnostics", label: "Diagnostics" },
  { id: "history", label: "History" },
];

const cardStyle: React.CSSProperties = {
  border: "1px solid var(--volume-card-border, #d8e2ef)",
  borderRadius: "var(--volume-card-radius, 10px)",
  background: "var(--volume-card-bg, #f8fbff)",
  padding: 13,
  display: "grid",
  gap: 7,
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: 10,
  fontSize: 11,
};

const formatNumber = (value: number, digits = 4): string =>
  Number.isFinite(value) ? Number(value.toFixed(digits)).toLocaleString() : "n/a";

const formatComparisonNumber = (value: number | null): string => {
  if (value === null || !Number.isFinite(value)) return "n/a";
  const magnitude = Math.abs(value);
  return value !== 0 && (magnitude < 1e-4 || magnitude >= 1e9) ? value.toExponential(4) : formatNumber(value);
};

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
};

const DetailRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="volume-inspector-row" style={rowStyle}>
    <span style={{ color: "#475569" }}>{label}</span>
    <strong style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</strong>
  </div>
);

export const VolumeInspectorPanel: React.FC<VolumeInspectorPanelProps> = ({
  dataset,
  volumeObject,
  kernelDocument,
  analysisRequest,
  navigationRequest,
  valueRange,
  viewMode,
  crosshair,
  crosshairIndex,
  crosshairSample,
  paneIndices,
  navigationLinked,
  voxelSnap,
  coarseStep,
  orientationConvention,
  navigationAnnouncement,
  probeName,
  pinnedProbes,
  probeCompareIds,
  probeComparison,
  sliceReport,
  sliceHover,
  contourEnabled,
  contourCount,
  showIsosurface,
  isoValue,
  distanceBusy,
  distanceError,
  sdfMetadata,
  sdfDiagnostics,
  sdfSignEvidenceStatus,
  sdfOperation,
  sdfAmount,
  sdfSmoothness,
  sdfPreviewActive,
  sdfStatus,
  renderMode,
  transferPresetId,
  transferFunction,
  renderQuality,
  textureSampling,
  gradientOpacity,
  gradientShading,
  renderWindow,
  directRenderStatus,
  definitionError,
  computeDiagnostics,
  derivedResults,
  derivedQualifications,
  extractionEvidence,
  derivedBusy,
  analysisSummary,
  scalarSummary,
  analysisBusy,
  analysisProgress = 0,
  analysisMessage = "",
  onCancelAnalysis,
  analysisThreshold,
  analysisPresetControls,
  analysisHistoryCount,
  analysisResultStore,
  reportViewSettings,
  readSdfReportEvidence,
  resolveReportArray,
  onRunAnalysis,
  onRunScalarSummary,
  onExportScalarSummary,
  onChangeAnalysisThreshold,
  onExportAnalysis,
  saveThresholdMeasurement,
  segmentationThreshold,
  segmentationQualification,
  segmentationLabels,
  segmentationStats,
  segmentationHasPreview,
  segmentationHistory,
  labelComparison,
  labelBaselineAvailable,
  onCaptureLabels,
  onCompareLabels,
  onChangeSegmentationThreshold,
  onPreviewSegmentation,
  onApplySegmentation,
  onCancelSegmentation,
  onUndoSegmentation,
  onRedoSegmentation,
  onUpdateSegmentationLabel,
  onExportSegmentation,
  onExportLabelBoundary,
  segmentationBoundaryNotice,
  ioStatus,
  onImportScientificVolume,
  onLoadStreamedRegion,
  onChangeScientificComponent,
  onExportScientificVolume,
  comparisonAlignment,
  comparisonView,
  comparisonThreshold,
  comparisonBaselineLabel,
  comparisonSummary,
  comparisonError,
  comparisonHistoryCount,
  comparisonSync,
  persistenceStatus,
  workspaceHistory,
  onSaveWorkspace,
  onRestoreWorkspace,
  onUndoWorkspace,
  onRedoWorkspace,
  onCaptureComparisonBaseline,
  onClearComparisonBaseline,
  onRunComparison,
  onExportComparison,
  onChangeComparisonAlignment,
  onChangeComparisonView,
  onChangeComparisonThreshold,
  onChangeComparisonSync,
  onApplyDerivedResult,
  onCancelDerivedResult,
  onRegenerateDerivedResult,
  onBakeDerivedResult,
  onDetachDerivedResult,
  onSendDerivedResultToMesh,
  onSendDerivedResultToGeometry,
  onOpenDerivedResultInMeshAnalysis,
  onDeleteDerivedResult,
  onExportDerivedResult,
  onChangeSdfOperation,
  onChangeSdfAmount,
  onChangeSdfSmoothness,
  onPreviewSdfOperation,
  onApplySdfOperation,
  onExportSdfEvidence,
  onCancelSdfPreview,
  onChangeRenderMode,
  onChangeTransferPreset,
  onChangeTransferFunction,
  onChangeRenderQuality,
  onChangeTextureSampling,
  onChangeGradientOpacity,
  onChangeGradientShading,
  onChangeRenderWindow,
  onChangeNavigationLinked,
  onChangeVoxelSnap,
  onChangeCoarseStep,
  onChangeOrientationConvention,
  onResetCrosshair,
  onChangeProbeName,
  onPinProbe,
  onReplayProbe,
  onCopyProbe,
  onRemoveProbe,
  onToggleProbeCompare,
  onExportProbes,
  onExportLineProfile,
}) => {
  const [activeTab, setActiveTab] = useState<VolumeInspectorTab>("volume");
  const [category, setCategory] = useState<SharedInspectorCategory>("summary");
  const [pickedPreset, setPickedPreset] = useState<{id: VolumeAnalysisPresetId; source: string} | null>(null);
  useEffect(() => {
    if (analysisRequest && analysisRequest.documentId === kernelDocument?.identity.id) { setCategory("analysis"); setActiveTab("analysis"); }
  }, [analysisRequest, kernelDocument?.identity.id]);
  useEffect(() => {
    if (navigationRequest && navigationRequest.documentId === kernelDocument?.identity.id) {
      setCategory("analysis"); setActiveTab(navigationRequest.view);
    }
  }, [navigationRequest, kernelDocument?.identity.id]);
  const grid = dataset.grid;
  const [profileStart, profileEnd] = probeCompareIds.map(id => pinnedProbes.find(probe => probe.id === id));
  const { spatial } = volumeObject;
  const spacing = spatial.spacing;
  const origin = spatial.origin;
  const domainBounds = useMemo(() => {
    const corners: [number, number, number][] = [];
    for (const i of [0, Math.max(0, grid.dims[0] - 1)]) {
      for (const j of [0, Math.max(0, grid.dims[1] - 1)]) {
        for (const k of [0, Math.max(0, grid.dims[2] - 1)]) corners.push(volumeGridIndexToWorld(grid, [i, j, k]));
      }
    }
    return {
      min: [0, 1, 2].map((axis) => Math.min(...corners.map((corner) => corner[axis]))),
      max: [0, 1, 2].map((axis) => Math.max(...corners.map((corner) => corner[axis]))),
    };
  }, [grid]);
  const sampleCount = spatial.sampleCount;
  const label = volumeObject.identity.label;
  const formula = describeVolumeDefinition(volumeObject.source);
  const representationLabel = volumeObject.representation === "analytic-scalar-field"
    ? "Analytic scalar field"
    : volumeObject.representation === "custom-scalar-field"
      ? "Custom scalar field"
      : volumeObject.representation === "dense-scalar-grid"
        ? "Dense scalar grid"
        : volumeObject.representation === "dense-vector-grid"
          ? "Dense vector grid"
          : "Distance field";
  const finiteCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < grid.scalars.length; i += 1) if (Number.isFinite(grid.scalars[i])) count += 1;
    return count;
  }, [grid.scalars]);
  const gridValid =
    grid.dims.every((value) => Number.isInteger(value) && value > 0) &&
    grid.scalars.length >= sampleCount &&
    finiteCount > 0;
  const presetSource = createVolumeAnalysisIdentity(volumeObject).key;
  const hasContourPlane = grid.dims.filter(length => length > 1).length >= 2;
  const canAlignIso = Number.isFinite(isoValue) && isoValue >= valueRange.min && isoValue <= valueRange.max;
  const categoryTabs: Record<SharedInspectorCategory, readonly VolumeInspectorTab[]> = {
    summary: ["volume"],
    selection: ["slice", "sampling"],
    geometry: ["field", "rendering", "sdf", "derived"],
    analysis: ["analysis", "reports", "segmentation", "compare"],
    diagnostics: ["diagnostics"],
    provenance: ["io"],
    history: ["history"],
  };
  const selectCategory = (next: SharedInspectorCategory) => {
    setCategory(next);
    const choices = categoryTabs[next];
    if (!choices.includes(activeTab)) setActiveTab(choices[0]);
  };
  const openReportFeature = (view: VolumeReportView) => {
    const target = (Object.keys(categoryTabs) as SharedInspectorCategory[]).find(key => categoryTabs[key].includes(view));
    if (target) { setCategory(target); setActiveTab(view); }
  };

  return (
    <div className="volume-inspector-shell"><SharedInspectorShell
      activeCategory={category}
      onCategoryChange={selectCategory}
      summary={<div data-testid="volume-inspector-selection" className="volume-inspector-source" style={{ display: "grid", gap: 3 }}><strong>{label}</strong><span>{representationLabel}</span><span>{spatial.dimensions.join(" × ")} · {gridValid ? "Ready" : "Invalid"}</span></div>}
    >
      <div data-testid="volume-inspector" aria-label="Volume Inspector" style={{ display: "grid", gap: 10 }}>
      {categoryTabs[category].length > 1 && (
        <label style={{ display: "grid", gap: 4, fontSize: 10, color: "#475569" }}>
          {category[0].toUpperCase() + category.slice(1)} view
          <select data-testid="volume-inspector-view" value={activeTab} onChange={(event) => setActiveTab(event.target.value as VolumeInspectorTab)}>
            {categoryTabs[category].map((id) => <option key={id} value={id}>{tabs.find((tab) => tab.id === id)?.label ?? id}</option>)}
          </select>
        </label>
      )}

      {activeTab === "volume" && (
        <div style={cardStyle} data-testid="volume-details-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Volume Details</div>
          <DetailRow label="Identity" value={label} />
          {kernelDocument && <div data-testid="volume-kernel-document"><DetailRow label="Kernel document" value={`${kernelDocument.identity.id} · revision ${kernelDocument.identity.revision}`} /></div>}
          <DetailRow label="Representation" value={representationLabel} />
          <DetailRow label="Source" value={describeVolumeSource(volumeObject.source)} />
          <DetailRow label="Dimensions" value={spatial.dimensions.join(" × ")} />
          <DetailRow label="Domain min" value={`(${domainBounds.min.map((value) => formatNumber(value, 3)).join(", ")})`} />
          <DetailRow label="Domain max" value={`(${domainBounds.max.map((value) => formatNumber(value, 3)).join(", ")})`} />
          <DetailRow label="Samples" value={sampleCount.toLocaleString()} />
          <DetailRow label="Scalar type" value={spatial.scalarType} />
          <DetailRow label="Spacing" value={`(${spacing.map((value) => formatNumber(value, 3)).join(", ")})`} />
          <DetailRow label="Value range" value={`${formatNumber(valueRange.min)} … ${formatNumber(valueRange.max)}`} />
          <DetailRow label="Units" value={`${spatial.positionUnits} / ${spatial.valueUnits}`} />
          <DetailRow label="Payload" value={formatBytes(spatial.byteSize)} />
          <DetailRow
            label="Revision"
            value={`Volume ${volumeObject.identity.volumeRevision} · definition ${volumeObject.identity.definitionRevision} · grid ${volumeObject.identity.sampledGridRevision}`}
          />
          <DetailRow label="Current iso" value={formatNumber(isoValue)} />
          <DetailRow label="View" value={viewMode === "slices" ? "Orthogonal slices" : "3D volume"} />
        </div>
      )}

      {activeTab === "field" && (
        <div style={cardStyle} data-testid="volume-field-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Scalar Field</div>
          <div style={{ fontFamily: "monospace", fontSize: 10, overflowWrap: "anywhere", color: "#334155" }}>{formula}</div>
          <DetailRow label="Minimum" value={formatNumber(valueRange.min)} />
          <DetailRow label="Maximum" value={formatNumber(valueRange.max)} />
          <DetailRow label="Finite samples" value={`${finiteCount.toLocaleString()} / ${sampleCount.toLocaleString()}`} />
          <DetailRow label="Gradient sampling" value="Available" />
          {dataset.scientific && dataset.scientific.components > 1 && <label style={{display:"grid",gap:4,fontSize:11}}>
            Scalar component
            <select aria-label="Volume scalar component" value={dataset.scientific.selectedComponent ?? 0}
              disabled={!onChangeScientificComponent || !dataset.scientific.sourceValues || !dataset.scientific.metadata}
              onChange={event=>onChangeScientificComponent?.(Number(event.target.value))}>
              {Array.from({length:dataset.scientific.components},(_,index)=><option key={index} value={index}>Component {index+1} of {dataset.scientific!.components}</option>)}
            </select>
          </label>}
        </div>
      )}

      {activeTab === "sampling" && (
        <div style={cardStyle} data-testid="volume-sampling-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Sampling Grid</div>
          <DetailRow label="Origin" value={`(${origin.map((value) => formatNumber(value, 3)).join(", ")})`} />
          <DetailRow label="Spacing" value={`(${spacing.map((value) => formatNumber(value, 3)).join(", ")})`} />
          <DetailRow label="Storage" value={`${spatial.scalarType}, x-fastest, ${spatial.componentLayout}`} />
          <DetailRow label="Centering" value={spatial.centering} />
          <DetailRow label="Direction" value={spatial.direction.join(" ")} />
          <DetailRow label="Handle" value={volumeObject.storage.handle} />
          <DetailRow label="Validity" value={gridValid ? "Ready" : "Invalid grid"} />
        </div>
      )}

      {activeTab === "slice" && (
        <div style={cardStyle} data-testid="volume-slice-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Synchronized Slice Probe</div>
          <DetailRow label="Voxel" value={`(${crosshairIndex.join(", ")})`} />
          <DetailRow
            label="Continuous index"
            value={crosshairSample ? `(${crosshairSample.continuousIndex.map((value) => formatNumber(value, 3)).join(", ")})` : "n/a"}
          />
          <DetailRow label="World" value={crosshair ? `(${crosshair.map((value) => formatNumber(value, 3)).join(", ")})` : "n/a"} />
          <DetailRow label="Components" value={crosshairSample ? `(${crosshairSample.components.map((value) => formatNumber(value)).join(", ")})` : "n/a"} />
          <DetailRow label="|∇F|" value={crosshairSample?.gradientMagnitude == null ? "n/a" : formatNumber(crosshairSample.gradientMagnitude)} />
          <DetailRow
            label="Gradient"
            value={crosshairSample?.gradient
              ? `(${crosshairSample.gradient.map((value) => formatNumber(value)).join(", ")}) · ${crosshairSample.gradientMethod}`
              : crosshairSample ? volumeProbeGradientLabel[crosshairSample.gradientStatus] : "n/a"}
          />
          <DetailRow label="Domain" value={crosshairSample?.insideDomain ? "Inside" : "Outside"} />
          <DetailRow label="Slice coordinates" value={crosshair ? `X ${formatNumber(crosshair[0], 3)} · Y ${formatNumber(crosshair[1], 3)} · Z ${formatNumber(crosshair[2], 3)}` : "n/a"} />
          <DetailRow label="Pane slices" value={`X ${paneIndices.x} · Y ${paneIndices.y} · Z ${paneIndices.z}`} />
          <div style={{ display: "grid", gap: 6, paddingTop: 4, borderTop: "1px solid #dbe4ef" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
              <input
                data-testid="volume-navigation-linked"
                type="checkbox"
                checked={navigationLinked}
                onChange={(event) => onChangeNavigationLinked(event.target.checked)}
              />
              Link orthogonal panes
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
              <input
                data-testid="volume-navigation-snap"
                type="checkbox"
                checked={voxelSnap}
                onChange={(event) => onChangeVoxelSnap(event.target.checked)}
              />
              Snap probe to voxel center
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
              <span>Coarse step</span>
              <input
                aria-label="Volume coarse slice step"
                type="number"
                min={2}
                max={64}
                value={coarseStep}
                onChange={(event) => onChangeCoarseStep(Math.max(2, Math.min(64, Math.round(Number(event.target.value) || 2))))}
                style={{ width: 62 }}
              />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
              <span>Orientation</span>
              <select
                aria-label="Volume orientation convention"
                value={orientationConvention}
                onChange={(event) => onChangeOrientationConvention(event.target.value as VolumeOrientationConvention)}
              >
                <option value="scientific">Scientific (+axes)</option>
                <option value="radiological">Radiological (view reversed)</option>
              </select>
            </label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" data-testid="volume-reset-probe" onClick={onResetCrosshair}>Reset center</button>
              <button type="button" onClick={() => onCopyProbe()}>Copy current</button>
            </div>
          </div>
          <div aria-live="polite" data-testid="volume-navigation-announcement" style={{ color: "#315d86", fontSize: 10 }}>
            {navigationAnnouncement}
          </div>
          <div style={{ display: "grid", gap: 6, paddingTop: 6, borderTop: "1px solid #dbe4ef" }}>
            <div style={{ fontWeight: 800, fontSize: 11 }}>Pinned probes</div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                aria-label="Pinned probe name"
                value={probeName}
                onChange={(event) => onChangeProbeName(event.target.value)}
                style={{ minWidth: 0, flex: 1 }}
              />
              <button type="button" data-testid="volume-pin-probe" onClick={onPinProbe} disabled={!crosshairSample}>Pin</button>
              <button type="button" onClick={onExportProbes} disabled={!pinnedProbes.length}>Export CSV</button>
            </div>
            {pinnedProbes.length ? pinnedProbes.map((probe) => {
              const stale = isPinnedVolumeProbeStale(probe, volumeObject);
              return (
                <div key={probe.id} data-testid="volume-pinned-probe" style={{ border: "1px solid #d7e2ee", borderRadius: 7, background: "#fff", padding: 7, display: "grid", gap: 5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 10 }}>
                    <strong>{probe.name}</strong>
                    <span style={{ color: stale ? "#b45309" : "#166534" }}>{stale ? "stale revision" : "current"}</span>
                  </div>
                  <div style={{ fontSize: 10, color: "#475569" }}>
                    voxel ({probe.voxelIndex.join(", ")}) · {stale ? "F withheld (source changed)" : `F ${formatNumber(probe.components[0] ?? Number.NaN)}`} · r{probe.volumeRevision} / grid r{probe.sampledGridRevision}
                  </div>
                  {!stale && probe.gradientStatus !== "available" &&
                    <DetailRow label="Gradient" value={volumeProbeGradientLabel[probe.gradientStatus]} />}
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
                    <label style={{ fontSize: 10 }}>
                      <input type="checkbox" checked={!stale && probeCompareIds.includes(probe.id)} disabled={stale} onChange={() => onToggleProbeCompare(probe.id)} /> Compare
                    </label>
                    <button type="button" onClick={() => onReplayProbe(probe)}>Replay</button>
                    <button type="button" onClick={() => onCopyProbe(probe)}>Copy</button>
                    <button type="button" onClick={() => onRemoveProbe(probe.id)}>Delete</button>
                  </div>
                </div>
              );
            }) : <div style={{ fontSize: 10, color: "#64748b" }}>No pinned probes.</div>}
            {probeComparison && (
              <div data-testid="volume-probe-comparison" style={{ border: "1px solid #93c5fd", borderRadius: 7, padding: 7, background: "#eff6ff" }}>
                <div style={{ fontSize: 10, fontWeight: 800 }}>{probeComparison.first.name} → {probeComparison.second.name}</div>
                <DetailRow label="World distance" value={formatNumber(probeComparison.worldDistance)} />
                <DetailRow label="Δ component" value={formatNumber(probeComparison.valueDelta)} />
                <DetailRow label="Δ |∇F|" value={probeComparison.gradientMagnitudeDelta === null
                  ? "Unavailable (probe gradient missing)" : formatNumber(probeComparison.gradientMagnitudeDelta)} />
              </div>
            )}
            {profileStart && profileEnd && <VolumeLineProfilePanel grid={grid} volume={volumeObject}
              first={profileStart} second={profileEnd} onExport={onExportLineProfile} />}
          </div>
          <DetailRow label="Contours" value={contourEnabled ? `${contourCount} levels` : "Hidden"} />
          {sliceReport && <DetailRow label="Slice range" value={`${formatNumber(sliceReport.min)} … ${formatNumber(sliceReport.max)}`} />}
          {sliceHover && <DetailRow label="Hover F" value={formatNumber(sliceHover.value)} />}
        </div>
      )}

      {activeTab === "derived" && (
        <div style={cardStyle} data-testid="volume-derived-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Derived Surfaces</div>
          {showIsosurface && <DetailRow label="Live low-latency preview" value="Visible" />}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-derived-apply" onClick={onApplyDerivedResult} disabled={derivedBusy}>Apply full result</button>
            {derivedBusy && <button type="button" data-testid="volume-derived-cancel" onClick={onCancelDerivedResult}>Cancel</button>}
          </div>
          {derivedResults.length ? derivedResults.map((result) => {
            const qualification = derivedQualifications[result.id];
            return (
            <div
              key={result.id}
              data-testid={`volume-derived-result-${qualification?.status ?? "unavailable"}`}
              style={{ border: "1px solid #d7e2ee", borderRadius: 8, background: "#fff", padding: 8, display: "grid", gap: 5 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
                <strong>{result.label}</strong>
                <span style={{ color: !qualification?.showMetrics ? "#b45309" : qualification.status === "detached" ? "#475569" : "#166534" }}>
                  {qualification?.status ?? "unavailable"}
                </span>
              </div>
              <DetailRow label="Source revision" value={result.sourceVolumeRevision} />
              <DetailRow label="Grid revision" value={result.sourceSampledGridRevision} />
              {extractionEvidence?.filter((entry) => entry.derivedResultId === result.id).map((entry) => <div key={entry.relationId} data-testid="volume-derived-kernel-lineage" style={{ fontSize: 10, color: entry.status === "stale" ? "#b45309" : "#475569" }}>Kernel lineage: {entry.status} · {entry.relationId} · artifact {entry.artifactId}</div>)}
              {result.isosurface && qualification?.showMetrics && (
                <>
                  <DetailRow label="Algorithm" value={`${result.isosurface.algorithm} · ${result.isosurface.backend}`} />
                  <DetailRow label="Iso value" value={formatNumber(result.isosurface.isoValue)} />
                  <DetailRow label="Mesh" value={`${result.isosurface.metrics.vertexCount.toLocaleString()} V · ${result.isosurface.metrics.faceCount.toLocaleString()} F`} />
                  <DetailRow label="Topology" value={`${result.isosurface.metrics.connectedComponents} components · ${result.isosurface.metrics.boundaryEdgeCount} boundary · ${result.isosurface.metrics.nonManifoldEdgeCount} non-manifold`} />
                  <DetailRow label="Area" value={formatNumber(result.isosurface.metrics.surfaceArea)} />
                  <DetailRow label="Enclosed volume" value={result.isosurface.metrics.enclosedVolume == null ? "n/a" : formatNumber(result.isosurface.metrics.enclosedVolume)} />
                  <DetailRow label="Watertight" value={result.isosurface.metrics.watertight ? "yes" : "no"} />
                  <DetailRow label="Normals" value={result.isosurface.normalMethod} />
                  <DetailRow label="Timing" value={`${formatNumber(result.isosurface.profile.wallTimeMs, 1)} ms${result.isosurface.profile.cacheHit ? " · cache hit" : ""}`} />
                  <DetailRow label="Transfer" value={formatBytes(result.isosurface.profile.transferredBytes)} />
                  {result.isosurface.warnings.map((warning) => <div key={warning} style={{ color: "#92400e", fontSize: 10 }}>{warning}</div>)}
                </>
              )}
              {!qualification?.showMetrics && <div style={{ color: "#92400e", fontSize: 10 }}>Metrics withheld: {qualification?.reason ?? "Derived evidence unavailable."}</div>}
              {result.staleReason && <div style={{ color: "#92400e", fontSize: 10 }}>{result.staleReason}</div>}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
                <button type="button" onClick={() => onRegenerateDerivedResult(result.id)}>Regenerate</button>
                <button type="button" onClick={() => onBakeDerivedResult(result.id)} disabled={!qualification?.canBake}>Bake snapshot</button>
                <button type="button" onClick={() => onDetachDerivedResult(result.id)} disabled={result.state === "detached"}>Detach</button>
                <button type="button" data-testid="volume-derived-send-mesh" onClick={() => onSendDerivedResultToMesh(result.id)} disabled={!qualification?.canTransfer}>Send to Mesh</button>
                <button type="button" data-testid="volume-derived-send-geometry" onClick={() => onSendDerivedResultToGeometry(result.id)} disabled={!qualification?.canTransfer}>Send to Geometry</button>
                <button type="button" data-testid="volume-derived-open-analysis" onClick={() => onOpenDerivedResultInMeshAnalysis(result.id)} disabled={!qualification?.canTransfer}>Open in Mesh Analysis</button>
                <button type="button" onClick={() => onDeleteDerivedResult(result.id)}>Delete</button>
                <button type="button" onClick={() => onExportDerivedResult(result.id, "json")}>Export JSON</button>
                <button type="button" onClick={() => onExportDerivedResult(result.id, "csv")}>Export CSV</button>
                <button type="button" onClick={() => onExportDerivedResult(result.id, "receipt")}>Receipt</button>
              </div>
            </div>
          ); }) : (
            <div style={{ fontSize: 11, color: "#64748b" }}>No derived isosurface result is active.</div>
          )}
        </div>
      )}

      {activeTab === "reports" && <VolumeReportsPanel volume={volumeObject} store={analysisResultStore}
        threshold={analysisThreshold} isoValue={isoValue} onOpenAnalysis={() => setActiveTab("analysis")}
        onOpenFeature={openReportFeature} resolveArray={resolveReportArray} workspace={{ dataset,
          navigation: { paneIndices, linked: navigationLinked, voxelSnap, orientation: orientationConvention, crosshair, contourEnabled, contourCount },
          pinnedProbes, probeComparison,
          rendering: { mode: renderMode, quality: renderQuality, sampling: textureSampling, transfer: transferFunction,
            window: renderWindow, gradientOpacity, gradientShading, status: directRenderStatus },
          segmentation: { qualification: segmentationQualification, threshold: segmentationThreshold,
            labels: segmentationLabels, statistics: segmentationStats, undoDepth: segmentationHistory.undoDepth, redoDepth: segmentationHistory.redoDepth,
            comparison: labelComparison },
          comparison: { summary: comparisonSummary, alignment: comparisonAlignment, threshold: comparisonThreshold, baselineLabel: comparisonBaselineLabel, error: comparisonError },
          derived: derivedResults, derivedQualifications, diagnostics: computeDiagnostics, definitionError, distanceError,
          history: { ...workspaceHistory, analysisRecords: analysisHistoryCount, comparisonRecords: comparisonHistoryCount, status: persistenceStatus },
          ioStatus, readSdfEvidence: readSdfReportEvidence, view: reportViewSettings,
        }} />}
      {activeTab === "analysis" && (
        <div style={cardStyle} data-testid="volume-analysis-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Volume Analysis</div>
          {analysisPresetControls && <section aria-label="Layer presets" style={{ ...cardStyle, gap: 6 }}>
            <strong style={{ fontSize: 10.5 }}>Layer presets</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 5 }}>
              {volumeAnalysisPresets.map(preset => {
                const linkedContours = preset.id === "linked-contours";
                const supported = gridValid && !definitionError && (linkedContours ? hasContourPlane : canAlignIso);
                const matches = linkedContours
                  ? analysisPresetControls.layout === "slices" && navigationLinked && contourEnabled && reportViewSettings?.windowMode === "auto"
                  : analysisPresetControls.layout === "quad" && analysisThreshold === isoValue;
                const active = supported && matches && pickedPreset?.id === preset.id && pickedPreset.source === presetSource;
                return <button key={preset.id} type="button" aria-pressed={active}
                  data-testid={`volume-analysis-preset-${preset.id}`}
                  disabled={!supported || (!linkedContours && analysisBusy)}
                  onClick={() => {
                    analysisPresetControls.apply(preset.id);
                    setPickedPreset({ id: preset.id, source: presetSource });
                  }}
                  style={{
                    border: `1px solid var(--workspace-control-${active ? "active-" : ""}border)`,
                    background: `var(--workspace-control-${active ? "active-" : ""}bg)`, color: "var(--workspace-control-text)",
                    borderRadius: 7, padding: "6px 7px", display: "grid", gap: 4, textAlign: "left",
                  }}>
                  <strong style={{ fontSize: 10 }}>{preset.label}</strong>
                  <span style={{ fontSize: 9, lineHeight: 1.25 }}>{preset.description}</span>
                </button>;
              })}
            </div>
          </section>}
          <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
            <span>Region threshold</span>
            <input
              aria-label="Volume analysis threshold"
              type="number"
              value={analysisThreshold}
              step="any"
              onChange={(event) => onChangeAnalysisThreshold(Number(event.target.value) || 0)}
              style={{ width: 90 }}
            />
          </label>
          <DetailRow label="Iso level" value={String(isoValue)} />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-run-analysis" onClick={onRunAnalysis} disabled={analysisBusy}>
              Run analysis
            </button>
            <button type="button" data-testid="volume-run-scalar-summary" onClick={onRunScalarSummary} disabled={analysisBusy}>
              Statistics + Iso Counts
            </button>
            {analysisBusy && onCancelAnalysis && <button type="button" data-testid="volume-cancel-analysis" onClick={onCancelAnalysis}>Cancel analysis</button>}
            <button type="button" data-testid="volume-open-reports" onClick={() => setActiveTab("reports")}>Open Reports</button>
            <button type="button" onClick={() => onExportAnalysis("json")} disabled={!analysisSummary}>Export JSON</button>
            <button type="button" onClick={() => onExportAnalysis("csv")} disabled={!analysisSummary}>Export CSV</button>
            <button type="button" onClick={() => onExportAnalysis("receipt")}>Receipt</button>
            {saveThresholdMeasurement && (
              <button type="button" data-testid="volume-save-project-threshold" disabled={saveThresholdMeasurement.disabled}
                onClick={saveThresholdMeasurement.onSave}>Save threshold measurement to Project</button>
            )}
          </div>
          {analysisBusy && <progress aria-label="Volume analysis progress" max={1} value={analysisProgress} style={{width:"100%"}} />}
          {analysisMessage && <div role="status" data-testid="volume-analysis-status" style={{fontSize:11}}>{analysisMessage}</div>}
          {analysisSummary ? (
            <>
              <DetailRow label="Finite / missing" value={`${analysisSummary.statistics.finiteCount.toLocaleString()} / ${analysisSummary.statistics.missingCount.toLocaleString()}`} />
              <DetailRow label="Range" value={`${formatNumber(analysisSummary.statistics.minimum ?? Number.NaN)} … ${formatNumber(analysisSummary.statistics.maximum ?? Number.NaN)}`} />
              <DetailRow label="Mean ± σ" value={`${formatNumber(analysisSummary.statistics.mean ?? Number.NaN)} ± ${formatNumber(analysisSummary.statistics.standardDeviation ?? Number.NaN)}`} />
              <DetailRow label="Percentiles" value={`p05 ${formatNumber(analysisSummary.statistics.percentiles.p05 ?? Number.NaN)} · p50 ${formatNumber(analysisSummary.statistics.percentiles.p50 ?? Number.NaN)} · p95 ${formatNumber(analysisSummary.statistics.percentiles.p95 ?? Number.NaN)}`} />
              <DetailRow label="Derivative method" value={`${analysisSummary.derivatives.method.source} · order ${analysisSummary.derivatives.method.stencilOrder}`} />
              <DetailRow label="Region" value={`${analysisSummary.region.voxelCount.toLocaleString()} voxels · ${formatNumber(analysisSummary.region.physicalVolume)} ${spatial.positionUnits}³`} />
              <DetailRow label="Components" value={analysisSummary.region.components.length} />
              <DetailRow label="Boundary area" value={`${formatNumber(analysisSummary.region.surfaceContactArea)} ${spatial.positionUnits}²`} />
              {analysisSummary.region.boundaryAreas && <>
                <DetailRow label="Against known unselected cells" value={`${formatNumber(analysisSummary.region.boundaryAreas.known)} ${spatial.positionUnits}²`} />
                <DetailRow label="Against missing samples" value={`${formatNumber(analysisSummary.region.boundaryAreas.missing)} ${spatial.positionUnits}²`} />
                <DetailRow label="At loaded grid exterior" value={`${formatNumber(analysisSummary.region.boundaryAreas.exterior)} ${spatial.positionUnits}²`} />
              </>}
              <DetailRow label="Critical candidates" value={analysisSummary.criticalPoints.length} />
              <DetailRow label="Iso crossings" value={analysisSummary.iso.crossingEdgeCount.toLocaleString()} />
              <DetailRow label="Managed fields" value="gradient · magnitude · Hessian · Laplacian · masks" />
              <div style={{ color: "#315d86", fontSize: 10 }}>Dense derived arrays remain in the managed Volume store; this panel keeps only revision-safe handles and summaries.</div>
            </>
          ) : <div style={{ fontSize: 10, color: "#64748b" }}>Run analysis to publish statistics, derivatives, regions, critical candidates, and iso statistics for this revision.</div>}
          <DetailRow label="Result history" value={`${analysisHistoryCount} records`} />
          {scalarSummary && (
            <section aria-label="Statistics + Iso Counts result" data-testid="volume-scalar-summary" style={cardStyle}>
              <div style={{ fontWeight: 850, fontSize: 12 }}>Statistics + Iso Counts</div>
              <DetailRow label="Source" value={scalarSummary.source.identity.label} />
              <DetailRow label="Grid" value={`${scalarSummary.source.dimensions.join(" × ")} · ${scalarSummary.source.scalarType}`} />
              {scalarSummary.source.component && <DetailRow label="Component" value={`${scalarSummary.source.component.index + 1} of ${scalarSummary.source.component.count}`} />}
              {scalarSummary.source.streamedRegion && <DetailRow label="Scope" value="Loaded region only" />}
              <DetailRow label="Iso level" value={String(scalarSummary.iso.isoValue)} />
              <DetailRow label="Finite / missing" value={`${scalarSummary.statistics.finiteCount.toLocaleString()} / ${scalarSummary.statistics.missingCount.toLocaleString()}`} />
              <DetailRow label="Range" value={`${formatNumber(scalarSummary.statistics.minimum ?? Number.NaN)} … ${formatNumber(scalarSummary.statistics.maximum ?? Number.NaN)}`} />
              <DetailRow label="Mean ± σ" value={`${formatNumber(scalarSummary.statistics.mean ?? Number.NaN)} ± ${formatNumber(scalarSummary.statistics.standardDeviation ?? Number.NaN)}`} />
              <DetailRow label="Percentiles" value={`p05 ${formatNumber(scalarSummary.statistics.percentiles.p05 ?? Number.NaN)} · p50 ${formatNumber(scalarSummary.statistics.percentiles.p50 ?? Number.NaN)} · p95 ${formatNumber(scalarSummary.statistics.percentiles.p95 ?? Number.NaN)}`} />
              <DetailRow label="Below / equal / above" value={`${scalarSummary.iso.belowCount.toLocaleString()} / ${scalarSummary.iso.equalCount.toLocaleString()} / ${scalarSummary.iso.aboveCount.toLocaleString()}`} />
              <DetailRow label="Iso crossings" value={scalarSummary.iso.crossingEdgeCount.toLocaleString()} />
              <button type="button" onClick={onExportScalarSummary}>Export statistics and iso counts JSON</button>
            </section>
          )}
        </div>
      )}

      {activeTab === "segmentation" && (
        <div style={cardStyle} data-testid="volume-segmentation-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Masks &amp; Labels</div>
          <div data-testid="volume-segmentation-status" style={{ fontSize: 10, color: segmentationQualification.showValues ? "#166534" : "#92400e" }}>
            {segmentationQualification.status}: {segmentationQualification.reason}
          </div>
          <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
            <span>Threshold</span>
            <input aria-label="Volume segmentation threshold" type="number" step="any" value={segmentationThreshold} onChange={(event) => onChangeSegmentationThreshold(Number(event.target.value) || 0)} style={{ width: 90 }} />
          </label>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-segmentation-preview" onClick={onPreviewSegmentation}>Preview</button>
            <button type="button" data-testid="volume-segmentation-apply" onClick={onApplySegmentation} disabled={!segmentationHasPreview}>Apply</button>
            <button type="button" onClick={onCancelSegmentation} disabled={!segmentationHasPreview}>Cancel</button>
            <button type="button" onClick={onUndoSegmentation} disabled={!segmentationHistory.undoDepth}>Undo</button>
            <button type="button" onClick={onRedoSegmentation} disabled={!segmentationHistory.redoDepth}>Redo</button>
            <button type="button" onClick={() => onExportSegmentation("json")}>Export JSON</button>
            <button type="button" onClick={() => onExportSegmentation("csv")}>Export CSV</button>
            <button type="button" onClick={() => onExportSegmentation("receipt")}>Receipt</button>
          </div>
          <DetailRow label="Categorical sampling" value="nearest-neighbor only" />
          {onCaptureLabels && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" data-testid="volume-labels-capture-a" onClick={onCaptureLabels}
              disabled={segmentationQualification.status !== "current"}>Capture labels A</button>
            <button type="button" data-testid="volume-labels-compare" onClick={onCompareLabels}
              disabled={!labelBaselineAvailable || segmentationQualification.status !== "current"}>Compare labels A/B</button>
          </div>}
          {labelBaselineAvailable && <div style={{ fontSize: 10, color: "#527588" }}>Labels A captured. Apply a new segmentation as B, then compare.</div>}
          {labelComparison && <DetailRow label="Label changes" value={`${labelComparison.changedVoxels.toLocaleString()} / ${labelComparison.totalVoxels.toLocaleString()} voxels · confusion matrix in Reports`} />}
          <DetailRow label="Labels" value={segmentationQualification.showValues ? segmentationLabels.length : "withheld"} />
          <DetailRow label="History buffers" value={`${segmentationHistory.undoDepth} undo · ${segmentationHistory.redoDepth} redo · ${formatBytes(segmentationHistory.ownedBytes)}`} />
          {segmentationBoundaryNotice && <div role={segmentationBoundaryNotice.error ? "alert" : "status"} data-testid="volume-label-boundary-notice">
            {segmentationBoundaryNotice.message}
          </div>}
          {segmentationLabels.length ? segmentationLabels.map((label) => {
            const stats = segmentationQualification.showValues ? segmentationStats.find((entry) => entry.label === label.id) : null;
            return (
              <div key={label.id} data-testid="volume-segmentation-label" style={{ border: "1px solid #d7e2ee", borderRadius: 7, background: "#fff", padding: 7, display: "grid", gap: 5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: label.color, border: "1px solid #64748b" }} />
                  <strong style={{ flex: 1 }}>{label.name}</strong><span>ID {label.id}</span>
                </div>
                {stats && <DetailRow label="Region" value={`${stats.voxelCount.toLocaleString()} voxels · ${formatNumber(stats.physicalVolume)} ${spatial.positionUnits}³`} />}
                <div style={{ display: "flex", gap: 10, fontSize: 10 }}>
                  <label><input type="checkbox" checked={label.visible} disabled={!segmentationQualification.canEdit} onChange={(event) => onUpdateSegmentationLabel(label.id, { visible: event.target.checked })} /> Visible</label>
                  <label><input type="checkbox" checked={label.locked} disabled={!segmentationQualification.canEdit} onChange={(event) => onUpdateSegmentationLabel(label.id, { locked: event.target.checked })} /> Locked</label>
                  {spatial.centering === "cell" && <button type="button" disabled={segmentationQualification.status !== "current"}
                    onClick={() => onExportLabelBoundary(label.id)}>Export boundary OBJ</button>}
                </div>
              </div>
            );
          }) : <div style={{ fontSize: 10, color: "#64748b" }}>Preview a threshold to create deterministic connected-component labels.</div>}
        </div>
      )}

      {activeTab === "io" && (
        <div style={cardStyle} data-testid="volume-scientific-io-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Scientific Volume Import / Export</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-import-scientific" onClick={onImportScientificVolume}>Import…</button>
            <button type="button" onClick={() => onExportScientificVolume("npy")}>Export NPY</button>
            <button type="button" onClick={() => onExportScientificVolume("vti")}>Export VTI</button>
            <button type="button" onClick={() => onExportScientificVolume("raw")}>Export RAW</button>
          </div>
          <DetailRow label="Staged formats" value="RAW + JSON · NPY + JSON · VTI" />
          <DetailRow label="Export metadata" value="spacing · origin · direction · units · missing policy" />
          {dataset.streamed && <DetailRow label="Operation scope" value="Loaded region only" />}
          {dataset.scientific && (
            <>
              <DetailRow label="Imported format" value={dataset.scientific.format.toUpperCase()} />
              <DetailRow label="Source scalar layout" value={`${dataset.scientific.scalarType} × ${dataset.scientific.components}`} />
              {dataset.scientific.components > 1 && <label style={{display:"grid",gap:4,fontSize:11}}>
                Scalar component
                <select aria-label="Volume scalar component" value={dataset.scientific.selectedComponent ?? 0}
                  disabled={!onChangeScientificComponent || !dataset.scientific.sourceValues || !dataset.scientific.metadata}
                  onChange={event=>onChangeScientificComponent?.(Number(event.target.value))}>
                  {Array.from({length:dataset.scientific.components},(_,index)=><option key={index} value={index}>Component {index+1} of {dataset.scientific!.components}</option>)}
                </select>
              </label>}
              <DetailRow label="Scientific export" value={`All ${dataset.scientific.components} original source component${dataset.scientific.components === 1 ? "" : "s"}`} />
              <DetailRow label="External artifact" value={`${dataset.scientific.externalReference.fileName} · ${formatBytes(dataset.scientific.externalReference.byteLength)}`} />
              <DetailRow label="Content reference" value={dataset.scientific.externalReference.contentHash} />
            </>
          )}
          <div aria-live="polite" style={{ color: /failed|error|unsupported/i.test(ioStatus) ? "#b42318" : "#315d86", fontSize: 10 }}>{ioStatus}</div>
          <div style={{ color: "#64748b", fontSize: 10 }}>Only the explicit external reference and content hash enter the workspace model; dense imported bytes are not copied into local storage.</div>
        </div>
      )}

      <VolumeStreamingPanel hidden={activeTab !== "io"} dataset={dataset} onLoad={onLoadStreamedRegion} />
      {activeTab === "compare" && (
        <div style={cardStyle} data-testid="volume-comparison-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Volume Compare</div>
          <div style={{ fontSize: 10, color: "#475569" }}>Capture A, change or import the active Volume, then compare it as B.</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-compare-capture-a" onClick={onCaptureComparisonBaseline}>Capture A</button>
            <button type="button" onClick={onClearComparisonBaseline} disabled={!comparisonBaselineLabel}>Clear A</button>
            <button type="button" data-testid="volume-compare-run" onClick={onRunComparison} disabled={!comparisonBaselineLabel}>Compare A ↔ B</button>
            <button type="button" onClick={() => onExportComparison("json")} disabled={!comparisonSummary}>Export JSON</button>
            <button type="button" onClick={() => onExportComparison("csv")} disabled={!comparisonSummary}>Export CSV</button>
            <button type="button" onClick={() => onExportComparison("receipt")}>Receipt</button>
            <button type="button" onClick={() => setActiveTab("reports")} disabled={!comparisonSummary}>Open Reports</button>
          </div>
          <DetailRow label="Volume A" value={comparisonBaselineLabel ?? "Not captured"} />
          <DetailRow label="Volume B" value={volumeObject.identity.label} />
          <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
            <span>Alignment</span>
            <select aria-label="Volume comparison alignment" value={comparisonAlignment} onChange={(event) => onChangeComparisonAlignment(event.target.value as VolumeAlignmentPolicy)}>
              <option value="exact-grid">Exact grid</option>
              <option value="resample-b-to-a">Resample B → A</option>
              <option value="common-target-grid">Common target (B grid)</option>
              <option value="reject-incompatible">Reject incompatible</option>
            </select>
          </label>
          <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
            <span>View</span>
            <select aria-label="Volume comparison view" value={comparisonView} onChange={(event) => onChangeComparisonView(event.target.value as VolumeComparisonView)}>
              <option value="a-b">A | B</option>
              <option value="a-difference">A | Difference</option>
              <option value="overlay">Overlay</option>
              <option value="checkerboard">Checkerboard</option>
              <option value="synchronized-probe">Synchronized probe</option>
            </select>
          </label>
          <label style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
            <span>Change threshold</span>
            <input type="number" step="any" value={comparisonThreshold} onChange={(event) => onChangeComparisonThreshold(Math.max(0, Number(event.target.value) || 0))} style={{ width: 90 }} />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 10 }}>
            {(Object.keys(comparisonSync) as Array<keyof typeof comparisonSync>).map((key) => (
              <label key={key}><input type="checkbox" checked={comparisonSync[key]} onChange={(event) => onChangeComparisonSync(key, event.target.checked)} /> Sync {key}</label>
            ))}
          </div>
          {comparisonSummary && (
            <div style={{ border: "1px solid #93c5fd", borderRadius: 7, padding: 7, background: "#eff6ff", display: "grid", gap: 5 }}>
              <DetailRow label="Alignment used" value={`${comparisonSummary.provenance.alignmentPolicy} · ${comparisonSummary.provenance.interpolation}`} />
              <DetailRow label="Coordinates" value={`${comparisonSummary.provenance.coordinates.coordinateSystem} · ${comparisonSummary.provenance.coordinates.targetPositionUnits}`} />
              <DetailRow label="Position scale to target" value={`A ×${comparisonSummary.provenance.coordinates.volumeA.scaleToTarget} · B ×${comparisonSummary.provenance.coordinates.volumeB.scaleToTarget}`} />
              <DetailRow label="Scalar units" value={comparisonSummary.provenance.coordinates.valueUnits} />
              <DetailRow label="Finite / missing pairs" value={`${comparisonSummary.metrics.finitePairCount.toLocaleString()} / ${comparisonSummary.metrics.missingPairCount.toLocaleString()}`} />
              <DetailRow label="Pair coverage" value={`${(comparisonSummary.metrics.finitePairFraction * 100).toFixed(2)}% of target voxels`} />
              {comparisonSummary.metrics.unavailableReason && (
                <DetailRow label="Comparison metrics unavailable" value={comparisonSummary.metrics.unavailableReason} />
              )}
              <DetailRow label="Mean signed Δ" value={formatComparisonNumber(comparisonSummary.metrics.signedMeanDifference)} />
              <DetailRow label="Mean |Δ|" value={formatComparisonNumber(comparisonSummary.metrics.absoluteMeanDifference)} />
              <DetailRow label="L1 / L2 / L∞" value={[comparisonSummary.metrics.norms.l1, comparisonSummary.metrics.norms.l2,
                comparisonSummary.metrics.norms.linfinity].map(formatComparisonNumber).join(" / ")} />
              <DetailRow label="RMSE" value={formatComparisonNumber(comparisonSummary.metrics.norms.rmse)} />
              {comparisonSummary.metrics.normsOutsideRange.length > 0 && (
                <DetailRow label="Norms outside Float64 range" value={comparisonSummary.metrics.normsOutsideRange
                  .map(key => VOLUME_COMPARISON_NORM_LABELS[key]).join(", ")} />
              )}
              <DetailRow label="Correlation" value={formatNumber(comparisonSummary.metrics.correlation ?? Number.NaN)} />
              <DetailRow label="Correlation method" value={VOLUME_PEARSON_METHOD_LABEL} />
              {comparisonSummary.provenance.correlation.unavailableReason && (
                <DetailRow label="Correlation unavailable" value={comparisonSummary.provenance.correlation.unavailableReason} />
              )}
              <DetailRow label="Changed voxels" value={comparisonSummary.metrics.changedFraction === null ? "n/a"
                : `${comparisonSummary.metrics.changedVoxelCount.toLocaleString()} · ${(comparisonSummary.metrics.changedFraction * 100).toFixed(2)}% of finite pairs`} />
              <DetailRow label="Unchanged / unpaired voxels" value={`${comparisonSummary.metrics.unchangedVoxelCount.toLocaleString()} / ${comparisonSummary.metrics.missingPairCount.toLocaleString()}`} />
            </div>
          )}
          {comparisonError && <div role="alert" style={{ color: "#b42318", fontSize: 10 }}>{comparisonError}</div>}
          <DetailRow label="Result history" value={`${comparisonHistoryCount} records`} />
          <div style={{ color: "#64748b", fontSize: 10 }}>Scalar difference fields use managed storage. Label maps use exact-grid confusion, Dice, and Jaccard metrics and are never interpolated.</div>
        </div>
      )}

      {activeTab === "sdf" && (
        <div style={cardStyle} data-testid="volume-sdf-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Voxelization &amp; Signed Distance</div>
          {sdfMetadata ? (
            <>
              <DetailRow label="Output" value={sdfMetadata.output} />
              <DetailRow label="Operation" value={sdfMetadata.operation} />
              <DetailRow label="Backend" value={`${sdfMetadata.backend} ${sdfMetadata.backendVersion}`} />
              <DetailRow label="Sources" value={sdfMetadata.sources.map((source) => `${source.label} r${source.revision}`).join(" + ")} />
              <DetailRow label="Sampling" value={sdfMetadata.sampling.dimensions.join(" × ")} />
            </>
          ) : <div style={{ fontSize: 10, color: "#64748b" }}>No sampled distance field is active.</div>}
          {sdfDiagnostics && (
            <div data-testid="volume-sdf-sign-diagnostics" style={{ border: `1px solid ${sdfDiagnostics.reliable ? "#86d5a5" : "#f0b56b"}`, borderRadius: 7, padding: 7, background: sdfDiagnostics.reliable ? "#f0fdf4" : "#fff7ed" }}>
              <DetailRow label="Sign confidence" value={sdfDiagnostics.confidence} />
              <DetailRow label="Watertight" value={sdfDiagnostics.watertight ? "yes" : "no"} />
              <DetailRow label="Orientation" value={sdfDiagnostics.orientation} />
              <DetailRow label="Boundary / non-manifold" value={`${sdfDiagnostics.boundaryEdgeCount} / ${sdfDiagnostics.nonManifoldEdgeCount}`} />
              <div style={{ fontSize: 10, color: sdfDiagnostics.reliable ? "#166534" : "#9a3412" }}>{sdfDiagnostics.message}</div>
            </div>
          )}
          <div data-testid="volume-sdf-sign-status" style={{ color: sdfDiagnostics ? "#166534" : "#92400e", fontSize: 10 }}>{sdfSignEvidenceStatus}</div>
          <label style={{ display: "grid", gap: 4, fontSize: 10 }}>
            Operation
            <select aria-label="SDF operation" value={sdfOperation} onChange={(event) => onChangeSdfOperation(event.target.value as VolumeSdfOperation)}>
              <option value="occupancy">Occupancy voxelization</option>
              <option value="union">Union with current preset</option>
              <option value="intersection">Intersection with current preset</option>
              <option value="subtraction">Subtract current preset</option>
              <option value="offset">Offset</option>
              <option value="shell">Shell</option>
              <option value="smooth-union">Smooth union with current preset</option>
              <option value="reinitialize">Reinitialize signed distance</option>
            </select>
          </label>
          {(sdfOperation === "offset" || sdfOperation === "shell") && (
            <label style={{ display: "grid", gap: 4, fontSize: 10 }}>
              Distance {formatNumber(sdfAmount)}
              <input aria-label="SDF distance" type="range" min={-1} max={1} step={0.01} value={sdfAmount} onChange={(event) => onChangeSdfAmount(Number(event.target.value))} />
            </label>
          )}
          {sdfOperation === "smooth-union" && (
            <label style={{ display: "grid", gap: 4, fontSize: 10 }}>
              Smoothness {formatNumber(sdfSmoothness)}
              <input aria-label="SDF smoothness" type="range" min={0.01} max={1} step={0.01} value={sdfSmoothness} onChange={(event) => onChangeSdfSmoothness(Number(event.target.value))} />
            </label>
          )}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-sdf-preview" onClick={onPreviewSdfOperation} disabled={!sdfMetadata}>Preview</button>
            <button type="button" data-testid="volume-sdf-apply" onClick={onApplySdfOperation} disabled={!sdfPreviewActive}>Apply</button>
            <button type="button" data-testid="volume-sdf-cancel" onClick={onCancelSdfPreview} disabled={!sdfPreviewActive}>Discard preview</button>
            <button type="button" onClick={() => onExportSdfEvidence("json")}>Export JSON</button>
            <button type="button" onClick={() => onExportSdfEvidence("csv")}>Export CSV</button>
            <button type="button" onClick={() => onExportSdfEvidence("receipt")}>Receipt</button>
          </div>
          <div role="status" data-testid="volume-sdf-status" style={{ color: sdfPreviewActive ? "#1d4ed8" : "#475569", fontSize: 10 }}>{sdfStatus}</div>
          {sdfMetadata?.warnings.map((warning) => <div key={warning} style={{ color: "#92400e", fontSize: 10 }}>{warning}</div>)}
        </div>
      )}

      {activeTab === "rendering" && (
        <div style={cardStyle} data-testid="volume-rendering-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Direct Volume Rendering</div>
          <label style={{ display: "grid", gap: 4, fontSize: 10 }}>
            Render mode
            <select data-testid="volume-render-mode" aria-label="Volume render mode" value={renderMode} onChange={(event) => onChangeRenderMode(event.target.value as VolumeRenderMode)}>
              <option value="slice">Slice</option>
              <option value="isosurface">Isosurface</option>
              <option value="mip">MIP</option>
              <option value="minip">MinIP</option>
              <option value="average">Average</option>
              <option value="dvr">DVR</option>
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 10 }}>
            Transfer preset
            <select aria-label="Volume transfer preset" value={transferPresetId} onChange={(event) => onChangeTransferPreset(event.target.value)}>
              {VOLUME_TRANSFER_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
              {transferPresetId === "custom" && <option value="custom">Custom</option>}
            </select>
          </label>
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 800 }}>Color control points</div>
            {transferFunction.colorPoints.map((point, index) => (
              <label key={`color-${index}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 7, fontSize: 10 }}>
                <span>{formatNumber(point.value, 3)}</span>
                <input
                  aria-label={`Transfer color ${index + 1}`}
                  type="color"
                  value={`#${point.color.map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("")}`}
                  onChange={(event) => {
                    const hex = event.target.value;
                    const color: [number, number, number] = [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
                    onChangeTransferFunction({ ...transferFunction, id: "custom", label: "Custom", colorPoints: transferFunction.colorPoints.map((entry, entryIndex) => entryIndex === index ? { ...entry, color } : entry) });
                  }}
                />
              </label>
            ))}
            <div style={{ fontSize: 10, fontWeight: 800 }}>Opacity control points</div>
            {transferFunction.opacityPoints.map((point, index) => (
              <label key={`opacity-${index}`} style={{ display: "grid", gridTemplateColumns: "42px minmax(80px, 1fr) 38px", alignItems: "center", gap: 6, fontSize: 10 }}>
                <span>{formatNumber(point.value, 3)}</span>
                <input
                  aria-label={`Transfer opacity ${index + 1}`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={point.opacity}
                  onChange={(event) => onChangeTransferFunction({ ...transferFunction, id: "custom", label: "Custom", opacityPoints: transferFunction.opacityPoints.map((entry, entryIndex) => entryIndex === index ? { ...entry, opacity: Number(event.target.value) } : entry) })}
                />
                <span>{formatNumber(point.opacity, 2)}</span>
              </label>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 10 }}>Quality<select aria-label="Volume render quality" value={renderQuality} onChange={(event) => onChangeRenderQuality(event.target.value as VolumeRenderQuality)}><option value="interactive">Fast</option><option value="balanced">Balanced</option><option value="full">Full</option></select></label>
            <label style={{ display: "grid", gap: 4, fontSize: 10 }}>Sampling<select aria-label="Volume texture sampling" value={textureSampling} onChange={(event) => onChangeTextureSampling(event.target.value as VolumeTextureSampling)}><option value="nearest">Nearest</option><option value="linear">Linear</option></select></label>
          </div>
          <label style={{ display: "grid", gap: 4, fontSize: 10 }}>
            Gradient opacity {formatNumber(gradientOpacity, 2)}
            <input aria-label="Volume gradient opacity" type="range" min={0} max={1} step={0.05} value={gradientOpacity} onChange={(event) => onChangeGradientOpacity(Number(event.target.value))} />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 10 }}>Window low<input aria-label="Volume render window low" type="number" min={0} max={1} step={0.01} value={renderWindow[0]} onChange={(event) => onChangeRenderWindow([Math.max(0, Math.min(Number(event.target.value), renderWindow[1] - 0.01)), renderWindow[1]])} /></label>
            <label style={{ display: "grid", gap: 4, fontSize: 10 }}>Window high<input aria-label="Volume render window high" type="number" min={0} max={1} step={0.01} value={renderWindow[1]} onChange={(event) => onChangeRenderWindow([renderWindow[0], Math.min(1, Math.max(Number(event.target.value), renderWindow[0] + 0.01))])} /></label>
          </div>
          <DetailRow label="Component" value="Scalar component 1 of 1" />
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10 }}><input type="checkbox" checked={gradientShading} onChange={(event) => onChangeGradientShading(event.target.checked)} />Gradient shading</label>
          {directRenderStatus && (
            <div data-testid="volume-direct-render-status" role="status" style={{ border: `1px solid ${directRenderStatus.state === "ready" ? "#86d5a5" : "#f0b56b"}`, borderRadius: 7, padding: 7, fontSize: 10, color: directRenderStatus.state === "ready" ? "#166534" : "#92400e" }}>
              <strong>{directRenderStatus.state}</strong> · {directRenderStatus.plan.path}<br />{directRenderStatus.message}
            </div>
          )}
        </div>
      )}

      {activeTab === "diagnostics" && (
        <div style={cardStyle} data-testid="volume-diagnostics-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>Diagnostics</div>
          <DetailRow label="Grid" value={gridValid ? "Ready" : "Invalid"} />
          <DetailRow label="Engine" value={`${volumeObject.provenance.engine} ${volumeObject.provenance.engineVersion}`} />
          <DetailRow label="Missing values" value={spatial.missingValuePolicy} />
          <DetailRow label="Dependencies" value={volumeObject.provenance.dependencies.length} />
          <DetailRow label="Distance backend" value={distanceBusy ? "Running" : distanceError ? "Failed" : "Idle"} />
          <DetailRow label="Compute backend" value={computeDiagnostics.backend === "native-worker" ? "Native Web Worker" : computeDiagnostics.backend === "vtk-worker" ? "VTK worker" : "Reviewed CPU fallback"} />
          <DetailRow label="Worker lifecycle" value={computeDiagnostics.lifecycle} />
          <DetailRow label="Worker operation" value={computeDiagnostics.operation ?? "None queued"} />
          <DetailRow label="Progress" value={`${Math.round(computeDiagnostics.progress * 100)}%`} />
          <DetailRow label="Memory guard" value={`${computeDiagnostics.memoryPlan.level} · ${formatBytes(computeDiagnostics.memoryPlan.peakWorkingSetBytes)} peak`} />
          <DetailRow label="Cache" value={`${computeDiagnostics.cacheEntries} entries · ${computeDiagnostics.cacheHits} hits`} />
          {computeDiagnostics.memoryPlan.brickLayout && (
            <DetailRow label="Brick contract" value={`${computeDiagnostics.memoryPlan.brickLayout.brickDimensions.join(" × ")} · halo ${computeDiagnostics.memoryPlan.brickLayout.halo}`} />
          )}
          <div data-testid="volume-compute-diagnostics" style={{ color: computeDiagnostics.lifecycle === "failed" ? "#b42318" : "#315d86", fontSize: 10 }}>
            {computeDiagnostics.message}
          </div>
          {definitionError && <div role="alert" style={{ color: "#b42318", fontSize: 11 }}>{definitionError}</div>}
          {distanceError && <div role="alert" style={{ color: "#b42318", fontSize: 11 }}>{distanceError}</div>}
          {!definitionError && !distanceError && gridValid && (
            <div style={{ color: "#166534", fontSize: 11 }}>Volume definition and sampled payload are valid.</div>
          )}
        </div>
      )}

      {activeTab === "history" && (
        <div style={cardStyle} data-testid="volume-history-card">
          <div style={{ fontWeight: 850, fontSize: 12 }}>History</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <button type="button" data-testid="volume-save-workspace" onClick={onSaveWorkspace}>Save workspace</button>
            <button type="button" data-testid="volume-restore-workspace" onClick={onRestoreWorkspace}>Restore last</button>
            <button type="button" onClick={onUndoWorkspace} disabled={workspaceHistory.undoDepth === 0}>Undo</button>
            <button type="button" onClick={onRedoWorkspace} disabled={workspaceHistory.redoDepth === 0}>Redo</button>
          </div>
          <div role="status" aria-live="polite" style={{ color: /missing|failed|error|relink/i.test(persistenceStatus) ? "#b42318" : "#315d86", fontSize: 10 }}>{persistenceStatus}</div>
          <DetailRow label="Workspace undo / redo" value={`${workspaceHistory.undoDepth} / ${workspaceHistory.redoDepth}`} />
          <DetailRow label="Current object" value={volumeObject.identity.key} />
          <DetailRow label="Created" value={new Date(volumeObject.provenance.createdAt).toLocaleString()} />
          <DetailRow label="Updated" value={new Date(volumeObject.provenance.updatedAt).toLocaleString()} />
          <DetailRow label="Derived results" value={derivedResults.length} />
          <DetailRow label="Analysis records" value={analysisHistoryCount} />
          <DetailRow label="Comparison records" value={comparisonHistoryCount} />
          <DetailRow label="Stale retained" value={derivedResults.filter((result) => result.state === "stale").length} />
        </div>
      )}
      </div>
    </SharedInspectorShell></div>
  );
};
