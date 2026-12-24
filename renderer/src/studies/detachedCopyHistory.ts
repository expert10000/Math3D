import { structuralHash } from "@math3d/core";
import { viewerEdit, type ViewerEntry } from "../geometry/viewportEdit";
import type { GeometryObject } from "../geometry/proceduralObjects";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";

export const SAVE_STUDY_COPY = "Save Mesh study copy";
type Dataset = { id: string; name: string; mesh: SurfaceMeshData };
export type DetachedMeshSnapshot = {
  label: string; positions: number[]; indices: number[] | null;
  normals?: number[] | null; uvs?: number[] | null; source: SurfaceMeshData["source"];
};
type Encode = (mesh: SurfaceMeshData) => DetachedMeshSnapshot;
const schema = "math3d.detached-study-copy/v1";
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const floats = (v: unknown, length: number) => Array.isArray(v) && v.length === length &&
  v.every(x => typeof x === "number" && Number.isFinite(Math.fround(x)));

function validSnapshot(v: unknown): v is DetachedMeshSnapshot {
  if (!record(v) || typeof v.label !== "string" || !record(v.source) || v.source.kind !== "detachedMesh" ||
      ![v.source.fromLabel, v.source.fromKind].every(s => s === undefined || typeof s === "string") ||
      !Array.isArray(v.positions) || !Array.isArray(v.indices)) return false;
  const n = v.positions.length / 3;
  return Number.isInteger(n) && n >= 3 && floats(v.positions, n * 3) &&
    v.indices.length >= 3 && v.indices.length % 3 === 0 &&
    v.indices.every(i => Number.isSafeInteger(i) && i >= 0 && i < n) &&
    (v.normals == null || floats(v.normals, n * 3)) && (v.uvs == null || floats(v.uvs, n * 2));
}

const signature = (id: string, previous: string | null, sources: string[], mesh: DetachedMeshSnapshot) =>
  structuralHash(JSON.parse(JSON.stringify({ id, previous, sources, mesh })));

/** The applied side already owns the mesh. Only a pending redo needs a second payload. */
export function saveCopyHistory<T extends Dataset>(step: ViewerEntry<T> | undefined, undone: boolean,
  objects: GeometryObject[], datasets: T[], encode: Encode) {
  if (step?.operation.action !== SAVE_STUDY_COPY || !step.viewer) return null;
  const { before, after, changed } = step.viewer, copy = after[0];
  const current = undone ? before : after;
  if (!copy || changed.length !== 1 || changed[0] !== copy.id || copy.mesh.source.kind !== "detachedMesh" ||
      after.length !== before.length + 1 || before.some((d, i) => d !== after[i + 1]) ||
      current.length !== datasets.length || current.some((d, i) => d !== datasets[i]) ||
      step[undone ? "before" : "after"].objects.some((o, i) => o.id !== objects[i]?.id) ||
      objects.length !== step.before.objects.length) return null;
  const previous = step.before.selectedObjectId, mesh = encode(copy.mesh);
  if (!validSnapshot(mesh)) return null;
  const sources = [...objects, ...before].map(o => o.id);
  return { schema, id: copy.id, previous, hash: signature(copy.id, previous, sources, mesh),
    redo: undone ? mesh : null };
}

/** Rebuild the one insertion from live object references. Never execute a serialized command. */
export function restoreCopyHistory<T extends Dataset>(studies: unknown, objects: GeometryObject[], datasets: T[],
  encode: Encode, create: (id: string, mesh: DetachedMeshSnapshot) => T) {
  const saved = record(studies) && studies.detachedCopy;
  if (!record(saved) || saved.schema !== schema || typeof saved.id !== "string" || !saved.id ||
      (saved.previous !== null && typeof saved.previous !== "string")) return null;
  const { id, previous, redo } = saved;
  const undone = redo !== null;
  const before = undone ? datasets : datasets.slice(1);
  const sources = [...objects, ...before].map(o => o.id);
  if (before.length >= 128 || sources.includes(id) || (previous !== null && !sources.includes(previous)) ||
      (!undone && datasets[0]?.id !== id)) return null;
  const mesh = undone ? redo : encode(datasets[0].mesh);
  if (!validSnapshot(mesh) || saved.hash !== signature(id, previous, sources, mesh)) return null;
  const copy = undone ? create(id, mesh) : datasets[0];
  const step = viewerEdit({ objects, datasets: before, selectedObjectId: previous, camera: null },
    { objects, datasets: [copy, ...before], selectedObjectId: id }, SAVE_STUDY_COPY, copy.name);
  return { step, undone, operationId: "geometry:" + step.operation.id };
}
