import type { ParamSurfaceId } from "@math3d/core";
import { supportsGeneralRotationalProfile, type RotationalProfileSettings } from "../math/rotationalSurface";
import { isSplinePatchSurfaceId, type SplineSurfaceSettings } from "../math/splineSurface";
import type { SurfaceDomain } from "./contracts";

export const SURFACE_EVALUATOR_CONTRACT_VERSION = 2;

/** Torus endpoint identification applies to exactly one angular period. */
export function isFullTorusTurn(min: number, max: number): boolean {
  const turn = 2 * Math.PI;
  return Math.abs(max - min - turn) <= 16 * Number.EPSILON * turn;
}

/** The graph controls store half extents, as do the viewer and baker. */
export function graphSurfaceDomain(domain: { xSpan: number; ySpan: number }): Extract<SurfaceDomain, { kind: "graph" }> {
  return { kind: "graph", x: { min: -domain.xSpan, max: domain.xSpan, label: "x" },
    y: { min: -domain.ySpan, max: domain.ySpan, label: "y" } };
}

/** Capture only settings consumed by this evaluator so source generations follow geometry edits. */
export function captureSurfaceEvaluatorSettings(
  surfaceId: ParamSurfaceId,
  rotational: RotationalProfileSettings,
  spline: SplineSurfaceSettings,
  ribbon: { twistEnabled: boolean; twistTurns: number },
): Readonly<Record<string, string | boolean | number>> {
  return {
    surfaceId,
    evaluatorVersion: SURFACE_EVALUATOR_CONTRACT_VERSION,
    ...(supportsGeneralRotationalProfile(surfaceId) ? { rotationalProfile: JSON.stringify(rotational) } : {}),
    ...(isSplinePatchSurfaceId(surfaceId) ? { splineSettings: JSON.stringify(spline) } : {}),
    ...(surfaceId === "ribbonRMF" ? { twistEnabled: ribbon.twistEnabled, twistTurns: ribbon.twistTurns } : {}),
  };
}
