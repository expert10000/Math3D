import { curveReportChartModel, curveReportChartSvg, type ReportChartAxis } from "../curveAnalysis/curveReportChart";
import type { CurveReportAnalysis, ReportQuantity } from "../curveAnalysis/curveReportAnalysis";
export function CurveReportEvidenceChart({ analysis, quantity, axis, extrema, selectedIndex, onSelect }: {
  analysis: CurveReportAnalysis; quantity: ReportQuantity; axis: ReportChartAxis; extrema: boolean; selectedIndex: number; onSelect: (index: number) => void;
}) {
  const model = curveReportChartModel(analysis, quantity, axis), selected = analysis.samples[selectedIndex];
  const point = model.points.find(p => p.index === selectedIndex);
  return <figure className="curve-report-evidence-chart" data-testid="curve-report-evidence-chart">
    <div className="curve-report-chart-layer">
      <img alt={`${quantity} evidence against ${axis}`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(curveReportChartSvg(analysis, quantity, axis, extrema))}`} />
      <svg viewBox="0 0 640 250" aria-label="Select a report probe" onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * 640;
        const nearest = model.points.reduce<typeof model.points[number] | null>((a, b) => !a || Math.abs(model.x(b.x) - x) < Math.abs(model.x(a.x) - x) ? b : a, null);
        if (nearest) onSelect(nearest.index);
      }}>
        {point && <><line x1={model.x(point.x)} y1="36" x2={model.x(point.x)} y2="208" stroke="#f59e0b" strokeDasharray="4 3" />
          <circle cx={model.x(point.x)} cy={model.y(point.y)} r="5" fill="#f59e0b" /></>}
      </svg>
    </div>
    <figcaption>{model.points.length}/{analysis.samples.length} valid samples · {model.invalid} gaps or unavailable values · extrema are sampled candidates.</figcaption>
    <label>Probe sample <input type="range" aria-label="Report probe sample" min="0" max={Math.max(0, analysis.samples.length - 1)} value={selectedIndex}
      onChange={event => onSelect(Number(event.target.value))} /></label>
    <output data-testid="curve-report-probe">t = {selected?.t.toPrecision(6) ?? "—"} · value = {selected?.[quantity]?.toPrecision(6) ?? "unavailable"}
      {selected?.position && ` · (${selected.position.x.toPrecision(4)}, ${selected.position.y.toPrecision(4)}, ${selected.position.z.toPrecision(4)})`}</output>
  </figure>;
}
