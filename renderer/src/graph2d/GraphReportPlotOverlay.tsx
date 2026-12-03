import { graph2DWorldToScreen, graphReportResultCurrent, type Graph2DDocument, type GraphReportResult, type GraphReportTarget,
  type Graph2DSampleSegment, type Graph2DScreenSize, type Graph2DViewport } from "@math3d/core";
export type GraphReportPlotLocation = { source: GraphReportResult["source"]; target: GraphReportTarget;
  segments: readonly Graph2DSampleSegment[]; method: string };
export function GraphReportPlotOverlay({ document, location, size, viewport, onDismiss }: {
  document: Graph2DDocument; location: GraphReportPlotLocation | null; size: Graph2DScreenSize; viewport: Graph2DViewport; onDismiss: () => void;
}) {
  if (!location || !graphReportResultCurrent(document, location)) return null;
  const project = (point: { x: number; y: number }) => graph2DWorldToScreen(viewport, size, point);
  const point = location.target.point ? project(location.target.point) : null;
  const kind = document.source.objects.find(o => o.id === location.target.objectId)?.kind;
  const interval = kind === "polar" || kind === "parametric" ? undefined : location.target.interval, a = interval ? project({ x: interval.min, y: 1 }) : null,
    b = interval ? project({ x: interval.max, y: 1 }) : null;
  return <>
    <svg className="graph2d-report-plot-overlay" viewBox={`0 0 ${size.width} ${size.height}`} aria-label="Located Graph report result" data-testid="graph2d-report-plot-overlay">
      {a && b && Number.isFinite(a.x) && Number.isFinite(b.x) && <rect x={Math.min(a.x, b.x)} y="0" width={Math.abs(b.x - a.x)} height={size.height} fill="#0f766e" opacity=".08" />}
      {location.segments.map((segment, i) => {
        const points = segment.points.map(project);
        return points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)) ? <polyline key={i}
          points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#0f766e" strokeWidth="3" strokeDasharray="7 3" /> : null;
      })}
      {point && Number.isFinite(point.x) && Number.isFinite(point.y) && <g><circle cx={point.x} cy={point.y} r="12" fill="#fff" stroke="#0f766e" strokeWidth="3" />
        <path d={`M${point.x - 18} ${point.y}H${point.x + 18}M${point.x} ${point.y - 18}V${point.y + 18}`} stroke="#0f766e" strokeWidth="1.5" /></g>}
    </svg>
    <aside className="graph2d-report-location" role="status"><strong>Report: {location.target.label}</strong><small>Numerical · {location.method} · source r{location.source.revision}</small>
      <button onClick={onDismiss}>Dismiss report highlight</button></aside>
  </>;
}
