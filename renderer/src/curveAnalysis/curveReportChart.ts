import type { CurveReportAnalysis, ReportQuantity } from "./curveReportAnalysis";
export type ReportChartAxis = "parameter" | "arc-length";
export const reportEscape = (value: unknown) => String(value).replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function curveReportChartModel(analysis: CurveReportAnalysis, quantity: ReportQuantity, axis: ReportChartAxis) {
  const points = analysis.samples.map((row, index) => ({ index, t: row.t, x: axis === "parameter" ? row.t : row.s, y: row[quantity] }));
  const valid = points.filter((p): p is typeof p & { x: number; y: number } => p.x != null && p.y != null && Number.isFinite(p.x) && Number.isFinite(p.y));
  const xs = valid.map(p => p.x), ys = valid.map(p => p.y);
  const minX = xs.length ? Math.min(...xs) : 0, maxX = xs.length ? Math.max(...xs) : 1;
  const minimum = valid.reduce<typeof valid[number] | null>((a, b) => !a || b.y < a.y ? b : a, null);
  const maximum = valid.reduce<typeof valid[number] | null>((a, b) => !a || b.y > a.y ? b : a, null);
  const minY = minimum?.y ?? 0, maxY = maximum?.y ?? 1;
  // Avoid magnifying roundoff into large oscillations for a constant field.
  const padding = Math.max((maxY - minY) * .08, Math.max(Math.abs(minY), Math.abs(maxY), 1) * 1e-6);
  const x = (n: number) => 56 + 560 * (n - minX) / Math.max(1e-14, maxX - minX);
  const y = (n: number) => 208 - 166 * (n - minY + padding) / (maxY - minY + padding * 2);
  let pen = false, path = "", segments = 0;
  for (const point of points) {
    if (point.x == null || point.y == null || !Number.isFinite(point.x) || !Number.isFinite(point.y)) { pen = false; continue; }
    if (!pen) segments++;
    path += `${pen ? "L" : "M"}${x(point.x).toFixed(2)},${y(point.y).toFixed(2)} `; pen = true;
  }
  return { points: valid, path, segments, minimum, maximum, minX, maxX, minY, maxY, x, y, invalid: points.length - valid.length };
}
export function curveReportChartSvg(analysis: CurveReportAnalysis, quantity: ReportQuantity, axis: ReportChartAxis = "parameter", extrema = true): string {
  const model = curveReportChartModel(analysis, quantity, axis), field = analysis.distributions.find(d => d.quantity === quantity);
  const h = reportEscape, n = (value: number) => Number(value.toPrecision(5));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 250" role="img" aria-label="${h(field?.label ?? quantity)}" data-segments="${model.segments}">
<rect width="640" height="250" fill="white"/><text x="56" y="20" font-family="sans-serif" font-size="13" fill="#20354c">${h(field?.label ?? quantity)} (${h(field?.unit ?? "")})</text>
<path d="M56,36V208H618" fill="none" stroke="#a8bec8"/><path d="${model.path}" fill="none" stroke="#087c87" stroke-width="2"/>
<text x="52" y="42" text-anchor="end" font-size="10">${n(model.maxY)}</text><text x="52" y="208" text-anchor="end" font-size="10">${n(model.minY)}</text>
<text x="56" y="224" font-size="10">${n(model.minX)}</text><text x="616" y="224" text-anchor="end" font-size="10">${n(model.maxX)}</text>
<text x="336" y="243" text-anchor="middle" font-family="sans-serif" font-size="11">${axis === "parameter" ? "Parameter" : "Arc length (sampled chord sum)"} · ${model.invalid} unavailable samples</text>
${extrema ? [model.minimum, model.maximum].map((p, i) => p ? `<circle data-extremum="${i ? "maximum" : "minimum"}" cx="${model.x(p.x)}" cy="${model.y(p.y)}" r="4" fill="${i ? "#c44841" : "#2563eb"}"/>` : "").join("") : ""}</svg>`;
}
export function curveReportSourceSvg(analysis: CurveReportAnalysis, dimension: 2 | 3): string {
  const rows = analysis.samples.map(s => s.position ? { x: dimension === 3 ? .8 * s.position.x - .6 * s.position.y : s.position.x,
    y: dimension === 3 ? .3 * s.position.x + .4 * s.position.y - s.position.z : -s.position.y } : null);
  const valid = rows.filter((p): p is { x: number; y: number } => p != null);
  const minX = valid.length ? Math.min(...valid.map(p => p.x)) : 0, maxX = valid.length ? Math.max(...valid.map(p => p.x)) : 1;
  const minY = valid.length ? Math.min(...valid.map(p => p.y)) : 0, maxY = valid.length ? Math.max(...valid.map(p => p.y)) : 1;
  const scale = Math.min(540 / Math.max(1e-10, maxX - minX), 210 / Math.max(1e-10, maxY - minY));
  let pen = false, path = "";
  rows.forEach(p => { if (!p) { pen = false; return; }
    path += `${pen ? "L" : "M"}${(320 + (p.x - (minX + maxX) / 2) * scale).toFixed(2)},${(140 + (p.y - (minY + maxY) / 2) * scale).toFixed(2)} `; pen = true; });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" role="img" aria-label="Recorded source curve"><rect width="640" height="280" fill="#f5f9fb"/><path d="${path}" fill="none" stroke="#087c87" stroke-width="2"/><text x="16" y="266" font-family="sans-serif" font-size="11">${dimension}D source · ${dimension === 3 ? "orthographic illustration" : "XY coordinates"} · recorded samples; gaps retained</text></svg>`;
}
