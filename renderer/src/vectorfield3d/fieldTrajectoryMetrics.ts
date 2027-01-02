import type { VectorField3DEquilibriumSearch, VectorField3DTrajectoryArtifact } from "@math3d/core";

type Path = VectorField3DTrajectoryArtifact["trajectories"][number];
const distance = (a: Path["points"][number]["position"], b: Path["points"][number]["position"]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function trajectoryKnot(path: Path, index: number, timeMode: boolean) {
  const point = path.points[index];
  if (!point) return null;
  const previous = path.points[index - 1];
  const interval = previous ? Math.abs(point.time - previous.time) : 0;
  return { ...point, segmentMeanSpeed: timeMode && previous && interval > 0
    ? (point.arcLength - previous.arcLength) / interval : null };
}

/** Endpoint proximity is a screening criterion, independent of the solver's local error estimate. */
export function saddleConnectionCandidates(paths: VectorField3DTrajectoryArtifact,
  search: VectorField3DEquilibriumSearch, tolerance: number) {
  if (!(Number.isFinite(tolerance) && tolerance > 0) || paths.source.documentId !== search.source.documentId ||
      paths.source.revision !== search.source.revision || paths.source.structuralHash !== search.source.structuralHash ||
      (paths.sourceHash ?? null) !== search.sourceHash) return [];
  const saddles = search.candidates.filter(point => point.classification === "saddle" ||
    point.classification === "spiral-saddle");
  return paths.trajectories.flatMap(path => {
    const first = path.points[0], last = path.points.at(-1);
    if (!first || !last || path.points.length < 2 || last.arcLength === 0 ||
        ["cancelled", "undefined", "solver-failure", "boundary"].includes(path.stopReason)) return [];
    const matches = (point: typeof first) => saddles
      .map(saddle => ({ position: saddle.position, distance: distance(point.position, saddle.position) }))
      .filter(saddle => saddle.distance <= tolerance);
    const origin = matches(path.direction === "forward" ? first : last);
    const destination = matches(path.direction === "forward" ? last : first);
    if (origin.length !== 1 || destination.length !== 1 || origin[0]!.position === destination[0]!.position) return [];
    return [{ seedId: path.seedId, from: origin[0]!, to: destination[0]! }];
  });
}
