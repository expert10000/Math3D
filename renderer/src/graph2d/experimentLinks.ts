import {
  promoteGraph2DToCurve,
  promoteGraph2DToGeometry,
  revolveGraph2DProfile,
  type Graph2DDocument,
} from "@math3d/core";
import type { Experiment } from "../kernel/experiment";
import { studyDraft } from "./experimentProjection";
export const revolution = { orientation: "negative", axis: "y" } as const;
export function matchingProfile(doc: Graph2DDocument, run: Experiment) {
  const selected = doc.source.objects.find(
    (o) => o.id === doc.selection.objectId,
  );
  if (selected?.kind !== "parametric" || run.data.kind === "cubic") return;
  const action = studyDraft(doc, run);
  if (action.type !== "create-parametric") return;
  const { draft } = action;
  if (
    selected.xExpression.source !== draft.xExpression ||
    selected.yExpression.source !== draft.yExpression ||
    selected.domain.min !== draft.domain.min ||
    selected.domain.max !== draft.domain.max ||
    !selected.domain.includeMin ||
    !selected.domain.includeMax
  )
    return;
  return selected.id;
}
export function promoteExperiment(
  doc: Graph2DDocument,
  run: Experiment,
  target: "curve" | "surface" | "geometry",
) {
  const id = matchingProfile(doc, run);
  if (!id)
    throw Error(
      "Select the matching profile. Independent edits are preserved.",
    );
  if (target === "curve") return promoteGraph2DToCurve(doc, id);
  if (target === "geometry") return promoteGraph2DToGeometry(doc, id);
  if (run.data.kind !== "ring")
    throw Error("Only the offset circular profile is revolved.");
  return revolveGraph2DProfile(doc, id, revolution);
}
