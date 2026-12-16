import type { VolumeDataset } from "../scene/datasets";
import { viewerSliceData } from "../scene/volume/viewerSliceCache";
import type { AnalysisParameters } from "../analysis/contracts";
import { createResultPublication, type ResultPublication } from "../results/resultPublication";
import { createVolumeAnalysisIdentity } from "./analysis";
import type { VolumeObject, VolumeDerivedResult } from "./contracts";
import type { VolumeDerivedQualification } from "./derivedQualification";
import type { VolumeSegmentationQualification } from "./segmentationQualification";
import type { VolumeLabelDefinition, VolumeLabelStatistics } from "./segmentation";
import { VOLUME_COMPARISON_CHANGE_MASK, VOLUME_COMPARISON_NORM_LABELS, VOLUME_PEARSON_METHOD_LABEL, type VolumeComparisonSummary, type VolumeAlignmentPolicy, type VolumeLabelComparison } from "./comparison";
import { volumeFieldMaps, volumeConfusionMap } from "./volumeVisualReport";
import type { PinnedVolumeProbe, VolumeProbeComparison } from "./probes";
import { isPinnedVolumeProbeStale, volumeProbeGradientLabel } from "./probes";
import type { VolumeComputeDiagnostics } from "./computation";
import type { VolumeDirectRenderStatus, VolumeTransferFunction, VolumeRenderMode,
  VolumeRenderQuality, VolumeTextureSampling } from "./transferFunction";
import type { VolumeReportMeasurement, VolumeScientificReport, VolumeReportArrayResolver } from "./volumeScientificReport";

export type VolumeReportView = "volume" | "field" | "sampling" | "slice" | "rendering" | "sdf" |
  "analysis" | "segmentation" | "compare" | "derived" | "diagnostics" | "io" | "history";
export type VolumeReportViewSettings = {
  layout: string; clipToCrop: boolean; showCropBox: boolean; cropCenter: readonly number[]; cropExtents: readonly number[];
  showStreamlines: boolean; vectorPreset: string; seedCount: number; stepSize: number; maxSteps: number; maxLength: number;
  isoSmoothing: boolean; isoSmoothingIterations: number;
  isoValue?: number; sliceOpacity?: number; windowMode?: string; interpolation?: string; boundaryMode?: string;
};
export type VolumeReportWorkspace = {
  dataset: VolumeDataset;
  navigation: { paneIndices: Record<"x" | "y" | "z", number>; linked: boolean; voxelSnap: boolean;
    orientation: string; crosshair: readonly number[] | null; contourEnabled: boolean; contourCount: number };
  pinnedProbes: readonly PinnedVolumeProbe[]; probeComparison: VolumeProbeComparison | null;
  rendering: { mode: VolumeRenderMode; quality: VolumeRenderQuality; sampling: VolumeTextureSampling;
    transfer: VolumeTransferFunction; window: readonly number[]; gradientOpacity: number; gradientShading: boolean;
    status: VolumeDirectRenderStatus | null };
  segmentation: { qualification: VolumeSegmentationQualification; threshold: number;
    labels: readonly VolumeLabelDefinition[]; statistics: readonly VolumeLabelStatistics[]; undoDepth: number; redoDepth: number;
    comparison?: VolumeLabelComparison | null };
  comparison: { summary: VolumeComparisonSummary | null; alignment: VolumeAlignmentPolicy; threshold: number;
    baselineLabel: string | null; error: string | null };
  derived: readonly VolumeDerivedResult[]; derivedQualifications: Readonly<Record<string, VolumeDerivedQualification>>;
  diagnostics: VolumeComputeDiagnostics; definitionError: string | null; distanceError: string | null;
  history: { undoDepth: number; redoDepth: number; analysisRecords: number; comparisonRecords: number; status: string };
  ioStatus: string; readSdfEvidence?: () => ResultPublication<unknown>; view?: VolumeReportViewSettings;
};
export type VolumeFeatureReport = { id: string; group: string; view: VolumeReportView; report: VolumeScientificReport };
const row = (quantity: string, value: unknown, unit = ""): VolumeReportMeasurement => ({ quantity, value, unit });
const rows = (values: object, unit = "") => Object.entries(values).map(([key, value]) => row(key, value, unit));

/** Captures bounded, qualified summaries only; source grids and managed arrays never enter reports. */
export function createVolumeFeatureReports(volume: VolumeObject, workspace: VolumeReportWorkspace, now = Date.now(), resolveArray?: VolumeReportArrayResolver): VolumeFeatureReport[] {
  const result: VolumeFeatureReport[] = [];
  const identity = createVolumeAnalysisIdentity(volume);
  const live = volume.state === "current";
  const unit = volume.spatial.positionUnits;
  const valueUnit = volume.spatial.valueUnits;
  const add = (id: string, group: string, view: VolumeReportView, title: string, measurements: VolumeReportMeasurement[],
    method: string, options: { status?: string; reason?: string; parameters?: AnalysisParameters; warnings?: string[];
      source?: typeof identity; publication?: ResultPublication<unknown>; recorded?: boolean; updatedAt?: number; backend?: string } = {}) => {
    const source = options.source ?? identity;
    const status = options.status ?? (live ? "current" : "stale");
    const recorded = (options.recorded ?? ["current", "snapshot", "detached"].includes(status)) &&
      (live || status === "snapshot" || status === "detached");
    const reason = options.reason ?? (recorded ? "Captured from the current Volume workspace." : "Current source evidence is unavailable; values are withheld.");
    const values = recorded ? measurements : [];
    const warnings = options.warnings ?? [];
    const independentCheck = "Workspace identities and feature qualifications are checked. Configuration snapshots describe settings; they do not certify numerical accuracy.";
    const publication = options.publication && (recorded || options.publication.assessment.status !== "recorded")
      ? options.publication : createResultPublication({ module: "volume", resultId: `${source.key}:${id}`,
      source: { id: source.volumeId, revision: source.volumeRevision, generation: source.sampledGridRevision,
        hash: source.key === identity.key ? volume.provenance.sampledGridFingerprint : null }, sourceStatus: status,
      status: recorded ? "recorded" : status === "preview" ? "preview" : "withheld", reason,
      recordedClaim: `${title}: captured settings or producer-recorded feature evidence.`, independentCheck,
      summary: recorded ? { measurements: values, method, warnings } : null });
    result.push({ id, group, view, report: {
      schema: "math3d.volume-scientific-report/v1", title, source, qualification: { status, reason },
      result: { key: `${source.key}:${id}`, kind: id, version: 1, state: status, backend: options.backend ?? volume.provenance.engine,
        updatedAt: options.updatedAt ?? now, computeTimeMs: null, parameters: options.parameters ?? {}, dependencies: [], error: null },
      measurements: values, method, warnings, independentCheck: publication.assessment.independentCheck, publication,
    } });
  };
  add("source", "Source & sampling", "volume", "Volume details", [
    row("Representation", volume.representation), row("Source", volume.source.kind), row("Engine version", volume.provenance.engineVersion),
    row("Source dependencies", volume.provenance.dependencies), row("Created", new Date(volume.provenance.createdAt).toISOString()),
  ], "Source identity and provenance snapshot.");
  add("field", "Source & sampling", "field", "Field definition", rows(volume.source), "Recorded field definition; no symbolic proof is implied.");
  add("sampling", "Source & sampling", "sampling", "Sampling and spatial coordinates", [...rows(volume.spatial),
    row("Interpolation", workspace.view?.interpolation ?? "not reported"), row("Boundary mode", workspace.view?.boundaryMode ?? "not reported")],
    "Grid metadata snapshot. Origin, spacing, direction and centering define world coordinates.");
  const navigation = workspace.navigation;
  add("navigation", "Slices & probes", "slice", "Navigation and contours", [...rows(navigation),
    row("Slice opacity", workspace.view?.sliceOpacity ?? null), row("Window mode", workspace.view?.windowMode ?? "not reported")], "Current slice navigation and contour settings snapshot.");
  const sliceRows: VolumeReportMeasurement[] = [];
  if (live) for (const axis of ["x", "y", "z"] as const) {
    const slice = viewerSliceData(workspace.dataset.grid, axis, navigation.paneIndices[axis]);
    sliceRows.push(row(`${axis.toUpperCase()} slice index (zero-based)`, slice.sliceIndex), row(`${axis} dimensions`, [slice.width, slice.height]),
      row(`${axis} finite samples`, slice.stats.finiteCount, "count"));
    for (const key of ["min", "max", "mean", "std", "p02", "p98"] as const) sliceRows.push(row(`${axis} ${key}`, slice.stats[key], valueUnit));
  }
  add("slices", "Slices & probes", "slice", "Orthogonal slice statistics", sliceRows,
    "Recomputed from the current grid at the three recorded pane indices; finite samples only, population standard deviation.",
    { parameters: { ...navigation.paneIndices }, warnings: ["Slice statistics summarize sampled planes, not the entire Volume."] });
  const probes = workspace.pinnedProbes.filter(probe => !isPinnedVolumeProbeStale(probe, volume));
  const probeRows = [row("Current pinned probes", probes.length, "count"), row("Historical probes withheld", workspace.pinnedProbes.length - probes.length, "count")];
  for (const probe of probes.slice(0, 64)) probeRows.push(row(`${probe.name} (${probe.id})`, {
    voxel: probe.voxelIndex, world: probe.world, components: probe.components, gradient: probe.gradient,
    gradientMagnitude: probe.gradientMagnitude, gradientMethod: probe.gradientMethod,
    gradientStatus: volumeProbeGradientLabel[probe.gradientStatus], insideDomain: probe.insideDomain,
  }));
  if (workspace.probeComparison && !isPinnedVolumeProbeStale(workspace.probeComparison.first, volume) &&
    !isPinnedVolumeProbeStale(workspace.probeComparison.second, volume)) probeRows.push(
      row("Probe distance", workspace.probeComparison.worldDistance, unit), row("Probe value delta", workspace.probeComparison.valueDelta, valueUnit),
      row("Probe gradient magnitude delta", workspace.probeComparison.gradientMagnitudeDelta, `${valueUnit}/${unit}`),
      row("Probe gradient comparison status", workspace.probeComparison.gradientMagnitudeDelta === null
        ? "Unavailable (probe gradient missing)" : "Available"));
  add("probes", "Slices & probes", "slice", "Pinned probes and comparison", probeRows,
    "Only probes matching the Volume ID and both source revisions are included.",
    { warnings: probes.length > 64 ? [`${probes.length - 64} current probe details omitted; first 64 shown.`] : [] });
  const render = workspace.rendering;
  add("rendering", "Rendering & extraction", "rendering", "Rendering and transfer colors", [
    row("Render mode", render.mode), row("Quality", render.quality), row("Texture sampling", render.sampling),
    row("Transfer function", render.transfer.label), row("Color points", render.transfer.colorPoints), row("Opacity points", render.transfer.opacityPoints),
    row("Normalized render window", render.window), row("Gradient opacity", render.gradientOpacity), row("Gradient shading", render.gradientShading),
    row("Renderer status", render.status?.state ?? "not reported"), row("Rendering path", render.status?.plan.path ?? "not reported"),
  ], "Display configuration snapshot. Color and opacity transfer points use normalized scalar coordinates.",
  { warnings: render.status && render.status.state !== "ready" ? [render.status.message] : [] });
  if (workspace.view) {
    const view = workspace.view;
    add("crop", "Rendering & extraction", "rendering", "Crop and layout", [row("Layout", view.layout), row("Clip to crop", view.clipToCrop),
      row("Crop box visible", view.showCropBox), row("Crop center", view.cropCenter, unit), row("Crop extents", view.cropExtents, unit)],
    "Current crop and layout snapshot; display clipping does not modify the source grid.");
    add("isosurface-settings", "Rendering & extraction", "derived", "Isosurface display settings", [row("Iso value", view.isoValue ?? null, valueUnit),
      row("Smoothing enabled", view.isoSmoothing), row("Smoothing iterations", view.isoSmoothingIterations, "count")],
    "Isosurface display settings snapshot. Retained extraction measurements carry their own settings and qualification.");
    add("streamlines", "Rendering & extraction", "field", "Vector overlay and streamlines", [row("Enabled", view.showStreamlines),
      row("Vector preset", view.vectorPreset), row("Seeds", view.seedCount, "count"), row("Step size", view.stepSize, unit),
      row("Maximum steps", view.maxSteps, "count"), row("Maximum length", view.maxLength, unit)],
    "Vector overlay integration settings snapshot; trajectories and integration error are not retained in this report.");
  }
  const sdf = workspace.readSdfEvidence?.();
  add("sdf", "SDF & segmentation", "sdf", "SDF and voxelization", sdf?.summary ? rows(sdf.summary as object) : [],
    "Producer distance/occupancy evidence with output-grid and source-mesh qualification.", {
      status: sdf?.assessment.status === "recorded" && live && sdf.source.revision === identity.volumeRevision &&
        sdf.source.generation === identity.sampledGridRevision ? "current" : sdf?.assessment.status === "preview" ? "preview" : "unavailable",
      reason: sdf?.assessment.reason ?? "No qualified SDF evidence is available.", publication: sdf,
      parameters: workspace.dataset.sdf ? { operation: workspace.dataset.sdf.operation, ...workspace.dataset.sdf.parameters } : {},
      warnings: [...(workspace.dataset.sdf?.warnings ?? [])],
    });
  const segmentation = workspace.segmentation;
  const segmentRows = [row("Labels", segmentation.labels.length, "count"), row("Threshold", segmentation.threshold, valueUnit),
    row("Labeled voxels", segmentation.statistics.reduce((sum, stats) => sum + stats.voxelCount, 0), "count")];
  for (const stats of segmentation.statistics.slice(0, 64)) segmentRows.push(row(`Label ${stats.label}`, {
    ...stats, name: segmentation.labels.find(label => label.id === stats.label)?.name,
    color: segmentation.labels.find(label => label.id === stats.label)?.color,
  }));
  add("segmentation", "SDF & segmentation", "segmentation", "Masks and labels", segmentRows,
    "Nearest-neighbor categorical labels; connected-component region measurements and label colors.", {
      status: segmentation.qualification.status, reason: segmentation.qualification.reason,
      recorded: segmentation.qualification.status === "current" && segmentation.qualification.showValues,
      parameters: { threshold: segmentation.threshold }, warnings: ["Region volumes are voxel-grid estimates.",
        ...(segmentation.statistics.length > 64 ? [`${segmentation.statistics.length - 64} label details omitted; totals cover all labels.`] : [])],
    });
  const comparison = workspace.comparison;
  const labelComparison = segmentation.comparison;
  add("segmentation-comparison", "Comparison", "segmentation", "Segmentation A/B comparison", labelComparison ? [
    row("Compared voxels", labelComparison.totalVoxels, "count"), row("Unchanged voxels", labelComparison.unchangedVoxels, "count"),
    row("Changed voxels", labelComparison.changedVoxels, "count"), row("Confusion counts", labelComparison.confusion),
    row("Label overlap", labelComparison.labels),
  ] : [], "Exact-grid categorical comparison of captured labels A and current applied labels B. Background is included; labels are never interpolated.", {
    status: live && segmentation.qualification.status === "current" && labelComparison ? "current" : "unavailable",
    reason: labelComparison ? "Both applied label maps match this source grid." : "Capture labels A in Segmentation, apply labels B, then compare labels.",
  });
  const labelMap = labelComparison && volumeConfusionMap(labelComparison.confusion);
  if (labelMap && result.at(-1)?.report.qualification.status === "current") result.at(-1)!.report.maps = [labelMap];
  const c = comparison.summary;
  const comparisonMatches = !!c && c.provenance.volumeB.id === volume.identity.volumeId &&
    c.provenance.volumeB.volumeRevision === volume.identity.volumeRevision &&
    c.provenance.volumeB.sampledGridRevision === volume.identity.sampledGridRevision &&
    c.provenance.alignmentPolicy === comparison.alignment && c.changeThreshold === comparison.threshold;
  add("comparison", "Comparison", "compare", "Volume A/B comparison", c ? [
    row("Finite pairs", c.metrics.finitePairCount, "count"), row("Missing pairs", c.metrics.missingPairCount, "count"),
    row("Finite pair fraction", c.metrics.finitePairFraction, "dimensionless"),
    ...(c.metrics.unavailableReason ? [row("Comparison metrics unavailable", c.metrics.unavailableReason)] : []),
    row("Mean signed difference", c.metrics.signedMeanDifference, valueUnit), row("Mean absolute difference", c.metrics.absoluteMeanDifference, valueUnit),
    row("Mean relative difference", c.metrics.relativeMeanDifference, "dimensionless"),
    ...Object.entries(c.metrics.norms).map(([name, value]) => row(name, value, valueUnit)),
    ...(c.metrics.normsOutsideRange.length ? [row("Norms outside Float64 range",
      c.metrics.normsOutsideRange.map(key => VOLUME_COMPARISON_NORM_LABELS[key]).join(", "))] : []),
    row("Correlation", c.metrics.correlation, "dimensionless"), row("Correlation method", VOLUME_PEARSON_METHOD_LABEL),
    ...(c.provenance.correlation.unavailableReason ? [row("Correlation unavailable", c.provenance.correlation.unavailableReason)] : []),
    row("Changed voxels", c.metrics.changedVoxelCount, "count"),
    row("Unchanged voxels", c.metrics.unchangedVoxelCount, "count"),
    row("Changed fraction", c.metrics.changedFraction, "dimensionless"), row("Source A", c.provenance.volumeA), row("Source B", c.provenance.volumeB),
    row("Change mask codes", c.provenance.changeMaskCodes),
    row("Alignment", c.provenance.alignmentPolicy), row("Interpolation", c.provenance.interpolation),
    row("Coordinate units and conversion", c.provenance.coordinates), row("Target grid", c.provenance.target),
  ] : [], "Captured A and active B scalar comparison. Source/settings qualification is supplied by the comparison workspace.", {
    status: live && comparisonMatches ? "current" : c ? "stale" : "unavailable",
    parameters: { alignment: comparison.alignment, threshold: comparison.threshold, correlationMethod: c?.provenance.correlation.method ?? null },
    reason: comparison.error ?? (comparisonMatches ? "Both source captures and active comparison settings match." : "Capture a baseline and run Compare for the current sources and settings."),
    warnings: ["Relative differences use |B − A| / max(|A|, ε); resampling can change comparison metrics."],
  });
  const comparisonReport = result.at(-1)!.report;
  if (comparisonReport.qualification.status === "current" && c && resolveArray) {
    const dims = c.provenance.target.dimensions;
    const maps = [];
    if (c.metrics.finitePairCount) {
      const difference = resolveArray(c.fields.signedDifference);
      if (difference) maps.push(...volumeFieldMaps("difference", "Signed difference B − A", difference, dims, valueUnit, null, true));
      if (!difference) comparisonReport.warnings.push("Difference field storage is unavailable.");
    }
    const mask = resolveArray(c.fields.changeMask);
    if (mask) maps.push(...volumeFieldMaps("change-mask", "Change mask", mask, dims, "", null, false, [
      { value: VOLUME_COMPARISON_CHANGE_MASK.unchanged, label: "Unchanged", color: "#167d80" },
      { value: VOLUME_COMPARISON_CHANGE_MASK.changed, label: "Changed", color: "#ba6022" },
      { value: VOLUME_COMPARISON_CHANGE_MASK.unpaired, label: "Unpaired", color: "#d8dee5" },
    ]));
    if (!mask) comparisonReport.warnings.push("Change mask storage is unavailable.");
    if (maps.length) comparisonReport.maps = maps;
  }
  add("derived", "Rendering & extraction", "derived", "Derived surface inventory", [row("Retained results", workspace.derived.length, "count"),
    ...workspace.derived.map(entry => row(entry.label, { id: entry.id, state: workspace.derivedQualifications[entry.id]?.status ?? "unavailable" }))],
  "Retained extraction inventory. Select an individual extraction report for qualified geometry measurements.");
  for (const derived of workspace.derived) {
    const q = workspace.derivedQualifications[derived.id];
    const detached = (derived.state === "snapshot" || derived.state === "detached") && q?.status === derived.state;
    const sourceMatches = live && derived.sourceVolumeId === identity.volumeId && derived.sourceVolumeRevision === identity.volumeRevision &&
      derived.sourceSampledGridRevision === identity.sampledGridRevision;
    const qualified = !!q?.showMetrics && !!derived.isosurface &&
      derived.isosurface.correspondence.sourceSampledGridRevision === derived.sourceSampledGridRevision &&
      (detached || derived.state === "current" && sourceMatches && q.status === "current");
    const derivedUnit = sourceMatches ? unit : "source length unit";
    const source = { ...identity, volumeId: derived.sourceVolumeId, volumeRevision: derived.sourceVolumeRevision,
      label: derived.label, sourceLabel: derived.sourceVolumeId,
      sampledGridRevision: derived.sourceSampledGridRevision, key: `volume-analysis:${derived.sourceVolumeId}@${derived.sourceVolumeRevision}:${derived.sourceSampledGridRevision}`,
      revision: `${derived.sourceVolumeRevision}:${derived.sourceSampledGridRevision}` };
    add(`derived:${derived.id}`, "Rendering & extraction", "derived", `Isosurface · ${derived.label}`,
      derived.isosurface ? [...Object.entries(derived.isosurface.metrics).map(([name, value]) => row(name, value,
        name === "surfaceArea" ? `${derivedUnit}²` : name === "enclosedVolume" ? `${derivedUnit}³` : name === "bounds" ? derivedUnit : "")), row("Profile", derived.isosurface.profile)] : [],
      derived.isosurface ? `${derived.isosurface.algorithm} ${derived.isosurface.algorithmVersion}; normals: ${derived.isosurface.normalMethod}.` : "No retained extraction metadata.", {
        source, status: qualified ? q!.status : q?.status === "current" ? "stale" : q?.status ?? "unavailable", recorded: qualified,
        reason: q?.reason ?? "Geometry or matching extraction metadata is unavailable.", parameters: derived.parameters,
        warnings: [...(derived.isosurface?.warnings ?? []), "Area and volume describe the extracted mesh, not an exact continuum boundary.",
          ...(!sourceMatches ? ["Original length units were not retained with this extraction; current Volume units are not assigned to its historical measurements."] : [])],
        updatedAt: derived.updatedAt, backend: derived.isosurface?.backend,
      });
  }
  const d = workspace.diagnostics;
  add("diagnostics", "Diagnostics & history", "diagnostics", "Compute diagnostics", [
    row("Lifecycle", d.lifecycle), row("Operation", d.operation), row("Backend", d.backend), row("Progress", d.progress),
    row("Memory plan", d.memoryPlan), row("Cache entries", d.cacheEntries, "count"), row("Cache hits", d.cacheHits, "count"), row("Last job profile", d.lastProfile),
  ], "Runtime diagnostics snapshot; last-job timings are not timings for every report.",
  { warnings: [workspace.definitionError, workspace.distanceError, d.message].filter((message): message is string => !!message) });
  add("io", "Import/export", "io", "Scientific import and export", [row("Supported formats", "RAW + JSON, NPY + JSON, VTI"),
    row("Imported artifact", workspace.dataset.scientific?.externalReference ?? "No imported artifact"),
    row("Imported format", workspace.dataset.scientific?.format ?? "Generated field"), row("Status", workspace.ioStatus)],
  "External artifact metadata and supported output formats. Dense source bytes are not embedded and file availability is not rechecked.");
  add("history", "Diagnostics & history", "history", "Workspace history", rows(workspace.history),
    "Current undo/redo depths and retained result counts; history is not a replay log of exported numerical results.");
  return result;
}
