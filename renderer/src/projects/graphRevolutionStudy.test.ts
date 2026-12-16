import { describe, expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, graph2DProfileJet, replaceSurfaceDocumentSource, structuralHash,
  type CanonicalJsonValue, type Graph2DDocument, type MixedWorkspaceEntry } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { buildGraphRevolutionStudy, torusProfileActions } from "./graphRevolutionStudy";
import { resolveRevolutionGraphSource } from "./revolutionGraphSource";
import { MIXED_REPLAY_FORMATS } from "../kernel/mixedWorkspaceReplay";
import { inspectProjectDependencies } from "./projectDependencies";
import { inspectProjectCompatibility } from "./projectTransfer";
import { captureProjectResources } from "./projectResources";
import { additionalRepresentationView } from "./additionalProjectRepresentations";
import { capturedCurveSources } from "./capturedCurveSources";
import { surfaceDocumentBinding } from "../workspace/surfaceDocumentBinding";
import { revolutionSections } from "../surfaceAnalysis/RevolutionSections";

const checkpoint = (graph: Graph2DDocument): MixedWorkspaceEntry =>
  ({ module: "graph2d", checkpoint: graph, expected: graph.identity, replay: null });
const options = { axis: "x", orientation: "positive" } as const;
function torus(id: string) {
  const graph = createEmptyGraph2DDocument(id);
  const adapter = new Graph2DCommandAdapter(graph);
  for (const action of torusProfileActions(graph)) adapter.commitScene(applyGraph2DAuthoring(adapter.document(), action), action.type);
  return adapter;
}

describe("linked Graph revolution study", () => {
  it("captures the circular profile, both Surface seams and discrete Mesh evidence", () => {
    const graph = torus("torus-study").document();
    const profile = graph.source.objects.find(object => object.id === graph.selection.objectId)!;
    expect(profile.kind).toBe("parametric");
    if (profile.kind !== "parametric") return;
    expect(graph2DProfileJet(graph, profile, 0)).toEqual({
      position: [1, 2], tangent: [0, 1], acceleration: [-1, 0], signedCurvature: 1,
    });
    const study = buildGraphRevolutionStudy({ graph, graphEntry: checkpoint(graph), objectId: profile.id, options, stableKey: "torus" });
    expect(study.project.workspace.entries.map(entry => entry.module)).toEqual(["graph2d", "curve", "surface", "mesh"]);
    expect(study.project.workspace.relations.map(relation => relation.operation)).toEqual(expect.arrayContaining([
      "graph2d.promote-curve", "graph2d.revolve-surface", "surface.revolve-captured-curve", "surface.tessellate-saved",
    ]));
    expect(study.project.workspace.results[0].provenance.operation.type).toBe("mesh.saved.curvature");
    const surface = study.project.workspace.entries.find(entry => entry.module === "surface")!.checkpoint;
    if (surface.format !== "math3d.surface-document" || study.unchanged) throw new Error("Missing Surface");
    const binding = surfaceDocumentBinding(surface)!;
    expect(binding).toMatchObject({ wrapU: true, wrapV: true });
    const changed = replaceSurfaceDocumentSource(surface, { ...surface.source, definition: { ...surface.source.definition,
      expressions: { ...surface.source.definition.expressions, x: "t" } } });
    expect(surfaceDocumentBinding(changed)).toMatchObject({ wrapU: false, wrapV: true });
    const section = revolutionSections(binding, "x", 0);
    const rings = section.plane.map(line => Math.round(Math.hypot(line[0].x, line[0].y))).sort();
    expect(rings).toEqual([1, 3]);
    expect(revolutionSections(binding, "x", 2).plane).toEqual([]);
    const mesh = study.adapter.mesh();
    expect(mesh.positions.length / 3).toBe(128 * 48);
    const edges = new Map<string, number>();
    for (let i = 0; i < mesh.indices!.length; i += 3) {
      const a = mesh.indices![i], b = mesh.indices![i + 1], c = mesh.indices![i + 2];
      for (const [from, to] of [[a, b], [b, c], [c, a]]) {
        const key = `${Math.min(from, to)}:${Math.max(from, to)}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every(count => count === 2)).toBe(true);
    expect(mesh.positions.length / 3 - edges.size + mesh.indices!.length / 3).toBe(0);
  });

  it("regenerates after a Graph edit while preserving historical surfaces and their evidence", () => {
    const adapter = torus("regenerate-torus");
    const graph = adapter.document();
    const objectId = graph.selection.objectId!;
    const first = buildGraphRevolutionStudy({ graph, graphEntry: checkpoint(graph), objectId, options, stableKey: "first" });
    expect(buildGraphRevolutionStudy({ graph, graphEntry: checkpoint(graph), objectId, options, stableKey: "same", previous: first.project }).unchanged).toBe(true);
    const edited = adapter.commitScene(applyGraph2DAuthoring(graph, { type: "parameter-value", name: "radius", value: .65 }), "parameter-value");
    const replay = adapter.exportReplay();
    const graphEntry: MixedWorkspaceEntry = { ...checkpoint(edited), checkpoint: replay.checkpoint.document,
      replay: { format: MIXED_REPLAY_FORMATS.graph2d, payload: replay as unknown as CanonicalJsonValue } };
    const second = buildGraphRevolutionStudy({ graph: edited, graphEntry, objectId, options, stableKey: "second", previous: first.project });
    expect(second.project.identity.id).toBe(first.project.identity.id);
    expect(second.surfaceId).not.toBe(first.surfaceId);
    const freshness = inspectProjectDependencies(second.project);
    expect(freshness.documents.find(document => document.id === first.surfaceId)?.freshness).toBe("stale");
    expect(freshness.documents.find(document => document.id === second.surfaceId)?.freshness).toBe("current");
    expect(second.project.workspace.results).toHaveLength(2);
    const workspace = second.project.workspace;
    if (first.unchanged || second.unchanged) throw new Error("Missing regenerated Mesh resources.");
    const resources = captureProjectResources(second.project, item => {
      for (const { adapter: mesh } of [first, second]) {
        const reference = mesh.document().source.resource;
        if (reference.id === item.id) return mesh.resources.bytes(reference);
      }
      return null;
    });
    const compatibility = inspectProjectCompatibility(second.project, { resources });
    expect(compatibility.reasons).toEqual([]);
    expect(compatibility.canOpenWorkspace).toBe(true);
    const firstCurveId = first.project.workspace.entries.find(entry => entry.module === "curve")!.expected.id;
    const firstCurve = compatibility.resolved.get(firstCurveId);
    if (firstCurve?.format !== "math3d.curve-document") throw new Error("Missing first captured Curve.");
    const curveView = additionalRepresentationView(firstCurve, {
      documents: compatibility.resolved, resources, capturedCurves: capturedCurveSources(workspace),
    });
    expect(curveView.scene.segments?.[0]?.a).toEqual({ x: 1, y: 2, z: 0 });
    const relationFor = (id: string) => workspace.relations.find(relation =>
      relation.operation === "graph2d.revolve-surface" && relation.target.type === "document" &&
      relation.target.generation.documentId === id)!;
    const oldRelation = relationFor(first.surfaceId), newRelation = relationFor(second.surfaceId);
    const historical = resolveRevolutionGraphSource(workspace, oldRelation, adapter.document());
    if (historical.status !== "historical") throw new Error("Missing readable historical Graph.");
    expect(historical.graph.identity).toEqual(graph.identity);
    expect(graph2DProfileJet(historical.graph, historical.profile, 0)?.position).toEqual([1, 2]);
    expect(resolveRevolutionGraphSource(workspace, newRelation, adapter.document())).toEqual({ status: "current", objectId });
    const currentProfile = adapter.document().source.objects.find(object => object.id === objectId);
    if (currentProfile?.kind !== "parametric") throw new Error("Missing current torus profile.");
    expect(graph2DProfileJet(adapter.document(), currentProfile, 0)?.position).toEqual([.65, 2]);
    expect(adapter.document()).toEqual(edited);
    expect(adapter.exportReplay()).toEqual(replay);

    const withGraph = (entry: MixedWorkspaceEntry) => ({ ...workspace, entries: workspace.entries.map(candidate =>
      candidate.expected.id === entry.expected.id ? entry : candidate) });
    expect(resolveRevolutionGraphSource(withGraph(checkpoint(edited)), oldRelation, edited)).toEqual({ status: "unavailable" });
    const tampered = { ...replay, transactions: replay.transactions.map((transaction, index) =>
      index === replay.transactions.length - 1 ? { ...transaction, stateHash: structuralHash("invalid transaction") } : transaction) };
    expect(resolveRevolutionGraphSource(withGraph({ ...graphEntry, replay: {
      format: MIXED_REPLAY_FORMATS.graph2d, payload: tampered as unknown as CanonicalJsonValue,
    } }), oldRelation, edited)).toEqual({ status: "unavailable" });
  });
});
