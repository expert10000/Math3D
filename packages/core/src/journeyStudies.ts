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
      meshH: -curvature.H[j % n],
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
export function rotationStudy(
  r: number,
  orientation: number,
  n: number,
  signal?: AbortSignal,
) {
  radius(r);
  if (
    ![1, -1].includes(orientation) ||
    !Number.isSafeInteger(n) ||
    n < 8 ||
    n > 512
  )
    throw Error("Use orientation ±1 and 8–512 segments.");
  const point = (i: number) => {
    const t = (orientation * 2 * Math.PI * i) / n;
    return { x: r * Math.cos(t), y: r * Math.sin(t) };
  };
  let circulation = 0;
  const samples = Array.from({ length: n + 1 }, (_, i) => {
    signal?.throwIfAborted();
    const { x, y } = point(i);
    if (i > 0) {
      const a = point(i - 1);
      // Midpoint quadrature is exact on each polygon edge for the linear field.
      circulation += -(a.y + y) * 0.5 * (x - a.x) + (a.x + x) * 0.5 * (y - a.y);
    }
    return {
      x,
      y,
      t: (2 * Math.PI * i) / n,
      integral: circulation,
      reference: (orientation * 2 * Math.PI * r * r * i) / n,
    };
  });
  const exact = orientation * 2 * Math.PI * r * r;
  const error = Math.abs(circulation - exact);
  const bound =
    (Math.abs(exact) * ((2 * Math.PI) / n) ** 2) / 6 + Math.abs(exact) * 1e-12;
  return {
    kind: "rotation" as const,
    r,
    n,
    orientation,
    divergence: 0,
    curl: [0, 0, 2],
    exact,
    error,
    bound,
    circulation,
    samples,
    method:
      "F = (−y,x,0) · midpoint along chords · polygon error bound from sin(t)",
    unit: "m²/s",
  };
}
// A real plane cubic with an integer witness. Exact membership never rounds a cursor probe.
export function cubicStudy(a: number, b: number, x: number, y: number) {
  if (
    ![a, b, x, y].every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 1000)
  )
    throw Error("Use integers from −1000 to 1000.");
  const discriminant = -16 * (4 * a ** 3 + 27 * b ** 2);
  const residual = y * y - (x ** 3 + a * x + b);
  return {
    kind: "cubic" as const,
    a,
    b,
    x,
    y,
    discriminant,
    classification: discriminant === 0 ? "singular" : "nonsingular",
    member: residual === 0,
    residual,
    method: "Integer substitution in y² = x³ + ax + b",
    unit: "dimensionless",
  };
}
