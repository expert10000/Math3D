import { defaultVectorField3DWorkspace, fieldExplorerWorkflow, normalizeVectorField3DDocument,
  resolveFieldExplorerBaseline, reviseVectorField3DWorkspace, structuralHash,
  vectorField3DSliceCoordinates, type Math3DProject, type VectorField3DDocument,
  type VectorField3DWorkspace } from "@math3d/core";

type FieldPick = Pick<VectorField3DWorkspace, "selectedLayer" | "probe">;

export function stageFieldProbe(document: VectorField3DDocument, pick: FieldPick, inspector?: "probe") {
  const workspace = document.workspace ?? defaultVectorField3DWorkspace(document.source);
  if (pick.probe && document.source.field.kind === "scientific-bundle" &&
      pick.probe.some((coordinate, axis) => !vectorField3DSliceCoordinates(document, axis as 0 | 1 | 2)
        .some(sample => Math.abs(sample - coordinate) < 1e-9)))
    throw new RangeError("Choose a physical coordinate on the bounded verified sample lattice.");
  return reviseVectorField3DWorkspace(document, { ...workspace, ...pick,
    sliceCoordinates: workspace.viewsLinked && pick.probe ? pick.probe : workspace.sliceCoordinates,
    ...(inspector ? { explorer: { ...fieldExplorerWorkflow(document), inspectorSection: inspector } } : {}) });
}

/** Field Explorer's receiving contract. The Journey host owns cancellation and publication. */
export const fieldJourneyAdapter = {
  key(document: VectorField3DDocument, project?: Math3DProject) {
    const checked = normalizeVectorField3DDocument(document);
    if (!checked.ok) throw new Error(checked.errors.join(" "));
    const baseline = resolveFieldExplorerBaseline(project, checked.value);
    if (fieldExplorerWorkflow(checked.value).comparisonVisible && !baseline)
      throw new Error("Resolve the pinned Field Explorer baseline first.");
    return structuralHash({ project: project?.identity.id ?? null, document: checked.value,
      baseline: baseline?.identity ?? null });
  },
  prepare(document: VectorField3DDocument, pick: FieldPick) {
    return stageFieldProbe(document, pick, "probe");
  },
};

export type FieldWorkspaceMode = "guided" | "full" | "native";

/** Presentation is independent of the scientific checkpoint. */
export function fieldWorkspacePresentation(mode: FieldWorkspaceMode, layout: VectorField3DWorkspace["layout"],
  panels: { hideSources: boolean; hideInspector: boolean }) {
  return {
    sources: mode !== "native" && layout !== "viewer-focus" && !panels.hideSources,
    inspector: mode !== "native" && !panels.hideInspector,
    guide: mode === "guided",
  };
}
