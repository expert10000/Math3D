import type { RouteInfo } from "./flowAnalysis";
import { sha256Checksum, structuralHash } from "@math3d/core";
import { Vector3 } from "three";
import { promoteGeometryToMesh } from "../geometry/meshPromotionContract";
import { measureBody } from "../geometry/viewerMeasurements";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { CameraSyncState } from "../components/SurfaceViewer";

export type SourceBody = {
  id: string;
  name: string;
  revision: number;
  dataset: boolean;
  route?: RouteInfo | null;
  portError?: string;
  mesh: SurfaceMeshData;
};
export type Handoff = ReturnType<typeof handoff>;

export function meshFingerprint(mesh: SurfaceMeshData) {
  const hash = (a: Float32Array | Uint32Array) =>
    sha256Checksum(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  return structuralHash({
    positions: hash(mesh.positions),
    indices: mesh.indices ? hash(mesh.indices) : null,
  });
}

// The resolver has already transformed the mesh. Only copy world buffers, never the object's pose.
export function handoff({ id, name, mesh, revision, dataset, route, portError }: SourceBody) {
  const { positions, indices } = mesh;
  const count = indices?.length ?? positions.length / 3;
  if (count > 150000) throw Error("Choose a body with at most 50,000 triangles for interactive inspection.");
  if (
    !count ||
    count % 3 ||
    positions.length % 3 ||
    !positions.every(Number.isFinite) ||
    indices?.some((i) => i >= positions.length / 3)
  )
    throw Error("Choose a finite triangulated body with valid vertex indices.");
  const fingerprint = meshFingerprint(mesh);
  const snapshot: SurfaceMeshData = {
    positions,
    indices,
    label: name,
    uvs: mesh.uvs,
    source: { kind: "geometryObject", objectId: id, objectName: name },
  };
  const promoted = promoteGeometryToMesh({
    mesh: snapshot,
    sourceGeometryId: id,
    sourceRevision: revision,
    sourceGeometryKind: dataset ? "dataset-object" : "procedural-object",
    traceMeshId: "study-" + fingerprint,
    promotionMode: "triangulated_mesh",
    registerSceneRelation: false,
    registerTraceInGlobalMap: false,
  });
  return { id, name, revision, dataset, fingerprint, route, portError, mesh: promoted.mesh, metrics: metrics(promoted.mesh) };
}

export function metrics(mesh: SurfaceMeshData) {
  const m = measureBody(mesh);
  const index = mesh.indices,
    positions = mesh.positions;
  const faces = (index?.length ?? positions.length / 3) / 3;
  let signed = 0;
  if (m.volume !== null) {
    const origin = new Vector3().fromArray(positions);
    const point = (k: number) => new Vector3().fromArray(positions, 3 * (index?.[k] ?? k)).sub(origin);
    for (let i = 0; i < faces * 3; i += 3) signed += point(i).dot(point(i + 1).cross(point(i + 2))) / 6;
  }
  return { ...m, signed: m.volume === null ? null : signed, faces, vertices: positions.length / 3 };
}

export function compatibleCamera(source: Handoff, camera: CameraSyncState | null) {
  const b = source.metrics.bounds;
  if (!camera || !b) return null;
  const eye = new Vector3().copy(camera.position),
    look = new Vector3().copy(camera.target).sub(eye);
  const mid = new Vector3(...b.min).lerp(new Vector3(...b.max), 0.5).sub(eye);
  return look.lengthSq() > 0 && mid.angleTo(look) < ((camera.fov ?? 45) * Math.PI) / 360 ? camera : null;
}
