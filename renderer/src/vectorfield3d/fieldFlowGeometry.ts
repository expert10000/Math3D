import { Plane, Vector3 } from "three";
import type { FieldClipPlane, VectorField3DClipBounds, VectorField3DDocument, VectorField3DTrajectory } from "@math3d/core";
import { fieldPointToWorld } from "./fieldSeedPlacement3D";
import { fieldPlanePolygon } from "./fieldObliqueSlice";

type Point = readonly [number, number, number];
type Axes = VectorField3DDocument["source"]["axes"];
export const worldFieldPlane = (plane: FieldClipPlane, axes: Axes) => new Plane()
  .setFromNormalAndCoplanarPoint(new Vector3(...plane.normal).normalize(),
    new Vector3(...fieldPointToWorld(plane.origin, axes)));

export function clippedPlaneOutline(planes: readonly FieldClipPlane[], bounds: VectorField3DClipBounds, axes: Axes) {
  const world = planes.map(p => worldFieldPlane(p, axes));
  const positions: number[] = [];
  planes.forEach((plane, index) => {
    let polygon = fieldPlanePolygon(plane, bounds).map(p => new Vector3(...fieldPointToWorld(p, axes)));
    world.forEach((clip, i) => {
      if (i === index) return;
      polygon = polygon.flatMap((a, j) => {
        const b = polygon[(j + 1) % polygon.length]!, da = clip.distanceToPoint(a), db = clip.distanceToPoint(b);
        const keep = da >= -1e-10 ? [a] : [];
        if ((da >= -1e-10) !== (db >= -1e-10)) keep.push(a.clone().lerp(b, da / (da - db)));
        return keep;
      });
    });
    polygon.forEach((p, i) => positions.push(...p.toArray(), ...polygon[(i + 1) % polygon.length]!.toArray()));
  });
  return new Float32Array(positions);
}

/** Fraction of a line segment inside a rectilinear region. */
export function residenceInterval(a: Point, b: Point, bounds: VectorField3DClipBounds): readonly [number, number] | null {
  let start = 0, end = 1;
  for (const [i, [lo, hi]] of bounds.entries()) {
    const delta = b[i]! - a[i]!;
    if (!delta) { if (a[i]! < lo || a[i]! > hi) return null; continue; }
    const first = (lo - a[i]!) / delta, last = (hi - a[i]!) / delta;
    start = Math.max(start, Math.min(first, last)); end = Math.min(end, Math.max(first, last));
    if (start >= end) return null;
  }
  return [start, end];
}

export function traceResidence(path: VectorField3DTrajectory, bounds: VectorField3DClipBounds) {
  return path.points.slice(1).reduce((sum, b, i) => {
    const a = path.points[i]!, within = residenceInterval(a.position, b.position, bounds);
    return sum + (within ? Math.abs(b.time - a.time) * (within[1] - within[0]) : 0);
  }, 0);
}

export function residenceGeometry(paths: readonly VectorField3DTrajectory[], bounds: VectorField3DClipBounds, axes: Axes) {
  const positions: number[] = [];
  for (const path of paths) {
    for (let i = 1; i < path.points.length && positions.length < 65536 * 6; i++) {
      const a = path.points[i - 1]!, b = path.points[i]!;
      const interval = residenceInterval(a.position, b.position, bounds);
      if (!interval) continue;
      for (const t of interval) positions.push(...fieldPointToWorld(a.position.map((x, i) =>
        x + (b.position[i]! - x) * t), axes));
    }
  }
  return new Float32Array(positions);
}

/** Polygonal torsion uses adjacent nondegenerate osculating planes. */
export function trajectoryRotation(path: VectorField3DTrajectory) {
  let turn = 0, torsion = 0;
  let tangent: Vector3 | null = null, binormal: Vector3 | null = null;
  for (let i = 1; i < path.points.length; i++) {
    const direction = new Vector3(...path.points[i]!.position).sub(new Vector3(...path.points[i - 1]!.position));
    if (!direction.lengthSq()) continue;
    direction.normalize();
    if (tangent) {
      const normal = tangent.clone().cross(direction);
      turn += tangent.angleTo(direction);
      if (normal.lengthSq() > 1e-14) {
        normal.normalize();
        if (binormal) torsion += Math.atan2(tangent.dot(binormal.clone().cross(normal)), binormal.dot(normal));
        binormal = normal;
      } else binormal = null;
    }
    tangent = direction;
  }
  return { turn, torsion };
}

export function traceAtAge(path: VectorField3DTrajectory, age: number): Point | null {
  if (age < 0 || !path.points.length || age > Math.abs(path.points.at(-1)!.time)) return null;
  let low = 0, high = path.points.length - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (Math.abs(path.points[mid]!.time) < age) low = mid + 1; else high = mid;
  }
  const a = path.points[Math.max(0, low - 1)]!, b = path.points[low]!;
  const dt = Math.abs(b.time - a.time), t = dt ? (age - Math.abs(a.time)) / dt : 0;
  return [0, 1, 2].map(i => a.position[i]! + t * (b.position[i]! - a.position[i]!)) as unknown as Point;
}

/** Build a parallel-transported sweep. Radius encodes local segment speed for time trajectories. */
export function traceSweep(paths: readonly VectorField3DTrajectory[], axes: Axes, bounds: VectorField3DClipBounds,
  style: "ribbons" | "tubes", radius: number, timed: boolean) {
  const vertices: number[] = [], indices: number[] = [];
  let maxTurn = 0;
  const width = style === "tubes" ? 7 : 2;
  for (const path of paths.slice(0, 48)) {
    const first = vertices.length / 3;
    const stride = Math.max(1, Math.ceil(path.points.length / 512));
    const points = path.points.filter((_, i) => i % stride === 0 || i === path.points.length - 1);
    const world = points.map(p => new Vector3(...fieldPointToWorld(p.position, axes)));
    const speed = points.map((b, i) => {
      const a = points[Math.max(0, i - 1)]!;
      return Math.abs(b.arcLength - a.arcLength) / Math.max(1e-12, Math.abs(b.time - a.time));
    });
    if (speed.length > 1) speed[0] = speed[1]!;
    const speedMax = Math.max(0, ...speed);
    let previous: Vector3 | null = null, normal = new Vector3();
    for (const [i, center] of world.entries()) {
      const tangent = world[Math.min(i + 1, world.length - 1)]!.clone()
        .sub(world[Math.max(i - 1, 0)]!).normalize();
      if (!tangent.lengthSq()) tangent.copy(previous ?? new Vector3(1, 0, 0));
      if (previous) maxTurn = Math.max(maxTurn, previous.angleTo(tangent));
      normal.addScaledVector(tangent, -normal.dot(tangent));
      if (normal.lengthSq() < 1e-8) normal.copy(Math.abs(tangent.z) < .9 ?
        new Vector3(0, 0, 1) : new Vector3(0, 1, 0)).cross(tangent);
      normal.normalize();
      const binormal = tangent.clone().cross(normal);
      const relative = timed && speedMax ? Math.max(.18, speed[i]! / speedMax) : 1;
      for (let j = 0; j < width; j++) {
        const angle = j * Math.PI * 2 / width;
        const offset = normal.clone().multiplyScalar(Math.cos(angle) * radius * relative)
          .addScaledVector(binormal, Math.sin(angle) * radius * relative);
        vertices.push(...center.clone().add(offset).toArray());
      }
      if (i > 0 && residenceInterval(points[i - 1]!.position, points[i]!.position, bounds)) {
        for (let j = 0; j < (style === "tubes" ? width : 1); j++) {
          const a = first + (i - 1) * width + j, b = first + (i - 1) * width + (j + 1) % width;
          indices.push(a, b, a + width, b, b + width, a + width);
        }
      }
      previous = tangent;
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), maxTurn };
}
