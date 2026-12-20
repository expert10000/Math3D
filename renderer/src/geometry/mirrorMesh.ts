import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { Vec3 } from "./types";

/** Reflect a point across a plane with a unit normal. */
export function reflectGeometryPoint(point: Vec3, origin: Vec3, normal: Vec3): Vec3 {
  const distance = (point.x - origin.x) * normal.x + (point.y - origin.y) * normal.y + (point.z - origin.z) * normal.z;
  return { x: point.x - 2 * distance * normal.x, y: point.y - 2 * distance * normal.y, z: point.z - 2 * distance * normal.z };
}

/** Reflect the world-space shape about its pivot. The reflected pivot handles plane translation separately. */
export function reflectGeometryMeshShape(mesh: SurfaceMeshData, pivot: Vec3, normal: Vec3): SurfaceMeshData {
  const positions = new Float32Array(mesh.positions.length);
  const localOrigin = { x: 0, y: 0, z: 0 };
  for (let index = 0; index + 2 < positions.length; index += 3) {
    const reflected = reflectGeometryPoint({
      x: mesh.positions[index] - pivot.x,
      y: mesh.positions[index + 1] - pivot.y,
      z: mesh.positions[index + 2] - pivot.z,
    }, localOrigin, normal);
    positions[index] = reflected.x;
    positions[index + 1] = reflected.y;
    positions[index + 2] = reflected.z;
  }
  // Reflection reverses handedness. Reverse each triangle to keep its outward orientation.
  const indices = mesh.indices?.slice() ?? Uint32Array.from({ length: positions.length / 3 }, (_, index) => index);
  for (let index = 0; index + 2 < indices.length; index += 3) {
    [indices[index + 1], indices[index + 2]] = [indices[index + 2], indices[index + 1]];
  }
  return { ...mesh, positions, indices, normals: null, adjacency: null, validation: null, meanEdgeLength: null };
}
