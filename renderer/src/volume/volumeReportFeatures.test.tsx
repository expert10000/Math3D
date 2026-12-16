import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { adaptDenseGridVolume, createVolumeDerivedResult } from "./infrastructure";
import { createVolumeFeatureReports, type VolumeReportWorkspace } from "./volumeReportFeatures";
import { createVolumeMemoryPlan } from "./computation";
import { VOLUME_TRANSFER_PRESETS } from "./transferFunction";
import { createVolumeAnalysisResultStore } from "./analysis";
import { volumeScientificReportCsv, volumeScientificReportHtml } from "./volumeScientificReport";
import { createPinnedVolumeProbe, readVolumeProbe } from "./probes";
import { compareVolumes } from "./comparison";
import { createVolumeTypedArrayStore } from "./typedArrayStore";
import { createResultPublication } from "../results/resultPublication";
import { VolumeReportsPanel } from "../components/VolumeReportsPanel";

const grid = { dims: [4, 4, 4] as [number, number, number], scalars: Float32Array.from({ length: 64 }, (_, i) => i), spacing: [1, 1, 1] as [number, number, number] };
const dataset = { kind: "volume" as const, grid };
const volume = adaptDenseGridVolume({ id: "features", label: "Features", sourceLabel: "fixture", dataset, grid, tracker: new Map(), now: 1 });
const workspace = (): VolumeReportWorkspace => ({ dataset,
  navigation: { paneIndices: { x: 1, y: 1, z: 1 }, linked: true, voxelSnap: true, orientation: "scientific", crosshair: [1, 1, 1], contourEnabled: true, contourCount: 6 },
  pinnedProbes: [], probeComparison: null,
  rendering: { mode: "dvr", quality: "balanced", sampling: "linear", transfer: VOLUME_TRANSFER_PRESETS[0], window: [0, 1], gradientOpacity: 0, gradientShading: true, status: null },
  segmentation: { qualification: { status: "unavailable", reason: "Not computed", showValues: false, canApply: false, canEdit: false }, threshold: 10, labels: [], statistics: [], undoDepth: 0, redoDepth: 0 },
  comparison: { summary: null, baselineLabel: null, alignment: "exact-grid", threshold: 0, error: null },
  derived: [], derivedQualifications: {},
  diagnostics: { lifecycle: "idle", operation: null, backend: "native-worker", progress: 0, memoryPlan: createVolumeMemoryPlan("histogram", grid.dims, grid.scalars.byteLength), cacheEntries: 0, cacheHits: 0, lastProfile: null, message: "Ready" },
  definitionError: null, distanceError: null, ioStatus: "Ready",
  history: { undoDepth: 0, redoDepth: 0, analysisRecords: 0, comparisonRecords: 0, status: "Ready" },
  view: { layout: "quad", clipToCrop: false, showCropBox: true, cropCenter: [1, 1, 1], cropExtents: [2, 2, 2],
    showStreamlines: true, vectorPreset: "vortex", seedCount: 8, stepSize: 0.1, maxSteps: 100, maxLength: 10, isoSmoothing: false, isoSmoothingIterations: 20 },
});
const reports = (context = workspace(), source = volume) => createVolumeFeatureReports(source, context, 2);
const find = (id: string, context = workspace(), source = volume) => reports(context, source).find(entry => entry.id === id)!.report;

describe("all Volume feature reports", () => {
  it("includes difference and change-mask maps only while source and settings match", () => {
    const context = workspace(); const arrays = createVolumeTypedArrayStore();
    const baselineGrid = { ...grid, scalars: grid.scalars.map(value => value - 2) };
    const baseline = adaptDenseGridVolume({ id: "baseline", label: "A", sourceLabel: "fixture", dataset: { kind: "volume", grid: baselineGrid }, grid: baselineGrid, tracker: new Map() });
    context.comparison.summary = compareVolumes({ a: { volume: baseline, grid: baselineGrid }, b: { volume, grid }, alignment: "exact-grid", store: arrays });
    const build = () => createVolumeFeatureReports(volume, context, 10, ref => arrays.get(ref)).find(entry => entry.id === "comparison")!.report;
    const report = build();
    const differenceMaps = report.maps?.filter(map => map.id.startsWith("difference-")) ?? [];
    const changeMaps = report.maps?.filter(map => map.id.startsWith("change-mask-")) ?? [];
    expect(differenceMaps).toHaveLength(3);
    expect(changeMaps).toHaveLength(3);
    expect(differenceMaps[0].values.every(value => value === 2)).toBe(true);
    expect(changeMaps[0].values.every(value => value === 1)).toBe(true);
    expect(report.measurements).toContainEqual({ quantity: "Correlation", value: 1, unit: "dimensionless" });
    expect(report.result.parameters.correlationMethod).toBe("centered-scaled-pearson");
    context.comparison.threshold = 1;
    expect(build().maps).toBeUndefined();
  });
  it("records why correlation is unavailable in the comparison report", () => {
    const context = workspace();
    const baselineGrid = { ...grid, scalars: new Float32Array(64).fill(5) };
    const baseline = adaptDenseGridVolume({ id: "constant", label: "A", sourceLabel: "fixture",
      dataset: { kind: "volume", grid: baselineGrid }, grid: baselineGrid, tracker: new Map() });
    context.comparison.summary = compareVolumes({ a: { volume: baseline, grid: baselineGrid },
      b: { volume, grid }, alignment: "exact-grid", store: createVolumeTypedArrayStore() });
    const report = find("comparison", context);
    expect(report.measurements).toContainEqual({ quantity: "Correlation", value: null, unit: "dimensionless" });
    expect(report.measurements.find(item => item.quantity === "Correlation unavailable")?.value)
      .toBe("At least one volume is constant over the finite pairs.");
    expect(volumeScientificReportCsv(report)).toContain("At least one volume is constant over the finite pairs.");
  });
  it("withholds a label confusion matrix when applied segmentation qualification is lost", () => {
    const context = workspace();
    context.segmentation.qualification = { ...context.segmentation.qualification, status: "current", showValues: true };
    context.segmentation.comparison = { totalVoxels: 64, unchangedVoxels: 60, changedVoxels: 4, labels: [], alignmentPolicy: "exact-grid",
      confusion: [{ labelA: 0, labelB: 0, count: 60 }, { labelA: 1, labelB: 0, count: 4 }] };
    expect(find("segmentation-comparison", context).maps?.[0].values).toEqual([60, 0, 4, 0]);
    context.segmentation.qualification = { ...context.segmentation.qualification, status: "preview" };
    expect(find("segmentation-comparison", context).maps).toBeUndefined();
    expect(find("segmentation-comparison", context).measurements).toEqual([]);
  });
  it("covers every inspector feature plus crop and streamlines, without dense arrays", () => {
    const features = reports();
    expect(new Set(features.map(entry => entry.view))).toEqual(new Set([
      "volume", "field", "sampling", "slice", "rendering", "sdf", "segmentation", "compare", "derived", "diagnostics", "io", "history",
    ]));
    expect(features.map(entry => entry.id)).toContain("crop");
    expect(features.map(entry => entry.id)).toContain("streamlines");
    const json = JSON.stringify(features);
    expect(json).not.toContain('"scalars"');
    expect(json).not.toContain('"handle"');
    expect(find("rendering").measurements.find(row => row.quantity === "Color points")?.value).toEqual(VOLUME_TRANSFER_PRESETS[0].colorPoints);
  });
  it("recomputes all three slice summaries against the current grid and indices", () => {
    const slice = find("slices");
    expect(slice.measurements.find(row => row.quantity === "x finite samples")?.value).toBe(16);
    expect(slice.measurements.find(row => row.quantity === "x mean")?.value).toBe(31);
    expect(slice.measurements.find(row => row.quantity === "z mean")?.value).toBe(23.5);
  });
  it("withholds preview and stale label measurements, and reports applied labels with colors", () => {
    const context = workspace();
    context.segmentation.labels = [{ id: 1, name: "Region", color: "#23a7a4", visible: true, locked: false }];
    context.segmentation.statistics = [{ label: 1, voxelCount: 98765, physicalVolume: 98765, centroid: null, bounds: null }];
    for (const status of ["preview", "stale", "unavailable"] as const) {
      context.segmentation.qualification = { ...context.segmentation.qualification, status, showValues: status === "preview" };
      const report = find("segmentation", context);
      expect(report.measurements).toEqual([]);
      expect(report.publication.summary).toBeNull();
      expect(volumeScientificReportCsv(report)).not.toContain("98765");
      expect(volumeScientificReportHtml(report)).not.toContain("98765");
    }
    context.segmentation.qualification = { ...context.segmentation.qualification, status: "current", showValues: true };
    expect(JSON.stringify(find("segmentation", context))).toContain("#23a7a4");
  });
  it("omits historical probe readings while retaining current probe evidence", () => {
    const context = workspace();
    const probe = createPinnedVolumeProbe({ volume, reading: readVolumeProbe(dataset, volume, [1, 1, 1], true), name: "Pin", id: "probe", now: 2 });
    context.pinnedProbes = [probe, { ...probe, id: "old", volumeRevision: 999, components: [98765] }];
    const report = find("probes", context);
    expect(report.measurements.find(row => row.quantity === "Current pinned probes")?.value).toBe(1);
    expect(JSON.stringify(report)).not.toContain("98765");
  });
  it("checks comparison settings and source revisions before exporting metrics", () => {
    const context = workspace();
    context.comparison.summary = compareVolumes({ a: { volume, grid }, b: { volume, grid }, alignment: "exact-grid", store: createVolumeTypedArrayStore(), changeThreshold: 0 });
    expect(find("comparison", context).qualification.status).toBe("current");
    context.comparison.threshold = 1;
    expect(find("comparison", context).measurements).toEqual([]);
    context.comparison.threshold = 0;
    expect(find("comparison", context, { ...volume, identity: { ...volume.identity, sampledGridRevision: 2 } }).measurements).toEqual([]);
  });
  it("preserves qualified snapshots but withholds stale derived metrics", () => {
    const context = workspace();
    const derived = createVolumeDerivedResult({ id: "iso", label: "Iso", kind: "isosurface", source: volume,
      parameters: { isoValue: 0 }, now: 2 });
    context.derived = [{ ...derived, isosurface: {
      metrics: { vertexCount: 98765, faceCount: 1, bounds: null, connectedComponents: 1, boundaryEdgeCount: 3,
        nonManifoldEdgeCount: 0, surfaceArea: 1, enclosedVolume: null, watertight: false },
      profile: { wallTimeMs: 1, peakWorkingSetBytes: 100, transferredBytes: 0, cacheHit: false },
      algorithm: "marching-cubes", algorithmVersion: "1", backend: "cpu-fallback", isoValue: 0,
      inputTransform: { dimensions: [4, 4, 4], origin: [0, 0, 0], spacing: [1, 1, 1], direction: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
      correspondence: { kind: "volume-grid", id: "fixture", sourceSampledGridRevision: volume.identity.sampledGridRevision },
      normalMethod: "gradient-derived", warnings: [],
    } }];
    context.derivedQualifications = { iso: { status: "stale", reason: "Source changed", showMetrics: false, canTransfer: false, canBake: false } };
    expect(JSON.stringify(find("derived:iso", context))).not.toContain("98765");
    context.derivedQualifications = { iso: { ...context.derivedQualifications.iso, status: "snapshot", showMetrics: true } };
    context.derived = context.derived.map(entry => ({ ...entry, state: "snapshot" }));
    const snapshot = find("derived:iso", context);
    expect(snapshot.publication.assessment.status).toBe("recorded");
    expect(JSON.stringify(snapshot)).toContain("98765");
  });
  it("uses SDF publication qualification and withholds all live feature values on a stale source", () => {
    const context = workspace();
    context.readSdfEvidence = () => createResultPublication({ module: "volume", resultId: "sdf", source: { id: volume.identity.volumeId, revision: 1, generation: 1, hash: null },
      sourceStatus: "preview", status: "preview", reason: "Preview only", recordedClaim: "SDF preview", independentCheck: "identity", summary: { signedVolume: 98765 } });
    expect(find("sdf", context).measurements).toEqual([]);
    expect(find("sdf", context).publication.assessment.status).toBe("preview");
    for (const feature of reports(workspace(), { ...volume, state: "stale" })) {
      expect(feature.report.measurements).toEqual([]);
      expect(feature.report.publication.summary).toBeNull();
    }
  });
  it("renders the feature catalog and Geometry palette with visible status labels", () => {
    const html = renderToStaticMarkup(<VolumeReportsPanel volume={volume} workspace={workspace()} threshold={0} isoValue={0}
      store={createVolumeAnalysisResultStore()} onOpenAnalysis={() => {}} onOpenFeature={() => {}} />);
    expect(html).toContain('class="volume-report-header"');
    expect(html).toContain("Rendering and transfer colors");
    expect(html).toContain("SDF and voxelization");
    expect(html).toContain('data-status="unavailable"');
    expect(html).toContain("Report status colors");
    expect(volumeScientificReportHtml(find("source"))).toContain("#122941,#154d59");
  });
});
