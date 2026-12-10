import { describe, expect, it, vi, afterEach } from "vitest";
import { canonicalJsonByteLength, type CanonicalJsonValue } from "@math3d/core";
import { deriveTopologyAlgebraAuthority, prepareTopologyIntegerHomologyFromAuthority, prepareTopologyIntegerHomologyJob } from "./algebraPublication";
import { executeTopologyPreview } from "./previewOperation";
import { startTopologyPreviewJob, previewSource } from "./useTopologyPreview";
import { TopologyDiagramCommandAdapter } from "./topologyCommandAdapter";
import { TOPOLOGY_PRESETS } from "./presets";
import { buildQuotientPipeline } from "./quotientBuilder";
import { createTopologyDocument } from "./documentFormat";
import type { TopologySnapshotWorker } from "./snapshotAnalysisJob";

const json = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const document = () => new TopologyDiagramCommandAdapter(TOPOLOGY_PRESETS[0]!.buildDiagram()).document();
afterEach(() => vi.useRealTimers());

describe("worker diagram and Algebra previews", () => {
  it.each(TOPOLOGY_PRESETS)("preserves all mathematics and realization data for $id", (preset) => {
    const diagram = preset.buildDiagram();
    const doc = new TopologyDiagramCommandAdapter(diagram).document();
    const output = json(executeTopologyPreview({ kind: "preview", document: doc }));
    expect(() => canonicalJsonByteLength(output as unknown as CanonicalJsonValue)).not.toThrow();
    if (output.kind !== "preview") throw new Error("Expected preview");
    expect(output.preview.build).toEqual(json(buildQuotientPipeline(diagram)));
    expect(output.preview.authority).toEqual(json(deriveTopologyAlgebraAuthority(doc)));
    if (output.preview.authority.status === "exact") {
      const options = { jobId: "same-job", deadlineAt: 123456789 };
      expect(prepareTopologyIntegerHomologyFromAuthority(output.preview.authority, options)).toEqual(json(prepareTopologyIntegerHomologyJob({ document: doc, ...options })));
    }
  });
  it("keeps migration and rebuilding in the worker operation", () => {
    const diagram = TOPOLOGY_PRESETS[0]!.buildDiagram();
    const saved = createTopologyDocument(diagram);
    const output = executeTopologyPreview({ kind: "migrate", value: saved });
    expect(output.kind === "migrate" && output.loaded?.buildResult.homology).toEqual(buildQuotientPipeline(diagram).homology);
  });
  it("rejects malformed or oversized construction before building", () => {
    expect(() => executeTopologyPreview({ kind: "preview", document: {} as any })).toThrow();
    const doc = json(document());
    (doc.source.model as any).vertices = Array.from({ length: 4097 }, (_, i) => ({ id: `v${i}`, x: 0, y: 0 }));
    expect(() => executeTopologyPreview({ kind: "preview", document: doc })).toThrow();
  });
  it.each(["cancel", "stale", "timeout"])("terminates the preview worker after %s", async (action) => {
    vi.useFakeTimers();
    const doc = document(), source = previewSource(doc);
    let current = source;
    const terminate = vi.fn();
    const worker: TopologySnapshotWorker = { terminate, postMessage: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const job = startTopologyPreviewJob({ kind: "preview", document: doc }, source, () => current, () => worker);
    await Promise.resolve(); await Promise.resolve();
    if (action === "cancel") job.cancel();
    if (action === "stale") current = { ...source, revision: source.revision + 1 };
    await vi.advanceTimersByTimeAsync(action === "timeout" ? 20025 : 25);
    expect(await job.outcome).toMatchObject({ ok: false, code: action === "cancel" ? "cancelled" : action === "stale" ? "stale-source" : "deadline-exceeded" });
    expect(terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
