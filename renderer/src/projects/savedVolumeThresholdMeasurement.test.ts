import { describe, expect, it } from "vitest";
import { createMixedWorkspaceDocument, sha256Checksum } from "@math3d/core";
import { runVolumeAnalysis } from "../volume/analysis";
import { adaptDenseGridVolume } from "../volume/infrastructure";
import { createVolumeTypedArrayStore } from "../volume/typedArrayStore";
import { VolumeDocumentAdapter, volumeDocumentFromLegacyObject } from "../volume/volumeDocumentAdapter";
import type { VolumeGrid } from "../scene/datasets";
import { appendProjectAnalysisResult } from "./projectAnalysisResult";
import { createSavedVolumeThresholdMeasurement } from "./savedVolumeThresholdMeasurement";

describe("saved Volume threshold measurement", () => {
  it("binds a compact, deduplicated record to the exact measured generation", () => {
    const grid: VolumeGrid = {
      dims: [4, 3, 2], origin: [10, 20, 30], spacing: [1, 2, 3], direction: [0,-1,0,1,0,0,0,0,1],
      centering: "cell", scalars: Float32Array.from({ length: 24 }, (_, i) => i < 2 ? 5 : 0),
    };
    const volume = adaptDenseGridVolume({ id: "oriented", label: "Oriented Volume", sourceLabel: "fixture",
      dataset: { kind: "volume", grid }, grid, tracker: new Map(), positionUnits: "mm", valueUnits: "density" });
    const adapter = new VolumeDocumentAdapter(volumeDocumentFromLegacyObject(volume));
    const document = adapter.document(), source = adapter.sourceGeneration();
    const summary = runVolumeAnalysis({ volume, grid, store: createVolumeTypedArrayStore(), threshold: 1, isoValue: 1 });
    const sourcePayloadChecksum = sha256Checksum(new Uint8Array(grid.scalars.buffer));
    const snapshot = { identityKey: volume.identity.key, threshold: 1, isoValue: 1, source, sourcePayloadChecksum, summary, elapsedMs: 2 };
    const result = createSavedVolumeThresholdMeasurement(snapshot, source, "mm", "density");
    expect(result.provenance.operation.parameters.sourcePayloadChecksum).toBe(sourcePayloadChecksum);
    expect(result.summary).toEqual({ voxelCount: 2, componentCount: 1, physicalVolume: 12, surfaceContactArea: 32,
      centroid: [10, 20.5, 30], positionUnits: "mm", valueUnits: "density" });
    expect(result.artifacts).toEqual([]);
    const workspace = createMixedWorkspaceDocument({
      activeDocumentIds: [document.identity.id],
      entries: [{ module: "volume", checkpoint: document, expected: document.identity, replay: null }],
      constructions: [], results: [], relations: [], artifacts: [], committedSelection: null,
    });
    const saved = appendProjectAnalysisResult(workspace, result);
    const sameMeasurement = createSavedVolumeThresholdMeasurement({ ...snapshot, elapsedMs: 3 }, source, "mm", "density");
    expect(appendProjectAnalysisResult(saved, sameMeasurement)).toBe(saved);
    const legacy = createSavedVolumeThresholdMeasurement({ ...snapshot, sourcePayloadChecksum: null }, source, "mm", "density");
    expect(legacy.resultId).not.toBe(result.resultId);
    expect(legacy.provenance.operation.parameters).not.toHaveProperty("sourcePayloadChecksum");
    expect(saved.relations[0]?.sources).toEqual([source]);
    expect(() => createSavedVolumeThresholdMeasurement({ ...snapshot, threshold: 2 }, source, "mm", "density")).toThrow("changed");
    adapter.commitSource({ ...document.source, spatial: { ...document.source.spatial, origin: [12, 20, 30] } });
    adapter.undo();
    expect(adapter.sourceGeneration().structuralHash).toBe(source.structuralHash);
    expect(() => createSavedVolumeThresholdMeasurement(snapshot, adapter.sourceGeneration(), "mm", "density")).toThrow("changed");
  });
});
