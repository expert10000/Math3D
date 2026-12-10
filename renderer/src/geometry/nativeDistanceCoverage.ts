import {Vector3} from "three";
import {geometryObjectWorldMatrix} from "./constructionAnalysisSource";
import {GEOMETRY_OBJECT_REGISTRY, type GeometryObject} from "./proceduralObjects";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";

/** An analytic primitive shortcut assumes the full domain. Matching surface vertices alone cannot establish that. */
export function hasCompleteNativeDistanceMesh(object: GeometryObject | null, mesh: SurfaceMeshData): boolean {
  if (!object || !mesh.indices || (object.type !== "plane" && object.type !== "sphere" && object.type !== "cylinder")) return false;
  const entry = GEOMETRY_OBJECT_REGISTRY[object.type];
  // Use the supported tessellation limits before rebuilding the expected mesh for comparison.
  for (const setting of entry.params) {
    if (setting.kind !== "number" || !setting.id.endsWith("Segments")) continue;
    const count = Number(object.params[setting.id] ?? entry.defaultParams[setting.id]);
    if (!Number.isFinite(count) || setting.max === undefined || count > setting.max) return false;
  }
  const expected = entry.build(object.params);
  try {
    const indices = expected.getIndex();
    const positions = expected.getAttribute("position");
    if (!indices || indices.count !== mesh.indices.length || positions.count * 3 !== mesh.positions.length) return false;
    if (!mesh.indices.every((value, i) => value === indices.getX(i))) return false;

    const matrix = geometryObjectWorldMatrix(object);
    const point = new Vector3();
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      for (let axis = 0; axis < 3; axis++) {
        const native = point.getComponent(axis);
        const display = mesh.positions[3 * i + axis];
        // The display mesh stores Float32 world coordinates. Allow rounding in the matrix and storage.
        const tolerance = Math.max(1e-13, Math.abs(native) * 2 ** -22);
        if (!Number.isFinite(native) || Math.abs(native - display) > tolerance) return false;
      }
    }
    return true;
  } finally {
    expected.dispose();
  }
}
