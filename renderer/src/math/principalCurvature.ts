import * as THREE from "three";
import { analyzeParametricDifferentialPoint } from "../surfaceAnalysis/differentialGeometry";

export type PrincipalCurvatureScalars = {
  k1: number;
  k2: number;
  H: number;
  K: number;
  isUmbilic: boolean;
  uncertain?: boolean;
};

export type PrincipalCurvatureResult = PrincipalCurvatureScalars & {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  dir1: THREE.Vector3;
  dir2: THREE.Vector3;
  uvDir1: { du: number; dv: number };
  uvDir2: { du: number; dv: number };
};

type ParamFunc = (u: number, v: number, target: THREE.Vector3) => void;

export function computePrincipalCurvatureAtUV(opts: {
  paramFunc: ParamFunc;
  u: number;
  v: number;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  du?: number;
  dv?: number;
  umbilicEps?: number;
}): PrincipalCurvatureResult | null {
  const { paramFunc, u, v, uMin, uMax, vMin, vMax } = opts;
  if (![u, v, uMin, uMax, vMin, vMax].every(Number.isFinite) ||
      [opts.du, opts.dv].some(step => step !== undefined && (!Number.isFinite(step) || step <= 0))) return null;
  if (!(uMax > uMin) || !(vMax > vMin) || u < uMin || u > uMax || v < vMin || v > vMax) return null;
  const target = new THREE.Vector3();
  const point = analyzeParametricDifferentialPoint({
    evaluate: (uu, vv) => { paramFunc(uu, vv, target); return [target.x, target.y, target.z]; },
    u, v, domain: { u: { min: uMin, max: uMax }, v: { min: vMin, max: vMax } },
    step: [opts.du ?? Math.max(1e-5, (uMax - uMin) * 1e-3), opts.dv ?? Math.max(1e-5, (vMax - vMin) * 1e-3)],
  });
  if (!point.masks.valid || !point.jet || !point.normal || !point.tangentBasis ||
      !point.firstFundamentalForm || !point.principalCurvatures) return null;
  const { jet, firstFundamentalForm: { E, F, G } } = point;
  const [k1, k2] = point.principalCurvatures;
  const directions = point.principalDirections ?? point.tangentBasis;
  const coordinateDirection = (direction: readonly [number, number, number]) => {
    const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const ru = dot(jet.derivativeU, direction), rv = dot(jet.derivativeV, direction);
    const determinant = E * G - F * F;
    const du = (G * ru - F * rv) / determinant;
    const dv = (E * rv - F * ru) / determinant;
    const length = Math.hypot(du, dv);
    return { du: du / length, dv: dv / length };
  };
  return {
    k1, k2, H: point.meanCurvature!, K: point.gaussianCurvature!,
    isUmbilic: Math.abs(k1 - k2) < (opts.umbilicEps ?? 1e-3),
    uncertain: point.masks.uncertain,
    point: new THREE.Vector3(...jet.position), normal: new THREE.Vector3(...point.normal),
    dir1: new THREE.Vector3(...directions[0]), dir2: new THREE.Vector3(...directions[1]),
    uvDir1: coordinateDirection(directions[0]), uvDir2: coordinateDirection(directions[1]),
  };
}
