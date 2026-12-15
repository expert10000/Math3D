import { useState, type ReactNode } from "react";
import { SurfaceCurvatureHistogram } from "./SurfaceCurvatureHistogram";
import { paletteCssGradient, type ColorPalette } from "./colorPalette";
import { reportCurvatureRange } from "../surfaceAnalysis/surfaceReportInteraction";
import { prepareSurfaceDefinitionDifferential, type ScientificResult } from "@math3d/core";
import { surfaceSourceFromLegacyDefinition } from "../surfaceAnalysis/surfaceDocumentAdapter";
import { ParametricDifferentialInspector } from "./ParametricDifferentialInspector";
import type {
  CanonicalSurfaceDefinition,
  SurfaceAnalysisPayload,
  SurfaceCurvatureClass,
  SurfaceCurvatureFieldPayload,
  SurfaceLocalProbePayload,
  SurfaceCurveLayersPayload,
  SurfaceFeatureLayersPayload,
  SurfaceChartPayload,
  SurfaceDerivedMeshPayload,
} from "../surfaceAnalysis/contracts";
import type { DerivedSurfaceMeshRecord } from "../surfaceAnalysis/derivedSurfaceMesh";
import type { SurfaceAnalysisResult, SurfaceAnalysisResultStore } from "../surfaceAnalysis/infrastructure";
import { presentSurfaceAnalysisResult } from "../surfaceAnalysis/surfaceResultPresentation";
import type { SurfaceAnalysisExecutionState } from "../surfaceAnalysis/scheduler";
import { SURFACE_ANALYSIS_PRESETS, surfaceAnalysisPresetUnavailableReason, type SurfaceAnalysisPresetLayer } from "../surfaceAnalysis/presets";
import { SurfaceAnalysisContractCard } from "./SurfaceAnalysisContractCard";
import type { SurfaceLayerQualification } from "../surfaceAnalysis/surfaceLayerQualification";
import type { ResultPublication } from "../results/resultPublication";
import { ResultPublicationActions } from "../results/ResultPublicationActions";
import { surfaceCurvatureOperationDescriptor } from "../surfaceAnalysis/surfaceCurvatureOperation";
import type { SurfaceIntegralPayload } from "../surfaceAnalysis/contracts";
import { SurfaceIntegralSummary } from "./SurfaceIntegralSummary";
import { SurfaceConvergencePanel, type SurfaceConvergenceControls } from "./SurfaceConvergencePanel";
import { SurfaceParameterChart, type SurfaceChartControls } from "./SurfaceParameterChart";
import { SurfaceSavedResultsPanel, type SurfaceSavedResultsControls } from "./SurfaceSavedResultsPanel";

export type SurfaceComputationId =
  | "differential-geometry"
  | "curvature-field"
  | "surface-probe"
  | "surface-curves"
  | "surface-features"
  | "chart-diagnostics"
  | "surface-integrals";

export const SURFACE_COMPUTATION_CHOICES: ReadonlyArray<{
  id: SurfaceComputationId;
  label: string;
  description: string;
}> = [
  { id: "differential-geometry", label: "Differential geometry", description: "Derivatives, metric, forms and shape operator" },
  { id: "curvature-field", label: "Curvature", description: "K, H, k1, k2 and principal directions" },
  { id: "surface-probe", label: "Local probe", description: "Inspect one represented Surface point" },
  { id: "surface-curves", label: "Surface curves", description: "Geodesics and principal curvature lines" },
  { id: "surface-features", label: "Features", description: "Ridges, valleys, umbilics and singularities" },
  { id: "chart-diagnostics", label: "Charts", description: "Metric determinant, orientation and distortion" },
  { id: "surface-integrals", label: "Integrals", description: "Area, ∫K dA, ∫H dA and Gauss–Bonnet evidence" },
];

const SURFACE_PRESET_LAYER_LABELS: Readonly<Record<SurfaceAnalysisPresetLayer, string>> = {
  "curvature-field": "Curvature",
  "principal-directions": "Directions",
  "local-probe": "Probe",
  "tangent-frame": "Tangent frame",
  "principal-lines": "Principal lines",
  ridges: "Ridges",
  valleys: "Valleys",
  umbilics: "Umbilics",
  "parabolic-set": "Parabolic set",
  "chart-grid": "Chart grid",
  seams: "Seams",
  orientation: "Orientation",
};

export function SurfaceAnalysisComputationPanel({
  definition,
  selected,
  onSelect,
  configurationOpen,
  onOpenConfiguration,
  derivedMesh,
  derivedMeshLifecycle,
  onOpenDerivedMesh,
  surfaceSourceHandoff,
  curvatureState,
  curvatureExecution,
  scientificResult,
  onComputeCurvature,
  onCancelCurvature,
  probeState,
  onProbeCurrentSample,
  curveLayerState,
  featureLayerState,
  onCollectCurveLayers,
  onCollectFeatureLayers,
  chartState,
  linkedChartAvailable = false,
  parameterChart,
  onComputeChart,
  integralResult,
  integralStatus,
  onComputeIntegrals,
  convergenceControls,
  activePresetId,
  layerPresetSection,
  atlasSection,
  presetStatus,
  onApplyPreset,
  onOpenReport,
}: {
  definition: CanonicalSurfaceDefinition;
  selected: SurfaceComputationId;
  onSelect: (id: SurfaceComputationId) => void;
  configurationOpen: boolean;
  onOpenConfiguration: () => void;
  derivedMesh: { available: boolean; label: string; vertexCount: number; faceCount: number };
  derivedMeshLifecycle?: {
    selected: { id: string; label: string; sourceLabel: string; state: string; sourceRevision: number; meshRevision: number; method: string; backend: string; backendVersion: string | null; variant: string; correspondence: string; mappedVertexCount: number; watertight: boolean | null; boundaryEdgeCount: number | null; staleReason?: string; historyCount: number; geometryAvailable: boolean } | null;
    records: ReadonlyArray<{ id: string; label: string; state: string }>;
    status: string;
    backendAvailability: "ready" | "checking" | "unavailable" | "browser-limited";
    backendAvailabilityMessage: string;
    onSelect: (id: string) => void;
    onRegenerate: () => void;
    onShowLive: () => void;
    onBake: () => void;
    onDetach: () => void;
    onDelete: () => void;
    onOpenSource: () => void;
    onInspect: () => void;
    onMapSourceToMesh: () => void;
    onMapMeshToSource: () => void;
    onRemesh: () => void;
    onRobustMesh: () => void;
  };
  onOpenDerivedMesh: () => void;
  surfaceSourceHandoff?: {
    label: string;
    sourceRevision: number;
    meshState: string;
    meshRevision: number;
    units: string;
    comparisonTarget: string;
    mappedSelectionCount: number;
    patchBounds?: string;
    recorded?: boolean;
    onReturn: () => void;
    vertexProbe?: { disabledReason: string; onProbe: () => void };
  } | null;
  curvatureState?: "unavailable" | "ready" | "computed";
  curvatureExecution?: "idle" | SurfaceAnalysisExecutionState;
  scientificResult?: ScientificResult | null;
  onComputeCurvature?: () => void;
  onCancelCurvature?: () => void;
  probeState?: "unavailable" | "ready" | "active";
  onProbeCurrentSample?: () => void;
  curveLayerState?: "ready" | "collected";
  featureLayerState?: "ready" | "collected";
  onCollectCurveLayers?: () => void;
  onCollectFeatureLayers?: () => void;
  chartState?: "unavailable" | "ready" | "computed";
  linkedChartAvailable?: boolean;
  parameterChart?: { chart: SurfaceChartPayload; controls: SurfaceChartControls } | null;
  onComputeChart?: () => void;
  integralResult?: SurfaceIntegralPayload | null;
  integralStatus?: string;
  onComputeIntegrals?: () => void;
  convergenceControls?: SurfaceConvergenceControls;
  activePresetId?: string | null;
  layerPresetSection?: ReactNode;
  atlasSection?: ReactNode;
  presetStatus?: string;
  onApplyPreset?: (id: string) => void | Promise<void>;
  onOpenReport?: () => void;
}) {
  const domain = definition.domain;
  const domainSummary = domain.kind === "parameter"
    ? `${domain.u.label ?? "u"} [${domain.u.min}, ${domain.u.max}], ${domain.v.label ?? "v"} [${domain.v.min}, ${domain.v.max}]`
    : domain.kind === "graph"
      ? `${domain.x.label ?? "x"} [${domain.x.min}, ${domain.x.max}], ${domain.y.label ?? "y"} [${domain.y.min}, ${domain.y.max}]`
      : domain.kind === "spatial-bounds"
        ? `xyz [${domain.min.join(", ")}] to [${domain.max.join(", ")}]`
        : `${domain.vertexCount.toLocaleString()} vertices, ${domain.faceCount.toLocaleString()} faces`;
  const samplingSummary = [
    definition.sampling.uSegments != null && `u ${definition.sampling.uSegments}`,
    definition.sampling.vSegments != null && `v ${definition.sampling.vSegments}`,
    definition.sampling.resolution != null && `resolution ${definition.sampling.resolution}`,
    definition.sampling.adaptive && "adaptive",
  ].filter(Boolean).join(" · ") || "source mesh";
  return (
    <section data-testid="surface-analysis-computation-panel" style={{ display: "grid", gap: 9 }}>
      <div>
        <div style={{ fontSize: 12, fontWeight: 800, color: "#0f172a" }}>Compute</div>
        <div role="group" aria-label="Surface source and derived representation" data-testid="surface-representation-header"
          style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: 5, padding: "6px 8px", border: "1px solid var(--workspace-control-border)", borderRadius: 7, background: "var(--workspace-section-bg)", fontSize: 10.5, overflowWrap: "anywhere" }}>
          <span data-testid="surface-representation-source"><strong>Source</strong> {definition.identity.label} · {definition.representation} · revision {definition.identity.surfaceRevision}</span>
          <span data-testid="surface-representation-derived"><strong>Derived</strong> {derivedMeshLifecycle?.selected
            ? `${derivedMeshLifecycle.selected.label} · ${derivedMeshLifecycle.selected.state} · mesh revision ${derivedMeshLifecycle.selected.meshRevision} · source revision ${derivedMeshLifecycle.selected.sourceRevision}`
            : derivedMesh.available ? "Live tessellation available · no registered mesh revision" : "No derived mesh registered"}</span>
        </div>
      </div>
      {atlasSection}
      {layerPresetSection ?? <section data-testid="surface-analysis-presets" style={{ border: "1px solid #c7d7ee", borderRadius: 8, background: "var(--workspace-section-bg)", padding: 8, display: "grid", gap: 6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
          <strong style={{ fontSize: 10.5 }}>Layer presets</strong>
          <span style={{ color: "#64748b", fontSize: 9 }}>Current Surface</span>
        </div>
        <div style={{ color: "#64748b", fontSize: 9.5 }}>Build a useful analysis stack without replacing the Surface definition.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 5 }}>
          {SURFACE_ANALYSIS_PRESETS.map((preset) => {
            const unavailable = surfaceAnalysisPresetUnavailableReason(preset, {
              chart: chartState !== "unavailable",
              curvature: curvatureState !== "unavailable",
              linkedChart: linkedChartAvailable,
            });
            const active = !unavailable && preset.id === activePresetId;
            return <button
              key={preset.id}
              type="button"
              data-testid={`surface-analysis-preset-${preset.id}`}
              aria-pressed={active}
              onClick={() => void onApplyPreset?.(preset.id)}
              disabled={!onApplyPreset || !!unavailable}
              title={unavailable ?? preset.description}
              style={{ border: `1px solid ${active ? "var(--workspace-control-active-border)" : "var(--workspace-control-border)"}`, borderRadius: 7, background: active ? "var(--workspace-control-active-bg)" : "var(--workspace-control-bg)", padding: "6px 7px", display: "grid", gap: 4, textAlign: "left", color: "var(--workspace-control-text)" }}
            >
              <strong style={{ fontSize: 10 }}>{preset.label}</strong>
              <span style={{ color: "#64748b", fontSize: 8.75, lineHeight: 1.25 }}>{preset.description}</span>
              {unavailable && <span style={{ fontSize: 8.75 }}>{unavailable}</span>}
              <span style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                {preset.layers.map((layer) => <span key={`${preset.id}-${layer}`} style={{ borderRadius: 999, background: active ? "#dbeafe" : "var(--workspace-chip-bg)", padding: "1px 4px", color: "#475467", fontSize: 8 }}>{SURFACE_PRESET_LAYER_LABELS[layer]}</span>)}
              </span>
            </button>;
          })}
        </div>
        {presetStatus && <div data-testid="surface-analysis-preset-status" role="status" style={{ color: "#475467", fontSize: 9.5 }}>{presetStatus}</div>}
      </section>}
      <button type="button" data-testid="surface-analysis-open-report" onClick={onOpenReport}
        style={{ border: "1px solid #69b5bc", borderRadius: 8, padding: "9px 11px", background: "linear-gradient(110deg, #123650, #0d6871)", color: "#fff", fontSize: 11, fontWeight: 800, textAlign: "left", cursor: "pointer" }}>
        Open Surface Report <span style={{ display: "block", opacity: .8, fontWeight: 500, fontSize: 9.5, marginTop: 2 }}>Linked viewer · curvature · derivatives · features · charts · evidence</span>
      </button>
      {surfaceSourceHandoff && (
        <section data-testid="surface-mesh-source-handoff" style={{ border: "1px solid #86b7fe", borderRadius: 8, background: "#eff6ff", padding: 8, display: "grid", gap: 5 }}>
          <strong style={{ fontSize: 10.5 }}>{surfaceSourceHandoff.recorded ? "From saved Surface report" : "Surface source"}</strong>
          <span style={{ color: "#475467", fontSize: 9.5 }}>{surfaceSourceHandoff.label} · source revision {surfaceSourceHandoff.sourceRevision}</span>
          <span style={{ color: "#475467", fontSize: 9.5 }}>{surfaceSourceHandoff.meshState} · mesh revision {surfaceSourceHandoff.meshRevision} · {surfaceSourceHandoff.units}
            {!surfaceSourceHandoff.recorded && ` · ${surfaceSourceHandoff.mappedSelectionCount} mapped selection`}</span>
          {surfaceSourceHandoff.patchBounds && <span data-testid="surface-mesh-patch-bounds">{surfaceSourceHandoff.patchBounds}</span>}
          {!surfaceSourceHandoff.recorded && <span style={{ color: "#475467", fontSize: 9.5 }}>Comparison target: {surfaceSourceHandoff.comparisonTarget}</span>}
          <button type="button" data-testid="surface-mesh-return-source" onClick={surfaceSourceHandoff.onReturn}>
            {surfaceSourceHandoff.recorded ? "Back to Surface" : "Open Surface Source"}
          </button>
          {surfaceSourceHandoff.vertexProbe && <>
            <button type="button" data-testid="surface-mesh-probe-source-vertex"
              disabled={!!surfaceSourceHandoff.vertexProbe.disabledReason}
              aria-describedby={surfaceSourceHandoff.vertexProbe.disabledReason ? "surface-mesh-probe-availability" : undefined}
              onClick={surfaceSourceHandoff.vertexProbe.onProbe}>
              Probe selected vertex on Surface
            </button>
            {surfaceSourceHandoff.vertexProbe.disabledReason && <span id="surface-mesh-probe-availability" style={{ color: "#475467", fontSize: 9.5 }}>
              {surfaceSourceHandoff.vertexProbe.disabledReason}
            </span>}
          </>}
        </section>
      )}
      {selected === "curvature-field" && (
        <section data-testid="surface-curvature-compute" style={{ border: "1px solid #bfdbfe", borderRadius: 8, background: "#eff6ff", padding: 8, display: "grid", gap: 6 }}>
          <strong style={{ fontSize: 10.5 }}>Canonical Curvature result</strong>
          <span data-testid="surface-discovery-operation" style={{ color: "#475467", fontSize: 9.5 }}>
            {surfaceCurvatureOperationDescriptor.title} · {surfaceCurvatureOperationDescriptor.id} ·
            {surfaceCurvatureOperationDescriptor.requiredCapabilities.length} registered capabilities
          </span>
          <span style={{ color: "#475467", fontSize: 9.5 }}>Publishes K, H, k1, k2, shape index, curvedness, principal directions, masks, regions, statistics and provenance together.</span>
          {scientificResult && <span data-testid="surface-discovery-result" style={{ color: "#475467", fontSize: 9.5 }}>
            {scientificResult.metrics.find(metric => metric.id === "metric.validSamples")?.value} valid samples ·
            {scientificResult.artifacts.length} retained field artifact
          </span>}
          <div data-testid="surface-compute-readiness" style={{ display: "grid", gap: 2, padding: 6, border: "1px solid #bfdbfe", borderRadius: 6, background: "#fff", fontSize: 9.5 }}>
            <strong>Numerical input · {definition.representation}</strong>
            <span>Domain: {domainSummary} · sampling: {samplingSummary}</span>
            <span>Precision: {definition.sampling.tolerance == null ? "no configured tolerance" : `tolerance ${definition.sampling.tolerance}`} · units: {definition.units.length} · frame: {definition.orientation.description}</span>
            <span>Backend: {typeof Worker !== "undefined" ? "Surface Analysis worker supported" : "local sampler"} · {curvatureState === "unavailable" ? "source unavailable" : "ready to compute"}</span>
          </div>
          <span data-testid="surface-curvature-execution-state" style={{ color: curvatureExecution === "failed" ? "#b42318" : "#475467", fontSize: 9.5 }}>Execution: {curvatureExecution ?? "idle"}</span>
          <div style={{ display: "grid", gridTemplateColumns: curvatureExecution === "running" || curvatureExecution === "progressive" || curvatureExecution === "queued" ? "1fr 1fr" : "1fr", gap: 4 }}>
            <button type="button" data-testid="surface-curvature-compute-button" disabled={curvatureState === "unavailable" || curvatureExecution === "running" || curvatureExecution === "progressive" || curvatureExecution === "queued"} onClick={onComputeCurvature}>
              {curvatureExecution === "failed" || curvatureExecution === "cancelled" ? "Retry Curvature" : curvatureState === "computed" ? "Recompute Curvature" : curvatureState === "unavailable" ? "Curvature source unavailable" : "Compute Curvature"}
            </button>
            {(curvatureExecution === "running" || curvatureExecution === "progressive" || curvatureExecution === "queued") && <button type="button" data-testid="surface-curvature-cancel-button" onClick={onCancelCurvature}>Cancel</button>}
          </div>
        </section>
      )}
      {selected === "surface-probe" && (
        <section data-testid="surface-probe-compute" style={{ border: "1px solid #bfdbfe", borderRadius: 8, background: "#eff6ff", padding: 8, display: "grid", gap: 6 }}>
          <strong style={{ fontSize: 10.5 }}>Local differential-geometry probe</strong>
          <span style={{ color: "#475467", fontSize: 9.5 }}>Click a valid Surface point, or start from the current represented sample.</span>
          <button type="button" data-testid="surface-probe-current-sample" disabled={probeState === "unavailable"} onClick={onProbeCurrentSample}>
            {probeState === "active" ? "Probe current sample again" : probeState === "unavailable" ? "Probe source unavailable" : "Probe current sample"}
          </button>
        </section>
      )}
      {(selected === "surface-curves" || selected === "surface-features") && (
        <section data-testid="surface-result-layer-compute" style={{ border: "1px solid #bfdbfe", borderRadius: 8, background: "#eff6ff", padding: 8, display: "grid", gap: 6 }}>
          <strong style={{ fontSize: 10.5 }}>{selected === "surface-curves" ? "Persistent Surface Curves" : "Persistent Surface Features"}</strong>
          <span style={{ color: "#475467", fontSize: 9.5 }}>Collect current computed geometry into revision-safe result layers with independent visibility and lifecycle.</span>
          <button type="button" data-testid={selected === "surface-curves" ? "surface-collect-curve-layers" : "surface-collect-feature-layers"} onClick={selected === "surface-curves" ? onCollectCurveLayers : onCollectFeatureLayers}>
            {(selected === "surface-curves" ? curveLayerState : featureLayerState) === "collected" ? "Recompute current layers" : "Collect current layers"}
          </button>
        </section>
      )}
      {selected === "chart-diagnostics" && (
        <section data-testid="surface-chart-compute" style={{ border: "1px solid #bfdbfe", borderRadius: 8, background: "#eff6ff", padding: 8, display: "grid", gap: 6 }}>
          <strong style={{ fontSize: 10.5 }}>Canonical Chart diagnostics</strong>
          <span style={{ color: "#475467", fontSize: 9.5 }}>Publishes domain bounds, seams, Jacobian rank, orientation, metric determinant, area/angle distortion and linked regions.</span>
          <button type="button" data-testid="surface-chart-compute-button" disabled={chartState === "unavailable"} onClick={onComputeChart}>
            {chartState === "computed" ? "Recompute Chart diagnostics" : chartState === "unavailable" ? "Global chart unavailable" : "Compute Chart diagnostics"}
          </button>
          {parameterChart && <SurfaceParameterChart chart={parameterChart.chart} controls={parameterChart.controls} />}
        </section>
      )}
      {selected === "surface-integrals" && <section data-testid="surface-integrals-compute" style={{ border: "1px solid #9bcdd1", borderRadius: 8, background: "#f0fafa", padding: 8 }}>
        <strong style={{ fontSize: 11 }}>Surface integrals</strong>
        <SurfaceIntegralSummary result={integralResult ?? null} status={integralStatus} lengthUnit={definition.units.length} onCompute={() => onComputeIntegrals?.()} />
        {convergenceControls && <SurfaceConvergencePanel controls={convergenceControls} lengthUnit={definition.units.length} />}
      </section>}
      <div role="group" aria-label="Surface analysis computations" style={{ display: "grid", gap: 4 }}>
        {SURFACE_COMPUTATION_CHOICES.map((choice) => {
          const active = selected === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              data-testid={`surface-computation-${choice.id}`}
              aria-pressed={active}
              onClick={() => onSelect(choice.id)}
              style={{
                display: "grid",
                gap: 1,
                padding: "6px 8px",
                border: `1px solid ${active ? "var(--workspace-control-active-border)" : "var(--workspace-control-border)"}`,
                borderRadius: 7,
                background: active ? "var(--workspace-control-active-bg)" : "var(--workspace-control-bg)",
                color: "var(--workspace-control-text)",
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              <strong style={{ fontSize: 10.5 }}>{choice.label}</strong>
              <span style={{ fontSize: 9.5, color: "#64748b" }}>{choice.description}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        data-testid="surface-analysis-open-configuration"
        aria-controls="surface-analysis-legacy-tools"
        aria-expanded={configurationOpen}
        onClick={onOpenConfiguration}
      >
        Configure selected computation
      </button>
      {!surfaceSourceHandoff && <section
        data-testid="surface-derived-mesh-bridge"
        style={{ border: "1px solid #c7d7ee", borderRadius: 8, background: "var(--workspace-section-bg)", padding: 8, display: "grid", gap: 5 }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <strong style={{ fontSize: 10.5 }}>Derived SurfaceMesh</strong>
          <span style={{ color: derivedMesh.available ? "#15803d" : "#64748b", fontSize: 9.5, fontWeight: 800 }}>
            {derivedMesh.available ? "available" : "not generated"}
          </span>
        </div>
        <div style={{ color: "#475467", fontSize: 9.5 }}>
          {derivedMesh.label} · {derivedMesh.vertexCount.toLocaleString()} V / {derivedMesh.faceCount.toLocaleString()} F
        </div>
        {derivedMeshLifecycle?.records.length ? <label style={{ fontSize: 9.5 }}>Record <select data-testid="surface-derived-mesh-record" value={derivedMeshLifecycle.selected?.id ?? ""} onChange={(event) => derivedMeshLifecycle.onSelect(event.target.value)}>{derivedMeshLifecycle.records.map((record) => <option key={record.id} value={record.id}>{record.label} · {record.state}</option>)}</select></label> : null}
        {derivedMeshLifecycle?.selected && <div data-testid="surface-derived-mesh-provenance" style={{ display: "grid", gap: 2, fontSize: 9.5, color: "#475467" }}>
          <span><strong>{derivedMeshLifecycle.selected.state}</strong> · mesh revision {derivedMeshLifecycle.selected.meshRevision} · source revision {derivedMeshLifecycle.selected.sourceRevision}</span>
          <span>{derivedMeshLifecycle.selected.variant} · {derivedMeshLifecycle.selected.method} · {derivedMeshLifecycle.selected.backend}{derivedMeshLifecycle.selected.backendVersion ? ` v${derivedMeshLifecycle.selected.backendVersion}` : ""}</span>
          <span>Watertight: {derivedMeshLifecycle.selected.watertight == null ? "unknown" : derivedMeshLifecycle.selected.watertight ? "yes" : "no"} · boundary edges: {derivedMeshLifecycle.selected.boundaryEdgeCount?.toLocaleString() ?? "unknown"}</span>
          <span>Mapping: {derivedMeshLifecycle.selected.correspondence} · {derivedMeshLifecycle.selected.mappedVertexCount.toLocaleString()} vertices · {derivedMeshLifecycle.selected.historyCount} history entries</span>
          {derivedMeshLifecycle.selected.staleReason && <span style={{ color: "#9a3412" }}>{derivedMeshLifecycle.selected.staleReason}</span>}
        </div>}
        {derivedMeshLifecycle?.selected && <div data-testid="surface-derived-mesh-handoff-preview" role="status" style={{ display: "grid", gap: 2, padding: 6, border: "1px solid #c7d7ee", borderRadius: 6, background: "#fff", fontSize: 9.5 }}>
          <strong>Before handoff · {derivedMeshLifecycle.selected.label}</strong>
          <span>Source: {derivedMeshLifecycle.selected.sourceLabel} r{derivedMeshLifecycle.selected.sourceRevision} → derived Mesh r{derivedMeshLifecycle.selected.meshRevision} ({derivedMeshLifecycle.selected.state}).</span>
          <span>Bake / Promote creates a separate editable Mesh snapshot with this Surface revision as lineage. Open in Mesh Analysis navigates to the selected Mesh without baking.</span>
          <span style={{ color: derivedMeshLifecycle.selected.geometryAvailable ? "#166534" : "#9a3412" }}>Geometry bytes: {derivedMeshLifecycle.selected.geometryAvailable ? "available for handoff" : "unavailable in this session; regenerate the live tessellation first"}.</span>
        </div>}
        {derivedMeshLifecycle && <>
          <div data-testid="surface-derived-mesh-primary-actions" role="group" aria-label="Surface Mesh workflows" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4 }}>
            <button type="button" data-testid="surface-derived-mesh-live" disabled={!derivedMesh.available} onClick={derivedMeshLifecycle.onShowLive}>Mesh (live)</button>
            <button type="button" data-testid="surface-derived-mesh-bake" disabled={!derivedMeshLifecycle.selected?.geometryAvailable || derivedMeshLifecycle.selected.state === "stale" || derivedMeshLifecycle.selected.sourceRevision !== definition.identity.surfaceRevision} onClick={derivedMeshLifecycle.onBake}>Bake to Mesh</button>
            <button type="button" data-testid="surface-derived-mesh-open-analysis" disabled={!derivedMeshLifecycle.selected?.geometryAvailable || derivedMeshLifecycle.selected.state === "stale"} onClick={onOpenDerivedMesh}>Open in Mesh Analysis</button>
          </div>
          <div style={{ color: "#64748b", fontSize: 9.5 }}>Mesh follows the current Surface. Bake creates an independently editable snapshot. Open sends the selected live or saved mesh to Mesh Analysis.</div>
          <div data-testid="surface-derived-mesh-backend-actions" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 4 }}>
            <button type="button" data-testid="surface-derived-mesh-remesh" disabled={!derivedMeshLifecycle.selected || derivedMeshLifecycle.backendAvailability !== "ready"} onClick={derivedMeshLifecycle.onRemesh}>Remesh</button>
            <button type="button" data-testid="surface-derived-mesh-robust" disabled={!derivedMeshLifecycle.selected || derivedMeshLifecycle.backendAvailability !== "ready"} onClick={derivedMeshLifecycle.onRobustMesh}>Robust Mesh</button>
          </div>
          <div data-testid="surface-derived-mesh-backend-status" style={{ color: derivedMeshLifecycle.backendAvailability === "ready" ? "#166534" : "#9a3412", fontSize: 9.5 }}>
            CGAL backend: {derivedMeshLifecycle.backendAvailability} · {derivedMeshLifecycle.backendAvailabilityMessage} Advanced parameters, logs, validation, and fallback choices stay in Mesh Analysis.
            {derivedMeshLifecycle.backendAvailabilityMessage.includes("Compute access sign-in required.") && <span> <a href="/api/worker/cgal/health" target="_blank" rel="noopener noreferrer">Sign in to compute</a>, then return here. Availability refreshes automatically.</span>}
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <button type="button" data-testid="surface-derived-mesh-regenerate" disabled={!derivedMesh.available} onClick={derivedMeshLifecycle.onRegenerate}>{derivedMeshLifecycle.selected ? "Regenerate" : "Register live mesh"}</button>
            <button type="button" disabled={!derivedMeshLifecycle.selected} onClick={derivedMeshLifecycle.onDetach}>Detach</button>
            <button type="button" disabled={!derivedMeshLifecycle.selected} onClick={derivedMeshLifecycle.onDelete}>Delete</button>
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <button type="button" disabled={!derivedMeshLifecycle.selected} onClick={derivedMeshLifecycle.onOpenSource}>Open Surface source</button>
            <button type="button" data-testid="surface-derived-mesh-inspect" disabled={!derivedMeshLifecycle.selected} onClick={derivedMeshLifecycle.onInspect}>Inspect provenance</button>
            <button type="button" disabled={!derivedMeshLifecycle.selected} onClick={derivedMeshLifecycle.onMapSourceToMesh}>Map source selection</button>
            <button type="button" disabled={!derivedMeshLifecycle.selected} onClick={derivedMeshLifecycle.onMapMeshToSource}>Map mesh selection</button>
          </div>
          <div style={{ color: "#64748b", fontSize: 9.5 }}>{derivedMeshLifecycle.status}</div>
        </>}
        {!derivedMeshLifecycle && <button type="button" onClick={onOpenDerivedMesh}>{derivedMesh.available ? "Open in Mesh Analysis" : "Configure derived mesh"}</button>}
      </section>}
    </section>
  );
}

export type SurfaceCurvatureScalar = "K" | "H" | "k1" | "k2" | "shapeIndex" | "curvedness";

export function SurfaceCurvatureDisplayControls({
  field,
  scalar,
  palette,
  rangeMode,
  visible,
  directionsVisible,
  projected,
  onSelectScalar,
  onSelectPalette,
  onSelectRangeMode,
  onToggleVisible,
  onToggleDirections,
}: {
  field: SurfaceCurvatureFieldPayload;
  scalar: SurfaceCurvatureScalar;
  palette: ColorPalette;
  rangeMode: "automatic" | "percentile" | "symmetric";
  visible: boolean;
  directionsVisible: boolean;
  projected?: boolean;
  onSelectScalar: (scalar: SurfaceCurvatureScalar) => void;
  onSelectPalette: (palette: string) => void;
  onSelectRangeMode: (mode: "automatic" | "percentile" | "symmetric") => void;
  onToggleVisible: () => void;
  onToggleDirections: () => void;
}) {
  const stats = field.statistics[scalar];
  const range = visible ? reportCurvatureRange(field, scalar, rangeMode) : null;
  return (
    <section data-testid="surface-curvature-display-controls" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, padding: "5px 8px", borderBottom: "1px solid #dbe4f0", background: "#f8fbff", fontSize: 10 }}>
      <strong>Curvature</strong>
      <label>Field <select aria-label="Curvature scalar field" value={scalar} onChange={(event) => onSelectScalar(event.target.value as SurfaceCurvatureScalar)}>
        <option value="K">K</option><option value="H">H</option><option value="k1">k1</option><option value="k2">k2</option><option value="shapeIndex">Shape index</option><option value="curvedness">Curvedness</option>
      </select></label>
      <label>Palette <select aria-label="Curvature palette" value={palette} onChange={(event) => onSelectPalette(event.target.value)}>
        <option value="blueRed">Blue / red</option><option value="rainbow">Rainbow</option><option value="grayscale">Grayscale</option><option value="redYellow">Red / yellow</option>
      </select></label>
      <label>Range <select aria-label="Curvature range" value={rangeMode} onChange={(event) => onSelectRangeMode(event.target.value as "automatic" | "percentile" | "symmetric")}>
        <option value="automatic">Auto</option><option value="percentile">5–95%</option><option value="symmetric">Symmetric</option>
      </select></label>
      <button type="button" aria-pressed={visible} onClick={onToggleVisible}>{visible ? "Hide field" : "Show field"}</button>
      <button type="button" aria-pressed={directionsVisible} onClick={onToggleDirections}>{directionsVisible ? "Hide directions" : "Show directions"}</button>
      {range && <div className="surface-analysis-color-key" data-testid="surface-analysis-color-key">
        <span>{range.min.toPrecision(3)}</span>
        <i style={{ backgroundImage: paletteCssGradient(palette, range.min === range.max) }} />
        <span>{range.max.toPrecision(3)} · {field.units[scalar]}</span>
        {projected && <span>Sampled map</span>}
      </div>}
      <span style={{ color: "#64748b" }}>{stats ? `${stats.count.toLocaleString()} valid` : "no valid values"}</span>
    </section>
  );
}

export function SurfaceAnalysisInspectorPanel({
  definition,
  result,
  store,
  preferredTab,
  historyCount,
  savedResultCount,
  savedResults,
  probeRows,
  curvatureActions,
  probeActions,
  layerActions,
  chartActions,
  derivedMeshInspection,
}: {
  definition: CanonicalSurfaceDefinition;
  result: SurfaceAnalysisResult<SurfaceAnalysisPayload> | null;
  store: SurfaceAnalysisResultStore;
  preferredTab?: "result" | "probe";
  historyCount: number;
  savedResultCount: number;
  savedResults?: SurfaceSavedResultsControls;
  probeRows: ReadonlyArray<{ label: string; value: string }>;
  curvatureActions?: {
    selectedField: SurfaceCurvatureScalar;
    visible: boolean;
    compareLabel: string;
    selectedSamples?: Uint8Array | null;
    selectedCount?: number;
    onSelectSamples?: (indices: readonly number[]) => void;
    onClearSelection?: () => void;
    onSelectRegion: (classification: SurfaceCurvatureClass) => void;
    onSave: () => void;
    onCompare: () => void;
    onExport: (format: "json" | "csv") => void;
    publication?: ResultPublication<unknown>;
    onToggleVisible: () => void;
    onRecompute: () => void;
  };
  probeActions?: {
    probe: SurfaceLocalProbePayload;
    angleDeg: number;
    evidenceVisible: boolean;
    compareLabel: string;
    pinned: readonly SurfaceLocalProbePayload[];
    onChangeAngle: (angle: number) => void;
    onToggleEvidence: () => void;
    onPin: () => void;
    onCompare: () => void;
    onCopy: () => void;
    onExport: (format: "json" | "csv") => void;
    publication?: ResultPublication<unknown>;
    onReplay: (probe: SurfaceLocalProbePayload) => void;
  };
  layerActions?: {
    payload: SurfaceCurveLayersPayload | SurfaceFeatureLayersPayload;
    qualification: SurfaceLayerQualification;
    publications: Record<string, ResultPublication<unknown>>;
    compareLabel: string;
    onAction: (layerId: string, action: "toggle" | "select" | "frame" | "save" | "compare" | "export" | "export-csv" | "recompute" | "remove") => void;
  };
  chartActions?: {
    chart: SurfaceChartPayload;
    focusedIndex: number | null;
    onSelectIndex: (index: number) => void;
    onSelectRegion: (region: "degenerate" | "nearDegenerate" | "orientationFlip") => void;
    onToggleOverlay: (kind: "boundary" | "seam" | "orientation-flip" | "degenerate") => void;
    onSave: () => void;
    onExport: (format: "json" | "csv") => void;
    publication?: ResultPublication<unknown>;
    onRecompute: () => void;
  };
  derivedMeshInspection?: { record: DerivedSurfaceMeshRecord; payload: SurfaceDerivedMeshPayload | null };
}) {
  const payloadKind = result?.payload?.data.kind ?? "none";
  const presentation = presentSurfaceAnalysisResult(definition, result, store);
  const warnings = result?.payload?.warnings ?? definition.warnings;
  const curvature = presentation.canUseCurrentValues && result?.payload?.data.kind === "curvature" ? result.payload.data : null;
  const showProbe = preferredTab === "probe" || result?.payload?.data.kind === "local-probe";
  return (
    <section data-testid="surface-analysis-inspector" style={{ display: "grid", gap: 8, marginBottom: 10 }}>
      <SurfaceAnalysisContractCard definition={definition} result={result} historyCount={historyCount} qualification={presentation} />
      {definition.representation==="parametric"&&<ParametricDifferentialInspector key={JSON.stringify([definition.identity.surfaceId,definition.identity.surfaceRevision,definition.fingerprint])}
        prepare={()=>prepareSurfaceDefinitionDifferential(surfaceSourceFromLegacyDefinition(definition),{kind:"surface-definition",id:definition.identity.surfaceId,revision:definition.identity.surfaceRevision,structuralHash:definition.fingerprint})}
        sourceOrientationSign={definition.orientation.convention==="parameter-cross"?definition.orientation.sign:undefined}
        probePoint={presentation.canUseCurrentValues&&probeActions?.probe.domainCoordinate.kind==="uv"?[probeActions.probe.domainCoordinate.u,probeActions.probe.domainCoordinate.v]:undefined}/> }
      <div
        style={{ border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff", padding: 8, fontSize: 10.5 }}
      >
        <div style={{ display: "grid", gap: 4 }}>
            <div data-testid="surface-result-qualification" data-status={presentation.status} style={{ color: presentation.status === "current" ? "#166534" : "#9a3412" }}>
              <strong>{presentation.status}</strong> · {presentation.reason}
            </div>
            <div data-testid="surface-result-claim"><strong>Mathematical claim:</strong> {presentation.claim}</div>
            <div data-testid="surface-result-verification"><strong>Independent check:</strong> {presentation.verification}</div>
            {result?.payload && <div data-testid="surface-result-source"><strong>Recorded source:</strong> {result.identity.surfaceId}@{result.identity.surfaceRevision} · {result.payload.units.length} · {result.payload.method}</div>}
            <div><strong>State:</strong> {result?.state ?? "queued"}</div>
            <div><strong>Result:</strong> {result?.kind ?? "surface-definition"} · {payloadKind}</div>
            <div><strong>Method:</strong> {result?.payload?.method ?? "source-defined"}</div>
            <div><strong>Backend:</strong> {result?.backend ?? "pending"}</div>
            <div><strong>Workspace saved references:</strong> {savedResultCount}</div>
            {result?.computeTimeMs != null && <div><strong>Compute time:</strong> {result.computeTimeMs.toFixed(1)} ms</div>}
            {!presentation.canUseCurrentValues && result?.payload?.data.kind === "curvature" &&
              <div data-testid="surface-curvature-withheld" role="status">Curvature values are withheld until this Surface result is current.</div>}
            {!presentation.canUseCurrentValues && result?.payload?.data.kind === "chart" &&
              <div data-testid="surface-chart-withheld" role="status">Chart values are withheld until this Surface result is current.</div>}
            {curvature && (
              <section data-testid="surface-curvature-result" style={{ display: "grid", gap: 6, marginTop: 5, paddingTop: 7, borderTop: "1px solid #e2e8f0" }}>
                <div><strong>Valid domain:</strong> {curvature.validDomainCount.toLocaleString()} / {curvature.sampleCount.toLocaleString()}</div>
                <div><strong>Units:</strong> K {curvature.units.K}; H/k1/k2 {curvature.units.H}; shape index {curvature.units.shapeIndex}</div>
                {curvatureActions && curvature.statistics[curvatureActions.selectedField] && (() => {
                  const stats = curvature.statistics[curvatureActions.selectedField]!;
                  return <div data-testid="surface-curvature-statistics"><strong>{curvatureActions.selectedField}:</strong> min {stats.min.toPrecision(4)} · max {stats.max.toPrecision(4)} · mean {stats.mean.toPrecision(4)} · RMS {stats.rms.toPrecision(4)} · p05/p95 {stats.p05.toPrecision(4)} / {stats.p95.toPrecision(4)} · extrema #{stats.minIndex}/#{stats.maxIndex}</div>;
                })()}
                {curvatureActions && curvature.statistics[curvatureActions.selectedField] && (
                  <div className="surface-analysis-histogram">
                    <SurfaceCurvatureHistogram field={curvature} scalar={curvatureActions.selectedField} idPrefix="surface-analysis"
                      selection={curvatureActions.selectedSamples} onSelect={curvatureActions.onSelectSamples} />
                    <div className="surface-analysis-histogram-caption">
                      {curvatureActions.onSelectSamples ? "Select a bin to highlight its samples in 3D." : "These samples have no verified viewer mapping."}
                      {!!curvatureActions.selectedCount && <span role="status" data-testid="surface-analysis-bin-selection">
                        {curvatureActions.selectedCount.toLocaleString()} selected <button type="button" onClick={curvatureActions.onClearSelection}>Clear</button>
                      </span>}
                    </div>
                  </div>
                )}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {curvature.regions.filter((region) => region.classification !== "invalid").map((region) => (
                    <button key={region.classification} type="button" disabled={!region.indices.length} onClick={() => curvatureActions?.onSelectRegion(region.classification)}>
                      {region.classification} {region.indices.length.toLocaleString()}
                    </button>
                  ))}
                </div>
                {curvatureActions && <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  <button type="button" onClick={curvatureActions.onSave}>Save</button>
                  <button type="button" onClick={curvatureActions.onCompare}>Compare</button>
                  <button type="button" onClick={curvatureActions.onToggleVisible}>{curvatureActions.visible ? "Hide" : "Show"}</button>
                  <button type="button" onClick={curvatureActions.onRecompute}>Recompute</button>
                  <span style={{ color: "#64748b", alignSelf: "center" }}>{curvatureActions.compareLabel}</span>
                </div>}
                {curvatureActions?.publication && <ResultPublicationActions
                  publication={curvatureActions.publication} onExport={curvatureActions.onExport}
                  jsonLabel="Export JSON" csvLabel="Export CSV" />}
              </section>
            )}
            {layerActions && <SurfaceResultLayersInspector {...layerActions} />}
            {chartActions && <SurfaceChartDiagnosticsInspector {...chartActions} />}
            {derivedMeshInspection && <SurfaceDerivedMeshInspector {...derivedMeshInspection} />}
            {!!warnings.length && <div style={{ color: "#9a3412" }}>{warnings.join(" · ")}</div>}
        </div>
        {showProbe && !presentation.canUseCurrentValues && result?.payload?.data.kind === "local-probe" &&
          <div data-testid="surface-probe-withheld" role="status">Probe values are withheld until this Surface result is current.</div>}
        {showProbe && presentation.canUseCurrentValues && (probeActions ? (
          <SurfaceLocalProbeInspector {...probeActions} />
        ) : (
          probeRows.length ? (
            <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "4px 8px" }}>
              {probeRows.map((row) => (
                <div key={row.label} style={{ display: "contents" }}><strong>{row.label}</strong><span>{row.value}</span></div>
              ))}
            </div>
          ) : <div style={{ color: "#64748b" }}>Enable Probe and click the Surface to inspect local values.</div>
        ))}
        <details>
          <summary>Provenance</summary>
          <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
            <div><strong>Surface:</strong> {definition.identity.surfaceId}@{definition.identity.surfaceRevision}</div>
            <div><strong>Representation:</strong> {definition.representation}</div>
            <div><strong>Orientation:</strong> {definition.orientation.convention} ({definition.orientation.sign > 0 ? "+" : "−"})</div>
            <div><strong>Units:</strong> {definition.units.length}; angles {definition.units.angle}</div>
            <div><strong>Dependencies:</strong> {result?.dependencies.length ?? 0}</div>
          </div>
        </details>
        <details>
          <summary>History</summary>
          <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
            <div><strong>{historyCount}</strong> revision-safe computation {historyCount === 1 ? "record" : "records"} in shared history.</div>
            <div><strong>{savedResultCount}</strong> saved result {savedResultCount === 1 ? "reference" : "references"} in the Surface workspace.</div>
          </div>
        </details>
        {savedResults && <SurfaceSavedResultsPanel definition={definition} store={store} {...savedResults} />}
      </div>
    </section>
  );
}

function SurfaceDerivedMeshInspector({ record, payload }: NonNullable<Parameters<typeof SurfaceAnalysisInspectorPanel>[0]["derivedMeshInspection"]>) {
  const identity = record.identity;
  return <section data-testid="surface-derived-mesh-inspector" style={{ display: "grid", gap: 5, marginTop: 6, paddingTop: 7, borderTop: "1px solid #e2e8f0" }}>
    <strong>{record.label}</strong>
    <div><strong>State:</strong> {identity.state} · mesh {identity.meshId}@{identity.meshRevision}</div>
    <div><strong>Source:</strong> {identity.source.surfaceId}@{identity.source.surfaceRevision} · {identity.sourceRepresentation}</div>
    <div><strong>Tessellation:</strong> {identity.tessellation.method} · {JSON.stringify(identity.tessellation.settings)}</div>
    <div><strong>Backend:</strong> {identity.backend.id}{identity.backend.version ? ` ${identity.backend.version}` : ""}</div>
    <div><strong>Created:</strong> {new Date(identity.createdAt).toISOString()}</div>
    <div><strong>Geometry:</strong> {record.vertexCount.toLocaleString()} vertices · {record.faceCount.toLocaleString()} faces</div>
    <div><strong>Correspondence:</strong> {record.correspondence.kind} · {record.correspondence.state} · {record.correspondence.mappedVertexCount.toLocaleString()}/{record.correspondence.vertexCount.toLocaleString()} mapped · confidence {record.correspondence.meanConfidence?.toPrecision(4) ?? "undefined"}</div>
    <div style={{ color: "#64748b" }}>{record.correspondence.explanation}</div>
    {identity.staleReason && <div style={{ color: "#9a3412" }}><strong>Stale:</strong> {identity.staleReason}</div>}
    <details open><summary>Regeneration history ({record.history.length})</summary>{record.history.map((entry) => <div key={entry.id}>{entry.action} · mesh r{entry.meshRevision} · source r{entry.sourceRevision} · {entry.detail}</div>)}</details>
    {payload && <div>Live payload correspondence: {payload.correspondence.kind} · {payload.correspondence.state} · {payload.correspondence.mappedVertexCount.toLocaleString()} mapped vertices.</div>}
  </section>;
}

function SurfaceChartDiagnosticsInspector({ chart, focusedIndex, onSelectIndex, onSelectRegion, onToggleOverlay, onSave, onExport, onRecompute, publication }: NonNullable<Parameters<typeof SurfaceAnalysisInspectorPanel>[0]["chartActions"]>) {
  const width = 220; const height = 130;
  const uSpan = Math.max(1e-12, chart.domain.u.max - chart.domain.u.min);
  const vSpan = Math.max(1e-12, chart.domain.v.max - chart.domain.v.min);
  const sampleStride = Math.max(1, Math.ceil(chart.sampleCount / 300));
  const samples = Array.from({ length: chart.sampleCount }, (_, index) => index).filter((index) => index % sampleStride === 0);
  const formatStats = (key: keyof SurfaceChartPayload["statistics"]) => {
    const value = chart.statistics[key];
    return value ? `${value.min.toPrecision(4)} … ${value.max.toPrecision(4)} · mean ${value.mean.toPrecision(4)}` : "undefined";
  };
  return (
    <section data-testid="surface-chart-result" style={{ display: "grid", gap: 6, marginTop: 6, paddingTop: 7, borderTop: "1px solid #e2e8f0" }}>
      <strong>Chart diagnostics · {chart.sampleCount.toLocaleString()} samples</strong>
      <div>Domain: {chart.domain.u.label ?? "u"} [{chart.domain.u.min.toPrecision(4)}, {chart.domain.u.max.toPrecision(4)}] · {chart.domain.v.label ?? "v"} [{chart.domain.v.min.toPrecision(4)}, {chart.domain.v.max.toPrecision(4)}]</div>
      <div>Periodic seams: {chart.domain.periodicSeams.length ? chart.domain.periodicSeams.join(", ") : "none"} · atlas contract v{chart.atlas.version}</div>
      <div data-testid="surface-chart-metric-statistics"><strong>det(g):</strong> {formatStats("metricDeterminant")}<br/><strong>√det(g):</strong> {formatStats("areaScale")}<br/><strong>Area distortion:</strong> {formatStats("areaDistortion")}<br/><strong>Angle distortion:</strong> {formatStats("angleDistortion")}</div>
      <div style={{ color: "#64748b" }}>Reference: {chart.references.area}; {chart.references.angle}.</div>
      <svg data-testid="surface-chart-domain-view" role="img" aria-label="Parameter-domain diagnostic view" viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", maxWidth: width, border: "1px solid #dbe4f0", borderRadius: 6, background: "#f8fbff" }}>
        <rect x="4" y="4" width={width - 8} height={height - 8} fill="none" stroke="#94a3b8" />
        {samples.map((index) => {
          const u = chart.parameterCoordinates[index * 2]; const v = chart.parameterCoordinates[index * 2 + 1];
          const x = 4 + (width - 8) * (u - chart.domain.u.min) / uSpan;
          const y = height - 4 - (height - 8) * (v - chart.domain.v.min) / vSpan;
          const fill = chart.degeneracyMask[index] ? "#dc2626" : chart.orientationFlipMask[index] ? "#f59e0b" : chart.nearDegeneracyMask[index] ? "#a855f7" : "#2563eb";
          return <circle key={index} data-sample-index={index} cx={x} cy={y} r={focusedIndex === index ? 3.4 : 1.8} fill={fill} onClick={() => onSelectIndex(index)} style={{ cursor: "pointer" }} />;
        })}
      </svg>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        <button type="button" disabled={!chart.regions.degenerate.length} onClick={() => onSelectRegion("degenerate")}>Degenerate {chart.regions.degenerate.length}</button>
        <button type="button" disabled={!chart.regions.nearDegenerate.length} onClick={() => onSelectRegion("nearDegenerate")}>Near-degenerate {chart.regions.nearDegenerate.length}</button>
        <button type="button" disabled={!chart.regions.orientationFlip.length} onClick={() => onSelectRegion("orientationFlip")}>Orientation flips {chart.regions.orientationFlip.length}</button>
      </div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {chart.overlays.map((overlay) => <button key={overlay.kind} type="button" aria-pressed={overlay.visible} onClick={() => onToggleOverlay(overlay.kind)}>{overlay.visible ? "Hide" : "Show"} {overlay.label}</button>)}
      </div>
      {publication && <ResultPublicationActions publication={publication} onExport={onExport}
        jsonLabel="Export JSON" csvLabel="Export CSV" />}
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}><button type="button" onClick={onSave}>Save</button>
        {!publication && <button type="button" onClick={() => onExport("json")}>Export JSON</button>}
        <button type="button" onClick={onRecompute}>Recompute</button></div>
    </section>
  );
}

function SurfaceResultLayersInspector({ payload, qualification, publications, compareLabel, onAction }: NonNullable<Parameters<typeof SurfaceAnalysisInspectorPanel>[0]["layerActions"]>) {
  return (
    <section data-testid="surface-result-layers" style={{ display: "grid", gap: 6, marginTop: 6, paddingTop: 7, borderTop: "1px solid #e2e8f0" }}>
      <strong>{payload.kind === "curve-layers" ? "Surface Curves" : "Surface Features"} · {payload.layers.length} layers</strong>
      <div data-testid="surface-layer-qualification" data-status={qualification.status} style={{ color: qualification.status === "current" ? "#166534" : "#9a3412" }}>
        <strong>{qualification.status}</strong> · {qualification.reason}
      </div>
      <div data-testid="surface-layer-claim"><strong>Mathematical claim:</strong> {qualification.claim}</div>
      <div data-testid="surface-layer-verification"><strong>Independent check:</strong> {qualification.verification}</div>
      {payload.layers.map((layer) => {
        const statistics = layer.statistics;
        const statisticsLabel = "totalLength" in statistics
          ? `${statistics.curveCount} curves · ${statistics.pointCount} points · length ${statistics.totalLength.toPrecision(4)}`
          : `${statistics.pointCount} points · ${statistics.curveCount} curves · confidence ${statistics.meanConfidence?.toPrecision(3) ?? "undefined"}`;
        return <article key={layer.layerId} data-testid={`surface-result-layer-${layer.layerKind}`} style={{ border: `1px solid ${layer.selected ? "#60a5fa" : "#dbe4f0"}`, borderRadius: 7, padding: 6, display: "grid", gap: 4 }}>
          <div><strong>{layer.label}</strong> · {layer.state} · {layer.method} · revision {layer.identity.surfaceRevision}</div>
          <div style={{ color: "#475467" }}>{qualification.canUseCurrentActions ? statisticsLabel : "Layer geometry and statistics withheld until the source is current."}</div>
          <div style={{ color: "#64748b" }}>Seed: {layer.selectionSource.kind}{layer.selectionSource.references.length ? ` (${layer.selectionSource.references.join(", ")})` : ""} · boundary: {layer.policy.boundaryBehavior}</div>
          {!!layer.warnings.length && <div style={{ color: "#9a3412" }}>{layer.warnings.join(" · ")}</div>}
          <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
            <button type="button" disabled={!qualification.canUseCurrentActions} onClick={() => onAction(layer.layerId, "toggle")}>{layer.visible ? "Hide" : "Show"}</button>
            <button type="button" disabled={!qualification.canUseCurrentActions || layer.state !== "ready"} onClick={() => onAction(layer.layerId, "select")}>Select</button>
            <button type="button" disabled={!qualification.canUseCurrentActions || layer.state !== "ready"} onClick={() => onAction(layer.layerId, "frame")}>Frame</button>
            <button type="button" disabled={!qualification.canUseCurrentActions} onClick={() => onAction(layer.layerId, "save")}>Save</button>
            <button type="button" disabled={!qualification.canUseCurrentActions} onClick={() => onAction(layer.layerId, "compare")}>Compare</button>
            <button type="button" onClick={() => onAction(layer.layerId, "recompute")}>Recompute</button>
            <button type="button" disabled={!qualification.canUseCurrentActions} onClick={() => onAction(layer.layerId, "remove")}>Remove</button>
          </div>
          {publications[layer.layerId] && <ResultPublicationActions publication={publications[layer.layerId]}
            onExport={format => onAction(layer.layerId, format === "json" ? "export" : "export-csv")}
            jsonLabel="Export" csvLabel="Export CSV" />}
        </article>;
      })}
      <div style={{ color: "#64748b" }}>{compareLabel}</div>
    </section>
  );
}

const fmtProbe = (value: number | null, digits = 5) => value == null || !Number.isFinite(value) ? "undefined" : value.toPrecision(digits);
const fmtProbeVec = (value: readonly number[] | null) => value ? `(${value.map((entry) => fmtProbe(entry, 4)).join(", ")})` : "undefined";

function SurfaceLocalProbeInspector({
  probe,
  angleDeg,
  evidenceVisible,
  compareLabel,
  pinned,
  onChangeAngle,
  onToggleEvidence,
  onPin,
  onCompare,
  onCopy,
  onExport,
  publication,
  onReplay,
}: NonNullable<Parameters<typeof SurfaceAnalysisInspectorPanel>[0]["probeActions"]>) {
  const I = probe.firstFundamentalForm;
  const II = probe.secondFundamentalForm;
  const [d1, d2] = probe.principalDirections ?? [null, null];
  const missing = Object.entries(probe.missing);
  return (
    <div data-testid="surface-local-probe-result" style={{ display: "grid", gap: 7 }}>
      <div><strong>{probe.probeId}</strong> · {probe.classification} · {probe.valid ? "valid" : "invalid"}</div>
      <div><strong>Position:</strong> {fmtProbeVec(probe.position)}</div>
      <div><strong>Domain:</strong> {probe.domainCoordinate.kind === "uv" ? `(u,v) = (${fmtProbe(probe.domainCoordinate.u)}, ${fmtProbe(probe.domainCoordinate.v)})` : probe.domainCoordinate.kind === "xy" ? `(x,y) = (${fmtProbe(probe.domainCoordinate.x)}, ${fmtProbe(probe.domainCoordinate.y)})` : probe.domainCoordinate.kind === "mesh" ? `mesh vertex ${probe.domainCoordinate.vertexIndex ?? "undefined"}, face ${probe.domainCoordinate.faceIndex ?? "undefined"}` : "world coordinate"}</div>
      <div><strong>Normal:</strong> {fmtProbeVec(probe.normal)}</div>
      <div><strong>Tangent basis:</strong> {probe.tangentBasis ? `${fmtProbeVec(probe.tangentBasis[0])}; ${fmtProbeVec(probe.tangentBasis[1])}` : "undefined"}</div>
      <div><strong>I = (E,F,G):</strong> {fmtProbeVec(I)}</div>
      <div><strong>II = (L,M,N):</strong> {fmtProbeVec(II)}</div>
      <div><strong>K / H:</strong> {fmtProbe(probe.gaussianCurvature)} / {fmtProbe(probe.meanCurvature)}</div>
      <div><strong>k1 / k2:</strong> {probe.principalCurvatures ? `${fmtProbe(probe.principalCurvatures[0])} / ${fmtProbe(probe.principalCurvatures[1])}` : "undefined"}</div>
      <div><strong>d1 / d2:</strong> {fmtProbeVec(d1)} / {fmtProbeVec(d2)}</div>
      <div><strong>Shape index / curvedness:</strong> {fmtProbe(probe.shapeIndex)} / {fmtProbe(probe.curvedness)}</div>
      <label>Normal-curvature angle θ = {Math.round(angleDeg)}°
        <input data-testid="surface-probe-angle" type="range" min={0} max={180} step={1} value={angleDeg} onChange={(event) => onChangeAngle(Number(event.target.value))} />
      </label>
      <div data-testid="surface-probe-normal-curvature"><strong>Euler:</strong> {probe.normalCurvature.formula} = {fmtProbe(probe.normalCurvature.value)}</div>
      <div><strong>Direction:</strong> {fmtProbeVec(probe.normalCurvature.direction)}</div>
      <button type="button" aria-pressed={evidenceVisible} onClick={onToggleEvidence}>{evidenceVisible ? "Hide probe evidence" : "Show probe evidence"}</button>
      <div style={{ color: "#475467" }}>Evidence: tangent plane {probe.evidence.tangentPlane ? "ready" : "undefined"}; normal {probe.evidence.normal ? "ready" : "undefined"}; principal axes {probe.evidence.principalAxes ? "ready" : "undefined"}; normal section {probe.evidence.normalSection ? "ready" : "undefined"}; osculating circle {probe.evidence.osculatingCircle ? "ready" : "undefined"}.</div>
      {!!missing.length && <details><summary>Undefined quantities ({missing.length})</summary>{missing.map(([key, reason]) => <div key={key}><strong>{key}:</strong> {reason}</div>)}</details>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        <button type="button" onClick={onPin}>Pin probe</button><button type="button" onClick={onCompare}>Compare</button><button type="button" onClick={onCopy}>Copy</button>
      </div>
      {publication && <ResultPublicationActions publication={publication} onExport={onExport}
        jsonLabel="Export JSON" csvLabel="Export CSV" />}
      <div style={{ color: "#64748b" }}>{compareLabel}</div>
      {!!pinned.length && <details open><summary>Pinned probes ({pinned.length})</summary>{pinned.map((entry) => <button key={entry.probeId} type="button" onClick={() => onReplay(entry)}>Replay {entry.probeId}</button>)}</details>}
    </div>
  );
}
