import { vectorField3DSliceCoordinates, type VectorField3DClipBounds, type VectorField3DDocument } from "@math3d/core";

type Point = readonly [number, number, number];

export const pointInsideFieldClip = (point: readonly number[], clip: VectorField3DClipBounds) =>
  point.every((value, axis) => value >= clip[axis]![0] && value <= clip[axis]![1]);

/** Expression fields preserve the physical ray hit. Verified fields use their bounded sample lattice. */
export function fieldProbe3D(document: VectorField3DDocument, hit: Point, clip: VectorField3DClipBounds): Point {
  if (!pointInsideFieldClip(hit, clip)) throw new RangeError("The picked point is outside the display clip.");
  if (document.source.field.kind === "expressions") return hit;
  const nearest = ([0, 1, 2] as const).map(axis => {
    const options = vectorField3DSliceCoordinates(document, axis).filter(value =>
      value >= clip[axis][0] && value <= clip[axis][1]);
    if (!options.length) throw new RangeError("No verified lattice point lies inside this display clip.");
    return options.reduce((best, value) =>
      Math.abs(value - hit[axis]) < Math.abs(best - hit[axis]) ? value : best);
  });
  return [nearest[0]!, nearest[1]!, nearest[2]!];
}

export function fieldProbeDistance(from: Point, to: Point, axes: VectorField3DDocument["source"]["axes"]) {
  const delta = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
  const unit = axes[0].unit;
  return { delta, distance: axes.every(axis => axis.unit === unit) ? Math.hypot(...delta) : null, unit };
}
