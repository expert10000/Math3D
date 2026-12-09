import { afterEach, describe, expect, it, vi } from "vitest";
import { createInProcessScientificJobService } from "@math3d/kernel";
import { matchesScientificSourceGeneration, type ScientificJobOutcome } from "@math3d/core";
import * as canonicalizer from "./canonicalFinite2DAdapter";
import { createTopologyAlgebraAuthorityReader, deriveTopologyAlgebraAuthority, prepareTopologyIntegerHomologyJob } from "./algebraPublication";
import { computeFundamentalDiagramLocalZ2Feedback, computeTopologyLocalZ2FeedbackFromBoundary } from "./localZ2Feedback";
import { TopologyDiagramCommandAdapter } from "./topologyCommandAdapter";
import { TOPOLOGY_PRESET_BY_ID, TOPOLOGY_PRESETS } from "./presets";
import { buildQuotientPipeline } from "./quotientBuilder";
import { normalizeTopologyRealizationKinds } from "./realization";

const diagram = (id = "torus_square") => TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram();
const adapterFor = (id = "torus_square") => new TopologyDiagramCommandAdapter(diagram(id));

afterEach(() => vi.restoreAllMocks());

describe("Topology analysis reuse and freshness", () => {
  it.each(TOPOLOGY_PRESETS)("preserves mathematical results when normalizing legacy realization data for $id", (preset) => {
    const built = buildQuotientPipeline(preset.buildDiagram());
    const normalized = normalizeTopologyRealizationKinds(built);
    expect(normalized.topologyObject.analysis).toEqual(built.topologyObject.analysis);
    expect(normalized.homology).toEqual(built.homology);
    expect(normalized.surfaceClassification).toEqual(built.surfaceClassification);
    expect(normalized.pipeline.filter((stage) => stage.id === "homology")).toHaveLength(1);
    expect(built.topologyObject.realizations).toEqual(normalized.topologyObject.realizations);
  });

  it("derives one canonical complex and shares its exact boundary provenance with mod-2 feedback", () => {
    const canonicalize = vi.spyOn(canonicalizer, "canonicalizeFundamentalDiagramTopologyDocument");
    const document = adapterFor("projective_plane").document();
    const authority = deriveTopologyAlgebraAuthority(document);
    expect(canonicalize).toHaveBeenCalledTimes(1);
    expect(authority.status).toBe("exact");
    if (authority.status !== "exact") return;
    expect(authority.localZ2).toEqual(computeFundamentalDiagramLocalZ2Feedback(document));
    expect(authority.localZ2.status).toBe("exact");
    if (authority.localZ2.status === "exact") {
      expect(authority.localZ2.result.artifacts[0]).toEqual(authority.boundary.handle);
      expect(authority.localZ2.result.provenance.source).toEqual(authority.canonical.source);
    }
    const stale = { ...authority.canonical.source, revision: authority.canonical.source.revision + 1 };
    expect(computeTopologyLocalZ2FeedbackFromBoundary(authority.boundary, stale).status).toBe("unsupported");
  });

  it("reuses equivalent detached document snapshots and cannot be poisoned by returned-object edits", () => {
    const canonicalize = vi.spyOn(canonicalizer, "canonicalizeFundamentalDiagramTopologyDocument");
    const adapter = adapterFor();
    const read = createTopologyAlgebraAuthorityReader();
    const input = JSON.parse(JSON.stringify(adapter.document()));
    const first = read(input);
    const expected = structuredClone(first);
    if (first.status !== "exact") throw new Error("Expected exact authority");
    (first.document.source.model as Record<string, unknown>).name = "poison";
    expect(input.source.model.name).not.toBe("poison");
    (first as { status: string }).status = "failed";
    const second = read(adapter.document());
    expect(second).toEqual(expected);
    if (second.status !== "exact") throw new Error("Expected exact authority");
    (second.canonical.complex.faces[0]!.attachment[0]! as { direction: number }).direction *= -1;
    expect(read(adapter.document())).toEqual(expected);
    expect(canonicalize).toHaveBeenCalledTimes(1);
  });

  it("recomputes on edit, undo, redo and import, keeping each result tied to the current revision", () => {
    const canonicalize = vi.spyOn(canonicalizer, "canonicalizeFundamentalDiagramTopologyDocument");
    const adapter = adapterFor();
    const read = createTopologyAlgebraAuthorityReader();
    const check = (betti: number[]) => {
      const authority = read(adapter.document());
      expect(authority.status).toBe("exact");
      if (authority.status !== "exact") throw new Error("Expected exact authority");
      expect(authority.localZ2.status === "exact" && authority.localZ2.value.bettiNumbers).toEqual(betti);
      expect(matchesScientificSourceGeneration(authority.canonical.source, adapter.sourceGeneration())).toBe(true);
      return authority.canonical.source.revision;
    };
    const initialRevision = check([1, 2, 1]);
    adapter.commit(diagram("projective_plane"));
    const editedRevision = check([1, 1, 1]);
    expect(editedRevision).toBeGreaterThan(initialRevision);
    adapter.undo();
    expect(check([1, 2, 1])).toBeGreaterThan(editedRevision);
    adapter.redo();
    check([1, 1, 1]);
    adapter.import(diagram("cylinder"));
    check([1, 1, 0]);
    expect(canonicalize).toHaveBeenCalledTimes(5);
  });

  it("does not trust forged identity hashes or retain unbounded analysis snapshots", () => {
    const canonicalize = vi.spyOn(canonicalizer, "canonicalizeFundamentalDiagramTopologyDocument");
    const document = adapterFor().document();
    const read = createTopologyAlgebraAuthorityReader();
    expect(read(document).status).toBe("exact");
    const tampered = JSON.parse(JSON.stringify(document));
    tampered.source.model.name = "changed without a source revision";
    const rejected = read(tampered);
    expect(rejected.status).toBe("failed");
    expect(rejected.localZ2.status).toBe("failed");
    expect(read(document).status).toBe("exact");
    expect(canonicalize).toHaveBeenCalledTimes(3);
    canonicalize.mockClear();
    const noRetention = createTopologyAlgebraAuthorityReader(1);
    noRetention(document); noRetention(document);
    expect(canonicalize).toHaveBeenCalledTimes(2);
    for (const invalid of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => createTopologyAlgebraAuthorityReader(invalid)).toThrow(/non-negative safe integer/);
    }
  });

  it("bounds cache entries and keeps separate workspace readers independent", () => {
    const canonicalize = vi.spyOn(canonicalizer, "canonicalizeFundamentalDiagramTopologyDocument");
    const first = adapterFor().document(), second = adapterFor("projective_plane").document();
    const read = createTopologyAlgebraAuthorityReader();
    read(first); read(second); read(first);
    expect(canonicalize).toHaveBeenCalledTimes(3);
    createTopologyAlgebraAuthorityReader()(first);
    expect(canonicalize).toHaveBeenCalledTimes(4);
  });

  it("reads source identity without cloning the full document or calculating algebra", () => {
    const adapter = adapterFor();
    const expected = canonicalizer.canonicalizeFundamentalDiagramTopologyDocument(adapter.document());
    if (expected.status !== "canonicalized") throw new Error("Expected canonical source");
    const documentRead = vi.spyOn(adapter, "document");
    const canonicalize = vi.spyOn(canonicalizer, "canonicalizeFundamentalDiagramTopologyDocument");
    for (let index = 0; index < 50; index++) expect(adapter.sourceGeneration()).toEqual(expected.source);
    expect(documentRead).not.toHaveBeenCalled();
    expect(canonicalize).not.toHaveBeenCalled();
    expect(adapter.sourceGeneration(2).generation).toBe(2);
    expect(() => adapter.sourceGeneration(0)).toThrow(/positive safe integer/);
  });

  it.each(["edit", "undo", "cancel"])("rejects a late job after %s with the lightweight source resolver", async (action) => {
    const adapter = adapterFor();
    if (action === "undo") adapter.commit(diagram("projective_plane"));
    const prepared = prepareTopologyIntegerHomologyJob({ document: adapter.document(), jobId: `reuse-${action}`, deadlineAt: Date.now() + 10_000 });
    let finish!: (value: { late: boolean }) => void;
    const events: string[] = [];
    const service = createInProcessScientificJobService({
      adapters: [{ operationType: prepared.request.operation.type, execute: () => new Promise<{ late: boolean }>((resolve) => { finish = resolve; }) }],
      resolveSource: () => adapter.sourceGeneration(),
    });
    service.subscribe((event) => events.push(event.type));
    const pending = service.submit(prepared.request);
    await Promise.resolve();
    if (action === "edit") adapter.commit(diagram("cylinder"));
    if (action === "undo") adapter.undo();
    if (action === "cancel") service.cancel(prepared.request.jobId);
    finish({ late: true });
    const outcome: ScientificJobOutcome = await pending;
    expect(outcome).toMatchObject({ ok: false, code: action === "cancel" ? "cancelled" : "stale-source" });
    expect(events).not.toContain("scientific-job.completed");
  });
});
