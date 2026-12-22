import { useMemo } from "react";
import {
  matchesScientificSourceGeneration,
  viewerSourceFromDocument,
  type Graph2DDocument,
  type Math3DProject,
  type VectorField3DDocument,
} from "@math3d/core";
import type { ProjectScientificCursor } from "../components/scientificCursor";
import { readFieldExplorerSession } from "../vectorfield3d/VectorField3DPanel";
import { pointTableStore } from "./pointTableStore";
import { projectFieldCursorToAnalyticLine } from "./fieldGraphCursor";
import {
  currentGraphCurvePair,
  projectCurveParameterToGraph,
} from "./graphCurveCursor";

// Match the saved source generation before showing a cursor from another workspace.
export function useGraphSelection(
  document: Graph2DDocument,
  project: Math3DProject | null | undefined,
  fieldCursor: ProjectScientificCursor | null,
  curveCursor: ProjectScientificCursor | null,
  vectorField3DDocument: VectorField3DDocument | null,
  savedVectorField3D: VectorField3DDocument | null | undefined,
) {
  const selectedObject = document.source.objects.find(
    (item) => item.id === document.selection.objectId,
  );
  const fieldCursorProjection = useMemo(
    () =>
      fieldCursor &&
      selectedObject?.kind === "point-series" &&
      selectedObject.analyticOrigin
        ? projectFieldCursorToAnalyticLine(
            fieldCursor,
            selectedObject.analyticOrigin,
            selectedObject.id,
            pointTableStore.resolve(selectedObject.table),
            readFieldExplorerSession() ??
              vectorField3DDocument ??
              savedVectorField3D ??
              null,
          )
        : null,
    [fieldCursor, selectedObject, vectorField3DDocument, savedVectorField3D],
  );
  const curveCursorProjection = useMemo(() => {
    if (
      !curveCursor ||
      !project ||
      !selectedObject ||
      !project.workspace.relations.some(
        (item) =>
          item.operation === "graph2d.promote-curve" &&
          item.sources[0]?.documentId === document.identity.id &&
          item.target.type === "document" &&
          item.target.generation.documentId === curveCursor.source.documentId,
      )
    )
      return null;
    const pair = currentGraphCurvePair(
      project,
      document.identity.id,
      curveCursor.source.documentId,
    );
    if (
      !pair ||
      !matchesScientificSourceGeneration(
        viewerSourceFromDocument(document),
        viewerSourceFromDocument(pair.graph),
      )
    )
      return {
        status: "incompatible-source" as const,
        reason: "The active Graph source differs from the saved promotion.",
      };
    return projectCurveParameterToGraph(
      curveCursor,
      project,
      document.identity.id,
      selectedObject.id,
    );
  }, [curveCursor, project, document, selectedObject]);
  const selectedGraphCurve = useMemo(() => {
    if (!project || !selectedObject) return null;
    for (const entry of project.workspace.entries) {
      if (entry.module !== "curve") continue;
      const pair = currentGraphCurvePair(
        project,
        document.identity.id,
        entry.expected.id,
      );
      if (
        pair?.object.id === selectedObject.id &&
        matchesScientificSourceGeneration(
          viewerSourceFromDocument(document),
          viewerSourceFromDocument(pair.graph),
        )
      )
        return pair;
    }
    return null;
  }, [project, document, selectedObject]);
  const selectedProjectProfile =
    selectedObject?.kind === "point-series"
      ? selectedObject.projectProfileOrigin
      : undefined;
  const selectedComparisonProfile =
    selectedObject?.kind === "point-series"
      ? selectedObject.comparisonProfileOrigin
      : undefined;
  const selectedSpectrum =
    selectedObject?.kind === "point-series"
      ? selectedObject.temporalSpectrumOrigin
      : undefined;
  const selectedFtle =
    selectedObject?.kind === "point-series"
      ? selectedObject.temporalFtleOrigin
      : undefined;
  const selectedPoincare =
    selectedObject?.kind === "point-series"
      ? selectedObject.poincareOrigin
      : undefined;
  return {
    selectedObject,
    fieldCursorProjection,
    curveCursorProjection,
    selectedGraphCurve,
    selectedProjectProfile,
    selectedComparisonProfile,
    selectedSpectrum,
    selectedFtle,
    selectedPoincare,
  };
}
