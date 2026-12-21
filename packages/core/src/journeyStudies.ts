import { ringTriangleMesh } from "./torusMeshStudy";
import { computeMeshCurvatureWithAreas } from "./meshDifferentialGeometry";

function radius(value: number) {
  if (!Number.isFinite(value) || value < 0.001 || value > 1000)
    throw Error("Radius must be between 0.001 and 1000.");
}
export function ringProfile(
  R: number,
  r: number,
  n: number,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  radius(R);
  radius(r);
  if (R <= r) throw Error("A ring torus requires R > r.");
  const mesh = ringTriangleMesh(R, r, n);
  const curvature = computeMeshCurvatureWithAreas(mesh)?.field;
  if (!curvature || curvature.summary.validVertexCount !== n * n)
    throw Error("Incomplete mesh curvature.");
  // Meridian t at azimuth zero. Outward normal, second form X_ij dot N.
  const samples = Array.from({ length: n + 1 }, (_, j) => {
    signal?.throwIfAborted();
    const t = (2 * Math.PI * j) / n,
      c = Math.cos(t),
      rho = R + r * c;
    const K = c / (r * rho),
      meshK = curvature.K[j % n];
    if (!Number.isFinite(meshK)) throw Error("Non-finite mesh estimate.");
    return {
      t,
      K,
      meshK,
      H: -(1 / r + c / rho) / 2,
      error: Math.abs(meshK - K),
      first: [r * r, 0, rho * rho],
      second: [-r, 0, -rho * c],
    };
  });
  const maxError = Math.max(...samples.map((s) => s.error));
  return {
    kind: "ring" as const,
    R,
    r,
    n,
    samples,
    maxError,
    method:
      "Angle defect / barycentric dual area · outward normal · binary32 vertices",
    unit: "u^-2",
  };
}
