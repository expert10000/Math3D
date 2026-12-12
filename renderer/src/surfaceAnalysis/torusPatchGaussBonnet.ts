import type { SurfaceAxisDomain, SurfaceConvergenceRow, SurfaceTorusPatchGaussBonnet } from "./contracts";

const fullTurn = 2 * Math.PI;
const diskSpanLimit = fullTurn * (1 - 16 * Number.EPSILON);

/** Boundary terms for the built-in ring Torus using its outward normal and positive UV traversal. */
export function torusPatchGaussBonnet(
  { u, v }: { u: SurfaceAxisDomain; v: SurfaceAxisDomain },
  rows: readonly SurfaceConvergenceRow[],
): SurfaceTorusPatchGaussBonnet {
  const uSpan = u.max - u.min;
  if (uSpan >= diskSpanLimit || v.max - v.min >= diskSpanLimit) {
    return { status: "unavailable", reason: "periodic-span" };
  }

  // Meridians are geodesics. On a parallel, the signed k_g ds for increasing u is sin(v) du.
  // The upper parallel runs in the opposite direction. Both pairs of corners are orthogonal.
  const edgeTerms = { vMin: uSpan * Math.sin(v.min), uEnd: 0, vMax: -uSpan * Math.sin(v.max), uStart: 0 };
  const corner = Math.PI / 2;
  const boundaryIntegral = edgeTerms.vMin + edgeTerms.vMax;
  const residuals = rows.map(({ measured: { gaussian }, coverage }) =>
    gaussian !== null && Number.isFinite(gaussian) && coverage.requested > 0 && coverage.curvature === coverage.requested
      // The four right-angle turns sum to the disk target 2π, leaving the interior and edge terms.
      ? gaussian + boundaryIntegral
      : null);
  return {
    status: "measured",
    eulerCharacteristic: 1,
    expected: fullTurn,
    edgeTerms,
    cornerTurns: [corner, corner, corner, corner],
    residuals,
  };
}
