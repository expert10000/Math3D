import type { VectorField3DClipBounds } from "@math3d/core";

type Point = readonly [number, number, number];

/** Fraction of a line segment inside a rectilinear region. */
export function residenceInterval(a: Point, b: Point, bounds: VectorField3DClipBounds): readonly [number, number] | null {
  let start = 0, end = 1;
  for (const [i, [lo, hi]] of bounds.entries()) {
    const delta = b[i]! - a[i]!;
    if (!delta) { if (a[i]! < lo || a[i]! > hi) return null; continue; }
    const first = (lo - a[i]!) / delta, last = (hi - a[i]!) / delta;
    start = Math.max(start, Math.min(first, last)); end = Math.min(end, Math.max(first, last));
    if (start >= end) return null;
  }
  return [start, end];
}
