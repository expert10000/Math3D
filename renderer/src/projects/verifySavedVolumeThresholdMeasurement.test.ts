import { describe, expect, it, vi } from "vitest";
import { advanceDocumentIdentity, createAnalysisResultEnvelope, createMixedWorkspaceDocument, createVolumeDocument,
  replaceMath3DProjectWorkspace, sha256Checksum, viewerSourceFromDocument } from "@math3d/core";
import { rotatedScalarVolumeResourceFixture } from "../../../tests/fixtures/unified-projects/meshResources";
import { MIXED_REPLAY_FORMATS } from "../kernel/mixedWorkspaceReplay";
import { VolumeDocumentAdapter } from "../volume/volumeDocumentAdapter";
import { appendProjectAnalysisResult } from "./projectAnalysisResult";
import { parseProjectPackage, VerifiedProjectResources } from "./projectResources";
import { SAVED_VOLUME_THRESHOLD_OPERATION } from "./savedVolumeThresholdMeasurement";
import { verifySavedVolumeThresholdMeasurement } from "./verifySavedVolumeThresholdMeasurement";

const fixture = rotatedScalarVolumeResourceFixture();
const source = viewerSourceFromDocument(fixture.document);
const summary = { voxelCount: 2, componentCount: 1, physicalVolume: 12, surfaceContactArea: 32,
  centroid: [10, 20.5, 30], positionUnits: "mm", valueUnits: "density" };
const measurement = createAnalysisResultEnvelope({
  resultId: "saved-threshold-reference", status: "numerical", summary,
  provenance: { source, operation: { ...SAVED_VOLUME_THRESHOLD_OPERATION,
    parameters: { threshold: { low: 1, high: "infinity" }, neighborhood: 6, sourcePayloadChecksum: fixture.checksum } },
    numericContext: { precision: { binaryBits: 53 } }, engine: { name: "test", version: "1" }, elapsedMs: 2 },
  warnings: [], diagnostics: [], artifacts: [],
});
const resultProject = (result = measurement) => replaceMath3DProjectWorkspace(fixture.project,
  appendProjectAnalysisResult(fixture.project.workspace, result));
const sidecars = parseProjectPackage(fixture.raw).resources.sidecars();
const loader = async (project: ReturnType<typeof resultProject>) => new VerifiedProjectResources(project, sidecars);

const moveSource = (adapter: VolumeDocumentAdapter, x: number) => {
  const { source } = adapter.document();
  return adapter.commitSource({ ...source, spatial: { ...source.spatial, origin: [x, 20, 30] } });
};

const historicalProject = (adapter: VolumeDocumentAdapter, result = measurement, retainReplay = true) => {
  const current = adapter.document();
  const replay = adapter.replayBundle();
  const base = resultProject(result);
  return replaceMath3DProjectWorkspace(base, createMixedWorkspaceDocument({
    ...base.workspace,
    entries: [{ module: "volume", checkpoint: retainReplay ? replay.checkpoint : current, expected: current.identity,
      replay: retainReplay ? { format: MIXED_REPLAY_FORMATS.volume, payload: replay as never } : null }],
  }));
};

describe("verify a saved Volume threshold measurement", () => {
  it("recomputes the rotated grid and isolates differences from the recorded claim", async () => {
    expect(await verifySavedVolumeThresholdMeasurement(resultProject(), measurement.resultId, loader)).toEqual({ summary, differences: [], sourceChecksum: "matched" });
    const altered = resultProject({ ...measurement, summary: { ...summary, physicalVolume: 13 } });
    expect(await verifySavedVolumeThresholdMeasurement(altered, measurement.resultId, loader)).toEqual({
      summary, differences: [{ field: "physicalVolume", recorded: 13, recomputed: 12 }], sourceChecksum: "matched",
    });
    expect(altered.workspace.results[0]?.summary.physicalVolume).toBe(13);
  });

  it("refuses a correctly rehashed substitute and still recomputes legacy evidence", async () => {
    const [resource] = parseProjectPackage(fixture.raw).resources.byteEntries();
    const bytes = resource!.bytes.slice();
    new DataView(bytes.buffer).setFloat32(8, 0.5, true);
    const substitute = { ...resource!, bytes, checksum: sha256Checksum(bytes) };
    expect(substitute.checksum).not.toBe(fixture.checksum);
    const read = async (project: ReturnType<typeof resultProject>) => new VerifiedProjectResources(project, [], [substitute]);
    await expect(verifySavedVolumeThresholdMeasurement(resultProject(), measurement.resultId, read)).rejects.toThrow("archived Volume source checksum differs");

    const legacy = { ...measurement, provenance: { ...measurement.provenance, operation: { ...measurement.provenance.operation,
      parameters: { threshold: { low: 1, high: "infinity" }, neighborhood: 6 } } } };
    expect(await verifySavedVolumeThresholdMeasurement(resultProject(legacy), legacy.resultId, read)).toEqual({
      summary, differences: [], sourceChecksum: "missing",
    });
  });

  it("replays an exact historical source between the checkpoint and the current generation", async () => {
    const adapter = new VolumeDocumentAdapter(fixture.document);
    const earlier = moveSource(adapter, 11);
    const current = moveSource(adapter, 12);
    const historicalSummary = { ...summary, centroid: [11, 20.5, 30] };
    const recorded = { ...measurement, summary: historicalSummary,
      provenance: { ...measurement.provenance, source: viewerSourceFromDocument(earlier) } };
    const project = historicalProject(adapter, recorded);
    const before = JSON.stringify(project);
    await expect(verifySavedVolumeThresholdMeasurement(project, recorded.resultId, loader)).rejects.toThrow("stale");
    expect(await verifySavedVolumeThresholdMeasurement(project, recorded.resultId, loader, "historical")).toEqual({
      summary: historicalSummary, differences: [], sourceChecksum: "matched",
    });
    expect(adapter.document()).toEqual(current);
    expect(JSON.stringify(project)).toBe(before);
  });

  it("refuses historical evidence without retained exact history or a recorded checksum", async () => {
    const adapter = new VolumeDocumentAdapter(fixture.document);
    const moved = moveSource(adapter, 12);
    const read = vi.fn(loader);
    const verify = (project: ReturnType<typeof historicalProject>) =>
      verifySavedVolumeThresholdMeasurement(project, measurement.resultId, read, "historical");
    await expect(verify(historicalProject(adapter, measurement, false))).rejects.toThrow("exact Volume source generation is unavailable");
    const wrongGeneration = { ...measurement, provenance: { ...measurement.provenance,
      source: { ...source, generation: source.generation + 1 } } };
    await expect(verify(historicalProject(adapter, wrongGeneration))).rejects.toThrow("exact Volume source generation is unavailable");
    const legacy = { ...measurement, provenance: { ...measurement.provenance, operation: { ...measurement.provenance.operation,
      parameters: { threshold: { low: 1, high: "infinity" }, neighborhood: 6 } } } };
    await expect(verify(historicalProject(adapter, legacy))).rejects.toThrow("No source checksum was recorded");
    adapter.undo();
    const redoOnly = { ...measurement, provenance: { ...measurement.provenance, source: viewerSourceFromDocument(moved) } };
    await expect(verify(historicalProject(adapter, redoOnly))).rejects.toThrow("exact Volume source generation is unavailable");
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses missing, corrupt and correctly rehashed historical source bytes", async () => {
    const adapter = new VolumeDocumentAdapter(fixture.document);
    moveSource(adapter, 12);
    const project = historicalProject(adapter);
    const verify = (read: typeof loader) => verifySavedVolumeThresholdMeasurement(project, measurement.resultId, read, "historical");
    await expect(verify(async saved => new VerifiedProjectResources(saved))).rejects.toThrow("Missing or invalid Volume source resource");
    const [resource] = parseProjectPackage(fixture.raw).resources.byteEntries();
    const bytes = resource!.bytes.slice();
    new DataView(bytes.buffer).setFloat32(8, 0.5, true);
    await expect(verify(async saved => new VerifiedProjectResources(saved, [], [{ ...resource!, bytes }])))
      .rejects.toThrow("Resource checksum does not match");
    await expect(verify(async saved => new VerifiedProjectResources(saved, [], [{ ...resource!, bytes, checksum: sha256Checksum(bytes) }])))
      .rejects.toThrow("archived Volume source checksum differs");
  });

  it("uses the native Volume unit labels when stored units contain padding", async () => {
    const changedSource = { ...fixture.document.source,
      spatial: { ...fixture.document.source.spatial, positionUnits: " mm ", valueUnits: " density " } };
    const document = createVolumeDocument({ ...fixture.document, source: changedSource,
      identity: advanceDocumentIdentity(fixture.document.identity, changedSource) });
    const base = resultProject();
    const result = { ...measurement, provenance: { ...measurement.provenance, source: viewerSourceFromDocument(document) } };
    const project = replaceMath3DProjectWorkspace(base, createMixedWorkspaceDocument({ ...base.workspace,
      entries: [{ module: "volume", checkpoint: document, expected: document.identity, replay: null }], results: [result] }));
    expect(await verifySavedVolumeThresholdMeasurement(project, result.resultId, loader)).toEqual({ summary, differences: [], sourceChecksum: "matched" });
  });

  it("uses the recorded finite upper threshold and connectivity", async () => {
    const [resource] = parseProjectPackage(fixture.raw).resources.byteEntries();
    const bytes = resource!.bytes.slice();
    const values = new DataView(bytes.buffer);
    values.setFloat32(4, 8, true);
    values.setFloat32(20, 5, true);
    const archived = { ...resource!, bytes, checksum: sha256Checksum(bytes) };
    const recompute = (neighborhood: 6 | 18) => verifySavedVolumeThresholdMeasurement(resultProject({
      ...measurement, provenance: { ...measurement.provenance, operation: { ...measurement.provenance.operation,
        parameters: { threshold: { low: 1, high: 5 }, neighborhood } } },
    }), measurement.resultId, async project => new VerifiedProjectResources(project, [], [archived]));
    expect((await recompute(6)).summary).toMatchObject({ voxelCount: 2, componentCount: 2 });
    expect((await recompute(18)).summary).toMatchObject({ voxelCount: 2, componentCount: 1 });
  });

  it("refuses stale, unsupported or oversized inputs before reading the archive", async () => {
    const read = vi.fn(loader);
    const base = resultProject();
    const changedSource = { ...fixture.document.source,
      spatial: { ...fixture.document.source.spatial, dimensions: [64, 64, 65] as const },
      payload: { ...fixture.document.source.payload!, byteLength: 64 * 64 * 65 * 4 } };
    const large = createVolumeDocument({ ...fixture.document, source: changedSource,
      identity: advanceDocumentIdentity(fixture.document.identity, changedSource) });
    const replaceSource = (result = measurement) => replaceMath3DProjectWorkspace(base, createMixedWorkspaceDocument({
      ...base.workspace, entries: [{ module: "volume", checkpoint: large, expected: large.identity, replay: null }],
      results: [result],
    }));
    await expect(verifySavedVolumeThresholdMeasurement(replaceSource(), measurement.resultId, read)).rejects.toThrow("stale");
    const largeResult = { ...measurement, provenance: { ...measurement.provenance, source: viewerSourceFromDocument(large) } };
    await expect(verifySavedVolumeThresholdMeasurement(replaceSource(largeResult), measurement.resultId, read)).rejects.toThrow("262,144");
    const badMethod = resultProject({ ...measurement, provenance: { ...measurement.provenance,
      operation: { ...measurement.provenance.operation, algorithmVersion: "2" } } });
    await expect(verifySavedVolumeThresholdMeasurement(badMethod, measurement.resultId, read)).rejects.toThrow("supported");
    const badChecksum = resultProject({ ...measurement, provenance: { ...measurement.provenance,
      operation: { ...measurement.provenance.operation,
        parameters: { ...measurement.provenance.operation.parameters, sourcePayloadChecksum: null } } } });
    await expect(verifySavedVolumeThresholdMeasurement(badChecksum, measurement.resultId, read)).rejects.toThrow("recorded Volume source checksum is invalid");
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses missing, corrupt and other-Project resource snapshots", async () => {
    const project = resultProject();
    await expect(verifySavedVolumeThresholdMeasurement(project, measurement.resultId,
      async saved => new VerifiedProjectResources(saved))).rejects.toThrow("Missing");
    const [resource] = parseProjectPackage(fixture.raw).resources.byteEntries();
    const bytes = resource!.bytes.slice();
    bytes[0] ^= 1;
    await expect(verifySavedVolumeThresholdMeasurement(project, measurement.resultId,
      async saved => new VerifiedProjectResources(saved, [], [{ ...resource!, bytes }]))).rejects.toThrow("checksum");
    await expect(verifySavedVolumeThresholdMeasurement(project, measurement.resultId,
      async () => loader(fixture.project))).rejects.toThrow("different Project snapshot");
  });
});
