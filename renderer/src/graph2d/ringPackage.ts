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
  return exportProjectPackage(project, res);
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
