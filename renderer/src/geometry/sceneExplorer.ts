import type { GeometryObject } from "./proceduralObjects";
import type { Vec3 } from "./types";

export type SceneExplorerView = "hierarchy" | "algebra" | "dependencies";
export type SceneExplorerState = "Free" | "Dependent" | "Parametric" | "Computed";
export type SceneExplorerKind = "object" | "math" | "derived" | "section";

export type SceneExplorerPresentation = {
  color?: number;
  showLabel?: boolean;
  locked?: boolean;
  group?: string;
};

export type SceneExplorerEntry = {
  id: string;
  localId: string;
  kind: SceneExplorerKind;
  name: string;
  definition: string;
  value?: string;
  state: SceneExplorerState;
  status?: string;
  visible: boolean;
  locked: boolean;
  showLabel: boolean;
  color: string;
  opacity?: number;
  group?: string;
  canEditParameters?: boolean;
  openModule?: "Mesh" | "Curves";
};

type SceneExplorerGraphNode = { id: string; kind: string; label: string; objectId?: string };
type SceneExplorerGraphEdge = { sourceId: string; targetId: string; relation: string };
export type SceneExplorerLink = { id: string; label: string; reference?: string; relation: string };

export const explorerSceneObjectId = (id: string) => `object:${id}`;
export const explorerMathId = (id: string) => `math:${id}`;
export const explorerDerivedId = (id: string) => `derived:${id}`;
export const explorerSectionId = (id: string) => `section:${id}`;

const number = (value: number) => Number.isFinite(value) ? String(Number(value.toPrecision(8))) : "—";
export const sceneExplorerTuple = ({ x, y, z }: Vec3) => `(${number(x)}, ${number(y)}, ${number(z)})`;
export const sceneExplorerNumber = number;

const samePoint = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= 1e-8;

export function sceneExplorerPrimaryPolyline(lines: readonly Vec3[][]) {
  let longest: Vec3[] = [];
  let path: Vec3[] = [];
  for (const line of lines) {
    if (line.length < 2) continue;
    if (path.length && samePoint(path[path.length - 1], line[0])) path.push(...line.slice(1));
    else {
      if (path.length > longest.length) longest = path;
      path = [...line];
    }
  }
  if (path.length > longest.length) longest = path;
  const closed = longest.length > 2 && samePoint(longest[0], longest[longest.length - 1]);
  return { points: closed ? longest.slice(0, -1) : longest, closed };
}

export const isGeometryScenePoint = (object: GeometryObject) =>
  object.type === "sphere" && (object.params.scenePoint === true ||
    (object.name === "Point" && object.params.radius === 0.1 && object.params.widthSegments === 20 && object.params.heightSegments === 14));

export function describeExplorerPrimitive(
  object: GeometryObject,
  label: string,
  sourceNames: readonly string[]
): Pick<SceneExplorerEntry, "definition" | "value" | "state"> {
  const centre = sceneExplorerTuple(object.transform.position);
  if (isGeometryScenePoint(object)) return { definition: centre, state: "Free" };
  const rotation = object.transform.rotation;
  const scale = object.transform.scale;
  const placement = [
    `Origin ${centre}`,
    ...(rotation.x || rotation.y || rotation.z ? [`rotation ${sceneExplorerTuple(rotation)}°`] : []),
    ...(scale.x !== 1 || scale.y !== 1 || scale.z !== 1 ? [`scale ${sceneExplorerTuple(scale)}`] : []),
  ].join(" · ");
  if (object.type === "sphere") {
    const radius = Number(object.params.radius ?? 1);
    const radii = [scale.x, scale.y, scale.z].map(component => Math.abs(radius * component));
    const definition = radii.every(value => value === radii[0])
      ? `Sphere(${centre}, ${number(radii[0])})`
      : `Ellipsoid(${centre}, ${radii.map(number).join(", ")})`;
    const snapshotFit = object.params.constructionKind === "sphere-through-four-points";
    return {
      definition: snapshotFit ? `SphereThroughPoints(${sourceNames.join(", ")})` : definition,
      value: snapshotFit ? definition : undefined,
      state: snapshotFit ? "Computed" : "Parametric",
    };
  }
  if (object.type === "constructed") {
    const method = String(object.params.constructionKind ?? "construction").replaceAll("-", " ");
    const inputs = sourceNames.length ? sourceNames : [centre];
    return { definition: `${method}(${inputs.join(", ")})`, value: placement, state: sourceNames.length ? "Computed" : "Parametric" };
  }
  if (object.type === "plane" && object.params.constructionKind === "sphere-tangent-plane") {
    return { definition: `TangentPlane(${sourceNames.join(", ")}, ${centre})`, value: placement, state: "Computed" };
  }
  const params = object.params;
  const argumentKeys: Partial<Record<GeometryObject["type"], string[]>> = {
    box: ["width", "height", "depth"], plane: ["width", "height", "axis"],
    polygon: ["sides", "radius"], cylinder: ["radiusTop", "radiusBottom", "height"],
    cone: ["radius", "height"], torus: ["radius", "tube"], polyhedron: ["family", "kind", "radius", "height"],
  };
  if (object.type === "polyhedron" && params.family === "platonic" && params.kind === "cube") {
    return { definition: `Cube(a = b = c = ${number(1.6 * Number(params.radius ?? 1))})`, value: placement, state: "Parametric" };
  }
  const argumentsText = (argumentKeys[object.type] ?? []).flatMap(key => {
    const value = params[key];
    return value == null ? [] : [typeof value === "number" ? number(value) : String(value)];
  });
  return { definition: `${label}(${argumentsText.join(", ")})`, value: placement, state: "Parametric" };
}

export function buildSceneExplorerIndex(
  entries: readonly SceneExplorerEntry[],
  nodes: readonly SceneExplorerGraphNode[],
  edges: readonly SceneExplorerGraphEdge[]
) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const graphNodes = new Map(nodes.map(node => [node.id, node]));
  const sources = new Map<string, SceneExplorerLink[]>();
  const dependents = new Map<string, SceneExplorerLink[]>();
  const append = (index: Map<string, SceneExplorerLink[]>, id: string, link: SceneExplorerLink) => {
    const items = index.get(id);
    if (!items) index.set(id, [link]);
    else if (!items.some(item => item.id === link.id && item.reference === link.reference)) items.push(link);
  };
  for (const edge of edges) {
    if (edge.relation === "contains") continue;
    const sourceNode = graphNodes.get(edge.sourceId);
    // A vertex, edge or face is a reference into its owning scene object.
    const reference = sourceNode?.kind.endsWith("-reference") ? sourceNode : undefined;
    const sourceId = reference?.objectId ? explorerSceneObjectId(reference.objectId) : edge.sourceId;
    if (sourceId === edge.targetId) continue;
    const source = byId.get(sourceId);
    const target = byId.get(edge.targetId);
    const targetNode = graphNodes.get(edge.targetId);
    if (target && (source || reference || !sourceNode)) {
      append(sources, target.id, {
        id: sourceId,
        label: source?.name ?? "Missing scene source",
        reference: reference?.label,
        relation: edge.relation,
      });
    }
    // Keep saved analysis and measurements in impact previews without presenting history operations as scene items.
    if (source && (target || targetNode?.kind === "measurement" || targetNode?.kind === "section-result" ||
      targetNode?.kind === "analysis" || targetNode?.kind === "comparison")) {
      append(dependents, source.id, {
        id: edge.targetId,
        label: target?.name ?? targetNode?.label ?? edge.targetId,
        reference: reference?.label,
        relation: edge.relation,
      });
    }
  }
  return { byId, sources, dependents };
}

export type SceneExplorerIndex = ReturnType<typeof buildSceneExplorerIndex>;

export function collectSceneExplorerDependents(index: SceneExplorerIndex, rootId: string) {
  const seen = new Set([rootId]);
  const pending = [rootId];
  const result: SceneExplorerLink[] = [];
  for (let cursor = 0; cursor < pending.length; cursor += 1) {
    for (const link of index.dependents.get(pending[cursor]) ?? []) {
      if (seen.has(link.id)) continue;
      seen.add(link.id);
      result.push(link);
      pending.push(link.id);
    }
  }
  return result;
}
