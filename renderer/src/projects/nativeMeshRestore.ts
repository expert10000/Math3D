import { MESH_COMMAND_TYPES, type MeshDocument, type MeshResourceReference } from "@math3d/core";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import { meshReplayResourceReferences, type MeshReplayBundle } from "../mesh/meshReplay";

const kinds = new Set(["import", "bakedFromImplicit", "bakedFromExplicit", "bakedFromParam", "bakedFromWeierstrass", "detachedMesh", "geometryObject", "polyhedronPreset", "halfspaceIntersection", "convexHull", "csg", "proceduralObjects", "derivedSurface", "derivedCurve", "derivedVolume", "derivedVectorFieldIsosurface", "derivedScalarFieldIsosurface", "surface-tessellation"]);
/** The resource-backed viewer consumes the saved buffers, never regenerating their originating recipe. */
export const meshDocumentEditable = (document: MeshDocument): boolean => {
  const origin = document.source.origin as Record<string, unknown> | null;
  if (!origin || typeof origin !== "object" || Array.isArray(origin) || typeof origin.kind !== "string" || !kinds.has(origin.kind)) return false;
  const textFields = ["filename", "objectId", "objectName", "id", "label", "fromKind", "fromLabel", "meshId", "sourceSurfaceId", "sourceSurfaceLabel", "sourceCurveId", "sourceVolumeId", "role", "state", "algorithm", "variant"];
  if (textFields.some((field) => origin[field] !== undefined && typeof origin[field] !== "string")) return false;
  if (origin.kind === "import" && origin.format !== undefined && !["stl", "obj", "ply", "gltf", "glb"].includes(String(origin.format))) return false;
  const transform = (value: unknown) => {
    if (value === undefined) return true;
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    return ["position", "rotation", "scale"].every((field) => {
      const vector = (value as Record<string, unknown>)[field] as Record<string, unknown> | undefined;
      return !!vector && ["x", "y", "z"].every((axis) => typeof vector[axis] === "number" && Number.isFinite(vector[axis]));
    });
  };
  if (origin.kind === "geometryObject") {
    if (!transform(origin.transform)) return false;
    if (origin.objects !== undefined && (!Array.isArray(origin.objects) || !origin.objects.every((item) => item && typeof item === "object" && !Array.isArray(item) &&
      ["objectId", "objectName"].every((field) => item[field] === undefined || typeof item[field] === "string") && transform(item.transform)))) return false;
  }
  if (origin.kind === "derivedSurface") {
    const units = origin.units as Record<string, unknown> | undefined;
    if (!units || ["length", "area", "gaussianCurvature", "meanCurvature"].some((field) => typeof units[field] !== "string")) return false;
  }
  if (origin.kind === "derivedVectorFieldIsosurface") {
    const source = origin.source as Record<string, unknown> | undefined;
    const recipe = origin.recipe as Record<string, unknown> | undefined;
    const topology = origin.topology as Record<string, unknown> | undefined;
    if (!source || typeof source.documentId !== "string" ||
        !Number.isSafeInteger(source.revision) ||
        typeof source.structuralHash !== "string" ||
        !recipe || typeof recipe.level !== "number" ||
        typeof recipe.unit !== "string" ||
        !Array.isArray(recipe.clipBounds) ||
        !Number.isSafeInteger(recipe.triangleBudget) ||
        !Array.isArray(recipe.gridShape) ||
        !topology || typeof topology.watertight !== "boolean" ||
        typeof topology.boundaryEdgeCount !== "number" ||
        typeof topology.clipBoundaryEdgeCount !== "number" ||
        typeof topology.nonManifoldEdgeCount !== "number") return false;
  }
  if (origin.kind === "derivedScalarFieldIsosurface") {
    const generation = (value: unknown): value is Record<string, unknown> & { documentId: string;
      revision: number; structuralHash: string } => !!value && typeof value === "object" &&
      typeof (value as Record<string, unknown>).documentId === "string" &&
      Number.isSafeInteger((value as Record<string, unknown>).revision) &&
      typeof (value as Record<string, unknown>).structuralHash === "string";
    const derived = origin.derived as Record<string, unknown> | undefined;
    const recipe = origin.recipe as Record<string, unknown> | undefined;
    if (!generation(derived) || typeof derived.recipeHash !== "string" ||
        !generation(origin.vectorSource) ||
        !Array.isArray(origin.vectorSources) || !origin.vectorSources.length ||
        !origin.vectorSources.every(generation) ||
        !origin.vectorSources.some(source => source.documentId ===
          (origin.vectorSource as { documentId: string }).documentId) ||
        typeof origin.sampleHash !== "string" ||
        !recipe || typeof recipe.level !== "number" ||
        typeof recipe.unit !== "string" ||
        !Array.isArray(recipe.clipBounds) ||
        !Number.isSafeInteger(recipe.triangleBudget) ||
        !Number.isSafeInteger(recipe.timeBudgetMs) ||
        !Array.isArray(recipe.gridShape) ||
        typeof origin.complete !== "boolean") return false;
  }
  return true;
};

/** Undo/redo must not activate an origin the host cannot consume. */
export const meshReplayEditable = (document: MeshDocument, replay?: MeshReplayBundle): boolean => {
  if (!meshDocumentEditable(document) || replay && !meshDocumentEditable(replay.checkpoint.document)) return false;
  for (const transaction of replay?.transactions ?? []) for (const command of [...transaction.commands, ...transaction.inverseCommands]) if (command.command.type === MESH_COMMAND_TYPES.commitResource) {
    const source = (command.command.payload as unknown as { source: MeshDocument["source"] }).source;
    if (!meshDocumentEditable({ ...document, source })) return false;
  }
  return true;
};

export const restoreNativeMeshAdapter = (document: MeshDocument, replay: MeshReplayBundle | undefined,
  read: (reference: MeshResourceReference) => Uint8Array | null | undefined) => {
  const load = (reference: MeshResourceReference) => {
    const bytes = read(reference);
    if (!bytes) throw new TypeError(`Missing Mesh source resource '${reference.id}'.`);
    return bytes;
  };
  if (!replay) return MeshDocumentAdapter.restore({ document, resourceBytes: load(document.source.resource) });
  const resources = meshReplayResourceReferences(replay).map(reference => ({ reference, bytes: load(reference) }));
  return MeshDocumentAdapter.restoreReplay({ ...replay, resources });
};
