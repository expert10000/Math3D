import { useId, useMemo, useRef, useState, type PointerEvent, type Ref } from "react";
import type { SurfaceChartPayload, SurfaceCurvatureFieldPayload } from "../surfaceAnalysis/contracts";
import { isCurvatureChartField, SURFACE_CHART_FIELDS, surfaceChartLandmarks, type SurfaceChartField, type SurfaceChartLandmark } from "../surfaceAnalysis/surfaceChartLandmarks";
import { reportChartRegionSamples } from "../surfaceAnalysis/surfaceReportInteraction";
import { scalarToColor01, type ColorPalette } from "./colorPalette";
import "./surfaceAnalysisReport.css";

type ChartPoint = readonly [number, number];
const format = (value: number) => value === 0 ? "0" : value.toPrecision(5);
const landmarks = [
  { kind: "minimum", label: "Minimum", symbol: "▼", color: "#21409c" },
  { kind: "maximum", label: "Maximum", symbol: "▲", color: "#b0224c" },
  { kind: "zero", label: "Zeros", symbol: "◆", color: "#0f6f57" },
] as const;
const fieldEntries = Object.entries(SURFACE_CHART_FIELDS) as [SurfaceChartField, string][];
const color = (value: number, palette: ColorPalette) => {
  const { r, g, b } = scalarToColor01(value, palette);
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
};
const thin = <T,>(entries: readonly T[], max: number) => {
  const stride = Math.max(1, Math.ceil(entries.length / max));
  return entries.filter((_, index) => index % stride === 0);
};

const chartPoint = (chart: SurfaceChartPayload, u: number, v: number): readonly [number, number] => [
  12 + 216 * (u - chart.domain.u.min) / Math.max(1e-12, chart.domain.u.max - chart.domain.u.min),
  118 - 106 * (v - chart.domain.v.min) / Math.max(1e-12, chart.domain.v.max - chart.domain.v.min),
];

function SurfaceChartMap({ chart, selectedSampleIndex, selection, onSelect, field, model, visible, palette, svg, unit }: {
  chart: SurfaceChartPayload; selectedSampleIndex: number | null; selection?: Uint8Array | null;
  onSelect?: (indices: readonly number[]) => void;
  field: SurfaceChartField; model: ReturnType<typeof surfaceChartLandmarks>; visible: readonly SurfaceChartLandmark[];
  palette: ColorPalette; svg: Ref<SVGSVGElement>; unit?: string;
}) {
  const gradient = useId();
  const [brush, setBrush] = useState<{ start: ChartPoint; end: ChartPoint } | null>(null);
  const brushStart = useRef<ChartPoint | null>(null);
  const svgCoordinates = (event: PointerEvent<SVGSVGElement>, withinPlot = false): ChartPoint | null => {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform) return null;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    if (withinPlot && (pt.x < 12 || pt.x > 228 || pt.y < 12 || pt.y > 118)) return null;
    return [Math.max(12, Math.min(228, pt.x)), Math.max(12, Math.min(118, pt.y))];
  };
  const clearBrush = () => { brushStart.current = null; setBrush(null); };
  const applyBrush = (start: ChartPoint, end: ChartPoint) => {
    const toU = (x: number) => chart.domain.u.min + (x - 12) / 216 * (chart.domain.u.max - chart.domain.u.min);
    const toV = (y: number) => chart.domain.v.min + (118 - y) / 106 * (chart.domain.v.max - chart.domain.v.min);
    const click = Math.hypot(start[0] - end[0], start[1] - end[1]) < 3;
    const padding = click ? 4 : 0;
    onSelect?.(reportChartRegionSamples(chart, {
      uMin: toU(Math.min(start[0], end[0]) - padding), uMax: toU(Math.max(start[0], end[0]) + padding),
      vMin: toV(Math.max(start[1], end[1]) + padding), vMax: toV(Math.min(start[1], end[1]) - padding),
    }));
  };
  const stride = Math.max(1, Math.ceil(chart.sampleCount / 1000));
  const highlighted = selection ? Array.from(selection.keys()).filter((index) => selection[index]) : [];
  const highlightStride = Math.max(1, Math.ceil(highlighted.length / 360));
  const samples = [...new Set([...Array.from({ length: Math.ceil(chart.sampleCount / stride) }, (_, index) => index * stride),
    ...highlighted.filter((_, index) => index % highlightStride === 0)])]
    .filter((index) => index < chart.sampleCount && Number.isFinite(chart.parameterCoordinates[index * 2]) && Number.isFinite(chart.parameterCoordinates[index * 2 + 1]));
  const overlays = chart.overlays.filter((overlay) => overlay.visible).flatMap((overlay) =>
    overlay.parameterPolylines.slice(0, 24).map((line, index) => ({ key: `${overlay.kind}-${index}`, kind: overlay.kind,
      points: line.map(([u, v]) => chartPoint(chart, u, v).join(",")).join(" ") })));
  const selected = selectedSampleIndex != null && selectedSampleIndex < chart.sampleCount && selectedSampleIndex >= 0
    ? chartPoint(chart, chart.parameterCoordinates[selectedSampleIndex * 2], chart.parameterCoordinates[selectedSampleIndex * 2 + 1]) : null;
  const { range } = model;
  const span = range ? range.max - range.min : 0;
  const uvPoint = (index: number) => chartPoint(chart, chart.parameterCoordinates[index * 2], chart.parameterCoordinates[index * 2 + 1]);
  return <figure className="surface-report-chart-map">
    <svg ref={svg} viewBox="0 0 240 161" role="img" aria-label="Parameter chart sample map"
      className={onSelect ? "surface-report-brushable" : undefined}
      onPointerDown={(event) => {
        if (!onSelect || event.button !== 0) return;
        const point = svgCoordinates(event, true);
        if (!point) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        brushStart.current = point;
        setBrush({ start: point, end: point });
      }}
      onPointerMove={(event) => {
        const point = brushStart.current && svgCoordinates(event);
        if (point && brushStart.current) setBrush({ start: brushStart.current, end: point });
      }}
      onPointerUp={(event) => {
        const start = brushStart.current;
        const end = start && svgCoordinates(event);
        if (start && end) applyBrush(start, end);
        clearBrush();
      }} onPointerCancel={clearBrush} onLostPointerCapture={clearBrush}>
    <title>{SURFACE_CHART_FIELDS[field]} · sampled parameter chart</title>
    <desc>Colors represent sampled values. Landmark layers mark sampled extrema, near-zero samples and estimated sign crossings. Gray points have no scalar value.</desc>
    <rect width="240" height="161" fill="#fff" />
    <text x="12" y="8" fill="#17394b" fontSize="5.8" fontFamily="sans-serif" fontWeight="bold">{SURFACE_CHART_FIELDS[field]} · sampled UV chart{unit ? ` · ${unit}` : ""}</text>
    <rect x="12" y="12" width="216" height="106" rx="5" fill="#f4f9fa" stroke="#bfd2d9" />
    {samples.map((index) => { const [x, y] = uvPoint(index);
      const value = model.values[index];
      return <circle key={index} cx={x} cy={y} r={selection?.[index] ? 2.2 : 1.35}
        fill={selection?.[index] ? "#cf6a16" : Number.isFinite(value) ? color(span > 0 ? (value - range!.min) / span : .5, palette) : "#a7b6bd"}
        stroke={chart.degeneracyMask[index] ? "#a8272b" : chart.orientationFlipMask[index] ? "#a85c18" : undefined} strokeWidth=".55"
        opacity={selection && !selection[index] ? .32 : .9} />; })}
    {overlays.map((overlay) => <polyline key={overlay.key} points={overlay.points} fill="none"
      stroke={overlay.kind === "seam" ? "#825bbb" : overlay.kind === "degenerate" ? "#c65346" : "#256f9a"} strokeWidth="1.6" />)}
    {landmarks.filter(({ kind }) => visible.includes(kind)).map(({ kind, color: stroke }) => <g key={kind} data-chart-landmark={kind}>
      {thin(model[kind], 140).map((index) => {
        const [x, y] = uvPoint(index);
        const points = kind === "minimum" ? "-2.6,-1.7 2.6,-1.7 0,2.7" : kind === "maximum" ? "-2.6,1.7 2.6,1.7 0,-2.7" : "-2.7,0 0,-2.7 2.7,0 0,2.7";
        return <polygon key={index} transform={`translate(${x} ${y})`} points={points} fill={stroke} stroke="#fff" strokeWidth=".7" />;
      })}
      {kind === "zero" && thin(model.crossings, 140).map(({ u, v, samples }) => {
        const [x, y] = chartPoint(chart, u, v);
        return <circle key={samples.join("-")} cx={x} cy={y} r="2" fill="#fff" stroke={stroke} strokeWidth="1.4" />;
      })}
    </g>)}
    {selected && <circle cx={selected[0]} cy={selected[1]} r="4" fill="#f4a54b" stroke="#fff" strokeWidth="1.5" />}
    {brush && <rect x={Math.min(brush.start[0], brush.end[0])} y={Math.min(brush.start[1], brush.end[1])}
      width={Math.abs(brush.start[0] - brush.end[0])} height={Math.abs(brush.start[1] - brush.end[1])}
      fill="#f4a54b" fillOpacity=".25" stroke="#9e4b10" strokeDasharray="3 2" />}
    <g fontSize="5.5" fontFamily="sans-serif" fill="#234859">
      <text x="12" y="127">u {format(chart.domain.u.min)} → {format(chart.domain.u.max)}</text>
      <text x="228" y="127" textAnchor="end">v {format(chart.domain.v.min)} → {format(chart.domain.v.max)}</text>
      {range && <>
        <defs><linearGradient id={gradient}>{Array.from({ length: 11 }, (_, i) =>
          <stop key={i} offset={i / 10} stopColor={color(span ? i / 10 : .5, palette)} />)}</linearGradient></defs>
        <rect x="63" y="134" width="114" height="4" rx="1" fill={`url(#${gradient})`} />
        <text x="61" y="138" textAnchor="end">{format(range.min)}</text>
        <text x="179" y="138">{format(range.max)}</text>
      </>}
      {landmarks.filter(({ kind }) => visible.includes(kind)).map(({ kind, label, symbol, color }, index) =>
        <text key={kind} x={12 + index * 72} y="151" fill={color}>{symbol} {label}{kind === "zero" && model.crossings.length > 0 ? " / crossings" : ""}</text>)}
    </g>
  </svg></figure>;
}

export type SurfaceChartControls = {
  field: SurfaceChartField;
  onChangeField: (field: SurfaceChartField) => void;
  visible: readonly SurfaceChartLandmark[];
  onToggle: (kind: SurfaceChartLandmark) => void;
  curvature: SurfaceCurvatureFieldPayload | null;
  palette: ColorPalette;
  selectedSampleIndex: number | null;
  selection?: Uint8Array | null;
  onSelect?: (indices: readonly number[]) => void;
  onComputeCurvature?: () => void;
  curvatureBusy?: boolean;
  sourceLabel: string;
};

export function SurfaceParameterChart({ chart, controls }: { chart: SurfaceChartPayload; controls: SurfaceChartControls }) {
  const { field, curvature, visible, onSelect, palette } = controls;
  const availableField = isCurvatureChartField(field) && !curvature ? "metricDeterminant" : field;
  const model = useMemo(() => surfaceChartLandmarks(chart, availableField, curvature), [chart, availableField, curvature]);
  const unit = isCurvatureChartField(availableField) ? curvature?.units[availableField] : availableField === "angleDistortion" ? "rad" : undefined;
  const svg = useRef<SVGSVGElement>(null);
  const zeroSamples = useMemo(() => [...new Set([...model.zero, ...model.crossings.flatMap(({ samples }) => samples)])], [model]);
  const saveFigure = () => {
    if (!svg.current) return;
    const figure = svg.current.cloneNode(true) as SVGSVGElement;
    figure.setAttribute("width", "960");
    figure.setAttribute("height", "644");
    const source = `${controls.sourceLabel} · ${figure.querySelector("title")?.textContent ?? ""}`;
    const title = figure.querySelector("title");
    if (title) title.textContent = source;
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(figure)], { type: "image/svg+xml" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `surface-chart-${availableField}.svg`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="surface-parameter-chart" data-testid="surface-parameter-chart">
    <div className="surface-parameter-chart-toolbar">
      <label>Chart field <select value={availableField} onChange={(event) => controls.onChangeField(event.target.value as SurfaceChartField)}>
        {fieldEntries.map(([key, name]) => <option key={key} value={key} disabled={isCurvatureChartField(key) && !curvature}>{name}</option>)}
      </select></label>
      {!curvature && controls.onComputeCurvature && <button type="button" disabled={controls.curvatureBusy} onClick={controls.onComputeCurvature}>
        {controls.curvatureBusy ? "Computing curvature…" : "Compute curvature"}</button>}
      <button type="button" onClick={saveFigure}>Download chart SVG</button>
    </div>
    <SurfaceChartMap chart={chart} selectedSampleIndex={controls.selectedSampleIndex} selection={controls.selection} onSelect={onSelect}
      field={availableField} model={model} visible={visible} palette={palette} svg={svg} unit={unit === "1" ? "dimensionless" : unit} />
    <div className="surface-parameter-chart-layers" role="group" aria-label="Chart landmark layers">
      {landmarks.map(({ kind, label, symbol, color }) => {
        const indices = kind === "zero" ? zeroSamples : model[kind];
        const detail = kind === "zero" ? `${model.zero.length.toLocaleString()} samples · ${model.crossings.length.toLocaleString()} estimated crossings`
          : model.range ? `${format(kind === "minimum" ? model.range.min : model.range.max)} · ${indices.length.toLocaleString()} samples` : "Unavailable";
        return <div className="surface-parameter-chart-layer" key={kind}>
          <button type="button" aria-pressed={visible.includes(kind)} disabled={!indices.length} onClick={() => controls.onToggle(kind)}>
            <span aria-hidden="true" style={{ color }}>{symbol}</span> {label}</button>
          <span>{detail}</span>
          <button type="button" aria-label={`Select ${label.toLowerCase()} samples`} disabled={!onSelect || !indices.length} onClick={() => onSelect?.(indices)}>Select</button>
        </div>;
      })}
    </div>
    <p className="surface-report-footnote">Extrema are global over the recorded samples. Zero tolerance is {format(model.tolerance)}. Crossing selection includes the neighboring samples.</p>
    {!model.range && <p className="surface-report-footnote">This field has no usable samples on the current chart.</p>}
  </section>;
}
