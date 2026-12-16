import { describe, expect, it } from "vitest";
import { adaptDenseGridVolume } from "./infrastructure";
import { createVolumeAnalysisResultStore, publishVolumeAnalysis, runVolumeAnalysis } from "./analysis";
import { publishVolumeAnalysisEvidence } from "./analysisPublication";
import type { VolumeGrid } from "../scene/datasets";
import { createVolumeTypedArrayStore } from "./typedArrayStore";
import { createVolumeScientificReport } from "./volumeScientificReport";

describe("Volume analysis publication", () => {
  it("publishes the threshold boundary breakdown in analysis exports and scientific reports", () => {
    const grid: VolumeGrid = {
      dims: [3, 3, 3], spacing: [2, 3, 4], centering: "cell", scalars: new Float64Array(27),
    };
    grid.scalars[12] = 2;
    grid.scalars[13] = NaN;
    const volume = adaptDenseGridVolume({
      id: "region-publication", label: "Region", sourceLabel: "fixture",
      dataset: { kind: "volume", grid }, grid, positionUnits: "mm", tracker: new Map(), now: 1,
    });
    const settings = { threshold: 1, isoValue: 1 };
    const summary = runVolumeAnalysis({ volume, grid, store: createVolumeTypedArrayStore(), ...settings, now: 2 });
    const snapshot = { identityKey: volume.identity.key, ...settings, summary };
    const current = publishVolumeAnalysisEvidence(volume, snapshot, settings);
    const region = { physicalVolume: 24, surfaceContactArea: 52, boundaryAreas: { known: 28, missing: 12, exterior: 12 } };
    expect(JSON.parse(current.reportJson!).analysis.region).toMatchObject(region);
    expect(current.publication.summary?.region).toMatchObject(region);
    for (const [field, value] of [["Known", 28], ["Missing", 12], ["Exterior", 12]]) {
      expect(current.csv).toContain(`"regionBoundary${field}Area","${value}"`);
    }

    const store = publishVolumeAnalysis(createVolumeAnalysisResultStore(), volume, summary, 3);
    const [key, result] = Object.entries(store.entries).find(([, entry]) => entry.kind === "threshold-region")!;
    const report = createVolumeScientificReport(store, volume, result, key, settings);
    expect(report.measurements).toEqual(expect.arrayContaining([
      { quantity: "Against known unselected cells", value: 28, unit: "mm²" },
      { quantity: "Against missing samples", value: 12, unit: "mm²" },
      { quantity: "At loaded grid exterior", value: 12, unit: "mm²" },
    ]));
    const withheld = createVolumeScientificReport(store, volume, result, key, { ...settings, threshold: 2 });
    expect(withheld.measurements).toEqual([]);
  });

  it("exports current statistics and withholds them after the sampled grid changes", () => {
    const grid = { dims: [3, 3, 3] as [number, number, number], scalars: new Float32Array(27).map((_, i) => i) };
    const tracker = new Map();
    const makeVolume = (now: number) => adaptDenseGridVolume({
      id: "analysis-publication", label: "Field", sourceLabel: "fixture", dataset: { kind: "volume", grid }, grid, tracker, now,
    });
    const volume = makeVolume(1);
    const summary = runVolumeAnalysis({ volume, grid, store: createVolumeTypedArrayStore(), threshold: 10, now: 2 });
    const settings = { threshold: 10, isoValue: 10 };
    const snapshot = { identityKey: volume.identity.key, ...settings, summary };
    const current = publishVolumeAnalysisEvidence(volume, snapshot, settings);
    expect(current.publication.assessment.status).toBe("recorded");
    expect(current.csv).toContain('"finiteCount","27"');
    const classifier = { method: "world-hessian-eigenvalue-signs", relativeEigenvalueTolerance: 1e-6 };
    expect(JSON.parse(current.reportJson!).analysis.criticalClassification).toEqual(classifier);
    expect(current.publication.summary?.criticalClassification).toEqual(classifier);

    grid.scalars[0] = 99;
    const changed = makeVolume(3);
    const withheld = publishVolumeAnalysisEvidence(changed, snapshot, settings);
    expect(withheld.publication.assessment.status).toBe("withheld");
    expect(withheld.publication.summary).toBeNull();
    expect(withheld.csv).toBeNull();
    expect(withheld.reportJson).toBeNull();
    expect(withheld.receiptJson).toContain("source or settings changed");
    expect(publishVolumeAnalysisEvidence(volume, snapshot, { threshold: 11, isoValue: 10 }).reportJson).toBeNull();
    expect(publishVolumeAnalysisEvidence(volume, snapshot, { threshold: 10, isoValue: 11 }).csv).toBeNull();
  });
});
