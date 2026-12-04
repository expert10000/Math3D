import type { CanonicalCurveDefinition } from "./contracts";
import type { CurveReportEvidence } from "./curveReport";
import type { CurveDifferentialPoint } from "@math3d/core";

export type CurveReportProjection = "xy" | "xz" | "yz" | "isometric";
type Point = { x: number; y: number; z: number };
type Path = { points: (Point | null)[]; color: string; dashed?: boolean };
type Marker = { point: Point; color: string; label?: string };
type Arrow = { origin: Point; direction: Point; displayScale: number; color: string; label: string };
export type CurveReportVisualization = {
  id: string;
  title: string;
  caption: string;
  sourceKey: string;
  projection: CurveReportProjection;
  paths: Path[];
  markers: Marker[];
  arrows: Arrow[];
  unavailableReason?: string;
  svg: string;
};
const blue = "#2563eb", orange = "#c96b07", green = "#16803c", purple = "#9333ea";
const esc = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const finite = (point: Point | null | undefined): point is Point => !!point && [point.x, point.y, point.z].every(Number.isFinite);
const f = (value: number) => Number(value.toPrecision(5)).toString();
const add = (a: Point, b: Point, scale = 1): Point => ({ x: a.x + b.x * scale, y: a.y + b.y * scale, z: a.z + b.z * scale });
const projectionName = (projection: CurveReportProjection) => projection === "isometric" ? "isometric projection" : `${projection.toUpperCase()} projection`;
export function projectCurveReportPoint(point: Point, projection: CurveReportProjection) {
  if (projection === "xy") return { x: point.x, y: point.y };
  if (projection === "xz") return { x: point.x, y: point.z };
  if (projection === "yz") return { x: point.y, y: point.z };
  return { x: (point.x - point.y) / Math.sqrt(2), y: (-point.x - point.y + 2 * point.z) / Math.sqrt(6) };
}

/** Self-contained vector figures use the same coordinates on screen and in exports. */
function renderSvg(figure: Omit<CurveReportVisualization, "svg">): string {
  const width = 480, height = 270, pad = 44;
  const project = (point: Point) => projectCurveReportPoint(point, figure.projection);
  const all = [...figure.paths.flatMap(path => path.points), ...figure.markers.map(marker => marker.point),
    ...figure.arrows.flatMap(arrow => [arrow.origin, add(arrow.origin, arrow.direction, arrow.displayScale)])]
    .filter(finite).map(project).filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
  const heading = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(figure.title)}" width="480" height="270" style="display:block;width:100%;height:auto" viewBox="0 0 ${width} ${height}"><title>${esc(figure.title)}</title><desc>${esc(figure.caption)} Source: ${esc(figure.sourceKey)}.</desc><rect width="480" height="270" fill="#f8fbff"/>`;
  if (!all.length) return `${heading}<text x="24" y="125" fill="#64748b" font-family="sans-serif" font-size="13">No finite geometry available</text></svg>`;
  const xMin = Math.min(...all.map(point => point.x)), xMax = Math.max(...all.map(point => point.x));
  const yMin = Math.min(...all.map(point => point.y)), yMax = Math.max(...all.map(point => point.y));
  const xSpan = xMax - xMin, ySpan = yMax - yMin;
  if (!Number.isFinite(xSpan) || !Number.isFinite(ySpan))
    return `${heading}<text x="24" y="125" fill="#64748b" font-family="sans-serif" font-size="13">Projection extent is too large to display</text></svg>`;
  const span = Math.max(xSpan, ySpan, 1e-9);
  const scale = Math.min((width - 2 * pad) / Math.max(xSpan, span * 0.02), (height - 2 * pad) / Math.max(ySpan, span * 0.02));
  const centerX = xMin / 2 + xMax / 2, centerY = yMin / 2 + yMax / 2;
  const screen = (point: Point) => {
    const p = project(point);
    return { x: width / 2 + (p.x - centerX) * scale, y: height / 2 - (p.y - centerY) * scale };
  };
  const pathMarkup = figure.paths.map(path => {
    let connect = false;
    const d = path.points.map(point => {
      if (!finite(point)) { connect = false; return ""; }
      const p = screen(point);
      if (![p.x, p.y].every(Number.isFinite)) { connect = false; return ""; }
      const command = `${connect ? "L" : "M"}${p.x.toFixed(3)},${p.y.toFixed(3)}`;
      connect = true;
      return command;
    }).join(" ");
    return `<path d="${d}" fill="none" stroke="${esc(path.color)}" stroke-width="2"${path.dashed ? ' stroke-dasharray="5 4"' : ""}/>`;
  }).join("");
  const markers = figure.markers.filter(marker => finite(marker.point)).map(marker => {
    const p = screen(marker.point);
    if (![p.x, p.y].every(Number.isFinite)) return "";
    return `<circle cx="${p.x.toFixed(3)}" cy="${p.y.toFixed(3)}" r="3" fill="${esc(marker.color)}"/>${marker.label ? `<text x="${(p.x + 7).toFixed(3)}" y="${(p.y - 7).toFixed(3)}" fill="${esc(marker.color)}" font-family="sans-serif" font-size="12">${esc(marker.label)}</text>` : ""}`;
  }).join("");
  const arrows = figure.arrows.filter(arrow => finite(arrow.origin) && finite(arrow.direction)).map(arrow => {
    const a = screen(arrow.origin), b = screen(add(arrow.origin, arrow.direction, arrow.displayScale));
    if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return "";
    const angle = Math.atan2(b.y - a.y, b.x - a.x), size = 7;
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-8) return "";
    const left = { x: b.x - size * Math.cos(angle - 0.45), y: b.y - size * Math.sin(angle - 0.45) };
    const right = { x: b.x - size * Math.cos(angle + 0.45), y: b.y - size * Math.sin(angle + 0.45) };
    return `<path d="M${a.x.toFixed(3)},${a.y.toFixed(3)} L${b.x.toFixed(3)},${b.y.toFixed(3)} M${left.x.toFixed(3)},${left.y.toFixed(3)} L${b.x.toFixed(3)},${b.y.toFixed(3)} L${right.x.toFixed(3)},${right.y.toFixed(3)}" fill="none" stroke="${esc(arrow.color)}" stroke-width="2.5"/><text x="${(b.x + 7).toFixed(3)}" y="${(b.y - 5).toFixed(3)}" fill="${esc(arrow.color)}" font-family="sans-serif" font-size="13">${esc(arrow.label)}</text>`;
  }).join("");
  const axes = figure.id === "arc-length-map" ? "u → s/L · normalized axes [0, 1]" : `${projectionName(figure.projection)} · common coordinate scale`;
  return `${heading}${pathMarkup}${arrows}${markers}<text x="12" y="20" fill="#475569" font-family="sans-serif" font-size="11">${esc(axes)}</text></svg>`;
}

export function buildCurveReportVisualizations(definition: CanonicalCurveDefinition, evidence: CurveReportEvidence,
  projection: CurveReportProjection = definition.dimension === 2 ? "xy" : "isometric"): CurveReportVisualization[] {
  const same = (identity: typeof definition.identity) => identity.key === definition.identity.key &&
    identity.curveId === definition.identity.curveId && identity.curveRevision === definition.identity.curveRevision;
  if (!same(evidence.identity) || !same(evidence.diagnostics.identity)) return [];
  const figures: CurveReportVisualization[] = [];
  const figure = (id: string, title: string, caption: string, paths: Path[], markers: Marker[] = [], arrows: Arrow[] = [],
    view = projection, unavailableReason?: string) => {
    const value = { id, title, caption, paths, markers, arrows, projection: view, sourceKey: definition.identity.key, unavailableReason };
    figures.push({ ...value, svg: renderSvg(value) });
  };
  const field = evidence.field;
  const breaks = evidence.diagnostics.continuity.filter(entry => !entry.c0).map(entry => entry.parameter);
  const positions: (Point | null)[] = field ? field.points.flatMap((point, index) => {
    const previous = field.points[index - 1];
    const split = previous && breaks.some(t => t > previous.t && t <= point.t);
    return [...(split ? [null] : []), finite(point.position) && point.regularity !== "invalid" ? point.position : null];
  }) : [...evidence.points];
  const curvePath: Path = { points: positions, color: blue };
  const rendered = evidence.points.filter(finite);
  const markerStride = Math.max(1, Math.ceil(rendered.length / 256));
  const sampleMarkers = rendered.filter((_, index) => index % markerStride === 0).map(point => ({ point, color: "#60a5fa" }));
  const probe = field?.points.reduce<CurveDifferentialPoint | null>((best, point) =>
    !best || Math.abs(point.t - evidence.probeParameter) < Math.abs(best.t - evidence.probeParameter) ? point : best, null);
  const probeMarker = probe && finite(probe.position) ? [{ point: probe.position, color: "#dc2626", label: "probe" }] : [];
  figure("curve-geometry", "Curve geometry and sample positions",
    `Blue: sampled curve. Dots: ${sampleMarkers.length} of ${rendered.length} finite rendered positions. Red: selected differential sample.`,
    [curvePath], [...sampleMarkers, ...probeMarker]);
  if (!field) return figures;
  const curvatures = field.points.flatMap(point => point.curvature != null && Number.isFinite(point.curvature) ? [point.curvature] : []);
  const low = curvatures.length ? Math.min(...curvatures) : null, high = curvatures.length ? Math.max(...curvatures) : null;
  const colored: Path[] = field.points.slice(1).flatMap((point, index) => {
    const previous = field.points[index];
    if (!finite(previous.position) || !finite(point.position) || previous.regularity === "invalid" || point.regularity === "invalid" ||
      breaks.some(t => t > previous.t && t <= point.t)) return [];
    const k = point.curvature;
    const ratio = k != null && Number.isFinite(k) && low != null && high != null
      ? high > low && f(low) !== f(high) ? (k - low) / (high - low) : 0.5 : null;
    return [{ points: [previous.position, point.position], color: ratio == null ? "#94a3b8" : `hsl(${240 - 240 * Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0.5))} 75% 45%)` }];
  });
  figure("curvature-color", "Curvature along the curve",
    low == null ? "Curvature is unavailable; gray segments carry no scalar claim." :
      `Blue → red: κ ${f(low)} → ${f(high!)} 1/${definition.units.position}. A constant field uses the midpoint color; gray means unavailable.`,
    colored, probeMarker);
  const comb: Path[] = field.points.flatMap(point => point.evidence.curvatureComb &&
    point.evidence.curvatureComb.every(finite) ? [{ points: [...point.evidence.curvatureComb], color: orange }] : []);
  figure("curvature-comb", "Curvature comb", "Blue: curve. Orange: computed curvature-comb vectors at differential samples, using the current display scale.",
    [curvePath, ...comb], probeMarker);
  const finitePositions = positions.filter(finite);
  const extent = Math.max(...(["x", "y", "z"] as const).map(axis => finitePositions.length
    ? Math.max(...finitePositions.map(point => point[axis])) - Math.min(...finitePositions.map(point => point[axis])) : 0));
  const displayScale = Number.isFinite(extent) && extent > 1e-12 ? extent * 0.18 : 1;
  if (probe && finite(probe.position)) {
    const index = field.points.indexOf(probe);
    const localPath: Path = { points: field.points.slice(Math.max(0, index - 2), index + 3)
      .map(point => finite(point.position) && point.regularity !== "invalid" ? point.position : null), color: "#94a3b8" };
    const frame = (kind: "frenet" | "bishop") => {
      const directions = kind === "frenet"
        ? [["T", probe.tangent, green], ["N", probe.frenetNormal, blue], ["B", probe.frenetBinormal, purple]] as const
        : [["T", probe.tangent, green], ["N₁", probe.bishopNormal, blue], ["N₂", probe.bishopBinormal, purple]] as const;
      const arrows = directions.flatMap(([label, direction, color]) => finite(direction)
        ? [{ label, origin: probe.position, direction, color, displayScale }] : []);
      const missing = arrows.length < 3 ? ` Only ${arrows.length}/3 directions are defined at this sample.` : "";
      figure(`frame-${kind}`, kind === "frenet" ? "Selected Frenet frame" : "Selected Bishop frame",
        `t = ${f(probe.t)}. Green: tangent; blue/violet: normal directions. Unit directions are scaled equally for display.${missing}${kind === "bishop" && probe.bishopFallbackUsed ? " A Bishop fallback was used." : ""}`,
        [localPath], probeMarker, arrows, "isometric");
    };
    frame("frenet"); frame("bishop");
    const circle = probe.evidence.osculatingCircle;
    if (circle && Number.isFinite(circle.radius) && circle.radius > 0 && finite(circle.center) &&
      finite(probe.tangent) && finite(probe.frenetNormal)) {
      const circlePoints = Array.from({ length: 97 }, (_, i) => {
        const theta = 2 * Math.PI * i / 96;
        return add(add(circle.center, probe.frenetNormal!, -circle.radius * Math.cos(theta)), probe.tangent!, circle.radius * Math.sin(theta));
      });
      figure("osculating-circle", "Selected osculating circle",
        `Radius ${f(circle.radius)} ${definition.units.position} at t = ${f(probe.t)}. Orange: local osculating circle; gray: nearby curve; center C is computed from the differential sample.`,
        [localPath, { points: circlePoints, color: orange }, { points: [circle.center, probe.position], color: orange, dashed: true }],
        [...probeMarker, { point: circle.center, color: orange, label: "C" }]);
    } else figure("osculating-circle", "Selected osculating circle",
      "The osculating circle is undefined at this sample; no replacement circle is fitted.", [localPath], probeMarker, [], projection, "Undefined osculating circle");
  }
  const centers = field.points.flatMap((point, index) => {
    const previous = field.points[index - 1];
    return [...(previous && breaks.some(t => t > previous.t && t <= point.t) ? [null] : []),
      finite(point.evidence.evolutePoint) ? point.evidence.evolutePoint : null];
  });
  const centerMarkers = centers.filter(finite).map(point => ({ point, color: purple }));
  figure("evolute", "Evolute and curvature centers",
    `Blue: source curve. Violet: ${centerMarkers.length} defined curvature centers. Both use a common coordinate scale; large radii can expand the view.`,
    [curvePath, { points: centers, color: purple, dashed: true }], centerMarkers);
  // This parameter chart deliberately uses independent axes, unlike the spatial figures.
  const chartPoints = field.points.map(point => Number.isFinite(point.normalizedParameter) && Number.isFinite(point.normalizedArcLength)
    ? { x: point.normalizedParameter, y: point.normalizedArcLength, z: 0 } : null);
  if (field.points.some(point => Number.isFinite(point.arcLength) && point.arcLength > 0)) figure("arc-length-map", "Parameter to normalized arc length",
    "Horizontal: normalized parameter u. Vertical: normalized arc length s/L. Gray diagonal: uniform-speed reference; blue: sampled map. Both axes run from 0 to 1.",
    [{ points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }], color: "#94a3b8", dashed: true },
      { points: chartPoints, color: blue }],
    [{ point: { x: 0, y: 0, z: 0 }, color: "#64748b", label: "(0, 0)" },
      { point: { x: 1, y: 1, z: 0 }, color: "#64748b", label: "(1, 1)" }], [], "xy");
  else figure("arc-length-map", "Parameter to normalized arc length", "No positive sampled arc length is available for normalization.",
    [], [], [], "xy", "Zero or unavailable total arc length");
  if (definition.dimension === 3) for (const plane of ["xy", "xz", "yz"] as const)
    figure(`projection-${plane}`, `${plane.toUpperCase()} orthogonal projection`, `Source curve projected onto the ${plane.toUpperCase()} coordinate plane.`, [curvePath], probeMarker, [], plane);
  return figures;
}

export function curveReportVisualizationsHtml(figures: readonly CurveReportVisualization[]): string {
  if (!figures.length) return "";
  return `<section id="curve-report-visualizations"><h2>Visual appendix</h2><p>Figures use the report's source revision and selected differential sample. SVG geometry is embedded and remains available offline.</p><div class="curve-report-figures">${figures.map(figure =>
    `<figure><h3>${esc(figure.title)}</h3>${figure.svg}<figcaption>${esc(figure.caption)}${figure.unavailableReason ? ` ${esc(figure.unavailableReason)}.` : ""}</figcaption></figure>`).join("")}</div></section>`;
}
