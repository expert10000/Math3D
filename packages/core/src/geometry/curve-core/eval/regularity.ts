import type { CurvePoint } from "../model";
import { crossPoint3, dotPoint, finitePoint, isVec3Point, scalePoint } from "../utils/vector";

export const speedTolerance = 1e-7;
export const bendingTolerance = 1e-8;
const directionTolerance = 64 * Number.EPSILON;
const magnitude = (p: CurvePoint) => Math.hypot(p.x, p.y, isVec3Point(p) ? p.z : 0);
const direction = (p: CurvePoint, length: number) => ({
  x: p.x / length, y: p.y / length, z: isVec3Point(p) ? p.z / length : 0,
});

/** A regular straight line has zero curvature but no Frenet frame. */
export function curveBending(d1: CurvePoint, d2: CurvePoint,
  speedLimit = speedTolerance, curvatureLimit = bendingTolerance) {
  const speed = magnitude(d1), acceleration = magnitude(d2);
  if (!(speed > speedLimit) || !Number.isFinite(speed) || !Number.isFinite(acceleration))
    return { curvature: null, binormal: null, defined: false, speed, acceleration, sine: 0 };
  if (acceleration === 0) return { curvature: 0, binormal: null, defined: false, speed, acceleration, sine: 0 };
  const cross = crossPoint3(direction(d1, speed), direction(d2, acceleration));
  const sine = magnitude(cross);
  const k = (sine * (acceleration / speed)) / speed;
  const curvature = Number.isFinite(k) ? k : null;
  const binormal = sine > 0 ? direction(cross, sine) : null;
  const defined = sine > directionTolerance && curvature !== null && curvature > curvatureLimit;
  return { curvature, binormal, defined, speed, acceleration, sine };
}
export function curveTorsion(bending: ReturnType<typeof curveBending>, d3: CurvePoint) {
  if (!bending.defined || !bending.binormal || !finitePoint(d3)) return null;
  const value = (dotPoint(bending.binormal, scalePoint(d3, 1 / bending.acceleration)) / bending.speed) / bending.sine;
  return Number.isFinite(value) ? value : null;
}
