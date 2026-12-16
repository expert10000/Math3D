import { useId, useState, type MouseEvent } from "react";
import type { Graph2DParameterPlane, Graph2DParameterWindowContour } from "@math3d/core";

const WIDTH = 350, HEIGHT = 252, LEFT = 44, RIGHT = 330, TOP = 16, BOTTOM = 223;
const PALETTE = ["#64748b", "#2875bc", "#9882ce", "#29906b", "#b07c28", "#b86354"];
const countColor = (count: number | string) =>
  typeof count === "number" ? PALETTE[count] ?? "#2d827c" : count === "all-x" ? "#a45087" : "#89939e";
const format = (value: number) => String(Number(value.toPrecision(4)));
type Point = Graph2DParameterWindowContour["segments"][number][number];
const limitLabel = (limit: Graph2DParameterWindowContour["limit"]) => limit === "lower" ? "Lower x limit" : "Upper x limit";

export function Graph2DParameterBifurcation({ plane, names, current, onChoose }: {
  plane: Graph2DParameterPlane;
  names: [string, string];
  current: [number, number];
  onChoose?: (a: number, b: number) => void;
}) {
  const clip = useId();
  const [pickedLimit, setPickedLimit] = useState<{ plane: Graph2DParameterPlane; contour: Graph2DParameterWindowContour; point: Point } | null>(null);
  const x = (a: number) => LEFT + (a - plane.a.min) / (plane.a.max - plane.a.min) * (RIGHT - LEFT);
  const y = (b: number) => BOTTOM - (b - plane.b.min) / (plane.b.max - plane.b.min) * (BOTTOM - TOP);
  const chooseLimit = (contour: Graph2DParameterWindowContour, candidates: Point[], target: Point) => {
    if (!onChoose) return;
    let nearest: Point | undefined, distance = Infinity;
    for (const candidate of candidates) {
      const gap = Math.hypot(x(candidate.a) - x(target.a), y(candidate.b) - y(target.b));
      if (gap < distance) { nearest = candidate; distance = gap; }
    }
    if (nearest) {
      setPickedLimit({ plane, contour, point: nearest });
      onChoose(nearest.a, nearest.b);
    }
  };
  const point = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - bounds.left) / bounds.width * WIDTH;
    const py = (event.clientY - bounds.top) / bounds.height * HEIGHT;
    if (px < LEFT || px > RIGHT || py < TOP || py > BOTTOM) return null;
    return {
      a: Math.max(plane.a.min, Math.min(plane.a.max, plane.a.min + (px - LEFT) / (RIGHT - LEFT) * (plane.a.max - plane.a.min))),
      b: Math.max(plane.b.min, Math.min(plane.b.max, plane.b.min + (BOTTOM - py) / (BOTTOM - TOP) * (plane.b.max - plane.b.min))),
    };
  };
  const counts = plane.kind === "cusp" ? [1, 3] : [...new Set(plane.counts)].sort((a, b) =>
    typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b)));
  const zeroVisible = plane.a.min <= 0 && plane.a.max >= 0 && plane.b.min <= 0 && plane.b.max >= 0;
  let cuspBranches: [string, string] | null = null;
  let region = "";
  if (plane.kind === "cusp") {
    const axis = plane[plane.coefficientAxis];
    const max = Math.max(plane.sign * axis.min, plane.sign * axis.max, 0);
    if (max > 0) {
      const branch = (side: number) => Array.from({ length: 129 }, (_, index) => {
        const t = Math.sqrt(max / 3) * index / 128;
        const linear = plane.sign * 3 * t * t, constant = side * 2 * t ** 3;
        const [a, b] = plane.coefficientAxis === "a" ? [linear, constant] : [constant, linear];
        return `${x(a)},${y(b)}`;
      });
      const positive = branch(1), negative = branch(-1);
      cuspBranches = [`M${positive.join(" L")}`, `M${negative.join(" L")}`];
      region = `M${[...positive, ...negative.reverse()].join(" L")} Z`;
    }
  }
  const width = plane.kind === "sampled" ? (RIGHT - LEFT) / plane.size : 0;
  const height = plane.kind === "sampled" ? (BOTTOM - TOP) / plane.size : 0;
  const hasBoundary = cuspBranches || plane.kind === "sampled" && plane.mergers.length > 0;
  const windowContours = plane.kind === "sampled" ? plane.windowContours : [];
  const activeLimit = pickedLimit?.plane === plane && pickedLimit.point.a === current[0] &&
    pickedLimit.point.b === current[1] ? pickedLimit.contour : null;
  const coefficientName = plane.kind === "cusp" ? names[plane.coefficientAxis === "a" ? 0 : 1] : "";
  const constantName = plane.kind === "cusp" ? names[plane.coefficientAxis === "a" ? 1 : 0] : "";
  return <section className="graph2d-bifurcation">
    <h3>Bifurcation diagram</h3>
    <svg className="graph2d-parameter-space__plot graph2d-bifurcation__plot" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none"
      role="img" aria-label={`Distinct real roots over ${names[0]} and ${names[1]}`} data-testid="graph2d-bifurcation-diagram"
      onClick={event => {
        const selected = point(event);
        if (!selected || !onChoose) return;
        const target = event.target as Element;
        const hit = target.getAttribute("data-window-segment");
        if (hit !== null) {
          const contour = windowContours.find(item => item.limit === target.getAttribute("data-window-limit"));
          const segment = contour?.segments[Number(hit)];
          if (contour && segment) chooseLimit(contour, segment, selected);
          return;
        }
        setPickedLimit(null);
        const boundary = target.getAttribute("data-cusp-side");
        if (plane.kind === "cusp" && boundary) {
          if (boundary === "0") { onChoose(0, 0); return; }
          const coefficient = selected[plane.coefficientAxis];
          const constant = Number(boundary) * 2 * Math.sqrt(Math.max(0, plane.sign * coefficient / 3)) ** 3;
          const otherRange = plane[plane.coefficientAxis === "a" ? "b" : "a"];
          if (constant >= otherRange.min && constant <= otherRange.max) {
            if (plane.coefficientAxis === "a") onChoose(coefficient, constant);
            else onChoose(constant, coefficient);
            return;
          }
        }
        onChoose(selected.a, selected.b);
      }}>
      <defs><clipPath id={clip}><rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} /></clipPath></defs>
      <g clipPath={`url(#${clip})`}>
        {plane.kind === "cusp" ? <>
          <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} fill={countColor(1)} opacity=".34" />
          <path d={region} className="graph2d-bifurcation__three" fill="#438e72" />
        </> : plane.counts.map((count, index) => <rect key={index} x={LEFT + index % plane.size * width}
          y={BOTTOM - (Math.floor(index / plane.size) + 1) * height} width={width + .12} height={height + .12}
          fill={countColor(count)} opacity=".43" />)}
        {plane.a.min < 0 && plane.a.max > 0 && <path className="graph2d-bifurcation__zero" d={`M${x(0)},${TOP} V${BOTTOM}`} />}
        {plane.b.min < 0 && plane.b.max > 0 && <path className="graph2d-bifurcation__zero" d={`M${LEFT},${y(0)} H${RIGHT}`} />}
        {cuspBranches?.map((path, index) => <g key={path}>
          <path d={path} className="graph2d-bifurcation__boundary" />
          <path d={path} data-cusp-side={index === 0 ? 1 : -1} className="graph2d-bifurcation__hit" />
        </g>)}
        {plane.kind === "sampled" && plane.mergers.map(([p, q], index) => <line key={index}
          x1={x(p.a)} x2={x(q.a)} y1={y(p.b)} y2={y(q.b)} className="graph2d-bifurcation__boundary" />)}
        {windowContours.map(contour => <g key={contour.limit} data-window-limit={contour.limit}>
          <title>{limitLabel(contour.limit)} at x = {format(contour.x)}</title>
          {contour.segments.map(([first, last], index) => <g key={index}>
            <line x1={x(first.a)} y1={y(first.b)} x2={x(last.a)} y2={y(last.b)} className="graph2d-bifurcation__window-line" />
            {onChoose && <line x1={x(first.a)} y1={y(first.b)} x2={x(last.a)} y2={y(last.b)}
              className="graph2d-bifurcation__hit" data-window-limit={contour.limit} data-window-segment={index}
              data-testid={`graph2d-window-${contour.limit}-segment`} />}
          </g>)}
        </g>)}
        {plane.kind === "cusp" && zeroVisible && <circle cx={x(0)} cy={y(0)} r="5" data-cusp-side="0" className="graph2d-bifurcation__cusp"><title>Triple root at the cusp</title></circle>}
        <circle cx={x(current[0])} cy={y(current[1])} r="5.5" className="graph2d-bifurcation__current" />
      </g>
      <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} className="graph2d-bifurcation__frame" />
      <text x={LEFT - 5} y={TOP + 4} textAnchor="end">{format(plane.b.max)}</text>
      <text x={LEFT - 5} y={BOTTOM} textAnchor="end">{format(plane.b.min)}</text>
      <text x={LEFT} y={BOTTOM + 14} textAnchor="middle">{format(plane.a.min)}</text>
      <text x={RIGHT} y={BOTTOM + 14} textAnchor="middle">{format(plane.a.max)}</text>
      <text x={(LEFT + RIGHT) / 2} y={HEIGHT - 3} textAnchor="middle">{names[0]}</text>
      <text x={11} y={(TOP + BOTTOM) / 2} textAnchor="middle">{names[1]}</text>
    </svg>
    <div className="graph2d-bifurcation__legend" aria-label="Bifurcation legend">
      {counts.map(count => <span key={count}><i style={{ background: countColor(count) }} />
        {typeof count === "number" ? `${count} real ${count === 1 ? "root" : "roots"}` : count === "all-x" ? "Every x is a root" : "Unresolved"}</span>)}
      {hasBoundary && <span><i className="graph2d-bifurcation__legend-boundary" />Root merger</span>}
      {windowContours.map(contour => <span key={contour.limit} data-window-limit={contour.limit}>
        <i className="graph2d-bifurcation__legend-window" />{limitLabel(contour.limit)} (x = {format(contour.x)})
      </span>)}
    </div>
    {plane.kind === "cusp" ? <>
      <p className="graph2d-bifurcation__math">Δ = {plane.sign === 1 ? "" : "−"}4{coefficientName}³ − 27{constantName}²</p>
      <small>Δ &gt; 0 gives three distinct real roots. Δ &lt; 0 gives one. On Δ = 0, two roots merge, with a triple root at the cusp.</small>
      {zeroVisible && onChoose && <button type="button" onClick={() => onChoose(0, 0)}>Go to triple root</button>}
    </> : <small>{plane.size} × {plane.size} sampled cells. Dashed contours connect checked crossings of a simple root through an x limit.
      {plane.windowContoursLimited && " The contour work limit left some crossings unresolved."}</small>}
    {onChoose && windowContours.length > 0 && <div className="graph2d-bifurcation__actions">
      {windowContours.map(contour => <button key={contour.limit} type="button" onClick={() =>
        chooseLimit(contour, contour.segments.flat(), { a: current[0], b: current[1] })}>
        Locate {limitLabel(contour.limit).toLowerCase()}
      </button>)}
    </div>}
    {activeLimit && <p role="status" data-testid="graph2d-selected-window-limit">
      {limitLabel(activeLimit.limit)} selected at x = {format(activeLimit.x)}{activeLimit.included ? "." : " (excluded endpoint)."}
    </p>}
    {onChoose && <small>{windowContours.length ? "Select an x-limit contour to choose a checked parameter pair."
      : "Click the diagram or use the sliders to choose a parameter pair."}</small>}
  </section>;
}
