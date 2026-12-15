import { graph2DAxisCoordinate, graph2DAxisValue, type Graph2DAxisScale, type Graph2DProbe, type Graph2DSampleSegment } from "@math3d/core";
import { graphCurveMetricEvaluator, type LinkedMetricSource } from "./graph2dCurveMetrics";

type Axis = { min: number; max: number; scale?: Graph2DAxisScale };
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

/** Project only onto continuous sampled source branches, evaluating values from the current authored expression. */
export function graph2DLinkedViews(source: LinkedMetricSource, scope: Readonly<Record<string, number>>,
  segments: readonly Graph2DSampleSegment[], visibleX: Axis) {
  const explicit = source.kind === "explicit-cartesian";
  const sourceAxis = explicit ? visibleX : source.domain;
  const axis = {
    min: graph2DAxisCoordinate(sourceAxis.min, visibleX.scale && explicit ? visibleX.scale : undefined),
    max: graph2DAxisCoordinate(sourceAxis.max, visibleX.scale && explicit ? visibleX.scale : undefined),
    scale: explicit ? visibleX.scale : undefined,
  };
  const project = (coordinate: number) => graph2DAxisCoordinate(coordinate, axis.scale);
  const unproject = (position: number) => graph2DAxisValue(position, axis.scale);
  const valueOf = (point: Graph2DSampleSegment["points"][number]) => explicit ? point.x : point.parameter ?? NaN;
  const intervals = segments.flatMap(segment => {
    if (!segment.points.length) return [];
    const first = valueOf(segment.points[0]);
    const last = valueOf(segment.points[segment.points.length - 1]);
    const lower = Math.max(sourceAxis.min, Math.min(first, last));
    const upper = Math.min(sourceAxis.max, Math.max(first, last));
    const min = project(lower), max = project(upper);
    return Number.isFinite(min) && Number.isFinite(max) && lower <= upper ? [{ min, max, lower, upper }] : [];
  });
  const evaluator = graphCurveMetricEvaluator(source, scope);
  const supported = (coordinate: number) => {
    const position = project(coordinate);
    return Number.isFinite(position) && intervals.some(({ min, max }) => position >= min && position <= max);
  };
  const read = (coordinate: number): LinkedViewRow | null => {
    const values = evaluator.values(coordinate);
    if (!values) return null;
    const { position, curvature, slope, convexity, speed, acceleration } = values;
    const inverse = curvature ? 1 / Math.abs(curvature) : Infinity;
    return { coordinate, ...position, curvature, slope, convexity, speed, acceleration, radius: Number.isFinite(inverse) ? inverse : null };
  };
  const at = (coordinate: number) => supported(coordinate) ? read(coordinate) : null;
  const probeAt = (coordinate: number): Graph2DProbe | null => {
    const point = supported(coordinate) ? evaluator.point(coordinate) : null;
    return point ? { ...point, objectId: source.id, ...(explicit ? {} : { parameter: coordinate }) } : null;
  };
  const spans = [...intervals].sort((a, b) => (b.max - b.min) - (a.max - a.min)).slice(0, 64);
  const length = spans.reduce((sum, span) => sum + span.max - span.min, 0);
  const groups = spans.sort((a, b) => a.min - b.min).map(({ min, max, lower, upper }) => {
    const count = max > min ? Math.max(3, Math.ceil(128 * (max - min) / (length || 1))) : 1;
    return Array.from({ length: count }, (_, index) => {
      if (index === 0) return read(lower);
      if (index === count - 1) return read(upper);
      return read(unproject(min + (max - min) * index / (count - 1)));
    });
  });
  const byCoordinate = new Map<number, LinkedViewRow>();
  for (const group of groups) {
    for (const row of group) if (row) byCoordinate.set(row.coordinate, row);
  }
  const rows = [...byCoordinate.values()].sort((a, b) => a.coordinate - b.coordinate);
  return { axis, axisLabel: evaluator.variable === "theta" ? "θ" : evaluator.variable, project, unproject, at, probeAt, groups, rows,
    omittedBranches: intervals.length - spans.length };
}
export type Graph2DLinkedViewModel = ReturnType<typeof graph2DLinkedViews>;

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
