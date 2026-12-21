import { createProjectNote, upsertMath3DProjectNote } from "@math3d/core";
import {
  structuralHash,
  evaluateGraph2DPromotionGeometry,
  weldGraph2DRevolutionStudySeams,
} from "@math3d/core";
import { liftSection, sectionDraft } from "./linkedSections";
import {
  captureProjectResources,
  exportProjectPackage,
  parseProjectPackage,
  projectResourceInventory,
} from "../projects/projectResources";
import { inspectProjectCompatibility } from "../projects/projectTransfer";
import { readSectionProject } from "./sectionProjects";
import { decodeMeshBuffers, measureRingSlice } from "@math3d/core";
import {
  createMixedWorkspaceDocument,
  replaceMath3DProjectWorkspace,
  updateMath3DProjectMetadata,
} from "@math3d/core";
import {
  buildGraphRevolutionStudy,
  GRAPH_REVOLUTION_STUDY,
} from "../projects/graphRevolutionStudy";
import { buildSectionProject } from "./sectionProjects";
import { revolution } from "./experimentLinks";
import {
  applyGraph2DAuthoring,
  type Graph2DDocument,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { allLinks, restoreSection, type History } from "./sectionHistory";
import { linkStatus } from "./linkedSections";

export function ringTargets(doc: Graph2DDocument, state: History) {
  const history = restoreSection(JSON.stringify(state), doc.identity.id);
  const active = history.link,
    source = history.steps[history.index];
  if (
    !active ||
    source.kind !== "ring" ||
    active.source.kind !== "ring" ||
    linkStatus(doc, active, source) !== "current"
  )
    throw Error("Select a current ring section before packaging");
  const { R, r } = source.cut;
  const targets = allLinks(history).map((link) => {
    if (
      link.source.kind !== "ring" ||
      link.source.cut.R !== R ||
      link.source.cut.r !== r ||
      link.family !== active.family
    )
      throw Error("Use cuts from one linked ring for a mesh package");
    if (linkStatus(doc, link, link.source) !== "current")
      throw Error("Repair edited or missing cuts before export");
    return { id: link.id, ...link.source.cut };
  });
  return { R, r, targets, history };
}
function profileAction(R: number, r: number) {
  return {
    type: "create-parametric",
    draft: {
      label: "Section meridian",
      xExpression: R + "+" + r + "*cos(t)",
      yExpression: r + "*sin(t)",
      domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
      style: {
        color: "#c47b24",
        lineWidth: 2,
        lineStyle: "solid",
        visible: false,
      },
    },
  } as const satisfies Graph2DAuthoringAction;
}
/** Only the detached snapshot gains a meridian. */
export function snapshotProfile(doc: Graph2DDocument, state: History) {
  const { R, r, history } = ringTargets(doc, state);
  const adapter = new Graph2DCommandAdapter(doc);
  const action = profileAction(R, r);
  const graph = adapter.commitScene(
    applyGraph2DAuthoring(doc, action),
    action.type,
  );
  return { graph, history, profile: graph.selection.objectId! };
}
export function ringWorkspace(
  doc: Graph2DDocument,
  state: History,
  stableKey: string,
) {
  const { graph, history, profile } = snapshotProfile(doc, state);
  const cuts = buildSectionProject(graph, history, stableKey);
  const graphEntry = cuts.workspace.entries.find(
    (e) => e.module === "graph2d",
  )!;
  const run = buildGraphRevolutionStudy({
    graph,
    objectId: profile,
    graphEntry,
    options: revolution,
    stableKey,
  });
  if (run.unchanged) throw Error("Expected new mesh");
  const base = run.project.workspace;
  const workspace = createMixedWorkspaceDocument({
    ...base,
    activeDocumentIds: [graph.identity.id],
    entries: [
      ...base.entries,
      ...cuts.workspace.entries.filter((e) => e.module === "curve"),
    ],
    relations: [...base.relations, ...cuts.workspace.relations],
  });
  const project = updateMath3DProjectMetadata(
    replaceMath3DProjectWorkspace(cuts, workspace),
    {
      title: "Section mesh · " + allLinks(history).length + " cuts",
      tags: [GRAPH_REVOLUTION_STUDY, "ring-sections"],
      description:
        "Section curves use Z up. Rotate (x,y,z) to (x,z,−y) for the Y-axis revolution and its stored mesh. Model lengths are unitless.",
    },
  );
  return { project, adapter: run.adapter };
}
export function ringPackageBytes(
  doc: Graph2DDocument,
  state: History,
  stableKey: string,
) {
  const { project, adapter } = ringWorkspace(doc, state, stableKey);
  const ref = adapter.document().source.resource;
  const res = captureProjectResources(project, (item) =>
    item.id === ref.id ? adapter.resources.bytes(ref) : null,
  );
  const report = inspectRingPackage(exportProjectPackage(project, res));
  const note = createProjectNote({
    projectId: project.identity.id,
    kind: "text",
    title: "Mesh section measurements",
    body: ringReport(report),
    stableKey: ["ring-slice", ref.id],
    createdAt: Date.now(),
  });
  const annotated = upsertMath3DProjectNote(project, note);
  return exportProjectPackage(
    annotated,
    captureProjectResources(annotated, (item) => res.bytes(item)),
  );
}
export function inspectRingPackage(raw: string) {
  const { project, resources } = parseProjectPackage(raw);
  const { history, graph } = readSectionProject(project);
  const { R, r, targets } = ringTargets(graph, history);
  const compatibility = inspectProjectCompatibility(project, { resources });
  if (!compatibility.canOpenWorkspace)
    throw Error(compatibility.reasons.join(" "));
  const refs = projectResourceInventory(project).filter(
    (x) => x.kind === "mesh-buffers",
  );
  if (refs.length !== 1) throw Error("Expected a single saved ring mesh");
  const bytes = resources.bytes(refs[0]);
  if (!bytes) throw Error("Missing mesh buffers");
  const { positions, indices } = decodeMeshBuffers(bytes);
  if (!indices) throw Error("Expected indexed saved mesh");
  const { entries, relations, results } = project.workspace;
  const surface = entries.find((e) => e.module === "surface")?.checkpoint,
    mesh = entries.find((e) => e.module === "mesh")?.checkpoint;
  if (
    surface?.format !== "math3d.surface-document" ||
    mesh?.format !== "math3d.mesh-document" ||
    entries.length !== targets.length + 4 ||
    results.length !== 1 ||
    results[0].provenance.operation.type !== "mesh.saved.curvature"
  )
    throw Error("Missing linked surface, cuts or curvature");
  const { definition, parameters } = surface.source;
  const draft = profileAction(R, r).draft;
  const edge = relations.find(
    (e) =>
      e.operation === "graph2d.revolve-surface" &&
      e.sources[0]?.documentId === graph.identity.id &&
      e.target.type === "document" &&
      e.target.generation.documentId === surface.identity.id,
  );
  const profileId = (edge?.parameters as { sourceObjectId?: string })
    ?.sourceObjectId;
  const profile = graph.source.objects.find((o) => o.id === profileId);
  if (
    profile?.kind !== "parametric" ||
    profile.xExpression.source !== draft.xExpression ||
    profile.yExpression.source !== draft.yExpression ||
    definition.expressions?.x !== draft.xExpression ||
    definition.expressions?.y !== draft.yExpression ||
    parameters.axis !== "y" ||
    definition.settings?.orientation !== "negative" ||
    !relations.some(
      (e) =>
        e.operation === "surface.tessellate-saved" &&
        e.sources[0]?.documentId === surface.identity.id &&
        e.target.type === "document" &&
        e.target.generation.documentId === mesh.identity.id,
    )
  )
    throw Error("Ring profile or axis differs from the saved mesh");
  for (const link of allLinks(history)) {
    const action = sectionDraft(link.source),
      target = graph.source.objects.find((o) => o.id === link.id);
    const lifted = liftSection(graph, link, link.source);
    if (
      target?.kind !== "parametric" ||
      action.type !== "create-parametric" ||
      target.xExpression.source !== action.draft.xExpression ||
      target.yExpression.source !== action.draft.yExpression ||
      !entries.some(
        (e) =>
          structuralHash(e.expected) ===
          structuralHash(lifted.document.identity),
      )
    )
      throw Error("Section does not reproduce its Curve");
  }
  // Compare the retained index order and Float32 coordinates with a fresh
  // evaluation. Allow a few ulps across JS engines.
  const expected = weldGraph2DRevolutionStudySeams(
    surface,
    evaluateGraph2DPromotionGeometry(surface),
  );
  if (
    indices.length !== expected.indices.length ||
    positions.length !== expected.positions.length ||
    indices.some((x, i) => x !== expected.indices[i]) ||
    positions.some(
      (x, i) =>
        !Number.isFinite(x) ||
        Math.abs(x - expected.positions[i]) > 5e-7 * Math.max(1, Math.abs(x)),
    )
  )
    throw Error("Mesh differs from the retained surface");
  const rows = targets.map(({ id, h, branch }) => {
    const { loops, ...result } = measureRingSlice(
      { positions, indices },
      R,
      r,
      h,
      "y",
    );
    return {
      ...result,
      id,
      branch,
      loops: loops.map(({ vertices, ...metrics }) => ({
        ...metrics,
        samples: vertices.length,
      })),
    };
  });
  return {
    project,
    resources,
    history,
    graph,
    rows,
    meshBytes: bytes.length,
    triangles: indices.length / 3,
  };
}
export type RingReview = ReturnType<typeof inspectRingPackage>;
export function ringReport(review: RingReview) {
  const { rows, triangles } = review;
  const format = (x: number | null) =>
    x === null ? "unresolved" : Number(x.toPrecision(8)).toString();
  return [
    "Measured on " +
      triangles +
      " archived triangles. Unitless Y-axis revolution. Compare command Z with mesh Y and command Y with −Z.",
    "Object / command / reference area / mesh area / absolute error",
    ...rows.map((v) =>
      [
        v.id,
        "M3DMeshSection[" + [v.R, v.r, v.h].join(",") + "]",
        format(v.referenceArea),
        format(v.area),
        format(v.areaError),
      ].join(" · "),
    ),
  ].join("\n");
}
