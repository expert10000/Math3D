import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { GeometryObject } from "./proceduralObjects";
import type { Vec3 } from "./types";
import { boardCellCentre, geometryConstructionFrame, getBoardCell, type BoardSettings,
  type ConstructionPlaneAxis, type GeometryConstructionFrame } from "./viewportReferences";

const axes = ["x", "y", "z"] as const;
const vector = (point: Vec3) => new Vector3(point.x, point.y, point.z);
const point = ({ x, y, z }: Vec3): Vec3 => ({ x, y, z });
const zero: Vec3 = { x: 0, y: 0, z: 0 };
const radians = (rotation: Vec3) => new Euler(
  MathUtils.degToRad(rotation.x), MathUtils.degToRad(rotation.y), MathUtils.degToRad(rotation.z), "XYZ");

export function projectToPlacementPlane(value: Vec3, origin: Vec3, normal: Vec3): Vec3 | null {
  const n = vector(normal);
  const squared = n.lengthSq();
  if (!Number.isFinite(squared) || squared <= 1e-24) return null;
  const v = vector(value);
  return point(v.addScaledVector(n, -v.clone().sub(origin).dot(n) / squared));
}

export function nearestPlacementAxis(value: Vec3): Vec3 {
  const axis = axes.reduce((largest, key) => Math.abs(value[key]) > Math.abs(value[largest]) ? key : largest);
  return { ...zero, [axis]: value[axis] };
}

export function boardPlacementVertex(frame: GeometryConstructionFrame, board: BoardSettings, value: Vec3): Vec3 | null {
  if (!board.enabled || !getBoardCell(frame, board, value)) return null;
  const u = Math.round(value[frame.uKey] / board.cellSize + board.columns / 2) - board.columns / 2;
  const v = Math.round(value[frame.vKey] / board.cellSize + board.rows / 2) - board.rows / 2;
  return frame.point(u * board.cellSize, v * board.cellSize);
}

export type PlacementEdge = { a: Vec3; b: Vec3 };
export function placementEdgeMidpoint({ a, b }: PlacementEdge): Vec3 {
  return point(vector(a).lerp(b, 0.5));
}

export function placementEdgeIntersection(edge: PlacementEdge, frame: GeometryConstructionFrame): Vec3 | null {
  const a = edge.a[frame.heightKey] - frame.offset;
  const b = edge.b[frame.heightKey] - frame.offset;
  const tolerance = 1e-10 * Math.max(1, Math.abs(a), Math.abs(b));
  // A coplanar edge has infinitely many intersections.
  if (Math.abs(a) <= tolerance && Math.abs(b) <= tolerance) return null;
  if (Math.abs(a) <= tolerance) return { ...edge.a, [frame.heightKey]: frame.offset };
  if (Math.abs(b) <= tolerance) return { ...edge.b, [frame.heightKey]: frame.offset };
  if ((a < 0) === (b < 0)) return null;
  return { ...point(vector(edge.a).lerp(edge.b, a / (a - b))), [frame.heightKey]: frame.offset };
}

export function placementEdgePairIntersection(first: PlacementEdge, second: PlacementEdge): Vec3 | null {
  const u = vector(first.b).sub(first.a);
  const v = vector(second.b).sub(second.a);
  const delta = vector(first.a).sub(second.a);
  const uu = u.dot(u), uv = u.dot(v), vv = v.dot(v);
  const denominator = uu * vv - uv * uv;
  if (!Number.isFinite(denominator) || denominator <= 1e-14 * uu * vv) return null;
  const ud = u.dot(delta), vd = v.dot(delta);
  const a = (uv * vd - vv * ud) / denominator;
  const b = (uu * vd - uv * ud) / denominator;
  if (a < -1e-9 || a > 1 + 1e-9 || b < -1e-9 || b > 1 + 1e-9) return null;
  const p = vector(first.a).addScaledVector(u, MathUtils.clamp(a, 0, 1));
  const q = vector(second.a).addScaledVector(v, MathUtils.clamp(b, 0, 1));
  const tolerance = 1e-8 * Math.max(1, Math.sqrt(uu), Math.sqrt(vv));
  return p.distanceToSquared(q) <= tolerance * tolerance ? point(p.lerp(q, 0.5)) : null;
}

export function relativePlacementPoint(centre: Vec3, offset: Vec3, rotation?: Vec3): Vec3 {
  const direction = vector(offset);
  if (rotation) direction.applyEuler(radians(rotation));
  return point(direction.add(centre));
}

export function placementLocalGrid(value: Vec3, origin: Vec3, rotation: Vec3, step: number): Vec3 {
  const orientation = new Quaternion().setFromEuler(radians(rotation));
  const local = vector(value).sub(origin).applyQuaternion(orientation.clone().invert());
  for (const axis of axes) local[axis] = Math.round(local[axis] / step) * step;
  return point(local.applyQuaternion(orientation).add(origin));
}

export function primitivePlacementFaceCentre(object: GeometryObject | undefined, surfacePoint: Vec3): Vec3 | null {
  if (!object) return null;
  if (object.type === "plane") return object.transform.position;
  if (object.type !== "box") return null;
  const { position, rotation, scale } = object.transform;
  const halfExtents = {
    x: Number(object.params.width) * scale.x / 2,
    y: Number(object.params.height) * scale.y / 2,
    z: Number(object.params.depth) * scale.z / 2,
  };
  if (axes.some(axis => !Number.isFinite(halfExtents[axis]) || Math.abs(halfExtents[axis]) <= 1e-12)) return null;
  const orientation = new Quaternion().setFromEuler(radians(rotation));
  const local = vector(surfacePoint).sub(position).applyQuaternion(orientation.clone().invert());
  const axis = axes.reduce((largest, key) =>
    Math.abs(local[key] / halfExtents[key]) > Math.abs(local[largest] / halfExtents[largest]) ? key : largest);
  return relativePlacementPoint(position, { ...zero, [axis]: Math.sign(local[axis]) * Math.abs(halfExtents[axis]) }, rotation);
}

export function primitivePlacementNormal(normal: Vec3): Vec3 | undefined {
  const direction = vector(normal);
  if (!Number.isFinite(direction.lengthSq()) || direction.lengthSq() <= 1e-24) return;
  direction.normalize();
  return {
    x: MathUtils.radToDeg(Math.atan2(direction.z, direction.y)),
    y: 0,
    z: MathUtils.radToDeg(Math.atan2(-direction.x, Math.hypot(direction.y, direction.z))),
  };
}

export type SpherePlacementMode = "snap" | "centre-on-plane" | "tangent-to-plane" | "above-cell";
export type SpherePlacement = {
  mode: SpherePlacementMode;
  height: string;
  align: boolean;
  maintain: boolean;
};
export const DEFAULT_SPHERE_PLACEMENT: SpherePlacement = { mode: "snap", height: "", align: false, maintain: false };

export function spherePlacementPosition(value: Vec3, frame: GeometryConstructionFrame, board: BoardSettings,
  radius: number, settings: SpherePlacement): Vec3 | null {
  if (settings.mode === "snap") return value;
  if (!Number.isFinite(radius) || radius <= 0) return null;
  if (settings.mode === "above-cell") {
    const cell = board.enabled && getBoardCell(frame, board, value);
    const height = settings.height.trim() ? Number(settings.height) : radius;
    if (!cell || !Number.isFinite(height) || height < 0) return null;
    return { ...boardCellCentre(frame, board, cell), [frame.heightKey]: frame.offset + height };
  }
  const height = settings.mode === "tangent-to-plane" ? radius : 0;
  return { ...value, [frame.heightKey]: frame.offset + height };
}

// Geometry documents, scene scripts and the object history all persist scalar object parameters.
export const SPHERE_PLANE_CONTACT_PARAM = "spherePlaneContact";
export type SpherePlaneContact = { axis: ConstructionPlaneAxis; offset: number };

export function readSpherePlaneContact(value: unknown): SpherePlaneContact | null {
  if (typeof value !== "string" || value.length > 120 || !value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || !("axis" in parsed) || !("offset" in parsed) ||
        (parsed.axis !== "xy" && parsed.axis !== "xz" && parsed.axis !== "yz") ||
        typeof parsed.offset !== "number" || !Number.isFinite(parsed.offset)) return null;
    return { axis: parsed.axis, offset: parsed.offset };
  } catch { return null; }
}

export function constrainSpherePlaneContact(object: GeometryObject): GeometryObject {
  if (object.type !== "sphere") return object;
  const contact = readSpherePlaneContact(object.params[SPHERE_PLANE_CONTACT_PARAM]);
  if (!contact) return object;
  const radius = Number(object.params.radius);
  if (!Number.isFinite(radius) || radius <= 0) return object;
  const { position, rotation, scale } = object.transform;
  const frame = geometryConstructionFrame(contact.axis, contact.offset);
  const orientation = new Quaternion().setFromEuler(radians(rotation));
  const normalInLocalFrame = vector(frame.normal).applyQuaternion(orientation.invert()).multiply(scale);
  // For a uniformly scaled sphere this is exactly |n·C - d| = r. The support
  // distance also preserves contact when the user scales the sphere into an ellipsoid.
  const height = contact.offset + radius * normalInLocalFrame.length();
  if (!Number.isFinite(height) || position[frame.heightKey] === height) return object;
  return { ...object, transform: { ...object.transform, position: { ...position, [frame.heightKey]: height } } };
}
