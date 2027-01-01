import { decodeMeshBuffers, encodeMeshBuffers, encodeProjectResourceBytes, sha256Checksum, structuralHash } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { meshFingerprint } from "./meshHandoff";
import type { CameraSyncState } from "../components/SurfaceViewer";

const LIMIT = 1_500_000;
export type MeshSnapshot = { data: string; checksum: string };
export function captureComparisonMesh(mesh: SurfaceMeshData): MeshSnapshot {
  const bytes = encodeMeshBuffers(mesh);
  if (bytes.length > LIMIT) throw Error("This comparison exceeds the per-snapshot Project limit (1.5 MB).");
  return { data: encodeProjectResourceBytes(bytes), checksum: sha256Checksum(bytes) };
}
export function readComparisonMesh(snapshot: MeshSnapshot, label: string, fingerprint: string, face: number): SurfaceMeshData {
  if (typeof snapshot?.data !== "string" || snapshot.data.length > 4 * Math.ceil(LIMIT/3))
    throw Error("Missing or oversized comparison snapshot.");
  const bytes = Uint8Array.from(atob(snapshot.data), c=>c.charCodeAt(0));
  if (bytes.length > LIMIT || sha256Checksum(bytes) !== snapshot.checksum) throw Error("Comparison buffer changed.");
  return decodeComparisonMesh(bytes,label,fingerprint,face);
}
export function decodeComparisonMesh(bytes: Uint8Array, label: string, fingerprint: string, face: number): SurfaceMeshData {
  const mesh = { ...decodeMeshBuffers(bytes), label, source: {kind:"detachedMesh",fromLabel:label} as const };
  const n = mesh.positions.length / 3, triangles = (mesh.indices?.length ?? n) / 3;
  if (!Number.isInteger(n) || !Number.isInteger(triangles) || !Number.isSafeInteger(face) || face < 0 || face >= triangles ||
    !mesh.positions.every(Number.isFinite) || mesh.indices?.some(i=>i >= n) ||
    mesh.normals && (mesh.normals.length !== n*3 || !mesh.normals.every(Number.isFinite)) ||
    mesh.uvs && (mesh.uvs.length !== n*2 || !mesh.uvs.every(Number.isFinite)) ||
    meshFingerprint(mesh) !== fingerprint) throw Error("Invalid comparison geometry or face correspondence.");
  return mesh;
}
export type ComparisonView = {
  revision: string; layout: "single" | "split" | "quad"; width: number; linked: boolean;
  repair: boolean; poses: [CameraSyncState | null, CameraSyncState | null];
};
export function writeComparisonView(view: ComparisonView) {
  return { ...view, checksum: structuralHash(view) };
}
export function readComparisonView(raw: unknown, camera: (value: unknown) => CameraSyncState | null) {
  const v = raw as ReturnType<typeof writeComparisonView> | null;
  if (!v || typeof v.revision !== "string" || v.revision.length > 600 || !["single","split","quad"].includes(v.layout) ||
    !Number.isInteger(v.width) || v.width < 25 || v.width > 75 || typeof v.linked !== "boolean" ||
    typeof v.repair !== "boolean" || !Array.isArray(v.poses) || v.poses.length !== 2)
    throw Error("Invalid comparison view.");
  const view: ComparisonView = { revision: v.revision, layout: v.layout, width: v.width, linked: v.linked, repair:v.repair,
    poses:[camera(v.poses[0]),camera(v.poses[1])] };
  if (writeComparisonView(view).checksum !== v.checksum) throw Error("Comparison camera checkpoint changed.");
  return v;
}
