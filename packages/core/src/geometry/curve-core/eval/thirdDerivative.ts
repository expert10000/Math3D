import type { Vec2, Vec3 } from "../../../math";
import type { Curve2D } from "../model/Curve2D";
import type { Curve3D } from "../model/Curve3D";
import { clampToDomain } from "../utils/reparameterization";
import { curveContainsParameter } from "../model";
import { finiteDifference } from "./finiteDifference";

export type ThirdDerivativeOptions = { step?: number };

export function thirdDerivative(curve: Curve2D, t: number, options?: ThirdDerivativeOptions): Vec2;
export function thirdDerivative(curve: Curve3D, t: number, options?: ThirdDerivativeOptions): Vec3;
export function thirdDerivative(
  curve: Curve2D | Curve3D,
  t: number,
  options: ThirdDerivativeOptions = {}
): Vec2 | Vec3 {
  const tc = clampToDomain(curve, t);
  if (!curveContainsParameter(curve.domain,tc)) throw new RangeError("Point outside curve domain.");
  if (curve.thirdDerivative) return curve.thirdDerivative(tc);
  if (curve.secondDerivative) {
    const source = curve.dimension === 2 ? { ...curve, eval: curve.secondDerivative } : { ...curve, eval: curve.secondDerivative };
    return finiteDifference(source, tc, 1, options.step);
  }
  return finiteDifference(curve, tc, 3, options.step);
}
