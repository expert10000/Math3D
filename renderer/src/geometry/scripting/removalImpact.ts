import type { SceneScriptCommand } from "./sceneScriptTypes";
import type { SceneOwner } from "./languageScene";

export type Dependency = { objectId: string; target: string; relation: string };
type Graph = {
  nodeById: ReadonlyMap<string, { objectId?: string }>;
  edges: readonly { sourceId: string; targetId: string; relation: string }[];
};

export function sceneDependencies(graph: Graph): Dependency[] {
  // Transient analyses, parameter nodes and operation history belong to the
  // object itself. Follow the input of face/edge/vertex constructions as well.
  return graph.edges.flatMap((edge) => {
    // Selection always creates a live slice. Neither it nor the transient
    // comparison is a stored reference. Saved sections still block removal.
    if (edge.targetId === "section:live" || edge.targetId === "comparison:active") return [];
    if (
      ["contains", "analyzes", "verifies", "operation-input", "modified-by", "parameterizes"].includes(
        edge.relation,
      )
    )
      return [];
    const objectId = graph.nodeById.get(edge.sourceId)?.objectId;
    return objectId ? [{ objectId, target: edge.targetId, relation: edge.relation }] : [];
  });
}

export function removalImpact(ids: readonly string[], owner: Pick<SceneOwner, "locked" | "dependencies">) {
  const removed = new Set(ids);
  const dependencies = (owner.dependencies ?? []).filter((d) => removed.has(d.objectId));
  const blockers = [
    ...ids.filter((id) => owner.locked.has(id)).map((id) => "Locked object " + id),
    ...dependencies.map((d) => d.objectId + " → " + d.target + " (" + d.relation + ")"),
  ];
  return { ids, dependencies, blockers };
}
export function removedBy(commands: readonly SceneScriptCommand[], initial: readonly { id: string }[]) {
  const active = new Set(initial.map((o) => o.id)),
    removed = new Set<string>();
  for (const c of commands) {
    if (c.kind === "add" && c.id) active.add(c.id);
    if (c.kind === "delete") {
      removed.add(c.id);
      active.delete(c.id);
    }
    if (c.kind === "clear") {
      for (const id of active) removed.add(id);
      active.clear();
    }
  }
  return [...removed];
}
