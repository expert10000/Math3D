import { Vector3 } from "three";
import type { Vec3 } from "./types";

export function sphereThroughFourPoints(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
  const edges = [b, c, d].map(point => new Vector3(point.x - a.x, point.y - a.y, point.z - a.z));
  const scale = Math.max(...edges.map(edge => Math.hypot(edge.x, edge.y, edge.z)));
  if (!Number.isFinite(scale) || scale === 0) return null;
  const [u, v, w] = edges.map(edge => edge.divideScalar(scale));
  const vxw = new Vector3().crossVectors(v, w);
  const wxu = new Vector3().crossVectors(w, u);
  const uxv = new Vector3().crossVectors(u, v);
  const determinant = u.dot(vxw);
  if (Math.abs(determinant) <= 64 * Number.EPSILON) return null;

  // Solve the three perpendicular bisector equations in coordinates relative to a.
  const offset = vxw.multiplyScalar(u.lengthSq())
    .addScaledVector(wxu, v.lengthSq())
    .addScaledVector(uxv, w.lengthSq())
    .multiplyScalar((0.5 / determinant) * scale);
  const position = { x: a.x + offset.x, y: a.y + offset.y, z: a.z + offset.z };
  const radius = Math.hypot(offset.x, offset.y, offset.z);
  return [position.x, position.y, position.z, radius].every(Number.isFinite) ? { position, radius } : null;
}
