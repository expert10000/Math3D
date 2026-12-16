import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { SectionPlane } from "./meshSection";
import { GEOMETRY_OBJECT_REGISTRY, type GeometryObject } from "./proceduralObjects";
import { isGeometryScenePoint } from "./sceneExplorer";

export type AnalyticSphereSection = {
  contact: "section" | "tangent" | "separate";
  area: number;
  positiveVolume: number;
  negativeVolume: number;
};

export function measureAnalyticSphereSection(object: GeometryObject, plane: SectionPlane): AnalyticSphereSection | null {
  if (object.type !== "sphere" || isGeometryScenePoint(object)) return null;

  const { position, rotation, scale } = object.transform;
  const radius = Number(object.params.radius ?? GEOMETRY_OBJECT_REGISTRY.sphere.defaultParams.radius);
  const { origin, normal } = plane;
  if (![position, rotation, scale, origin, normal].every(({ x, y, z }) => [x, y, z].every(Number.isFinite)) ||
      !Number.isFinite(radius) || radius <= 0) return null;
  const axes = new Vector3(radius * Math.abs(scale.x), radius * Math.abs(scale.y), radius * Math.abs(scale.z));
  const normalLength = Math.hypot(normal.x, normal.y, normal.z);
  if (!axes.toArray().every(axis => Number.isFinite(axis) && axis > 0) ||
      !Number.isFinite(normalLength) || normalLength <= 0) return null;

  const worldNormal = new Vector3(normal.x / normalLength, normal.y / normalLength, normal.z / normalLength);
  const rotationInverse = new Quaternion().setFromEuler(new Euler(
    MathUtils.degToRad(rotation.x), MathUtils.degToRad(rotation.y), MathUtils.degToRad(rotation.z), "XYZ",
  )).invert();
  // Pull the plane back through p = centre + R diag(axes) q, where q is in the unit ball.
  const pulledNormal = worldNormal.clone().applyQuaternion(rotationInverse).multiply(axes);
  const support = Math.hypot(pulledNormal.x, pulledNormal.y, pulledNormal.z);
  const distance = new Vector3(origin.x - position.x, origin.y - position.y, origin.z - position.z).dot(worldNormal);
  if (!Number.isFinite(support) || support <= 0 || !Number.isFinite(distance)) return null;

  const offset = distance / support;
  const tangent = Math.abs(Math.abs(offset) - 1) <= 16 * Number.EPSILON;
  const contact = tangent ? "tangent" : Math.abs(offset) > 1 ? "separate" : "section";
  const normalizedOffset = tangent ? Math.sign(offset) : MathUtils.clamp(offset, -1, 1);
  // Multiply the outer scales first to reduce overflow when very different scales cancel.
  const [small, middle, large] = axes.toArray().sort((a, b) => a - b);
  const determinant = (small * large) * middle;
  if (!Number.isFinite(determinant) || determinant <= 0) return null;

  // Area on the plane scales by det(A) / ||Aᵀ n||. Volume scales by det(A).
  const absoluteOffset = Math.abs(normalizedOffset);
  const circleRadiusSquared = (1 - absoluteOffset) * (1 + absoluteOffset);
  const area = contact === "section" ? (determinant / support) * (Math.PI * circleRadiusSquared) : 0;
  const capVolume = (capHeight: number) => determinant * (Math.PI * capHeight ** 2 * (1 - capHeight / 3));
  const positiveVolume = capVolume(1 - normalizedOffset), negativeVolume = capVolume(1 + normalizedOffset);
  if (![area, positiveVolume, negativeVolume].every(Number.isFinite)) return null;
  return { contact, area, positiveVolume, negativeVolume };
}
