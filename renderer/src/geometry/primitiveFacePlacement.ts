import { MathUtils, Vector3 } from "three";
import type { GeometryGalleryRecipe } from "./objectGalleryCatalog";
import type { Vec3 } from "./types";

export type PrimitivePlacementPose = { position: Vec3; rotation?: Vec3 };

export function primitiveSeatingHeight(recipe: GeometryGalleryRecipe | null): number | null {
  if (recipe?.type !== "box" && recipe?.type !== "cylinder") return null;
  if (recipe.type === "cylinder") {
    const radiusBottom = Number(recipe.params?.radiusBottom ?? 1);
    if (Boolean(recipe.params?.openEnded) || !Number.isFinite(radiusBottom) || radiusBottom <= 0) return null;
  }
  const height = Number(recipe.params?.height);
  return Number.isFinite(height) && height > 0 ? height : null;
}

/** Boxes and cylinders have their base at local Y = -height/2. */
export function seatPrimitiveOnPlane(point: Vec3, faceNormal: Vec3, height: number): PrimitivePlacementPose | null {
  const { x, y, z } = point;
  if (![x, y, z, height].every(Number.isFinite) || height <= 0) return null;
  const normal = new Vector3(faceNormal.x, faceNormal.y, faceNormal.z);
  const length = normal.length();
  if (!Number.isFinite(length) || length <= 1e-12) return null;
  normal.multiplyScalar(1 / length);
  const center = new Vector3(x, y, z).addScaledVector(normal, height / 2);
  if (![center.x, center.y, center.z].every(Number.isFinite)) return null;

  // Geometry uses XYZ Euler angles. With Y rotation fixed at zero, Rx × Rz maps local +Y
  // to (-sin(z), cos(z) cos(x), cos(z) sin(x)), including normals near -Y.
  const pitch = Math.atan2(normal.z, normal.y);
  const roll = Math.atan2(-normal.x, Math.hypot(normal.y, normal.z));
  return {
    position: { x: center.x, y: center.y, z: center.z },
    rotation: {
      x: MathUtils.radToDeg(pitch),
      y: 0,
      z: MathUtils.radToDeg(roll),
    },
  };
}
