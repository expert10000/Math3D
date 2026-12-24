import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { meshFingerprint } from "./meshHandoff";

// Keep the edited surface separate from the reproducible preview. Never trust a
// serialized document adapter, selection history or a topology relation on load.
export type StudyDraft = {
  input: string;
  result: string;
  positions: number[];
  indices: number[] | null;
  normals: number[] | null;
  uvs: number[] | null;
};
const finite = (v: number) => Number.isFinite(v) && Number.isFinite(Math.fround(v));
export function readDraft(value: unknown, input: string): StudyDraft {
  const d = value as StudyDraft;
  const valid = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every(finite);
  if (
    !d ||
    d.input !== input ||
    typeof d.result !== "string" ||
    d.result.length > 150 ||
    !Array.isArray(d.positions) ||
    d.positions.length < 9 ||
    d.positions.length > 450000 ||
    d.positions.length % 3 ||
    !d.positions.every(finite)
  )
    throw Error("Invalid Mesh draft or changed input.");
  const n = d.positions.length / 3,
    ix = d.indices;
  if (
    ix === null
      ? n % 3 !== 0
      : !Array.isArray(ix) ||
        !ix.length ||
        ix.length > 150000 ||
        ix.length % 3 ||
        !ix.every((i) => Number.isSafeInteger(i) && i >= 0 && i < n)
  )
    throw Error("Invalid draft triangles.");
  if ((d.normals !== null && !valid(d.normals, n * 3)) || (d.uvs !== null && !valid(d.uvs, n * 2)))
    throw Error("Invalid Mesh draft attributes.");
  const draft = {
    input,
    result: d.result,
    positions: d.positions,
    indices: ix,
    normals: d.normals,
    uvs: d.uvs,
  };
  if (meshFingerprint(draftMesh(draft, "Draft")) !== draft.result) throw Error("Saved Mesh edits changed.");
  return draft;
}
export function draftMesh(d: StudyDraft, label: string): SurfaceMeshData {
  return {
    label,
    source: { kind: "detachedMesh", fromLabel: label },
    positions: Float32Array.from(d.positions),
    indices: d.indices ? Uint32Array.from(d.indices) : null,
    normals: d.normals ? Float32Array.from(d.normals) : null,
    uvs: d.uvs ? Float32Array.from(d.uvs) : null,
  };
}
export function captureDraft(input: string, mesh: SurfaceMeshData) {
  if (mesh.positions.length > 450000 || (mesh.indices?.length ?? mesh.positions.length / 3) > 150000)
    throw Error("Reduce the edit to 50,000 triangles or discard it before saving this study.");
  return readDraft(
    {
      input,
      result: meshFingerprint(mesh),
      positions: Array.from(mesh.positions),
      indices: mesh.indices ? Array.from(mesh.indices) : null,
      normals: mesh.normals?.every(finite) ? Array.from(mesh.normals) : null,
      uvs: mesh.uvs ? Array.from(mesh.uvs) : null,
    },
    input,
  );
}
