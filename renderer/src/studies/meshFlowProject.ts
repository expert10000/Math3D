import { sha256Checksum, structuralHash } from "@math3d/core";
import { readVisits, refinementJourney, startVisits, type Visits } from "../journeys/nativeRegistry";
import { readDraft, type StudyDraft } from "./studyDraft";
import type { ViewerMode } from "./studyWorkspace";
import { GeometryMeshTraceMap } from "../geometry/geometryMeshTraceMap";
import { promoteGeometryToMesh } from "../geometry/meshPromotionContract";
import type { CameraSyncState } from "../components/SurfaceViewer";
import { meshFingerprint, type Handoff } from "./meshHandoff";
import { refine, inspectPatch } from "./meshRefinement";
import { readRouteRepairComparison, type RouteRepairComparison } from "./routeRepairComparison";
import { readComparisonMesh, readComparisonView, type MeshSnapshot, type writeComparisonView } from "./comparisonCheckpoint";
import { readRepairArchiveRef, type RepairArchiveRef } from "./repairArchive";

type Refined = ReturnType<typeof refine>;
export type FlowRecord = {
  version: 1 | 2 | 3;
  journey?: JourneyState & { checksum: string };
  wireframe?: boolean;
  viewer?: ViewerMode;
  geometryView?: ViewerMode;
  draft?: StudyDraft;
  overlay?: boolean;
  repairComparison?: RouteRepairComparison;
  repairBefore?: MeshSnapshot;
  repairArchive?: RepairArchiveRef;
  comparisonView?: ReturnType<typeof writeComparisonView>;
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

// A branch is a bounded recipe against the same immutable Geometry input.
// The current branch lives in the ordinary flow fields so App has one owner
// for picks, pending edits, camera changes and linked-copy undo.
type Branch = {
  id: number;
  visits: Visits;
  split: { geometry: boolean; mesh: boolean };
  guides?: { geometry: boolean; mesh: boolean };
};
export type JourneyState = Branch & {
  definition: string;
  attributes: string;
  width: number;
  parked: (Branch & { frame: FlowRecord })[];
};

export function attributeKey(body: Pick<Handoff, "mesh" | "dataset">) {
  const a = body.mesh.uvs;
  return structuralHash({ dataset: body.dataset, uvs: a ?
    sha256Checksum(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) : null });
}

export function startJourney(source: Handoff, step: FlowRecord["step"]): JourneyState {
  return { definition: refinementJourney.digest, attributes: attributeKey(source), id: 1,
    split: { geometry: false, mesh: false }, width: 320, parked: [], visits: startVisits(step) };
}

function separate(record: FlowRecord) {
  const { journey, draft, ...fields } = record;
  return { frame: { ...fields, version: 2 as const }, journey, draft };
}

export function saveJourney(record: FlowRecord, state: JourneyState): FlowRecord {
  const { frame } = separate(record);
  // App adds pending edits separately through the existing bounded draft codec.
  const { id, definition, attributes, width, parked, visits, split, guides } = state;
  const data = { id, definition, attributes, width, parked, visits, split, ...(guides && { guides }) };
  return { ...frame, ...(record.draft && {draft: record.draft}), version: 3, journey: { ...data, checksum: structuralHash({ frame, data }) } };
}

function readJourney(record: FlowRecord, frame: FlowRecord): FlowRecord {
  const j = record.journey;
  if (!j || j.definition !== refinementJourney.digest || !Array.isArray(j.parked) ||
      j.parked.length > 3 || !Number.isInteger(j.width) || j.width < 280 || j.width > 440 ||
      !/^sha256:[0-9a-f]{64}$/.test(j.attributes))
    throw Error("Unsupported Journey checkpoint.");
  const ids = new Set<number>();
  const branch = (b: Branch, f: FlowRecord) => {
    if (!Number.isInteger(b.id) || b.id < 1 || b.id > j.parked.length + 1 || ids.has(b.id) ||
        typeof b.split?.geometry !== "boolean" || typeof b.split.mesh !== "boolean" ||
        (b.split.mesh && f.viewer !== "full") || (b.split.geometry && f.geometryView !== "full"))
      throw Error("Invalid Journey branch or presentation.");
    if (b.guides !== undefined && (typeof b.guides?.geometry !== "boolean" || typeof b.guides.mesh !== "boolean"))
      throw Error("Invalid Journey guide state.");
    ids.add(b.id);
    return { id: b.id, visits: readVisits(b.visits, f.step),
      split: { geometry: b.split.geometry, mesh: b.split.mesh },
      ...(b.guides && { guides: { geometry: b.guides.geometry, mesh: b.guides.mesh } }) };
  };
  const parked = j.parked.map(b => {
    if (b.frame?.version !== 2 || b.frame.journey || b.frame.draft || b.frame.id !== frame.id ||
        b.frame.revision !== frame.revision || b.frame.fingerprint !== frame.fingerprint)
      throw Error("Wrong Journey branch source.");
    const copy = readFlow({ meshFlow: b.frame })!;
    return { ...branch(b, copy), frame: copy };
  });
  const checked = saveJourney(frame, { ...branch(j, frame), parked,
    definition: j.definition, attributes: j.attributes, width: j.width });
  if (checked.journey!.checksum !== j.checksum) throw Error("Journey checkpoint changed.");
  return { ...checked, ...(frame.draft && { draft: frame.draft }) };
}

export function changeBranch(record: FlowRecord, target?: number) {
  const { frame, journey, draft } = separate(record);
  if (!journey || draft) throw Error("Resolve Mesh edits before branching.");
  const { id, visits, split, parked, guides } = journey;
  const current = { id, visits, split, frame, ...(guides && { guides }) };
  if (target === undefined) {
    if (parked.length >= 3) throw Error("At most four Journey branches.");
    return saveJourney(frame, { ...journey, id: parked.length + 2, parked: [...parked, current] });
  }
  const next = parked.find(b => b.id === target);
  if (!next) throw Error("Unknown Journey branch.");
  return saveJourney(next.frame, { ...journey, ...next, guides: next.guides, parked: parked.map(b => b === next ? current : b) });
}

function validCamera(value: unknown) {
  if (value === null) return null;
  const { position, target, up, fov } = value as CameraSyncState;
  const vectors = [position, target, up];
  if (
    !vectors.every((p) => p && [p.x, p.y, p.z].every(Number.isFinite)) ||
    (fov !== undefined && (!Number.isFinite(fov) || fov <= 0 || fov >= 180)) ||
    !Math.hypot(up.x, up.y, up.z) ||
    !Math.hypot(
      (position.y - target.y) * up.z - (position.z - target.z) * up.y,
      (position.z - target.z) * up.x - (position.x - target.x) * up.z,
      (position.x - target.x) * up.y - (position.y - target.y) * up.x,
    )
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
    (version !== 1 && version !== 2 && version !== 3) ||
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
    (!["geometry", "mesh"].includes(step) && !(version !== 1 && step === "analysis" && preview))
  )
    throw Error("Invalid Mesh flow. Select a body to start again.");
  const { viewer, geometryView } = saved.meshFlow as FlowRecord;
  if (geometryView !== undefined && geometryView !== "guided" && geometryView !== "full")
    throw Error("Unknown Geometry viewer.");
  if (viewer !== undefined && viewer !== "guided" && viewer !== "full") throw Error("Unknown study viewer.");
  const { wireframe, overlay, draft } = saved.meshFlow as FlowRecord;
  if (overlay !== undefined && typeof overlay !== "boolean") throw Error("Invalid preview overlay.");
  if (draft !== undefined && (viewer !== "full" || version === 1))
    throw Error("Mesh edits require the full viewer.");
  if (wireframe !== undefined && typeof wireframe !== "boolean") throw Error("Invalid display setting.");
  let analysis: FlowRecord["analysis"];
  if (version !== 1 && preview) {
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
  const {repairBefore, comparisonView, repairArchive: rawArchive} = saved.meshFlow as FlowRecord;
  if (rawArchive !== undefined && (!repairComparison || repairBefore)) throw Error("Historical repair archive has no unique reference.");
  const repairArchive=rawArchive===undefined?undefined:readRepairArchiveRef(rawArchive);
  if (repairBefore !== undefined) {
    if (!repairComparison) throw Error("Historical repair source is missing.");
    readComparisonMesh(repairBefore, "Before repair", repairComparison.previous.previewFingerprint, repairComparison.previous.face);
  }
  const savedView = comparisonView === undefined ? undefined : readComparisonView(comparisonView,validCamera);
  const frame: FlowRecord = {
    ...(overlay !== undefined ? { overlay } : {}),
    ...(draft !== undefined ? { draft: readDraft(draft, analysis?.previewId ?? fingerprint) } : {}),
    ...(geometryView !== undefined ? { geometryView } : {}),
    ...(viewer !== undefined ? { viewer } : {}),
    ...(wireframe !== undefined ? { wireframe } : {}),
    ...(analysis ? { analysis } : {}),
    ...(repairComparison ? { repairComparison } : {}),
    ...(repairBefore && { repairBefore }),
    ...(repairArchive && { repairArchive }),
    ...(savedView && { comparisonView:savedView }),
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
  if (version === 3) return readJourney(saved.meshFlow as FlowRecord, frame);
  if ((saved.meshFlow as FlowRecord).journey !== undefined) throw Error("Journey requires a v3 checkpoint.");
  return frame;
}
export function checkSource(record: FlowRecord, current: Handoff) {
  if (
    record.id !== current.id ||
    (record.version !== 1 && record.revision !== current.revision) ||
    record.fingerprint !== current.fingerprint ||
    record.face >= current.metrics.faces
  )
    throw Error("Source changed. Refresh and pick a new patch.");
  if (record.journey && (record.journey.attributes !== attributeKey(current) || current.portError))
    throw Error("Source attributes or port changed.");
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
