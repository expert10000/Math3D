import type { Vec2, Vec3 } from "../../../math";
import type { Curve2D } from "../model/Curve2D";
import type { Curve3D } from "../model/Curve3D";
import { clampToDomain } from "../utils/reparameterization";
import { curveContainsParameter } from "../model";
import { finiteDifference } from "./finiteDifference";

type SecondDerivativeOptions = {
  step?: number;
};

export function secondDerivative(curve: Curve2D, t: number, options?: SecondDerivativeOptions): Vec2;
export function secondDerivative(curve: Curve3D, t: number, options?: SecondDerivativeOptions): Vec3;
export function secondDerivative(
  curve: Curve2D | Curve3D,
  t: number,
  options: SecondDerivativeOptions = {}
): Vec2 | Vec3 {
  const tc = clampToDomain(curve, t);
  if (!curveContainsParameter(curve.domain,tc)) throw new RangeError("Point outside curve domain.");
  if (curve.secondDerivative) return curve.secondDerivative(tc);
  return finiteDifference(curve, tc, 2, options.step);
}
