import {
  graph2dCommandDefinitions, matchesScientificSourceGeneration, normalizeGraph2DDocument,
  projectCommandTransaction, viewerSourceFromDocument,
  type DocumentRelation, type Graph2DDocument, type Graph2DExplicitObject, type Graph2DParametricObject,
  type MixedWorkspaceDocument, type MixedWorkspaceEntry, type ScientificSourceGeneration,
} from "@math3d/core";
import type { Graph2DReplayBundle } from "@math3d/kernel";
import { restoreMixedGraphReplay } from "../kernel/mixedWorkspaceReplay";

type RevolutionProfile = Graph2DExplicitObject | Graph2DParametricObject;
export type RevolutionGraphSource =
  | { status: "current"; objectId: string }
  | { status: "historical"; graph: Graph2DDocument; profile: RevolutionProfile }
  | { status: "unavailable" };

const matches = (graph: Graph2DDocument | undefined, source: ScientificSourceGeneration) =>
  !!graph && matchesScientificSourceGeneration(viewerSourceFromDocument(graph), source);

function recordedGraph(entry: MixedWorkspaceEntry, source: ScientificSourceGeneration): Graph2DDocument | undefined {
  const expected = viewerSourceFromDocument({ identity: entry.expected });
  if (!entry.replay) {
    const checkpoint = normalizeGraph2DDocument(entry.checkpoint);
    if (checkpoint.ok && matches(checkpoint.value, expected) && matches(checkpoint.value, source)) return checkpoint.value;
    return undefined;
  }
  // Verify the whole history, including its inverses and saved cursor, before using any earlier state.
  const replayed = restoreMixedGraphReplay(entry).document();
  if (!matches(replayed, expected)) return undefined;
  if (matches(replayed, source)) return replayed;
  const replay = entry.replay.payload as unknown as Graph2DReplayBundle;
  const checkpoint = normalizeGraph2DDocument(replay.checkpoint.document);
  if (!checkpoint.ok) return undefined;
  let state = { document: checkpoint.value };
  if (matches(state.document, source)) return state.document;
  for (const transaction of replay.transactions) {
    const projected = projectCommandTransaction(state, transaction.commands, graph2dCommandDefinitions, "replay");
    if (!projected.ok) return undefined;
    state = projected.state;
    if (matches(state.document, source)) return state.document;
  }
  return undefined;
}

export function resolveRevolutionGraphSource(workspace: MixedWorkspaceDocument, relation: DocumentRelation,
  liveGraph?: Graph2DDocument): RevolutionGraphSource {
  const source = relation.sources[0];
  const objectId = (relation.parameters as Record<string, unknown> | null)?.sourceObjectId;
  if (relation.operation !== "graph2d.revolve-surface" || relation.sources.length !== 1 || !source || typeof objectId !== "string")
    return { status: "unavailable" };
  const profileFor = (graph: Graph2DDocument | undefined) => {
    const object = graph?.source.objects.find(candidate => candidate.id === objectId);
    return object?.kind === "explicit-cartesian" || object?.kind === "parametric" ? object : undefined;
  };
  if (matches(liveGraph, source) && profileFor(liveGraph)) return { status: "current", objectId };
  const entry = workspace.entries.find(candidate => candidate.module === "graph2d" && candidate.expected.id === source.documentId);
  if (!entry) return { status: "unavailable" };
  try {
    const graph = recordedGraph(entry, source);
    const profile = profileFor(graph);
    if (graph && profile && !graph.source.objects.some(object => object.kind === "point-series"))
      return { status: "historical", graph, profile };
  } catch {
    // Missing or unverifiable history cannot open the editable current Graph as a substitute.
  }
  return { status: "unavailable" };
}
