import type { prepareNativeSurface } from "./nativeSurfaceCommands";
type Jet = ReturnType<ReturnType<typeof prepareNativeSurface>["differential"]>;

// Angle measured from the first tangent of the oriented orthonormal frame.
// Compare the normal section with the chart line of equal unit initial velocity.
export function meshSection(
  { metric: m, diff, curvature }: Jet,
  theta: number,
) {
  const frame = m.tangentFrame,
    inv = m.inverseMetric,
    J = m.parameterTangents,
    H = diff.hessians;
  if (
    !Number.isFinite(theta) ||
    !frame ||
    !inv ||
    !J ||
    !H ||
    !curvature.orthonormalShapeOperator
  )
    return null;
  const { tangentU: u, tangentV: v, normal: n } = frame;
  const c = Math.cos(theta),
    s = Math.sin(theta);
  const tangent = u.map((x, i) => x * c + v[i] * s);
  const lateral = v.map((x, i) => x * c - u[i] * s);
  const dot = (a: readonly number[], b: readonly number[]) =>
    a.reduce((sum, x, i) => sum + x * b[i], 0);
  const dual = J.map((j) => dot(j, tangent));
  const [a, b] = inv.map((row) => dot(row, dual));
  const acceleration = H.map(
    (h) => a * a * h[0][0] + 2 * a * b * h[0][1] + b * b * h[1][1],
  );
  const kn = dot(acceleration, n),
    kg = dot(acceleration, lateral);
  if (![kn, kg, a, b].every(Number.isFinite)) return null;
  return {
    kn,
    kg,
    velocity: [a, b],
    tangent,
    normalSectionKg: 0,
    curvature: Math.hypot(kn, kg),
  };
}
