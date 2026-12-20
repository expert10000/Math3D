import type { CurvePoint } from "../model";
import { crossPoint3, dotPoint, finitePoint, lengthPoint } from "../utils/vector";

export const speedTolerance = 1e-7;
export const bendingTolerance = 1e-8;

/** A regular straight line has zero curvature but no Frenet frame. */
export function curveBending(d1: CurvePoint, d2: CurvePoint,
  speedLimit = speedTolerance, curvatureLimit = bendingTolerance) {
  const speed = lengthPoint(d1);
  const cross = crossPoint3(d1,d2);
  const area = lengthPoint(cross);
  const k = area / speed**3;
  const curvature = speed > speedLimit && Number.isFinite(speed) && Number.isFinite(k) ? k : null;
  const defined = curvature !== null && curvature > curvatureLimit && area > curvatureLimit;
  return {curvature, cross, defined};
}
export function curveTorsion(bending: ReturnType<typeof curveBending>, d3: CurvePoint) {
  if (!bending.defined || !finitePoint(d3)) return null;
  const c = bending.cross;
  const value = dotPoint(c,d3) / dotPoint(c,c);
  return Number.isFinite(value) ? value : null;
}
