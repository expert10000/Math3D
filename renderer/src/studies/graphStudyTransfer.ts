import { applyGraph2DAuthoring, promoteGraph2DToCurve, promoteGraph2DToGeometry,
  type Graph2DAuthoringAction } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";

/** Validate the promotion before adding a function to the live undo history. */
export function transferGraphStudy(adapter: Graph2DCommandAdapter, action: Graph2DAuthoringAction,
  target: "Geometry" | "Curves") {
  if (action.type !== "create") throw Error("Select a function to transfer.");
  const before = adapter.document();
  const selected = before.source.objects.find(o => o.id === before.selection.objectId);
  const promote = target === "Geometry" ? promoteGraph2DToGeometry : promoteGraph2DToCurve;
  if (selected?.kind === "explicit-cartesian" && selected.expression.source === action.draft.expression)
    return promote(before, selected.id);
  const scene = applyGraph2DAuthoring(before, action);
  const preview = new Graph2DCommandAdapter(before).commitScene(scene, action.type);
  const id = preview.selection.objectId;
  if (!id) throw Error("No function was created.");
  const promotion = promote(preview, id);
  const live = adapter.commitScene(scene, action.type);
  return live.identity.revision === preview.identity.revision &&
    live.identity.structuralHash === preview.identity.structuralHash ? promotion : promote(live, id);
}
