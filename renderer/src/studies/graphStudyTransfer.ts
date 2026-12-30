import { applyGraph2DAuthoring, inspectGraph2DFunctionPoint, promoteGraph2DToCurve, promoteGraph2DToGeometry,
  type Graph2DAuthoringAction } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import type { GraphStudyResult } from "./graphStudyModel";

/** Publish the prepared function, viewport and probe as one native undo step. */
export function openCalculusScene(adapter: Graph2DCommandAdapter, study: Extract<GraphStudyResult, { kind: "function" }>, x: number) {
  const scene = applyGraph2DAuthoring(adapter.document(), study.action);
  const objectId = scene.selection.objectId;
  if (!objectId || !Number.isFinite(x)) throw Error("A function and finite probe coordinate are required.");
  const point = inspectGraph2DFunctionPoint(study.document, study.objectId, x);
  if (!point) throw Error("The prepared function is unavailable.");
  return adapter.commitScene({ ...scene,
    display: { ...scene.display, viewport: study.document.display.viewport },
    selection: { objectId, probe: point.value == null ? null : { objectId, x, y: point.value } },
  }, study.action.type);
}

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
