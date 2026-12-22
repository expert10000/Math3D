import {
  createAtlasReference,
  createAtlasSurfaceDocument,
  runSurfaceCommand,
  createMixedWorkspaceDocument,
  createMath3DProject,
  createDocumentRelation,
  viewerSourceFromDocument,
  measurePlane,
  sectionSurface,
  type SectionSurface,
} from "@math3d/core";
import type { PlaneRecipe } from "../components/PlaneInspector";
import { planeCurve } from "./planePaths";
function surfaceDocument(mesh: SectionSurface) {
  if (mesh.major !== null && mesh.tube !== null)
    return createAtlasSurfaceDocument(
      createAtlasReference("torus", { R: mesh.major, r: mesh.tube }),
    );
  if (mesh.radius !== null)
    return createAtlasSurfaceDocument(
      createAtlasReference("sphere", { R: mesh.radius }),
    );
  if (mesh.source.startsWith("Cylinder["))
    return createAtlasSurfaceDocument(
      createAtlasReference("cylinder", { R: mesh.positions[0] }),
    );
  const plot = runSurfaceCommand(mesh.source);
  if (typeof plot === "number" || Array.isArray(plot))
    throw Error("Expected a chart");
  return plot.document;
}
export function planeProject(
  recipe: PlaneRecipe,
  selected: number,
  key: string,
) {
  const mesh = sectionSurface(recipe.source, recipe.side);
  const surface = surfaceDocument(mesh);
  const cut = measurePlane(mesh, recipe.normal, recipe.distance);
  if (!cut.contours[selected] || cut.contours.length > 24)
    throw Error("Select a path in a study with 1–24 contours");
  const curves = cut.contours.map((p) =>
    planeCurve(cut, p.id, recipe.source + " @ " + recipe.side),
  );
  const relations = curves.map((curve, id) =>
    createDocumentRelation({
      kind: "derived-from",
      sourceOrder: "ordered",
      sources: [viewerSourceFromDocument(surface)],
      target: { type: "document", generation: viewerSourceFromDocument(curve) },
      operation: "surface.plane-contour",
      parameters: { ...recipe, component: id },
    }),
  );
  const workspace = createMixedWorkspaceDocument({
    entries: [
      {
        module: "surface",
        checkpoint: surface,
        expected: surface.identity,
        replay: null,
      },
      ...curves.map((curve) => ({
        module: "curve" as const,
        checkpoint: curve,
        expected: curve.identity,
        replay: null,
      })),
    ],
    activeDocumentIds: [curves[selected].identity.id, surface.identity.id],
    relations,
    results: [],
    artifacts: [],
    constructions: [],
    committedSelection: null,
  });
  return createMath3DProject(workspace, {
    stableKey: key,
    title: "Plane sections · " + curves.length + " paths",
  });
}
