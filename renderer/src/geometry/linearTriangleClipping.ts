function edgeFraction(start: number, end: number, level: number) {
  const span = end - start;
  // Half-scaling keeps opposite finite extremes from overflowing.
  return Number.isFinite(span) ? (level - start) / span : (level / 2 - start / 2) / (end / 2 - start / 2);
}

/** Area fraction strictly below the level, given the triangle's three ordered samples. */
export function linearTriangleFractionBelow(min: number, mid: number, max: number, level: number) {
  if (level <= min) return 0;
  if (level >= max) return 1;
  // The clipped corner triangle's area fraction is the product of the cut-edge fractions.
  if (level <= mid) return edgeFraction(min, mid, level) * edgeFraction(min, max, level);
  return 1 - edgeFraction(-max, -mid, -level) * edgeFraction(-max, -min, -level);
}
