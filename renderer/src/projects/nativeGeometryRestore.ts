import { CONSTRAINT_PARAMETERS } from "../geometry/constraintExpressions";
import { CONSTRAINTS } from "../geometry/directedConstraints";
import { DIMENSIONS } from "../geometry/liveDimensions";
import { canonicalJsonStringify, geometryDocumentToSceneDocument, SAGE_LOCUS_GEOMETRY_EXTENSION, type CanonicalJsonValue, type GeometryDocument, type MixedWorkspaceDocument } from "@math3d/core";
import { normalizeMeshFaceRegionLink } from "../mesh/meshDerivedGeometry";

export const LIVE_GEOMETRY_CONSTRUCTIONS = "math3d.geometry.live-derived.v1";
export const GEOMETRY_DATASET_MESH_OBJECTS = "math3d.geometry.datasetMeshObjects.v1";
const supportedConstructions = new Set([
  "vertex-point-marker", "vertex-coordinate-label", "vertex-normal-endpoint", "vertex-translated-copy-point", "edge-midpoint", "edge-line-through-two-vertices", "edge-line-through-midpoint-and-vertex", "edge-direction-vector", "edge-perpendicular-bisector-line", "edge-aligned-axis", "edge-parallel-line-through-vertex", "edge-equal-length-copied-segment", "plane-normal-line-through-vertex", "face-centroid", "face-normal-line", "face-line-perpendicular-to-plane", "face-tangent-plane-preview", "face-plane-through-centroid", "face-plane-normal-to-selected-edge", "face-offset-plane", "face-parallel-face-plane", "face-plane-through-three-vertices", "line-pair-intersection-point", "line-pair-common-perpendicular", "line-pair-plane-through-lines", "line-pair-mid-plane", "line-pair-angle-marker", "object-centroid", "object-bounding-box", "object-principal-axes-preview", "object-principal-plane", "object-best-fit-plane", "object-symmetry-plane-preview", "object-circumscribed-sphere-preview", "object-inscribed-reference-sphere",
]);
const record = (value: unknown): value is Record<string, any> => !!value && typeof value === "object" && !Array.isArray(value);
const finiteTransform = (value: unknown): boolean => value === undefined || record(value) &&
  ["position", "rotation", "scale"].every((field) => record(value[field]) &&
    ["x", "y", "z"].every((axis) => typeof value[field][axis] === "number" && Number.isFinite(value[field][axis])));
export const geometryEditorSeed = (document: GeometryDocument) => {
  // Procedural objects and their live-derived constructions have a native adapter.
  // Point/scene primitives and separate canonical construction graphs use another UI.
  if (document.source.geometry || document.source.surfaces.length || document.source.constructions.length || document.source.relationships.length || document.display.overlays.length || document.display.cameras.length)
    throw new TypeError("This Geometry payload needs a different editor adapter.");
  const raw = document.source.extensions[LIVE_GEOMETRY_CONSTRUCTIONS] ?? [];
  if (!Array.isArray(raw) || raw.length > 80 || raw.some((entry) => !record(entry) || typeof entry.id !== "string" || !supportedConstructions.has(entry.type) || !["vertex", "edge", "face", "object"].includes(entry.sourceKind) || typeof entry.sourceObjectId !== "string" || typeof entry.dependent !== "boolean"))
    throw new TypeError("Unsupported Geometry construction state.");
  const datasetMeshObjects = document.source.extensions[GEOMETRY_DATASET_MESH_OBJECTS] ?? [];
  if (!Array.isArray(datasetMeshObjects) || datasetMeshObjects.length > 128 || datasetMeshObjects.some((entry) =>
    !record(entry) || typeof entry.id !== "string" || !record(entry.mesh) ||
    !finiteTransform(entry.transform) ||
    entry.sourceRevision !== undefined && (!Number.isSafeInteger(entry.sourceRevision) || entry.sourceRevision < 0) ||
    entry.derivedRegion != null && !normalizeMeshFaceRegionLink(entry.derivedRegion) ||
    !Array.isArray(entry.mesh.positions) || !Array.isArray(entry.mesh.indices) ||
    entry.mesh.positions.length % 3 !== 0 || entry.mesh.indices.length % 3 !== 0 ||
    entry.mesh.positions.some((value: unknown) => typeof value !== "number" || !Number.isFinite(value)) ||
    entry.mesh.indices.some((value: unknown) => !Number.isSafeInteger(value) || Number(value) < 0 || Number(value) >= entry.mesh.positions.length / 3)))
    throw new TypeError("Unsupported Geometry mesh representation state.");
  const datasetRevisions: Record<string, number> = {};
  for (const entry of datasetMeshObjects) {
    if (entry.sourceRevision !== undefined) { datasetRevisions[entry.id] = entry.sourceRevision; continue; }
    const linked = datasetMeshObjects.map((item) => normalizeMeshFaceRegionLink(item.derivedRegion))
      .filter((link) => link?.sourceObjectId === entry.id);
    const generations = [...new Set(linked.map((link) => link!.sourceRevision))];
    datasetRevisions[entry.id] = generations.length === 1 ? generations[0]! : 0;
  }
  const scene = geometryDocumentToSceneDocument(document);
  return { objects: scene.objects ?? [], datasetMeshObjects, datasetRevisions, constructions: raw.map((entry) => ({ ...(entry as Record<string, any>), id: String((entry as Record<string, any>).id), ...document.display.constructions[(entry as Record<string, any>).id], createdAt: document.metadata.constructionCreatedAt[(entry as Record<string, any>).id] ?? document.display.constructions[(entry as Record<string, any>).id]?.createdAt ?? 0 })) };
};
export const geometryDocumentEditable = (document: GeometryDocument) => { try { geometryEditorSeed(document); return true; } catch { return false; } };
/** The standalone mixed workspace editor restores procedural primitives with no external scene data. */
export const kernelGeometrySceneEditable = (document: GeometryDocument): boolean =>
  document.source.objects.every(object => object.type !== "constructed") &&
  Object.entries(document.source.extensions).every(([key, value]) =>
    (key === LIVE_GEOMETRY_CONSTRUCTIONS || key === GEOMETRY_DATASET_MESH_OBJECTS) && Array.isArray(value) && value.length === 0) &&
  geometryDocumentEditable(document);
/** Copy editable native fields while preserving every other mathematical/display input. */
export const geometrySourceFromEditor = (saved: GeometryDocument, live: GeometryDocument) => {
  const raw = live.source.extensions[LIVE_GEOMETRY_CONSTRUCTIONS] ?? [];
  const savedConstructions = saved.source.extensions[LIVE_GEOMETRY_CONSTRUCTIONS];
  const current = Array.isArray(raw) ? raw.map((entry) => {
    if (!record(entry)) return entry;
    const previous = Array.isArray(savedConstructions) ? savedConstructions.find((item) => record(item) && item.id === entry.id) : undefined;
    if (!record(previous) || previous.sourceObjectId !== entry.sourceObjectId) return entry;
    // The viewer fills missing cache/qualification fields on mount. Preserve the
    // saved absence; that automatic lookup is not a mathematical source edit.
    const next = { ...entry };
    for (const key of ["sourceRevision", "sourceTopologySignature", "sourceFaceSignature", "sourceEdgeSignature", "sourceVertexSignature"])
      if (!(key in previous)) delete next[key];
    return next;
  }) : raw;
  const extensions = { ...saved.source.extensions };
  if (live.source.extensions[CONSTRAINTS] !== undefined) extensions[CONSTRAINTS] = live.source.extensions[CONSTRAINTS];
  else delete extensions[CONSTRAINTS];
  if (live.source.extensions[CONSTRAINT_PARAMETERS] !== undefined) extensions[CONSTRAINT_PARAMETERS] = live.source.extensions[CONSTRAINT_PARAMETERS];
  else delete extensions[CONSTRAINT_PARAMETERS];
  if (live.source.extensions[DIMENSIONS] !== undefined) extensions[DIMENSIONS] = live.source.extensions[DIMENSIONS];
  else delete extensions[DIMENSIONS];
  if (Object.prototype.hasOwnProperty.call(extensions, LIVE_GEOMETRY_CONSTRUCTIONS) || Array.isArray(current) && current.length) extensions[LIVE_GEOMETRY_CONSTRUCTIONS] = current;
  const comparableMeshObjects = (value: unknown) => Array.isArray(value) ? value.map((item) => {
    if (!record(item)) return item;
    const { sourceRevision: _revision, ...copy } = item;
    for (const key of ["promotion", "restoredGeometryPreset", "sourceSelectionOverlay", "derivedRegion"])
      if (copy[key] == null) delete copy[key];
    if (copy.showLabel === false) delete copy.showLabel;
    if (record(copy.material)) {
      copy.material = { ...copy.material };
      if (copy.material.roughness === 0.3) delete copy.material.roughness;
      if (copy.material.metalness === 0.1) delete copy.material.metalness;
    }
    return copy;
  }) : value;
  if (Object.prototype.hasOwnProperty.call(extensions, GEOMETRY_DATASET_MESH_OBJECTS) ||
      Object.prototype.hasOwnProperty.call(live.source.extensions, GEOMETRY_DATASET_MESH_OBJECTS)) {
    const savedMeshes = saved.source.extensions[GEOMETRY_DATASET_MESH_OBJECTS];
    const liveMeshes = live.source.extensions[GEOMETRY_DATASET_MESH_OBJECTS] ?? [];
    extensions[GEOMETRY_DATASET_MESH_OBJECTS] = savedMeshes !== undefined &&
      canonicalJsonStringify(comparableMeshObjects(savedMeshes) as CanonicalJsonValue) ===
        canonicalJsonStringify(comparableMeshObjects(liveMeshes) as CanonicalJsonValue)
      ? savedMeshes : liveMeshes;
  }
  return { ...saved.source, objects: live.source.objects, extensions };
};
export const geometryDisplayFromEditor = (saved: GeometryDocument, live: GeometryDocument) => ({ ...saved.display, objects: live.display.objects, constructions: live.display.constructions,
  ...(live.display.study!==undefined?{study:live.display.study}:{}) });
export const independentQuantumPrimitiveCopy = (document: GeometryDocument) => {
  const provenance: unknown = document.source.extensions["quantum.promotion/v1"];
  return record(provenance) && provenance.conversion === "geometry" &&
    typeof provenance.sceneFingerprint === "string" && /^[a-f0-9]{64}$/.test(provenance.sceneFingerprint) &&
    !!document.source.geometry && !document.source.objects.length && !document.source.surfaces.length &&
    !document.source.constructions.length && !document.source.relationships.length;
};
const independentAlgebraicLocusCopy = (document: GeometryDocument) => {
  const source = document.source;
  // The Project parser validates this pinned locus extension. Its Geometry has
  // no procedural targets and cannot own the global scene-script construction.
  return SAGE_LOCUS_GEOMETRY_EXTENSION in source.extensions && source.geometry === null &&
    !source.objects.length && !source.surfaces.length && !source.constructions.length &&
    !source.relationships.length;
};
export const projectConstructionsEditable = (workspace: MixedWorkspaceDocument) => {
  if (!workspace.constructions.length) return true;
  // Independent quantum and Sage locus Geometry copies have no procedural
  // targets for the legacy global construction state. Keep one owner.
  if (workspace.entries.filter(entry => entry.module === "geometry" &&
    !(entry.checkpoint.format === "math3d.geometry-document" &&
      (independentQuantumPrimitiveCopy(entry.checkpoint) ||
        independentAlgebraicLocusCopy(entry.checkpoint)))).length !== 1) return false;
  const seed = (value: unknown) => record(value) && Array.isArray(value.nodes) && value.nodes.length > 0 && value.nodes.every((node: unknown) => record(node) && typeof node.id === "string") && Array.isArray(value.checkDefs) && value.checkDefs.every((check: unknown) => record(check) && typeof check.id === "string");
  const counts = new Map<string, number>();
  return workspace.constructions.every((entry) => {
    counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
    if (counts.get(entry.kind)! > 1) return false;
    if (entry.kind === "scene-script") return typeof entry.source === "string";
    if (entry.kind === "scratch") return seed(entry.source);
    return entry.kind === "workbook" && record(entry.source) && Object.values(entry.source).every(seed);
  });
};

/** Restore-time defaults are not edits. Preserve absent and unmodeled seed fields. */
export const retainConstructionSource = (original: CanonicalJsonValue, normalized: unknown, live: unknown, workbook = false): CanonicalJsonValue => {
  const portable = (value: unknown) => JSON.parse(JSON.stringify(value ?? null));
  if (live === null || canonicalJsonStringify(portable(normalized)) === canonicalJsonStringify(portable(live))) return original;
  const current = portable(live);
  if (!record(original) || !record(current)) return current;
  const stored = original as Record<string, CanonicalJsonValue>;
  if (workbook) return Object.fromEntries(Object.entries(current).map(([id, value]) => [id, record(value) && record(stored[id]) ? { ...stored[id], ...value } : value]));
  return { ...original, ...current };
};
