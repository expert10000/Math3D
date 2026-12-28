import { readDraft, type StudyDraft } from "./studyDraft";
import type { ViewerMode } from "./studyWorkspace";
import { GeometryMeshTraceMap } from "../geometry/geometryMeshTraceMap";
import { promoteGeometryToMesh } from "../geometry/meshPromotionContract";
import type { CameraSyncState } from "../components/SurfaceViewer";
import { meshFingerprint, type Handoff } from "./meshHandoff";
import { refine, inspectPatch } from "./meshRefinement";
import { readRouteRepairComparison, type RouteRepairComparison } from "./routeRepairComparison";

type Refined = ReturnType<typeof refine>;
export type FlowRecord = {
  version: 1 | 2;
  wireframe?: boolean;
  viewer?: ViewerMode;
  geometryView?: ViewerMode;
  draft?: StudyDraft;
  overlay?: boolean;
  repairComparison?: RouteRepairComparison;
  analysis?: {
    previewId: string;
    probe: number | null;
    parent: number | null;
    station: number | null;
    tube: boolean;
    camera: CameraSyncState | null;
  };
  id: string;
  fingerprint: string;
  revision: number;
  face: number;
  ring: boolean;
  preview: boolean;
  step: "geometry" | "mesh" | "analysis";
  camera: CameraSyncState | null;
  meshCamera: CameraSyncState | null;
};

function validCamera(value: unknown) {
  if (value === null) return null;
  const { position, target, up, fov } = value as CameraSyncState;
  const vectors = [position, target, up];
  if (
    !vectors.every((p) => p && [p.x, p.y, p.z].every(Number.isFinite)) ||
    (fov !== undefined && (!Number.isFinite(fov) || fov <= 0 || fov >= 180)) ||
    !Math.hypot(up.x, up.y, up.z) ||
    !Math.hypot(position.x - target.x, position.y - target.y, position.z - target.z)
  )
    throw Error("Invalid saved camera.");
  const [a, b, c] = vectors.map(({ x, y, z }) => ({ x, y, z }));
  return { position: a, target: b, up: c, ...(fov !== undefined && { fov }) };
}
export function readFlow(saved: unknown): FlowRecord | null {
  if (!saved || typeof saved !== "object" || !("meshFlow" in saved) || !saved.meshFlow) return null;
  const { version, id, fingerprint, revision, face, ring, preview, step, camera, meshCamera } =
    saved.meshFlow as FlowRecord;
  if (
    (version !== 1 && version !== 2) ||
    typeof id !== "string" ||
    !id ||
    id.length > 200 ||
    typeof fingerprint !== "string" ||
    !fingerprint ||
    fingerprint.length > 150 ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !Number.isInteger(face) ||
    face < 0 ||
    face >= 50000 ||
    typeof ring !== "boolean" ||
    typeof preview !== "boolean" ||
    (!["geometry", "mesh"].includes(step) && !(version === 2 && step === "analysis" && preview))
  )
    throw Error("Invalid Mesh flow. Select a body to start again.");
  const { viewer, geometryView } = saved.meshFlow as FlowRecord;
  if (geometryView !== undefined && geometryView !== "guided" && geometryView !== "full")
    throw Error("Unknown Geometry viewer.");
  if (viewer !== undefined && viewer !== "guided" && viewer !== "full") throw Error("Unknown study viewer.");
  const { wireframe, overlay, draft } = saved.meshFlow as FlowRecord;
  if (overlay !== undefined && typeof overlay !== "boolean") throw Error("Invalid preview overlay.");
  if (draft !== undefined && (viewer !== "full" || version !== 2))
    throw Error("Mesh edits require the full viewer.");
  if (wireframe !== undefined && typeof wireframe !== "boolean") throw Error("Invalid display setting.");
  let analysis: FlowRecord["analysis"];
  if (version === 2 && preview) {
    const a = (saved.meshFlow as FlowRecord).analysis;
    const validIndex = (v: number | null) => v === null || (Number.isInteger(v) && v >= 0 && v < 50100);
    if (
      !a ||
      typeof a.previewId !== "string" ||
      !a.previewId ||
      a.previewId.length > 150 ||
      typeof a.tube !== "boolean" ||
      !validIndex(a.probe) ||
      !validIndex(a.parent) ||
      !validIndex(a.station) ||
      (step === "analysis" && a.probe === null) ||
      (a.probe === null) !== (a.parent === null)
    )
      throw Error("Invalid saved analysis selection.");
    analysis = {
      previewId: a.previewId,
      probe: a.probe,
      parent: a.parent,
      station: a.station,
      tube: a.tube,
      camera: validCamera(a.camera),
    };
  }
  const repairComparison = readRouteRepairComparison((saved.meshFlow as FlowRecord).repairComparison,
    { id, revision, fingerprint }, analysis?.previewId ?? null);
  return {
    ...(overlay !== undefined ? { overlay } : {}),
    ...(draft !== undefined ? { draft: readDraft(draft, analysis?.previewId ?? fingerprint) } : {}),
    ...(geometryView !== undefined ? { geometryView } : {}),
    ...(viewer !== undefined ? { viewer } : {}),
    ...(wireframe !== undefined ? { wireframe } : {}),
    ...(analysis ? { analysis } : {}),
    ...(repairComparison ? { repairComparison } : {}),
    version,
    id,
    fingerprint,
    revision,
    face,
    ring,
    preview,
    step,
    camera: validCamera(camera),
    meshCamera: validCamera(meshCamera),
  };
}
export function checkSource(record: FlowRecord, current: Handoff) {
  if (
    record.id !== current.id ||
    (record.version === 2 && record.revision !== current.revision) ||
    record.fingerprint !== current.fingerprint ||
    record.face >= current.metrics.faces
  )
    throw Error("Source changed. Refresh and pick a new patch.");
  const a = record.analysis;
  if (!a) return;
  if (
    current.portError ||
    a.tube !== !!current.route ||
    (current.route && current.route.fingerprint !== current.fingerprint)
  )
    throw Error("Tube or port changed. Rebuild the connection.");
  const rebuilt = refine(inspectPatch(current.mesh), record.face, record.ring);
  const parent = a.probe === null ? null : rebuilt.parents[a.probe];
  const sample = parent == null ? null : (current.route?.station[parent] ?? null);
  if (a.previewId !== meshFingerprint(rebuilt.mesh) || a.parent !== parent || a.station !== sample)
    throw Error("Saved refinement or sample changed. Choose a new patch.");
}

export function linkedCopy(source: Handoff, output: Refined, id: string, detached: boolean) {
  const label = source.name + (detached ? " · saved branch" : " · refined");
  const { mesh, metadata } = promoteGeometryToMesh({
    mesh: { ...output.mesh, label, source: { kind: "detachedMesh", fromLabel: source.name } },
    sourceGeometryId: detached ? null : source.id,
    sourceRevision: source.revision,
    sourceGeometryKind: source.dataset ? "dataset-object" : "procedural-object",
    sourceOperationHistory: [
      "Local refinement",
      source.name + " · revision " + source.revision,
      "Source triangles " + output.patch.join(", "),
    ],
    promotionMode: "editable_mesh_object",
    traceMeshId: id,
    registerSceneRelation: false,
    registerTraceInGlobalMap: false,
  });
  if (!detached) {
    // Promotion's identity mapping would refer to the refined buffer, not the original body.
    const trace = new GeometryMeshTraceMap();
    trace.link({ geometry: { geometryId: source.id, kind: "object" }, mesh: { meshId: id, kind: "object" } });
    output.parents.forEach((parent, index) =>
      trace.registerElementMapping({
        geometryId: source.id,
        meshId: id,
        elementKind: "face",
        meshElementIndex: index,
        geometryElementIndices: [parent],
      }),
    );
    metadata.traceMap = trace.toSnapshot();
  }
  return {
    id,
    name: label,
    mesh,
    promotion: metadata,
    visible: true,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  };
}

// A project can recover a single completed refinement. Rebuild the edit from
// the live dataset objects rather than deserializing an executable undo stack.
export function checkedLinkedStudy(
  saved: unknown,
  result: {
    id: string;
    mesh: Handoff["mesh"];
    promotion?: {
      sourceGeometryId: string | null;
      sourceRevision: number;
      sourceOperationHistory: string[];
    } | null;
  },
  source: Handoff,
) {
  if (!saved || typeof saved !== "object" || !("meshApply" in saved) || !saved.meshApply) return null;
  const receipt = saved.meshApply as { id: string; meshFlow?: unknown };
  const record = readFlow(receipt);
  if (
    !record?.analysis ||
    record.draft ||
    record.step !== "geometry" ||
    receipt.id !== result.id ||
    result.id === source.id ||
    result.promotion?.sourceGeometryId !== source.id ||
    result.promotion.sourceRevision !== source.revision ||
    result.promotion.sourceOperationHistory[0] !== "Local refinement" ||
    meshFingerprint(result.mesh) !== record.analysis.previewId
  )
    throw Error("The applied refinement no longer matches its saved source or result.");
  checkSource(record, source);
  return record;
}
