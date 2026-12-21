import { structuralHash } from "@math3d/core";
import {
  nodeDependencies,
  evaluateConstructionGraph,
  type ConstructionNode,
  type ProblemCheckDef,
  type ConstructionConstraintDef,
} from "./problemGraph";
import { finitePoint, validDynamicRecipe } from "./dynamicConstructions";
import type { GeometryConversionDiagnostic, ScratchConstructionGraph } from "./geometryCommandBridge";

export const checkReferencedIds = (check: ProblemCheckDef): string[] => {
  if (check.type === "pointOnCircle") return [check.point, check.circle];
  if (check.type === "collinear" || check.type === "concyclic") return [...check.points];
  if (check.type === "perpendicular" || check.type === "parallel") return [...check.lines];
  if (check.type === "equalLength") return [...check.segments[0], ...check.segments[1]];
  if (check.type === "equalAngle") return [...check.angles[0], ...check.angles[1]];
  if (check.type === "samePower") return [check.point, ...check.circles];
  return [];
};

const checkSizes = {
  collinear: 3,
  concyclic: 4,
  perpendicular: 2,
  parallel: 2,
  pointOnCircle: 2,
  equalLength: 4,
  equalAngle: 6,
  samePower: 3,
};
const constraintTypes = new Set([
  "parallel",
  "perpendicular",
  "equalLength",
  "equalRadius",
  "coincident",
  "concentric",
  "tangent",
]);
export function inspectScratch(graph: ScratchConstructionGraph) {
  const diagnostics: GeometryConversionDiagnostic[] = [];
  function issue(code: string, message: string, entityId?: string) {
    diagnostics.push({ severity: "error", code, message, entityId });
  }
  const rows: { id: string; label: string; sceneId: string; incoming: string[]; hash: string }[] = [];
  const edges: { from: string; to: string; kind: "node" | "check" | "constraint" }[] = [];
  const ids = new Set<string>(),
    aliases = new Map<string, string>(),
    parents = new Map<string, string[]>();
  const output = { rows, edges, diagnostics };
  if (
    !graph ||
    ![graph.nodes, graph.constraints, graph.checkDefs].every((v) => Array.isArray(v) && v.length <= 512) ||
    typeof graph.scriptText !== "string" ||
    graph.scriptText.length > 200000
  ) {
    issue("invalid-graph", "Expected a bounded Scratch graph and draft.");
    return output;
  }
  const valid = (id: unknown): id is string =>
    typeof id === "string" &&
    /^[a-zA-Z0-9_][a-zA-Z0-9_.:-]{0,159}$/.test(id) &&
    !Object.hasOwn(Object.prototype, id);
  const nodes = graph.nodes as unknown as ConstructionNode[];
  const constraints = graph.constraints as unknown as ConstructionConstraintDef[];
  try {
    for (const node of nodes) {
      if (!valid(node?.id) || ids.has(node.id)) {
        issue("invalid-id", "Missing, invalid or duplicate node ID · " + node?.id);
        continue;
      }
      ids.add(node.id);
      parents.set(node.id, []);
    }
    for (const node of nodes) {
      if (!node || !ids.has(node.id)) continue;
      const label = node.label?.trim() || node.id;
      if ((aliases.has(label) && aliases.get(label) !== node.id) || (ids.has(label) && node.id !== label))
        issue("duplicate-alias", "Ambiguous label · " + label, node.id);
      aliases.set(label, node.id);
      const incoming = nodeDependencies(node);
      if (
        !incoming ||
        (node.type === "dynamic" && !validDynamicRecipe(node.recipe)) ||
        (node.type === "freePoint" && !finitePoint(node.point))
      ) {
        issue("unsupported-node", "Unsupported or malformed node · " + node.type, node.id);
        continue;
      }
      rows.push({
        id: node.id,
        label,
        sceneId: "scratch_scene/" + node.id,
        incoming,
        hash: structuralHash(node),
      });
      for (const from of incoming) edges.push({ from, to: node.id, kind: "node" });
    }
    const relations = new Set<string>();
    for (const c of constraints) {
      if (!valid(c.id) || relations.has(c.id) || !constraintTypes.has(c.type))
        issue("invalid-constraint", "Invalid constraint · " + c.id, c.id);
      relations.add(c.id);
      for (const from of [c.sourceId, c.targetId]) edges.push({ from, to: c.id, kind: "constraint" });
      // A constraint's source is read when computing its target. A self
      // comparison is a check, never an additional construction edge.
      if (c.enabled !== false && c.sourceId !== c.targetId) parents.get(c.targetId)?.push(c.sourceId);
    }
    for (const check of graph.checkDefs as unknown as ProblemCheckDef[]) {
      const refs = checkReferencedIds(check);
      if (!valid(check.id) || relations.has(check.id) || checkSizes[check.type] !== refs.length)
        issue("invalid-check", "Invalid check · " + check.id, check.id);
      relations.add(check.id);
      for (const from of refs) edges.push({ from, to: check.id, kind: "check" });
    }
    for (const edge of edges) {
      if (!ids.has(edge.from)) issue("missing-reference", "Missing reference · " + edge.from, edge.to);
      else if (edge.kind === "node") parents.get(edge.to)?.push(edge.from);
    }
    if (graph.selectedNodeId !== null && !ids.has(graph.selectedNodeId))
      issue("missing-selection", "Selected node is missing");
    const visiting = new Set<string>(),
      done = new Set<string>();
    function visit(id: string) {
      if (done.has(id)) return;
      if (visiting.has(id)) {
        issue("cycle", "Dependency cycle at " + id, id);
        return;
      }
      visiting.add(id);
      for (const dep of parents.get(id) ?? []) visit(dep);
      visiting.delete(id);
      done.add(id);
    }
    for (const id of ids) visit(id);
    if (!diagnostics.length) {
      const solved = evaluateConstructionGraph(nodes, constraints.filter(c=>c.sourceId!==c.targetId));
      for (const error of solved.errors) issue("invalid-construction", error);
    }
  } catch {
    issue("invalid-graph", "Malformed Scratch geometry or dependency");
  }
  return output;
}
