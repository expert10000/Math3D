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
