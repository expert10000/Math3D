import type { AnyCurve, CanonicalJsonValue } from "@math3d/core";
import type { SurfaceConstructionKind } from "./curveInteroperability";

type LoftAlignment = { reverseSecondCurve: boolean; secondSeamOffset: number };

export function curveClosesWithinTolerance(curve: AnyCurve, tolerance: number): boolean {
  try {
    const first: { x: number; y: number; z?: number } = curve.eval(curve.domain.tMin);
    const last: typeof first = curve.eval(curve.domain.tMax);
    return Math.hypot(last.x - first.x, last.y - first.y, (last.z ?? 0) - (first.z ?? 0)) <= tolerance;
  } catch {
    return false;
  }
}

export function resolveCurveLoftAlignment(
  kind: SurfaceConstructionKind,
  parameters: Readonly<Record<string, CanonicalJsonValue>>,
  profiles: readonly AnyCurve[],
): LoftAlignment {
  const { reverseSecondCurve, secondSeamOffset, tolerance } = parameters;
  if (reverseSecondCurve === undefined && secondSeamOffset === undefined) {
    return { reverseSecondCurve: false, secondSeamOffset: 0 };
  }
  if ((kind !== "loft" && kind !== "ruled-surface") || profiles.length !== 2)
    throw new Error("Profile alignment requires a loft or ruled surface with exactly two curves.");
  if (reverseSecondCurve !== undefined && typeof reverseSecondCurve !== "boolean")
    throw new Error("Second curve reversal must be enabled or disabled.");
  if (secondSeamOffset !== undefined && (typeof secondSeamOffset !== "number"
      || !Number.isFinite(secondSeamOffset) || secondSeamOffset < 0 || secondSeamOffset >= 1))
    throw new Error("Enter a second seam offset from 0 up to, but excluding, 1.");
  const offset = secondSeamOffset ?? 0;
  const seamTolerance = typeof tolerance === "number" && Number.isFinite(tolerance) && tolerance > 0 ? tolerance : .001;
  if (offset > 0 && !profiles.every(curve => curveClosesWithinTolerance(curve, seamTolerance)))
    throw new Error("A seam offset requires both curves to close within the construction tolerance.");
  return { reverseSecondCurve: reverseSecondCurve ?? false, secondSeamOffset: offset };
}

/** Source B's normalized parameter for a column of the surface chart. */
export function secondLoftParameter(u: number, { reverseSecondCurve, secondSeamOffset }: LoftAlignment): number {
  if (secondSeamOffset === 0) return reverseSecondCurve ? 1 - u : u;
  if (u === 1) return secondSeamOffset;
  const shifted = secondSeamOffset + (reverseSecondCurve ? -u : u);
  return shifted - Math.floor(shifted);
}
