import type { Curve3D } from "../model/Curve3D";
import { derivative } from "./derivative";
import { secondDerivative } from "./secondDerivative";
import { thirdDerivative } from "./thirdDerivative";
import { curveBending, curveTorsion } from "./regularity";

export const torsion = (curve: Curve3D, t: number, stepScale = 1e-3): number | null => {
  const d1 = derivative(curve, t);
  const d2 = secondDerivative(curve, t);
  const span = Math.max(1e-9, curve.domain.tMax - curve.domain.tMin);
  const step = Math.max(1e-8, span * stepScale);
  const bending = curveBending(d1,d2);
  return bending.defined ? curveTorsion(bending, thirdDerivative(curve, t, { step })) : null;
};
