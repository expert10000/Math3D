import { graph2DAxisCoordinate, graph2DAxisValue, type Graph2DAxisScale, type Graph2DProbe, type Graph2DSampleSegment } from "@math3d/core";
import { graphCurveMetricEvaluator, type LinkedMetricSource } from "./graph2dCurveMetrics";

type Axis = { min: number; max: number; scale?: Graph2DAxisScale };
type Interval = { min: number; max: number; lower: number; upper: number };
export type LinkedViewRow = {
  coordinate: number;
  x: number;
  y: number;
  slope: number | null;
  convexity: number | null;
  curvature: number | null;
  radius: number | null;
  speed: number | null;
  acceleration: number | null;
};
export type LinkedProfileQuantity = Exclude<keyof LinkedViewRow, "coordinate">;

function sampleProfiles(intervals: readonly Interval[], budget: number,
  unproject: (position: number) => number, read: (coordinate: number) => LinkedViewRow | null) {
  const spans = [...intervals].sort((a, b) => (b.max - b.min) - (a.max - a.min)).slice(0, 64);
  const length = spans.reduce((sum, span) => sum + span.max - span.min, 0);
  return spans.sort((a, b) => a.min - b.min).map(({ min, max, lower, upper }) => {
    const count = max > min ? Math.max(3, Math.ceil(budget * (max - min) / (length || 1))) : 1;
    return Array.from({ length: count }, (_, index) => {
      if (index === 0) return read(lower);
      if (index === count - 1) return read(upper);
      return read(unproject(min + (max - min) * index / (count - 1)));
    });
  });
}

/** Prepare derivatives once per sampled source, then project its continuous branches into the live viewport. */
export function prepareGraph2DLinkedViews(source: LinkedMetricSource, scope: Readonly<Record<string, number>>) {
  const explicit = source.kind === "explicit-cartesian";
  const evaluator = graphCurveMetricEvaluator(source, scope);
  const valueOf = (point: Graph2DSampleSegment["points"][number]) => explicit ? point.x : point.parameter ?? NaN;
  const read = (coordinate: number): LinkedViewRow | null => {
    const values = evaluator.values(coordinate);
    if (!values) return null;
    const { position, curvature, slope, convexity, speed, acceleration } = values;
    const inverse = curvature ? 1 / Math.abs(curvature) : Infinity;
    return { coordinate, ...position, curvature, slope, convexity, speed, acceleration, radius: Number.isFinite(inverse) ? inverse : null };
  };

  return (segments: readonly Graph2DSampleSegment[], visibleX?: Axis, previewSegments: readonly Graph2DSampleSegment[] = []) => {
    const sourceAxis: Axis = explicit && visibleX ? visibleX : source.domain;
    const project = (coordinate: number) => graph2DAxisCoordinate(coordinate, sourceAxis.scale);
    const unproject = (position: number) => graph2DAxisValue(position, sourceAxis.scale);
    const axis = { min: project(sourceAxis.min), max: project(sourceAxis.max), scale: sourceAxis.scale };
    const visibleIntervals = (branches: readonly Graph2DSampleSegment[]) => branches.flatMap(segment => {
      if (!segment.points.length) return [];
      const first = valueOf(segment.points[0]);
      const last = valueOf(segment.points[segment.points.length - 1]);
      const lower = Math.max(sourceAxis.min, Math.min(first, last));
      const upper = Math.min(sourceAxis.max, Math.max(first, last));
      const min = project(lower), max = project(upper);
      return Number.isFinite(min) && Number.isFinite(max) && lower <= upper ? [{ min, max, lower, upper }] : [];
    });
    const intervals = visibleIntervals(segments);
    const supported = (coordinate: number) => {
      const position = project(coordinate);
      return Number.isFinite(position) && intervals.some(({ min, max }) => position >= min && position <= max);
    };
    const at = (coordinate: number) => supported(coordinate) ? read(coordinate) : null;
    const probeAt = (coordinate: number): Graph2DProbe | null => {
      const point = supported(coordinate) ? evaluator.point(coordinate) : null;
      return point ? { ...point, objectId: source.id, ...(explicit ? {} : { parameter: coordinate }) } : null;
    };
    const groups = sampleProfiles(intervals, 128, unproject, read);
    // Edge worker samples expand the drawing only. Probes and exports use the accepted frame.
    const previewGroups = sampleProfiles(visibleIntervals(previewSegments), 64, unproject, read);
    const byCoordinate = new Map<number, LinkedViewRow>();
    for (const group of groups) {
      for (const row of group) if (row) byCoordinate.set(row.coordinate, row);
    }
    const rows = [...byCoordinate.values()].sort((a, b) => a.coordinate - b.coordinate);
    return { axis, axisLabel: evaluator.variable === "theta" ? "θ" : evaluator.variable, project, unproject, at, probeAt, groups,
      previewGroups, rows, omittedBranches: intervals.length - groups.length };
  };
}
export type Graph2DLinkedViewModel = ReturnType<ReturnType<typeof prepareGraph2DLinkedViews>>;

export function linkedTableRows(rows: readonly LinkedViewRow[], selected: LinkedViewRow | null): readonly LinkedViewRow[] {
  const capacity = 5;
  if (!selected) {
    const count = Math.min(capacity, rows.length);
    return Array.from({ length: count }, (_, index) => rows[Math.round(index * (rows.length - 1) / Math.max(1, count - 1))]);
  }
  const neighbors = rows.filter(row => row.coordinate !== selected.coordinate);
  const next = neighbors.findIndex(row => row.coordinate > selected.coordinate);
  const insertion = next === -1 ? neighbors.length : next;
  const start = Math.max(0, Math.min(insertion - 2, neighbors.length - (capacity - 1)));
  return [...neighbors.slice(start, start + capacity - 1), selected].sort((a, b) => a.coordinate - b.coordinate);
}
