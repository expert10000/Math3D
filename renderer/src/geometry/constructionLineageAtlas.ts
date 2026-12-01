import { formatGeometryStaleReason, type GeometryRevisionCause } from "./metadataLineage";

export const GEOMETRY_ATLAS_LANES = ["source", "operation", "derived", "analysis", "mesh"] as const;
export type GeometryAtlasLane = typeof GEOMETRY_ATLAS_LANES[number];
export type GeometryAtlasStatus = "current" | "stale" | "frozen" | "updating" | "broken" | "failed";
export type GeometryAtlasNode = {
  id: string; label: string; lane: GeometryAtlasLane; kind: string; status: GeometryAtlasStatus;
  objectId?: string; relationId?: string; resultId?: string; productId?: string; sourceId?: string;
  sourceRevision?: number; currentRevision?: number; reason?: string;
  history?: readonly { label: string; cause: string; detail: string;
    beforeSummary?: string | null; afterSummary?: string; at?: number }[];
};
export type GeometryAtlasEdge = { sourceId: string; targetId: string; relation: string };
export type GeometryAtlasModel = { nodes: GeometryAtlasNode[]; edges: GeometryAtlasEdge[]; byId: Map<string, GeometryAtlasNode> };
export type GeometryAtlasInput = {
  nodes: readonly { id: string; label: string; kind: string; status: string; objectId?: string;
    reason?: string; sourceRevision?: number; currentRevision?: number }[];
  edges: readonly GeometryAtlasEdge[];
  revisions: Readonly<Record<string, number>>;
  history: Readonly<Record<string, readonly { label: string; revisionCause?: GeometryRevisionCause; changeSummary: string;
    beforeSummary?: string | null; afterSummary?: string; at?: number }[]>>;
  products: readonly { id: string; name: string; sourceId: string; resultObjectId?: string; sourceRevision?: number; operation?: string; status: string; error?: string }[];
  analyses: readonly { id: string; name: string; sourceId: string; sourceRevision: number; lifecycle: string; method: string }[];
  meshRelations: readonly { id: string; sourceId: string; meshId: string; role: string; sourceRevision: number; status: string; ephemeral: boolean; preset: string }[];
};

const statusFrom = (status: string): GeometryAtlasStatus => {
  if (status === "stale") return "stale";
  if (status === "frozen") return "frozen";
  if (status === "updating" || status === "running" || status === "preview") return "updating";
  if (status === "failed" || status === "cancelled" || status === "superseded") return "failed";
  if (status === "broken" || status === "broken-source" || status === "ambiguous-target") return "broken";
  return "current";
};
const laneFrom = (kind: string): GeometryAtlasLane | null => {
  if (kind === "geometry-object") return "source";
  if (kind === "operation") return "operation";
  if (kind === "analysis" || kind === "measurement" || kind === "section-result" || kind === "comparison") return "analysis";
  if (kind.startsWith("derived-") || kind === "math-construction") return "derived";
  return null;
};
const revisionReason = (sourceId: string, recorded: number, current: number, input: GeometryAtlasInput) => {
  const latest = input.history[sourceId]?.[0];
  return formatGeometryStaleReason({
    cause: latest?.revisionCause ?? "dependency", sourceRevision: recorded, currentRevision: current,
    detail: latest?.changeSummary,
  });
};

/** Read-only projection of the existing scene, result and Geometry↔Mesh contracts. */
export const buildGeometryConstructionLineageAtlas = (input: GeometryAtlasInput): GeometryAtlasModel => {
  const byId = new Map<string, GeometryAtlasNode>();
  const edges: GeometryAtlasEdge[] = [];
  const edgeKeys = new Set<string>();
  const addEdge = (edge: GeometryAtlasEdge) => {
    if (edge.sourceId === edge.targetId) return;
    const key = [edge.sourceId, edge.targetId, edge.relation].join("|");
    if (!edgeKeys.has(key)) { edgeKeys.add(key); edges.push(edge); }
  };
  for (const node of input.nodes) {
    const lane = laneFrom(node.kind);
    if (!lane) continue;
    const objectId = node.objectId ?? (node.id.startsWith("object:") ? node.id.slice(7) : undefined);
    byId.set(node.id, {
      id: node.id, label: node.label.replace(/ · r\d+$/, ""), lane,
      kind: node.kind === "analysis" ? "tessellated display metric" : node.kind,
      status: statusFrom(node.status),
      objectId, sourceRevision: node.sourceRevision,
      currentRevision: node.currentRevision ?? (objectId == null ? undefined : input.revisions[objectId]),
      reason: node.reason,
      history: objectId == null ? undefined : (input.history[objectId] ?? []).slice(0, 5).map((step) => ({
        label: step.label, cause: step.revisionCause ?? "metadata", detail: step.changeSummary,
        beforeSummary: step.beforeSummary, afterSummary: step.afterSummary, at: step.at,
      })),
    });
  }
  for (const edge of input.edges) {
    if (edge.relation !== "contains" && byId.has(edge.sourceId) && byId.has(edge.targetId)) addEdge(edge);
  }
  for (const product of input.products) {
    const sourceNodeId = "object:" + product.sourceId;
    if (!byId.has(sourceNodeId)) continue;
    const currentRevision = input.revisions[product.sourceId] ?? product.sourceRevision ?? 0;
    const recorded = product.sourceRevision ?? currentRevision;
    const status = product.status === "stale" || (product.status !== "frozen" && recorded < currentRevision)
      ? "stale" : statusFrom(product.status);
    const id = "product:" + product.id;
    byId.set(id, {
      id, label: product.name, lane: "derived", kind: product.operation ?? "derived product", status,
      productId: product.id, objectId: product.resultObjectId, sourceId: product.sourceId,
      sourceRevision: recorded, currentRevision,
      reason: status === "stale" ? revisionReason(product.sourceId, recorded, currentRevision, input)
        : product.error ?? (status === "frozen" ? "Frozen at source revision " + recorded + "; source is now r" + currentRevision + "." : undefined),
    });
    addEdge({ sourceId: sourceNodeId, targetId: id, relation: product.operation ?? "derived-from" });
  }
  for (const analysis of input.analyses) {
    const sourceNodeId = "object:" + analysis.sourceId;
    if (!byId.has(sourceNodeId)) continue;
    const currentRevision = input.revisions[analysis.sourceId] ?? analysis.sourceRevision;
    const stale = analysis.sourceRevision < currentRevision || analysis.lifecycle === "stale";
    const id = "saved-analysis:" + analysis.id;
    byId.set(id, {
      id, label: analysis.name, lane: "analysis", kind: analysis.method,
      status: stale ? "stale" : statusFrom(analysis.lifecycle), resultId: analysis.id, sourceId: analysis.sourceId,
      sourceRevision: analysis.sourceRevision, currentRevision,
      reason: stale ? revisionReason(analysis.sourceId, analysis.sourceRevision, currentRevision, input) : undefined,
    });
    addEdge({ sourceId: sourceNodeId, targetId: id, relation: "analyzes" });
  }
  for (const relation of input.meshRelations) {
    if (relation.ephemeral) continue;
    const sourceNodeId = "object:" + relation.sourceId;
    if (!byId.has(sourceNodeId)) continue;
    const currentRevision = input.revisions[relation.sourceId] ?? relation.sourceRevision;
    const stale = relation.status === "stale" || relation.sourceRevision < currentRevision;
    const id = "mesh-relation:" + relation.id;
    byId.set(id, {
      id, label: relation.role.replaceAll("-", " "), lane: "mesh", kind: relation.preset,
      status: stale ? "stale" : statusFrom(relation.status), relationId: relation.id,
      objectId: relation.meshId, sourceId: relation.sourceId,
      sourceRevision: relation.sourceRevision, currentRevision,
      reason: stale ? revisionReason(relation.sourceId, relation.sourceRevision, currentRevision, input)
        : relation.status === "broken" ? "Linked Geometry or Mesh is unavailable." : undefined,
    });
    addEdge({ sourceId: sourceNodeId, targetId: id, relation: "mesh handoff" });
  }
  return { nodes: [...byId.values()], edges, byId };
};

export const geometryAtlasNeighborhood = (
  model: GeometryAtlasModel, focusId: string | null, depth: number, limit: number, query = ""
): { nodes: GeometryAtlasNode[]; edges: GeometryAtlasEdge[]; hiddenCount: number } => {
  const search = query.trim().toLocaleLowerCase();
  const matches = search ? model.nodes.filter((node) =>
    (node.label + " " + node.kind + " " + node.status).toLocaleLowerCase().includes(search)) : [];
  const seeds = search ? matches.map((node) => node.id)
    : focusId && model.byId.has(focusId) ? [focusId]
    : model.nodes.filter((node) => node.lane === "source").slice(0, 12).map((node) => node.id);
  const adjacent = new Map<string, string[]>();
  for (const edge of model.edges) {
    if (!adjacent.has(edge.sourceId)) adjacent.set(edge.sourceId, []);
    if (!adjacent.has(edge.targetId)) adjacent.set(edge.targetId, []);
    adjacent.get(edge.sourceId)!.push(edge.targetId);
    adjacent.get(edge.targetId)!.push(edge.sourceId);
  }
  const seen = new Set<string>();
  const queue = seeds.map((id) => ({ id, distance: 0 }));
  for (let index = 0; index < queue.length; index += 1) {
    const { id, distance } = queue[index];
    if (seen.has(id)) continue;
    seen.add(id);
    if (distance < depth) for (const next of adjacent.get(id) ?? []) if (!seen.has(next)) queue.push({ id: next, distance: distance + 1 });
  }
  const priority = new Set(seeds);
  const ordered = [
    ...model.nodes.filter((node) => priority.has(node.id)),
    ...model.nodes.filter((node) => seen.has(node.id) && !priority.has(node.id)),
  ];
  const nodes = ordered.slice(0, limit);
  const visible = new Set(nodes.map((node) => node.id));
  return { nodes, edges: model.edges.filter((edge) => visible.has(edge.sourceId) && visible.has(edge.targetId)),
    hiddenCount: ordered.length - nodes.length };
};

/** Directed reachability from one source; an affected path is not automatically stale. */
export const geometryAtlasDownstream = (model: GeometryAtlasModel, sourceId: string): Set<string> => {
  const outgoing = new Map<string, string[]>();
  for (const edge of model.edges) {
    const targets = outgoing.get(edge.sourceId) ?? [];
    targets.push(edge.targetId);
    outgoing.set(edge.sourceId, targets);
  }
  const visited = new Set([sourceId]);
  const descendants = new Set<string>();
  const queue = [sourceId];
  for (let index = 0; index < queue.length; index += 1) {
    for (const target of outgoing.get(queue[index]) ?? []) {
      if (visited.has(target)) continue;
      visited.add(target);
      descendants.add(target);
      queue.push(target);
    }
  }
  return descendants;
};

export const geometryAtlasImpactView = (
  model: GeometryAtlasModel, sourceId: string, limit: number, query = ""
): { nodes: GeometryAtlasNode[]; edges: GeometryAtlasEdge[]; hiddenCount: number; downstream: Set<string> } => {
  const downstream = geometryAtlasDownstream(model, sourceId);
  const search = query.trim().toLocaleLowerCase();
  const ordered = model.nodes.filter((node) => (node.id === sourceId || downstream.has(node.id))
    && (!search || (node.label + " " + node.kind + " " + node.status).toLocaleLowerCase().includes(search)));
  const nodes = ordered.slice(0, limit);
  const shown = new Set(nodes.map((node) => node.id));
  return { nodes, edges: model.edges.filter((edge) => shown.has(edge.sourceId) && shown.has(edge.targetId)),
    hiddenCount: ordered.length - nodes.length, downstream };
};

/** Compares a result's recorded source revision with the live source; recent edit detail may be partial. */
export const geometryAtlasRevisionComparison = (model: GeometryAtlasModel, nodeId: string) => {
  const node = model.byId.get(nodeId);
  if (!node) return null;
  const sourceObjectId = node.lane === "source" ? node.objectId : node.sourceId ?? node.objectId;
  const source = sourceObjectId ? model.byId.get("object:" + sourceObjectId) : undefined;
  if (!source) return null;
  return {
    node, source,
    recordedRevision: node.lane === "source" ? null : node.sourceRevision ?? null,
    currentRevision: source.currentRevision ?? node.currentRevision ?? null,
    latestEdit: source.history?.[0] ?? null,
  };
};
