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
export type LinkedProfileQuantity = "y" | "slope" | "convexity" | "curvature" | "radius" | "speed" | "acceleration";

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
    const first = project(valueOf(segment.points[0]));
    const last = project(valueOf(segment.points[segment.points.length - 1]));
    const min = Math.max(axis.min, Math.min(first, last));
    const max = Math.min(axis.max, Math.max(first, last));
    return Number.isFinite(min) && Number.isFinite(max) && min <= max ? [{ min, max }] : [];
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
  const groups = spans.sort((a, b) => a.min - b.min).map(({ min, max }) => {
    const count = max > min ? Math.max(3, Math.ceil(128 * (max - min) / (length || 1))) : 1;
    return Array.from({ length: count }, (_, index) => {
      const position = index === 0 ? min : index === count - 1 ? max : min + (max - min) * index / (count - 1);
      return read(unproject(position));
    });
  });
  return { axis, axisLabel: evaluator.variable === "theta" ? "θ" : evaluator.variable, project, unproject, at, read, probeAt, groups,
    omittedBranches: intervals.length - spans.length };
}
export type Graph2DLinkedViewModel = ReturnType<typeof graph2DLinkedViews>;
