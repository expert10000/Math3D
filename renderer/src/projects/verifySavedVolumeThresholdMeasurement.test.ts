import { describe, expect, it, vi } from "vitest";
import { advanceDocumentIdentity, createAnalysisResultEnvelope, createMixedWorkspaceDocument, createVolumeDocument,
  replaceMath3DProjectWorkspace, sha256Checksum, viewerSourceFromDocument } from "@math3d/core";
import { rotatedScalarVolumeResourceFixture } from "../../../tests/fixtures/unified-projects/meshResources";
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
    parameters: { threshold: { low: 1, high: "infinity" }, neighborhood: 6 } },
    numericContext: { precision: { binaryBits: 53 } }, engine: { name: "test", version: "1" }, elapsedMs: 2 },
  warnings: [], diagnostics: [], artifacts: [],
});
const resultProject = (result = measurement) => replaceMath3DProjectWorkspace(fixture.project,
  appendProjectAnalysisResult(fixture.project.workspace, result));
const sidecars = parseProjectPackage(fixture.raw).resources.sidecars();
const loader = async (project: ReturnType<typeof resultProject>) => new VerifiedProjectResources(project, sidecars);

describe("verify a saved Volume threshold measurement", () => {
  it("recomputes the rotated grid and isolates differences from the recorded claim", async () => {
    expect(await verifySavedVolumeThresholdMeasurement(resultProject(), measurement.resultId, loader)).toEqual({ summary, differences: [] });
    const altered = resultProject({ ...measurement, summary: { ...summary, physicalVolume: 13 } });
    expect(await verifySavedVolumeThresholdMeasurement(altered, measurement.resultId, loader)).toEqual({
      summary, differences: [{ field: "physicalVolume", recorded: 13, recomputed: 12 }],
    });
    expect(altered.workspace.results[0]?.summary.physicalVolume).toBe(13);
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
    expect(await verifySavedVolumeThresholdMeasurement(project, result.resultId, loader)).toEqual({ summary, differences: [] });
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
