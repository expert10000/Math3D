import {
  applyGraph2DAuthoring, createCurveDocument, createDocumentRelation, createMath3DProject, createMixedWorkspaceDocument,
  createSurfaceDocument, graph2DProfileClosesSmoothly, promoteGraph2DToCurve, replaceMath3DProjectWorkspace, revolveGraph2DProfile,
  updateMath3DProjectMetadata, viewerSourceFromDocument,
  type CanonicalJsonValue, type Graph2DAuthoringAction, type Graph2DDocument, type Graph2DRevolveOptions,
  type Math3DProject, type MixedWorkspaceEntry,
} from "@math3d/core";
import { verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import { analyzeSavedMesh, appendSavedMeshAnalysis } from "./savedMeshAnalysis";
import { createSavedSurfaceMesh } from "./savedSurfaceMesh";

export const GRAPH_REVOLUTION_STUDY = "graph-revolution-study";
const CURVE_TO_SURFACE = "surface.revolve-captured-curve";

export function torusProfileActions(graph: Graph2DDocument): Graph2DAuthoringAction[] {
  const used = new Set(graph.source.variables.map(variable => variable.name));
  const unique = (base: string) => {
    let name = base;
    for (let suffix = 2; used.has(name); suffix++) name = `${base}${suffix}`;
    used.add(name);
    return name;
  };
  const offset = unique("offset"), radius = unique("radius");
  return [
    { type: "parameter-create", draft: { name: offset, min: 1.5, max: 4, step: .05, value: 2, unit: "" } },
    { type: "parameter-create", draft: { name: radius, min: .2, max: 1.4, step: .05, value: 1, unit: "" } },
    { type: "create-parametric", draft: {
      label: "Torus profile", xExpression: `${radius}*cos(t)`, yExpression: `${offset}+${radius}*sin(t)`,
      domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
      style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
    } },
  ];
}

export function previewTorusProfile(graph: Graph2DDocument, actions: readonly Graph2DAuthoringAction[]) {
  return actions.reduce((candidate, action) => ({ ...candidate, ...applyGraph2DAuthoring(candidate, action) }), graph);
}

export function linkedRevolutionStudyOptions(project: Math3DProject | null, graphId: string, objectId: string): Graph2DRevolveOptions | undefined {
  if (!project?.metadata.tags?.includes(GRAPH_REVOLUTION_STUDY)) return undefined;
  const relation = project.workspace.relations.filter(relation => {
    const parameters = relation.parameters as Record<string, unknown> | null;
    return relation.operation === "graph2d.revolve-surface" && relation.sources[0]?.documentId === graphId &&
      parameters?.sourceObjectId === objectId;
  }).at(-1);
  const recipe = relation?.parameters as Record<string, unknown> | undefined;
  if (!recipe || recipe.axis !== "x" && recipe.axis !== "y" || recipe.orientation !== "positive" && recipe.orientation !== "negative")
    return undefined;
  return { axis: recipe.axis, orientation: recipe.orientation,
    angleMin: typeof recipe.angleMin === "number" ? recipe.angleMin : 0,
    angleMax: typeof recipe.angleMax === "number" ? recipe.angleMax : 2 * Math.PI };
}

type StudyInput = {
  graph: Graph2DDocument;
  graphEntry: MixedWorkspaceEntry;
  objectId: string;
  options: Graph2DRevolveOptions;
  previous?: Math3DProject;
  stableKey: string;
};

/** Freezes a Graph generation, a Curve, a revolution Surface, and a measured Mesh as one Project. */
export function buildGraphRevolutionStudy({ graph, graphEntry, objectId, options, previous, stableKey }: StudyInput) {
  const profile = graph.source.objects.find(object => object.id === objectId);
  if (!profile || profile.kind !== "explicit-cartesian" && profile.kind !== "parametric")
    throw new TypeError("Select an explicit or parametric profile.");
  if (graphEntry.module !== "graph2d" || graphEntry.expected.id !== graph.identity.id ||
      graphEntry.expected.revision !== graph.identity.revision || graphEntry.expected.structuralHash !== graph.identity.structuralHash)
    throw new TypeError("The saved Graph command history differs from the current profile.");
  if (previous && !linkedRevolutionStudyOptions(previous, graph.identity.id, objectId))
    throw new TypeError("The saved study belongs to another profile.");
  const generation = viewerSourceFromDocument(graph);
  const periodic = graph2DProfileClosesSmoothly(graph, profile);
  const curveModel = promoteGraph2DToCurve(graph, objectId);
  const curveKey = [GRAPH_REVOLUTION_STUDY, "curve", generation, objectId];
  const curveSource = { ...curveModel.document.source, domain: { ...curveModel.document.source.domain, closed: periodic, periodic } };
  let curve = createCurveDocument({ stableKey: curveKey, metadata: curveModel.document.metadata, source: curveSource });
  const savedCurve = previous?.workspace.entries.find(entry => entry.expected.id === curve.identity.id);
  if (savedCurve && (savedCurve.expected.revision !== curve.identity.revision || savedCurve.expected.structuralHash !== curve.identity.structuralHash))
    curve = createCurveDocument({ stableKey: [...curveKey, savedCurve.expected], metadata: curveModel.document.metadata, source: curveSource });
  const curveGeneration = viewerSourceFromDocument(curve);
  const generated = revolveGraph2DProfile(graph, objectId, options);
  const surface = createSurfaceDocument({
    stableKey: [GRAPH_REVOLUTION_STUDY, "surface", generation, objectId, options as CanonicalJsonValue],
    source: { ...generated.document.source, definition: { ...generated.document.source.definition,
      sourceIds: [graph.identity.id, curve.identity.id],
      settings: { ...generated.document.source.definition.settings, linkedRevolutionStudy: true, periodicProfile: periodic } } },
    metadata: generated.document.metadata,
  });
  const surfaceGeneration = viewerSourceFromDocument(surface);
  if (previous?.workspace.entries.some(entry => entry.expected.id === surface.identity.id)) {
    return { project: previous, surfaceId: surface.identity.id, unchanged: true as const };
  }
  const curveRelation = createDocumentRelation({ ...curveModel.relation, target: { type: "document", generation: curveGeneration } });
  const graphRelation = createDocumentRelation({ ...generated.relation, target: { type: "document", generation: surfaceGeneration } });
  const curveRelationToSurface = createDocumentRelation({
    kind: "derived-from", sources: [curveGeneration], sourceOrder: "ordered",
    target: { type: "document", generation: surfaceGeneration }, operation: CURVE_TO_SURFACE,
    parameters: { axis: options.axis, orientation: options.orientation,
      angleMin: options.angleMin ?? 0, angleMax: options.angleMax ?? 2 * Math.PI, periodic },
  });
  const entries: MixedWorkspaceEntry[] = [
    ...(previous?.workspace.entries.filter(entry => entry.expected.id !== graph.identity.id && entry.expected.id !== curve.identity.id) ?? []),
    graphEntry, { module: "curve", checkpoint: curve, expected: curve.identity, replay: null },
    { module: "surface", checkpoint: surface, expected: surface.identity, replay: null },
  ];
  const base = createMixedWorkspaceDocument({
    ...previous?.workspace, entries, activeDocumentIds: [surface.identity.id, graph.identity.id, curve.identity.id],
    artifacts: previous?.workspace.artifacts ?? [], constructions: previous?.workspace.constructions ?? [],
    results: previous?.workspace.results ?? [],
    committedSelection: null, relations: [...(previous?.workspace.relations.filter(relation => relation.relationId !== curveRelation.relationId) ?? []),
      curveRelation, graphRelation, curveRelationToSurface],
  });
  const mesh = createSavedSurfaceMesh(base, surface, { documents: verifyMixedWorkspaceReplay(base) });
  const result = analyzeSavedMesh(mesh.adapter, "curvature");
  const workspace = appendSavedMeshAnalysis(mesh.workspace, result);
  const title = `${profile.label.slice(0, 139)} · Revolution study`;
  const project = previous ? replaceMath3DProjectWorkspace(previous, workspace)
    : updateMath3DProjectMetadata(createMath3DProject(workspace, { stableKey, title }), {
      title, tags: [GRAPH_REVOLUTION_STUDY],
      description: "An editable Graph profile with recorded Curve, Surface of revolution, Mesh, and numerical Mesh curvature evidence. Open the source Graph to regenerate the linked study.",
    });
  return { project, surfaceId: surface.identity.id, adapter: mesh.adapter, unchanged: false as const };
}
