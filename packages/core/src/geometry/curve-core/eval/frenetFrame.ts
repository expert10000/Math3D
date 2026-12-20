import type { Vec3 } from "../../../math";
import type { Curve3D } from "../model/Curve3D";
import { curveBending, curveTorsion, speedTolerance } from "./regularity";
import { derivative } from "./derivative";
import { secondDerivative } from "./secondDerivative";
import { thirdDerivative } from "./thirdDerivative";
import { crossPoint3, lengthPoint, normalizePoint } from "../utils/vector";

export type FrenetFrame = {
  tangent: Vec3 | null;
  normal: Vec3 | null;
  binormal: Vec3 | null;
  curvature: number | null;
  torsion: number | null;
  defined: boolean;
};

export const frenetFrame = (curve: Curve3D, t: number): FrenetFrame => {
  const d1 = derivative(curve, t);
  const d2 = secondDerivative(curve, t);
  const speed = lengthPoint(d1);
  const tangent = Number.isFinite(speed) && speed > speedTolerance ? normalizePoint(d1) : null;
  const bending = curveBending(d1,d2);
  const binormal = bending.defined ? normalizePoint(bending.cross) : null;
  const normal = binormal && tangent ? normalizePoint(crossPoint3(binormal, tangent)) : null;
  return {
    tangent, normal, binormal,
    curvature: bending.curvature,
    torsion: bending.defined ? curveTorsion(bending,thirdDerivative(curve,t)) : null,
    defined: bending.defined,
  };
};
