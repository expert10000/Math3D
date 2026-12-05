/** Versioned navigation trees. The existing v1 study Journeys remain readable unchanged. */
export type JourneyRequirement = "none" | "object" | "curve" | "surface" | "mesh" | "pair";
export type JourneyTreeGroup = Readonly<{ kind: "stage" | "flow"; id: string; label: string; children: readonly string[] }>;
export type JourneyTreeTask = Readonly<{ kind: "task"; id: string; label: string; detail: string;
  route: string; target: string; featureId: string; requirement: JourneyRequirement;
  completion: "review" | "evidence" | "report" | "create" | "transform" | "place"; resultKinds: readonly string[] }>;
export type JourneyTreeNode = JourneyTreeGroup | JourneyTreeTask;
export type JourneyRecipe = Readonly<{ id: string; label: string; tasks: readonly string[] }>;
export type JourneyTreeDefinition = Readonly<{ schemaVersion: 2; id: string; title: string;
  roots: readonly string[]; nodes: readonly JourneyTreeNode[]; journeys: readonly JourneyRecipe[] }>;
const localId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const object = (value: unknown, path: string): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${path} must be an object.`);
  return value as Record<string, unknown>;
};
const fields = (value: Record<string, unknown>, allowed: readonly string[], path: string) => {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new TypeError(`${path} has unsupported fields.`);
};
const text = (value: unknown, path: string, limit = 600): string => {
  if (typeof value !== "string" || !value.trim() || value !== value.trim() || value.length > limit)
    throw new TypeError(`${path} must be bounded, nonempty text.`);
  return value;
};
const id = (value: unknown, path: string) => {
  const result = text(value, path, 140);
  if (!localId.test(result)) throw new TypeError(`${path} must be a stable local ID.`);
  return result;
};
const list = (value: unknown, path: string, max = 1024): unknown[] => {
  if (!Array.isArray(value) || value.length > max) throw new TypeError(`${path} must be a bounded array.`);
  return value;
};
const ids = (value: unknown, path: string) => {
  const result = list(value, path).map((entry, index) => id(entry, `${path}[${index}]`));
  if (new Set(result).size !== result.length) throw new TypeError(`${path} contains duplicate references.`);
  return result;
};

export function loadJourneyTreeDefinition(input: unknown, registry: {
  routes: readonly string[]; featureIds: readonly string[];
}): JourneyTreeDefinition {
  const raw = object(typeof input === "string" ? JSON.parse(input) : input, "Journey");
  fields(raw, ["schemaVersion", "id", "title", "roots", "nodes", "journeys"], "Journey");
  if (raw.schemaVersion !== 2) throw new TypeError("Unsupported navigation Journey version.");
  const nodes: JourneyTreeNode[] = list(raw.nodes, "Journey.nodes").map((entry, index) => {
    const path = `Journey.nodes[${index}]`, node = object(entry, path);
    const base = { id: id(node.id, `${path}.id`), label: text(node.label, `${path}.label`, 160) };
    if (node.kind === "stage" || node.kind === "flow") {
      fields(node, ["id", "kind", "label", "children"], path);
      const children = ids(node.children, `${path}.children`);
      if (!children.length) throw new TypeError(`${path} needs children.`);
      return { ...base, kind: node.kind, children };
    }
    fields(node, ["id", "kind", "label", "detail", "route", "target", "featureId", "requirement", "completion", "resultKinds"], path);
    if (node.kind !== "task" || !registry.routes.includes(node.route as string) || !registry.featureIds.includes(node.featureId as string))
      throw new TypeError(`${path} has an unknown task, route or capability entry.`);
    if (!["none", "object", "curve", "surface", "mesh", "pair"].includes(node.requirement as string) ||
      !["review", "evidence", "report", "create", "transform", "place"].includes(node.completion as string)) throw new TypeError(`${path} has unknown task semantics.`);
    return { ...base, kind: "task", detail: text(node.detail, `${path}.detail`), route: node.route as string,
      target: text(node.target, `${path}.target`, 180), featureId: node.featureId as string,
      requirement: node.requirement as JourneyRequirement, completion: node.completion as JourneyTreeTask["completion"],
      resultKinds: list(node.resultKinds, `${path}.resultKinds`, 16).map((kind, i) => text(kind, `${path}.resultKinds[${i}]`, 100)) };
  });
  const byId = new Map(nodes.map(node => [node.id, node]));
  if (byId.size !== nodes.length || !nodes.length) throw new TypeError("Journey node IDs must be unique.");
  const roots = ids(raw.roots, "Journey.roots");
  if (!roots.length || roots.length > 32 || roots.some(root => byId.get(root)?.kind !== "stage"))
    throw new TypeError("Journey roots must name declared stages.");
  const reached = new Set<string>();
  const visit = (nodeId: string, ancestors: readonly string[]) => {
    if (ancestors.includes(nodeId) || ancestors.length > 8) throw new TypeError("Journey contains a cycle or excessive nesting.");
    const node = byId.get(nodeId);
    if (!node) throw new TypeError(`Dangling Journey reference: ${nodeId}`);
    reached.add(nodeId);
    if (node.kind !== "task") node.children.forEach(child => visit(child, [...ancestors, nodeId]));
  };
  roots.forEach(root => visit(root, []));
  if (reached.size !== nodes.length) throw new TypeError("Journey contains unreachable nodes.");
  const journeys = list(raw.journeys, "Journey.journeys", 32).map((entry, index) => {
    const path = `Journey.journeys[${index}]`, recipe = object(entry, path); fields(recipe, ["id", "label", "tasks"], path);
    const tasks = ids(recipe.tasks, `${path}.tasks`);
    if (!tasks.length || tasks.some(taskId => byId.get(taskId)?.kind !== "task")) throw new TypeError(`${path} has unknown task references.`);
    return { id: id(recipe.id, `${path}.id`), label: text(recipe.label, `${path}.label`, 160), tasks };
  });
  if (new Set(journeys.map(recipe => recipe.id)).size !== journeys.length) throw new TypeError("Journey recipe IDs must be unique.");
  return { schemaVersion: 2, id: id(raw.id, "Journey.id"), title: text(raw.title, "Journey.title"), roots, nodes, journeys };
}

export function journeyTreePath(definition: JourneyTreeDefinition, target: string): readonly JourneyTreeNode[] {
  const byId = new Map(definition.nodes.map(node => [node.id, node]));
  const find = (nodeId: string, path: readonly JourneyTreeNode[]): readonly JourneyTreeNode[] | null => {
    const node = byId.get(nodeId)!; const next = [...path, node];
    if (nodeId === target) return next;
    if (node.kind !== "task") for (const child of node.children) { const result = find(child, next); if (result) return result; }
    return null;
  };
  for (const root of definition.roots) { const path = find(root, []); if (path) return path; }
  return [];
}
