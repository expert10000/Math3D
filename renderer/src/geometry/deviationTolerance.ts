export type DeviationToleranceAreas = {
  within: number;
  below: number;
  above: number;
  unqualified: number;
  total: number;
};

export function isDeviationTolerance(tolerance: unknown): tolerance is number {
  return typeof tolerance === "number" && Number.isFinite(tolerance) && tolerance >= 0;
}

function edgeFraction(start: number, end: number, level: number) {
  const span = end - start;
  // Half-scaling keeps opposite finite extremes from overflowing.
  return Number.isFinite(span) ? (level - start) / span : (level / 2 - start / 2) / (end / 2 - start / 2);
}

function fractionBelow(min: number, mid: number, max: number, level: number) {
  if (level <= min) return 0;
  if (level >= max) return 1;
  // The clipped corner triangle's area fraction is the product of the cut-edge fractions.
  if (level <= mid) return edgeFraction(min, mid, level) * edgeFraction(min, max, level);
  return 1 - edgeFraction(-max, -mid, -level) * edgeFraction(-max, -min, -level);
}

export function estimateDeviationToleranceAreas(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  deviations: ArrayLike<number | null>,
  tolerance: number,
): DeviationToleranceAreas | null {
  const vertexCount = positions.length / 3;
  if (!isDeviationTolerance(tolerance) || !Number.isInteger(vertexCount) || indices.length % 3 !== 0) return null;
  let within = 0, below = 0, above = 0, unqualified = 0, total = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(c) ||
      Math.min(a, b, c) < 0 || Math.max(a, b, c) >= vertexCount) return null;
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const ux = positions[b * 3] - ax, uy = positions[b * 3 + 1] - ay, uz = positions[b * 3 + 2] - az;
    const vx = positions[c * 3] - ax, vy = positions[c * 3 + 1] - ay, vz = positions[c * 3 + 2] - az;
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (!Number.isFinite(area)) return null;
    if (area === 0) continue;

    total += area;
    const da = deviations[a], db = deviations[b], dc = deviations[c];
    if (da == null || db == null || dc == null || !Number.isFinite(da) || !Number.isFinite(db) || !Number.isFinite(dc)) {
      unqualified += area;
      continue;
    }
    const min = Math.min(da, db, dc), max = Math.max(da, db, dc);
    const mid = Math.max(Math.min(da, db), Math.min(Math.max(da, db), dc));
    const lower = fractionBelow(min, mid, max, -tolerance);
    const upper = fractionBelow(-max, -mid, -min, -tolerance);
    below += area * lower;
    above += area * upper;
    within += area * Math.max(0, 1 - lower - upper);
  }
  return Number.isFinite(total) && total > 0 ? { within, below, above, unqualified, total } : null;
}
