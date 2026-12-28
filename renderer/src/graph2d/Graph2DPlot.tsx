import { memo, useId } from "react";
import {
  createGraph2DProjection, graph2DHasLogScale, type Graph2DDisplay, type Graph2DSamplingArtifact,
  clipGraph2DLineOverlay, clipGraph2DPublicationLine, projectGraph2DConstructionVector, type Graph2DLineOverlay,
  type Graph2DProbe, type Graph2DScreenSize,
  type Graph2DParameterRoot,
  type Graph2DSampledSeries,
  type Graph2DCurveExtension,
  type Graph2DIntervalAnalysis,
  type Graph2DIntegralAnalysis,
  type Graph2DDerivativeCurve,
  type Graph2DUnresolvedInterval,
  type Graph2DIntersectionAnalysis,
  type Graph2DCriticalPointAnalysis,
  type Graph2DRegionArtifact,
  type Graph2DContourArtifact,
  type Graph2DPointSeriesArtifact,
  type Graph2DPiecewiseArtifact,
  type Graph2DTrajectoryArtifact,
  type Graph2DPhasePortraitArtifact,
  type Graph2DTimeOdeArtifact,
  type Graph2DConstructionArtifact,
  type Graph2DCalculusPoint, type Graph2DCalculusPreview,
  graph2DRegressionOverlaySeries, graph2DGridAppearance, projectGraph2DPolarGrid, type Graph2DRegression,
  type projectGraph2DProbeMarkers,
} from "@math3d/core";
import { projectGraph2DGrid } from "./gridProjection";
import type { CalculusBoundaryDrag } from "./graph2dCalculusControls";
import type { GraphCurveColor } from "./graph2dCurveMetrics";

const isPiecewise = (artifact: Graph2DSamplingArtifact): artifact is Graph2DPiecewiseArtifact =>
  "kind" in artifact && artifact.kind === "piecewise";

export type Graph2DPlotSeries = Graph2DSampledSeries;
export type Graph2DLinkedRegionHighlight = Readonly<{
  xBounds: readonly [number, number];
  bands?: readonly (readonly [number, number])[];
  points: readonly Readonly<{ x: number; y: number; series: string; color: string }>[];
}>;
type Props = { display: Graph2DDisplay; size: Graph2DScreenSize; series: readonly Graph2DPlotSeries[]; regression?: Graph2DRegression | null;
  curveExtensions?: readonly Graph2DCurveExtension[];
  constructions?: Graph2DConstructionArtifact | null;
  probeMarkers?: ReturnType<typeof projectGraph2DProbeMarkers>;
  parameterSpaceRoots?: readonly Graph2DParameterRoot[];
  selectedProbe?: Graph2DProbe | null; hoverProbe?: Graph2DProbe | null;
  linkedCursorProbe?: Graph2DProbe | null;
  selectedPhaseSeed?: { objectId: string; index: number } | null;
  linkedRegionHighlight?: Graph2DLinkedRegionHighlight | null;
  overlays?: readonly Graph2DLineOverlay[]; intervals?: Graph2DIntervalAnalysis | null;
  focusedIntervalId?: string | null;
  area?: Graph2DIntegralAnalysis | null; intersections?: Graph2DIntersectionAnalysis | null;
  derivativeCurve?: Graph2DDerivativeCurve | null;
  criticalPoints?: Graph2DCriticalPointAnalysis | null;
  calculus?: Graph2DCalculusPreview | null;
  onCalculusBoundaryDrag?: CalculusBoundaryDrag;
  selectedObjectId?: string | null;
  curveColors?: ReadonlyMap<string, GraphCurveColor>;
  unresolvedIntervals?: readonly Graph2DUnresolvedInterval[] };

export const Graph2DPlot = memo(function Graph2DPlot({ display, size, series, curveExtensions, regression, constructions, selectedProbe, hoverProbe, selectedObjectId, curveColors, linkedCursorProbe, selectedPhaseSeed, linkedRegionHighlight, overlays = [], intervals, focusedIntervalId, area, intersections, derivativeCurve, criticalPoints, calculus, onCalculusBoundaryDrag, unresolvedIntervals = [], probeMarkers = [], parameterSpaceRoots }: Props) {
  if (graph2DHasLogScale(display.viewport)) { overlays = []; area = null; intervals = null; calculus = null; }
  const clipId = useId();
  const grid = projectGraph2DGrid(display.viewport, size, display.axes.gridOptions);
  const appearance = graph2DGridAppearance(display.axes.gridOptions);
  const polar = display.axes.gridOptions && display.axes.gridMode === "polar" ? projectGraph2DPolarGrid(display.viewport, size, display.axes.gridOptions) : null;
  const { bounds, worldToScreen } = createGraph2DProjection(display.viewport, size);
  const xSpan = bounds.xMax - bounds.xMin;
  const ySpan = bounds.yMax - bounds.yMin;
  const origin = worldToScreen({ x: 0, y: 0 });
  const polarMaxRadius = Math.max(...[bounds.xMin, bounds.xMax].flatMap((x) =>
    [bounds.yMin, bounds.yMax].map((y) => Math.hypot(x, y))));
  const radialStep = grid.verticalMajor.length >= 2 ?
    Math.abs(grid.verticalMajor[1]!.value - grid.verticalMajor[0]!.value) : Math.max(xSpan, ySpan) / 8;
  const radialCount = Math.min(24, Math.ceil(polarMaxRadius / radialStep));
  const marker = (probe: Graph2DProbe | null | undefined, kind: "selected" | "hover" | "linked") => {
    if (!probe) return null;
    const screen = worldToScreen(probe);
    if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y) || screen.x < 0 || screen.x > size.width || screen.y < 0 || screen.y > size.height) return null;
    return <g className={"graph2d-probe-marker graph2d-probe-" + kind} aria-hidden="true" key={kind}>
      <circle cx={screen.x} cy={screen.y} r={kind === "selected" ? 7 : 5} />
      <circle cx={screen.x} cy={screen.y} r={2} />
    </g>;
  };
  const pathFromPoints = (points: readonly (Graph2DCalculusPoint | null)[]) => {
    let path = "";
    let drawing = false;
    for (const point of points) {
      if (!point) { drawing = false; continue; }
      const { x, y } = worldToScreen(point);
      if (!Number.isFinite(x) || !Number.isFinite(y)) { drawing = false; continue; }
      path += `${drawing ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
      drawing = true;
    }
    return path;
  };
  const clippedStroke = (points: readonly Graph2DCalculusPoint[]) => {
    let path = "", end = "";
    let previous: ReturnType<typeof worldToScreen> | null = null;
    for (const point of points) {
      const current = worldToScreen(point);
      const line = previous && clipGraph2DPublicationLine(previous, current, size);
      previous = current;
      if (!line) { end = ""; continue; }
      const start = `${line.x1.toFixed(2)},${line.y1.toFixed(2)}`;
      if (end !== start) path += `M${start}`;
      end = `${line.x2.toFixed(2)},${line.y2.toFixed(2)}`;
      path += `L${end}`;
    }
    return path;
  };
  // Clip solid strokes in displayed coordinates so each axis uses its own transform.
  // Keep the entire dashed path to preserve its phase and leave closed fills intact.
  const pathFor = ({ segments }: Pick<Graph2DSamplingArtifact, "segments">, clip = false): string =>
    segments.map(segment => clip ? clippedStroke(segment.points) : pathFromPoints(segment.points)).join("");
  const mappedPath = (item: Graph2DPlotSeries, mapping: GraphCurveColor) => {
    const scale = mapping.scale;
    if (!scale) return null;
    const dash = item.style.lineStyle === "dashed" ? "8 5" : item.style.lineStyle === "dotted" ? "2 4" : undefined;
    let length = 0;
    return <g key={item.objectId} data-graph2d-path={item.objectId} data-graph2d-color-map={mapping.setting.metric}
      fill="none" strokeWidth={item.style.lineWidth + (item.objectId === selectedObjectId ? .6 : 0)}
      strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round">
      {mapping.runs.map((run, index) => {
        if (run.startsSegment) length = 0;
        const offset = length;
        if (dash) {
          let previous: ReturnType<typeof worldToScreen> | null = null;
          for (const point of run.points) {
            const screen = worldToScreen(point);
            if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) { previous = null; continue; }
            if (previous) length += Math.hypot(screen.x - previous.x, screen.y - previous.y);
            previous = screen;
          }
        }
        return <path key={index} d={pathFromPoints(run.points)} stroke={scale.color(run.value)}
          strokeDashoffset={dash ? -offset : undefined} />;
      })}
    </g>;
  };
  const calculusCircle = calculus?.circle;
  const circleCenter = calculusCircle ? worldToScreen(calculusCircle.center) : null;
  const circleEdge = calculusCircle ? worldToScreen({ x: calculusCircle.center.x + calculusCircle.radius,
    y: calculusCircle.center.y + calculusCircle.radius }) : null;
  const isRegion = (artifact: Graph2DSamplingArtifact): artifact is Graph2DRegionArtifact =>
    "kind" in artifact && artifact.kind === "inequality-region";
  const isPointSeries = (artifact: Graph2DSamplingArtifact): artifact is Graph2DPointSeriesArtifact =>
    "kind" in artifact && artifact.kind === "point-series";
  return (
    <svg data-testid="graph2d-plot" role="img" aria-label={series.some(item => "kind" in item.artifact && item.artifact.kind === "time-ode") ?
      "Cartesian graph plot with time t horizontally and state x vertically" : "Cartesian graph plot"} className="graph2d-plot"
      viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
      <defs><clipPath id={clipId}><rect x="0" y="0" width={size.width} height={size.height} /></clipPath>
        <marker id={`${clipId}-phase-arrow`} markerWidth="7" markerHeight="7" refX="6" refY="3.5"
          orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L7,3.5 L0,7 Z" fill="context-stroke" /></marker>
      </defs>
      <rect x="0" y="0" width={size.width} height={size.height} className="graph2d-plot-background" />
      {display.axes.grid && (display.axes.gridMode ?? "cartesian") === "cartesian" &&
      <g className="graph2d-grid" aria-hidden="true" style={display.axes.gridOptions ? { "--grid-major-color": appearance.majorColor, "--grid-minor-color": appearance.minorColor,
        "--grid-major-opacity": appearance.majorOpacity, "--grid-minor-opacity": appearance.minorOpacity } as React.CSSProperties : undefined}>
        {grid.verticalMinor.map((pixel, index) => <line key={`vm-${index}`} className="graph2d-grid-minor" x1={pixel} x2={pixel} y1="0" y2={size.height} />)}
        {grid.horizontalMinor.map((pixel, index) => <line key={`hm-${index}`} className="graph2d-grid-minor" x1="0" x2={size.width} y1={pixel} y2={pixel} />)}
        {!grid.verticalSuppressed && grid.verticalMajor.map((tick) => <line key={`v-${tick.value}`} className="graph2d-grid-major" x1={tick.pixel} x2={tick.pixel} y1="0" y2={size.height} />)}
        {!grid.horizontalSuppressed && grid.horizontalMajor.map((tick) => <line key={`h-${tick.value}`} className="graph2d-grid-major" x1="0" x2={size.width} y1={tick.pixel} y2={tick.pixel} />)}
      </g>}
      {display.axes.grid && polar && <g data-testid="graph2d-polar-grid" className="graph2d-custom-polar" clipPath={`url(#${clipId})`} aria-hidden="true" fill="none">
        {([[polar.minorRings, polar.minorRays, appearance.minorColor, appearance.minorOpacity], [polar.majorRings, polar.majorRays, appearance.majorColor, appearance.majorOpacity]] as const).map(([rings, rays, color, opacity], layer) =>
          <g key={layer} stroke={color} opacity={opacity}>{rings.map((ring, i) => <ellipse key={`r${i}`} cx={ring.cx} cy={ring.cy} rx={ring.rx} ry={ring.ry} />)}
            {rays.map((ray, i) => <line key={`a${i}`} x1={ray.a.x} y1={ray.a.y} x2={ray.b.x} y2={ray.b.y} />)}</g>)}
      </g>}
      {display.axes.grid && display.axes.gridMode === "polar" && !polar &&
      <g data-testid="graph2d-polar-grid" className="graph2d-polar-grid" clipPath={`url(#${clipId})`} aria-hidden="true">
        {Array.from({ length: radialCount }, (_, index) => (index + 1) * radialStep).map((radius) =>
          <g key={`r-${radius}`}>
            <ellipse cx={origin.x} cy={origin.y} rx={radius / xSpan * size.width}
              ry={radius / ySpan * size.height} />
            {display.axes.labels && radius <= Math.max(Math.abs(bounds.xMin), Math.abs(bounds.xMax)) &&
              <text x={origin.x + radius / xSpan * size.width + 3} y={origin.y - 3}>{radius.toPrecision(3)}</text>}
          </g>)}
        {Array.from({ length: 12 }, (_, index) => index * Math.PI / 6).map((theta, index) => {
          const end = worldToScreen(
            { x: polarMaxRadius * Math.cos(theta), y: polarMaxRadius * Math.sin(theta) });
          const labelRadius = Math.min(polarMaxRadius, Math.min(xSpan, ySpan) * 0.42);
          const label = worldToScreen(
            { x: labelRadius * Math.cos(theta), y: labelRadius * Math.sin(theta) });
          return <g key={`theta-${index}`}>
            <line x1={origin.x} y1={origin.y} x2={end.x} y2={end.y} />
            {display.axes.labels && <text x={label.x + 3} y={label.y - 3}>{index * 30}°</text>}
          </g>;
        })}
      </g>}
      {unresolvedIntervals.length > 0 && !graph2DHasLogScale(display.viewport) &&
        <g data-testid="graph2d-unresolved-bands" clipPath={`url(#${clipId})`}
          className="graph2d-unresolved-bands" aria-hidden="true" pointerEvents="none">
          {unresolvedIntervals.map((item, index) => {
            const left = (item.min - bounds.xMin) / xSpan * size.width;
            const right = (item.max - bounds.xMin) / xSpan * size.width;
            return <rect key={`${item.reason}:${item.min}:${item.max}:${index}`}
              data-unresolved-reason={item.reason} x={left} y={0}
              width={Math.max(1, right - left)} height={size.height}>
              <title>{`Unresolved x interval [${item.min}, ${item.max}]: ${item.reason}`}</title>
            </rect>;
          })}
        </g>}
      {display.axes.x && grid.xAxis !== null && <line className="graph2d-axis" x1="0" x2={size.width} y1={grid.xAxis} y2={grid.xAxis} />}
      {display.axes.y && grid.yAxis !== null && <line className="graph2d-axis" x1={grid.yAxis} x2={grid.yAxis} y1="0" y2={size.height} />}
      {display.axes.labels && <g className="graph2d-tick-labels" aria-hidden="true">
        {grid.verticalMajor.filter((tick) => tick.pixel >= 20 && tick.pixel <= size.width - 20).map((tick) =>
          <text key={`xl-${tick.value}`} textAnchor="middle" x={tick.pixel} y={size.height - 10}>{tick.label}</text>)}
        {grid.horizontalMajor.filter((tick) => tick.pixel >= 18 && tick.pixel <= size.height - 18).map((tick) =>
          <text key={`yl-${tick.value}`} x={8} y={tick.pixel - 5}>{tick.label}</text>)}
      </g>}
      <g clipPath={`url(#${clipId})`}>
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "implicit-contour")
          .flatMap(item => (item.artifact as Graph2DContourArtifact).zeroCandidates.map((point, index) => {
            const screen = worldToScreen(point);
            return <circle key={`zero-${item.objectId}-${index}`} data-graph2d-zero-candidate={item.objectId}
              cx={screen.x} cy={screen.y} r={3.5} fill={item.style.color} stroke="white" strokeWidth={1.5}
              pointerEvents="none"><title>Possible isolated zero or tangency; refine the domain to inspect.</title></circle>;
          }))}
        {regression && regression.model !== "spline" && regression.model !== "exponential-decay" && regression.model !== "logistic-growth" && <g aria-hidden="true">
          {regression.curve.slice(1).map((p, i) => {
            const a = regression.curve[i];
            if (!a || !("meanLow" in a) || !("meanHigh" in a) || !("meanLow" in p) || !("meanHigh" in p)) return null;
            const corners = [{ x: a.x, y: a.meanLow }, { x: p.x, y: p.meanLow }, { x: p.x, y: p.meanHigh }, { x: a.x, y: a.meanHigh }].map(worldToScreen);
            return corners.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)) ? <polygon key={i} points={corners.map(point => `${point.x},${point.y}`).join(" ")} fill="#7c3aed" fillOpacity={.12} /> : null;
          })}
        </g>}
        {display.viewport.continuation && series.filter(item => item.style.visible && item.continuation).map(item =>
          <path key={`continuation-${item.objectId}`} data-graph2d-continuation={item.objectId} d={pathFor(item.continuation!)}
            fill="none" stroke={item.style.color} strokeOpacity={0.35} strokeWidth={item.style.lineWidth} strokeDasharray="3 6" aria-hidden="true" />)}
        {series.filter((item) => item.style.visible && isRegion(item.artifact)).map((item) => {
          const region = item.artifact as Graph2DRegionArtifact;
          const d = region.fills.map((fill) => {
            const { x, y } = worldToScreen({ x: fill.xMin, y: fill.yMax });
            const b = worldToScreen({ x: fill.xMax, y: fill.yMin });
            const width = b.x - x, height = b.y - y;
            return `M${x.toFixed(2)},${y.toFixed(2)}h${width.toFixed(2)}v${height.toFixed(2)}h${(-width).toFixed(2)}Z`;
          }).join("");
          return <path key={`fill-${item.objectId}`} data-graph2d-region={item.objectId} data-region-state={region.state}
            d={d} fill={item.style.color} fillOpacity={0.18} stroke="none" />;
        })}
        {area && <g data-testid="graph2d-area-overlay" data-result-id={area.resultId}
          className={`graph2d-area-overlay graph2d-area-${area.mode}`} aria-hidden="true">
          {area.fillSegments.map((segment) => <polygon key={segment.artifactId} data-area-artifact={segment.artifactId}
            points={segment.points.map((point) => `${(point.x - bounds.xMin) / xSpan * size.width},${(bounds.yMax - point.y) / ySpan * size.height}`).join(" ")} />)}
        </g>}
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "phase-portrait")
          .map(item => <g key={`field-${item.objectId}`} data-graph2d-phase-field={item.objectId}
            stroke={item.style.color} strokeOpacity={0.6} strokeWidth={1.2} fill="none" pointerEvents="none">
            {(item.artifact as Graph2DPhasePortraitArtifact).fieldSegments.map((segment, index) => {
              const a = worldToScreen(segment.points[0]!);
              const b = worldToScreen(segment.points[1]!);
              return <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                markerEnd={`url(#${clipId}-phase-arrow)`} />;
            })}
          </g>)}
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "phase-portrait")
          .map(item => {
            const phase = item.artifact as Graph2DPhasePortraitArtifact;
            return <g key={`nullclines-${item.objectId}`} data-graph2d-nullclines={item.objectId} fill="none"
              clipPath={`url(#${clipId})`} pointerEvents="none" strokeWidth={1.8}>
              <path data-nullcline="x" d={pathFor({ ...phase, segments: phase.nullclines.x })}
                stroke="#ea580c" strokeDasharray="7 4" />
              <path data-nullcline="y" d={pathFor({ ...phase, segments: phase.nullclines.y })}
                stroke="#0891b2" strokeDasharray="3 4" />
            </g>;
          })}
        {series.filter((item) => item.style.visible).flatMap((item) => {
          const mapping = curveColors?.get(item.objectId);
          if (mapping?.scale) return [mappedPath(item, mapping)];
          return "kind" in item.artifact && item.artifact.kind === "time-ode" ?
          (item.artifact as Graph2DTimeOdeArtifact).segments.map((segment, index) =>
            <path key={`${item.objectId}-${index}`} data-graph2d-path={item.objectId}
              data-graph2d-time-direction={index === 0 && (item.artifact as Graph2DTimeOdeArtifact).backward?.acceptedSteps ? "backward" : "forward"}
              d={pathFor({ ...item.artifact, segments: [segment] })} fill="none" stroke={item.style.color}
              strokeWidth={item.style.lineWidth + (item.objectId === selectedObjectId ? .6 : 0)} strokeDasharray={index === 0 && (item.artifact as Graph2DTimeOdeArtifact).backward?.acceptedSteps ? "8 5" : undefined}
              strokeLinejoin="round" strokeLinecap="round" />) : isRegion(item.artifact) ?
          item.artifact.boundaries.map((boundary, index) => <path key={`${item.objectId}-${index}`}
            data-graph2d-path={item.objectId} data-boundary-strict={boundary.strict}
            d={pathFor({ ...item.artifact, segments: boundary.segments })} fill="none"
            stroke={item.style.color} strokeWidth={item.style.lineWidth + (item.objectId === selectedObjectId ? .6 : 0)}
            strokeDasharray={boundary.strict ? "6 5" : item.style.lineStyle === "dashed" ? "8 5" :
              item.style.lineStyle === "dotted" ? "2 4" : undefined}
            strokeLinejoin="round" strokeLinecap="round" />) :
          [<path key={item.objectId} data-graph2d-path={item.objectId}
            d={isPointSeries(item.artifact) && item.artifact.mode === "points" ? "" :
              pathFor({ segments: item.displaySegments ?? item.artifact.segments }, item.style.lineStyle === "solid")}
            fill="none" stroke={item.style.color} strokeWidth={item.style.lineWidth + (item.objectId === selectedObjectId ? .6 : 0)}
            strokeDasharray={item.style.lineStyle === "dashed" ? "8 5" : item.style.lineStyle === "dotted" ? "2 4" : undefined}
            strokeLinejoin="round" strokeLinecap="round" />];
        })}
        {curveExtensions?.map(extension => {
          if (extension.max < bounds.xMin || extension.min > bounds.xMax) return null;
          const style = display.objects.find(item => item.objectId === extension.objectId);
          if (!style?.visible) return null;
          return <path key={`${extension.objectId}:${extension.min}:${extension.max}`}
            data-graph2d-curve-extension={extension.objectId} d={pathFor(extension)}
            fill="none" stroke={style.color} strokeWidth={style.lineWidth + (extension.objectId === selectedObjectId ? .6 : 0)}
            strokeDasharray={style.lineStyle === "dashed" ? "8 5" : style.lineStyle === "dotted" ? "2 4" : undefined}
            strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" aria-hidden="true" />;
        })}
        {series.filter((item) => item.style.visible && isPiecewise(item.artifact))
          .flatMap((item) => (item.artifact as Graph2DPiecewiseArtifact).endpoints.map((endpoint, index) => {
            const screen = worldToScreen(endpoint);
            if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) return null;
            return <circle key={`${item.objectId}-endpoint-${index}`} className="graph2d-domain-endpoint"
              data-graph2d-endpoint={item.objectId} data-endpoint-open={endpoint.open}
              data-endpoint-side={endpoint.side} cx={screen.x} cy={screen.y}
              r={Math.max(3.5, item.style.lineWidth + 2)} fill={endpoint.open ? "var(--panel-bg, #fff)" : item.style.color}
              stroke={item.style.color} strokeWidth={Math.max(1.5, item.style.lineWidth)} />;
          }))}
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "phase-portrait")
          .flatMap(item => (item.artifact as Graph2DPhasePortraitArtifact).orbits.map(orbit => {
            if (orbit.seed.x < bounds.xMin || orbit.seed.x > bounds.xMax || orbit.seed.y < bounds.yMin || orbit.seed.y > bounds.yMax) return null;
            const screen = worldToScreen(orbit.seed);
            return <g key={`phase-seed-${item.objectId}-${orbit.seedIndex}`}>
              {selectedPhaseSeed?.objectId === item.objectId && selectedPhaseSeed.index === orbit.seedIndex &&
                <circle cx={screen.x} cy={screen.y} r={10} fill="none" stroke="#f97316" strokeWidth={2} pointerEvents="none" />}
              <circle data-graph2d-phase-seed={`${item.objectId}-${orbit.seedIndex}`}
                cx={screen.x} cy={screen.y} r={14} fill="transparent" pointerEvents="all" />
              <circle cx={screen.x} cy={screen.y} r={5} fill="white" stroke={item.style.color}
                strokeWidth={2} pointerEvents="none" />
            </g>;
          }))}
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "phase-portrait")
          .flatMap(item => (item.artifact as Graph2DPhasePortraitArtifact).equilibria.map((point, index) => {
            const screen = worldToScreen(point);
            return <g key={`equilibrium-${item.objectId}-${index}`} data-graph2d-equilibrium={item.objectId}
              transform={`translate(${screen.x} ${screen.y})`} pointerEvents="none">
              <title>{`Approximate equilibrium (${point.x.toPrecision(6)}, ${point.y.toPrecision(6)}); residual ${point.residual.toExponential(2)}; linearization ${point.linearization.kind.replace(/-/g, " ")} (${point.linearization.stability})`}</title>
              <circle r="7" fill="white" stroke="#111827" strokeWidth="2" />
              <circle r="2" fill="#111827" />
            </g>;
          }))}
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "trajectory")
          .map(item => {
            const seed = (item.artifact as Graph2DTrajectoryArtifact).seed;
            if (seed.x < bounds.xMin || seed.x > bounds.xMax || seed.y < bounds.yMin || seed.y > bounds.yMax) return null;
            const screen = worldToScreen(seed);
            if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) return null;
            return <circle key={`seed-${item.objectId}`} data-graph2d-trajectory-seed={item.objectId}
              cx={screen.x} cy={screen.y} r={5} fill="white" stroke={item.style.color} strokeWidth={2} pointerEvents="none" />;
          })}
        {series.filter(item => item.style.visible && "kind" in item.artifact && item.artifact.kind === "time-ode")
          .map(item => {
            const seed = (item.artifact as Graph2DTimeOdeArtifact).seed;
            if (seed.t < bounds.xMin || seed.t > bounds.xMax || seed.x < bounds.yMin || seed.x > bounds.yMax) return null;
            const screen = worldToScreen({ x: seed.t, y: seed.x });
            return <g key={`ode-seed-${item.objectId}`} data-graph2d-time-ode-seed={item.objectId} pointerEvents="none">
              <title>{`Initial value x(${seed.t}) = ${seed.x}`}</title>
              <circle cx={screen.x} cy={screen.y} r={5} fill="white" stroke={item.style.color} strokeWidth={2} />
            </g>;
          })}
        {series.filter((item) => item.style.visible && isPointSeries(item.artifact)).map((item) => {
          const artifact = item.artifact as Graph2DPointSeriesArtifact;
          const visible = artifact.points.filter((point) => point.x >= bounds.xMin && point.x <= bounds.xMax &&
            point.y >= bounds.yMin && point.y <= bounds.yMax);
          // The line path retains the sampled geometry and probing uses the full
          // artifact. Dense line series need only a bounded set of SVG markers.
          const stride = artifact.mode === "line" ? Math.max(1, Math.ceil(visible.length / 512)) : 1;
          return <g key={`markers-${item.objectId}`} data-graph2d-series-markers={item.objectId}>
            {visible.filter((_, index) => index % stride === 0 || index === visible.length - 1).map((point) => {
              const screen = worldToScreen(point);
              return <circle key={point.rowId} data-row-id={point.rowId} cx={screen.x} cy={screen.y}
                r={Math.max(2.5, item.style.lineWidth + 1.5)} fill={item.style.color} />;
            })}
          </g>;
        })}
        {regression && <g data-testid="graph2d-regression-overlay" aria-hidden="true" pointerEvents="none">
          {graph2DRegressionOverlaySeries(regression).map(item => {
            const path = pathFor(item.artifact);
            return <g key={item.objectId}>
              {item.style.lineStyle === "solid" && <path d={path} fill="none" stroke="white" strokeWidth={5} strokeOpacity={0.9} />}
              <path d={path} fill="none" stroke={item.style.color}
                strokeWidth={item.style.lineStyle === "solid" ? 3 : item.style.lineWidth}
                strokeDasharray={item.style.lineStyle === "solid" ? undefined : item.style.lineStyle === "dashed" ? "8 5" : "2 4"} />
            </g>;
          })}
        </g>}
        {derivativeCurve?.artifact && !graph2DHasLogScale(display.viewport) && <g
          data-testid="graph2d-derivative-curve-overlay" data-result-id={derivativeCurve.resultId}
          clipPath={`url(#${clipId})`} aria-hidden="true" pointerEvents="none">
          <path d={pathFor(derivativeCurve.artifact)} className="graph2d-derivative-curve-path" />
        </g>}
        {overlays.map((overlay) => {
          const segment = clipGraph2DLineOverlay(overlay, display.viewport, size);
          if (!segment) return null;
          const a = worldToScreen(segment[0]);
          const b = worldToScreen(segment[1]);
          return <line key={overlay.artifactId} data-graph2d-overlay={overlay.kind}
            className={"graph2d-differential-overlay graph2d-differential-" + overlay.kind}
            x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
        {constructions?.objects.filter(item => item.kind !== "curvature" && item.state === "ready" && item.style.visible).map(item => {
          if (item.roots) return <g key={item.id} data-graph2d-root-set={item.id} pointerEvents="none">
            {item.roots.map(root => {
              const screen = worldToScreen(root);
              return Number.isFinite(screen.x) && Number.isFinite(screen.y) ?
                <circle key={root.x} cx={screen.x} cy={screen.y} r={5} fill={item.style.color} stroke="white" /> : null;
            })}
          </g>;
          if (!item.point) return null;
          if (item.circle) {
            if (graph2DHasLogScale(display.viewport)) return null;
            const center = worldToScreen(item.circle.center);
            const xEdge = worldToScreen({ x: item.circle.center.x + item.circle.radius, y: item.circle.center.y });
            const yEdge = worldToScreen({ x: item.circle.center.x, y: item.circle.center.y + item.circle.radius });
            const anchor = worldToScreen(item.point!);
            const rx = Math.abs(xEdge.x - center.x), ry = Math.abs(yEdge.y - center.y);
            if (![center.x, center.y, rx, ry, anchor.x, anchor.y].every(Number.isFinite) || rx <= 0 || ry <= 0) return null;
            return <g key={item.id}>
              <ellipse data-graph2d-construction={item.id} cx={center.x} cy={center.y} rx={rx} ry={ry} pointerEvents="none"
                fill="none" stroke={item.style.color} strokeWidth={item.style.lineWidth}
                strokeDasharray={item.style.lineStyle === "dashed" ? "8 5" : item.style.lineStyle === "dotted" ? "2 4" : undefined} />
              <line data-graph2d-construction-radius={item.id} x1={center.x} y1={center.y}
                x2={anchor.x} y2={anchor.y} pointerEvents="none"
                stroke={item.style.color} strokeWidth={1.5} strokeDasharray="3 4" />
              <circle data-graph2d-construction-center={item.id} cx={center.x} cy={center.y} r={4.5} pointerEvents="none"
                fill="white" stroke={item.style.color} strokeWidth={2} />
            </g>;
          }
          if (item.direction) {
            if (graph2DHasLogScale(display.viewport)) return null;
            const clipped = clipGraph2DLineOverlay({ artifactId: item.id, kind: item.kind === "normal" ? "normal" : "tangent",
              source: constructions.source, probeGeneration: constructions.generationKey,
              objectId: item.sourceObjectId, anchor: item.point!, direction: item.direction }, display.viewport, size);
            if (!clipped) return null;
            const a = worldToScreen(clipped[0]);
            const b = worldToScreen(clipped[1]);
            const vector = projectGraph2DConstructionVector(display.viewport, size, item.point!, item.direction);
            return <g key={item.id} pointerEvents="none">
              <line data-graph2d-construction={item.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={item.style.color} strokeWidth={item.style.lineWidth}
                strokeDasharray={item.style.lineStyle === "dashed" ? "8 5" : item.style.lineStyle === "dotted" ? "2 4" : undefined} />
              {vector && <g data-graph2d-construction-vector={item.id} aria-label={item.kind === "normal" ? "Normal direction" : "Tangent direction"}
                fill="none" stroke={item.style.color} strokeWidth={Math.max(2, item.style.lineWidth)} strokeLinecap="round" strokeLinejoin="round">
                <line x1={vector.start.x} y1={vector.start.y} x2={vector.tip.x} y2={vector.tip.y} />
                <polyline points={`${vector.left.x},${vector.left.y} ${vector.tip.x},${vector.tip.y} ${vector.right.x},${vector.right.y}`} />
                <text x={vector.label.x} y={vector.label.y + 4} fill={item.style.color} stroke="none" fontSize="12" fontWeight="700"
                  textAnchor="middle">{item.kind === "normal" ? "N" : "T"}</text>
              </g>}
            </g>;
          }
          const screen = worldToScreen(item.point!);
          if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) return null;
          return <g key={item.id}>
            <circle data-graph2d-construction={item.id} cx={screen.x} cy={screen.y} r={6}
              fill="white" stroke={item.style.color} strokeWidth={item.style.lineWidth} pointerEvents="none" />
            {item.kind === "point-on-curve" && <circle data-graph2d-draggable-point={item.id}
              cx={screen.x} cy={screen.y} r={14} fill="transparent" pointerEvents="all" />}
          </g>;
        })}
      </g>
      {intervals && <g data-testid="graph2d-interval-overlays" data-result-id={intervals.resultId}
        clipPath={`url(#${clipId})`} aria-hidden="true">
        {intervals.partitions.map((part) => {
          const x = (part.min - bounds.xMin) / xSpan * size.width;
          const width = (part.max - part.min) / xSpan * size.width;
          return <g key={part.intervalId} data-interval-id={part.intervalId}>
            {part.intervalId === focusedIntervalId && <rect data-focused-interval-id={part.intervalId}
              x={x} y={0} width={width} height={size.height} fill="#2563eb" fillOpacity={0.08}
              stroke="#2563eb" strokeWidth={1} pointerEvents="none" />}
            <rect className={`graph2d-interval-trend graph2d-interval-${part.monotonicity}`}
              x={x} y={size.height - 14} width={width} height={5} />
            <rect className={`graph2d-interval-concavity graph2d-interval-${part.concavity}`}
              x={x} y={size.height - 7} width={width} height={5} />
          </g>;
        })}
      </g>}
      {intersections && <g data-testid="graph2d-intersection-overlays" data-result-id={intersections.resultId}
        className="graph2d-intersection-overlays" clipPath={`url(#${clipId})`} aria-hidden="true">
        {intersections.candidates.map((candidate) => {
          const point = worldToScreen(candidate);
          if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
          return <circle key={candidate.candidateId} data-intersection-id={candidate.candidateId}
            cx={point.x} cy={point.y} r={5} />;
        })}
      </g>}
      {!!parameterSpaceRoots?.length && <g data-testid="graph2d-parameter-function-roots" clipPath={`url(#${clipId})`}
        pointerEvents="none" aria-hidden="true">
        {parameterSpaceRoots.map(root => {
          const point = worldToScreen({ x: root.x, y: 0 });
          if (!Number.isFinite(point.x) || !Number.isFinite(point.y) ||
            point.x < 0 || point.x > size.width || point.y < 0 || point.y > size.height) return null;
          return <circle key={root.x} data-testid="graph2d-parameter-function-root" data-multiplicity={root.multiplicity ?? undefined}
            className="graph2d-parameter-function-root" cx={point.x} cy={point.y} r={(root.multiplicity ?? 0) > 1 ? 7 : 5}>
            <title>{`Root x = ${Number(root.x.toPrecision(6))}${root.multiplicity ? ` · multiplicity ${root.multiplicity}` : ""}`}</title>
          </circle>;
        })}
      </g>}
      {criticalPoints && criticalPoints.status !== "unavailable" && <g
        data-testid="graph2d-critical-markers" data-result-id={criticalPoints.publication.resultId}
        className="graph2d-critical-markers" clipPath={`url(#${clipId})`} aria-hidden="true" pointerEvents="none">
        {criticalPoints.candidates.map(candidate => {
          const point = worldToScreen(candidate);
          if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
          return <g key={candidate.candidateId} data-kind={candidate.kind} data-quality={candidate.quality}
            transform={`translate(${point.x} ${point.y})`}>
            <title>{`${candidate.kind} · approximate numerical candidate · ${candidate.quality} · x ${candidate.x.toPrecision(6)}, y ${candidate.y.toPrecision(6)}`}</title>
            {candidate.kind === "zero" ? <circle r="6" /> : candidate.kind === "inflection" ?
              <rect x="-5.5" y="-5.5" width="11" height="11" /> :
              <path d="M0,-7 L7,0 L0,7 L-7,0 Z" />}
          </g>;
        })}
      </g>}
      {linkedRegionHighlight && !graph2DHasLogScale(display.viewport) &&
        <g data-testid="graph2d-linked-region-highlight" clipPath={`url(#${clipId})`}
          aria-hidden="true" pointerEvents="none">
          {(linkedRegionHighlight.bands ?? [linkedRegionHighlight.xBounds]).map((bounds, index) => {
            const low = worldToScreen({ x: bounds[0], y: 0 }).x;
            const high = worldToScreen({ x: bounds[1], y: 0 }).x;
            return Number.isFinite(low) && Number.isFinite(high) ?
              <rect key={index} data-testid="graph2d-linked-region-band" x={Math.min(low, high)} y={0}
                width={Math.max(1, Math.abs(high - low))} height={size.height}
                fill={index ? "#38bdf8" : "#facc15"} fillOpacity={0.1}
                stroke={index ? "#38bdf8" : "#facc15"} strokeWidth={1} /> : null;
          })}
          {linkedRegionHighlight.points.map((point, index) => {
            const screen = worldToScreen(point);
            return Number.isFinite(screen.x) && Number.isFinite(screen.y) ?
              <circle key={`${point.series}-${index}`} data-graph2d-linked-region-series={point.series}
                cx={screen.x} cy={screen.y} r={5} fill={point.color}
                stroke="#ffffff" strokeWidth={1.5} /> : null;
          })}
        </g>}
      {marker(hoverProbe, "hover")}
      <g className="graph2d-saved-probes" data-testid="graph2d-saved-markers" pointerEvents="none">
        {probeMarkers.map(({ probe, point, text, label }) => <g key={probe.id} data-probe-id={probe.id}>
          <title>{text}</title><circle cx={point.x} cy={point.y} r={5} />
          {label && <><rect x={label.x} y={label.y} width={label.width} height={20} rx={3} />
            <svg x={label.x + 4} y={label.y} width={Math.max(0, label.width - 8)} height={20}><text x={0} y={14}>{text}</text></svg></>}
        </g>)}
      </g>
      {calculus && <g data-testid="graph2d-calculus-overlay" clipPath={`url(#${clipId})`} pointerEvents="none" aria-hidden="true">
        {calculus.fills?.map((polygon, index) => <path key={index} className="graph2d-calculus-fill" d={`${pathFromPoints(polygon)}Z`} />)}
        {calculus.boundaries?.map((x, index) => {
          const screen = worldToScreen({ x, y: 0 });
          if (!Number.isFinite(screen.x)) return null;
          const label = index === 0 ? "Drag lower bound" : "Drag upper bound";
          return <g key={index}><line className="graph2d-calculus-boundary"
            x1={screen.x} x2={screen.x} y1={0} y2={size.height} />
            {onCalculusBoundaryDrag && <circle data-calculus-boundary={index} className="graph2d-calculus-boundary-grip"
              cx={screen.x} cy={Math.max(14, Math.min(size.height - 14, screen.y))} r={8} pointerEvents="auto"
              onPointerDown={event => {
                if (event.button !== 0) return;
                event.stopPropagation();
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={event => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                event.stopPropagation();
                const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
                if (rect?.width) onCalculusBoundaryDrag(index, bounds.xMin + xSpan * ((event.clientX - rect.left) / rect.width));
              }}
              onPointerUp={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
              <title>{label}</title>
            </circle>}
          </g>;
        })}
        {calculus.strokes?.map(stroke => <path key={stroke.label} className={`graph2d-calculus-line graph2d-calculus-${stroke.style}`}
          d={pathFromPoints(stroke.points)} markerEnd={stroke.arrow ? `url(#${clipId}-phase-arrow)` : undefined}><title>{stroke.label}</title></path>)}
        {circleCenter && circleEdge && [circleCenter.x, circleCenter.y, circleEdge.x, circleEdge.y].every(Number.isFinite) &&
          <ellipse className="graph2d-calculus-line graph2d-calculus-derived" cx={circleCenter.x} cy={circleCenter.y}
            rx={Math.abs(circleEdge.x - circleCenter.x)} ry={Math.abs(circleEdge.y - circleCenter.y)} />}
        {calculus.points?.map((point, index) => {
          const screen = worldToScreen(point);
          return Number.isFinite(screen.x) && Number.isFinite(screen.y) ?
            <circle key={index} className="graph2d-calculus-point" cx={screen.x} cy={screen.y} r={5} /> : null;
        })}
      </g>}
      {marker(selectedProbe, "selected")}
      {marker(linkedCursorProbe, "linked")}
    </svg>
  );
});
