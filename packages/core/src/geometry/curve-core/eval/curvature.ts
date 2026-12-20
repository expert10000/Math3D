import type { Curve2D, Curve3D } from "../model";
import { derivative } from "./derivative";
import { secondDerivative } from "./secondDerivative";
import { curveBending } from "./regularity";

export const curvature2D = (curve: Curve2D, t: number) =>
  curveBending(derivative(curve,t), secondDerivative(curve,t)).curvature;

export const curvature3D = (curve: Curve3D, t: number) =>
  curveBending(derivative(curve,t), secondDerivative(curve,t)).curvature;

export const curvature = (curve: Curve2D | Curve3D, t: number) =>
  curve.dimension === 2 ? curvature2D(curve,t) : curvature3D(curve,t);
