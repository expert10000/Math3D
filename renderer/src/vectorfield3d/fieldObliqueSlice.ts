import { Vector3 } from "three";
import type { VectorField3DWorkspace, VectorField3DClipBounds } from "@math3d/core";

type Point = [number, number, number];
type Plane = NonNullable<VectorField3DWorkspace["obliquePlane"]>;

/** Intersect the twelve physical box edges, then order the section around its centroid. */
export function fieldPlanePolygon(plane: Plane, bounds: VectorField3DClipBounds): Point[] {
  const normal = new Vector3(...plane.normal).normalize();
  const origin = new Vector3(...plane.origin);
  const corners = Array.from({ length: 8 }, (_, mask) => new Vector3(
    bounds[0][mask & 1]!, bounds[1][mask >> 1 & 1]!, bounds[2][mask >> 2 & 1]!));
  const vertices: Vector3[] = [];
  const insert = (v: Vector3) => { if (!vertices.some(p => p.equals(v))) vertices.push(v); };
  for (const [i, a] of corners.entries()) for (const bit of [1, 2, 4]) {
    if (i & bit) continue;
    const b = corners[i | bit]!;
    const da = a.clone().sub(origin).dot(normal), db = b.clone().sub(origin).dot(normal);
    if (da === 0) insert(a);
    if (db === 0) insert(b);
    if (da * db < 0) insert(a.clone().lerp(b, da / (da - db)));
  }
  if (vertices.length < 3) return [];
  const center = vertices.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(vertices.length);
  const u = vertices[0]!.clone().sub(center).normalize(), v = normal.clone().cross(u);
  const angle = (p: Vector3) => { const d = p.clone().sub(center); return Math.atan2(d.dot(v), d.dot(u)); };
  return vertices.sort((a, b) => angle(a) - angle(b)).map(p => p.toArray());
}

export function clipSeedGrid(clip: VectorField3DClipBounds, counts: readonly number[]) {
  if (counts.length !== 3 || counts.some(n => !Number.isInteger(n) || n < 1) ||
      counts.reduce((a, b) => a * b, 1) > 32) throw new RangeError("Choose 1–32 seeds in total.");
  const coords = clip.map(([a, b], i) => Array.from({ length: counts[i]! }, (_, j) =>
    counts[i] === 1 ? (a + b) / 2 : j === counts[i]! - 1 ? b : a + (b - a) * j / (counts[i]! - 1)));
  return coords[0]!.flatMap(x => coords[1]!.flatMap(y => coords[2]!.map(z => [x, y, z] as Point)));
}
