import { thresholdRegions } from "./fieldThresholdRegions";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";
import { transectPoint, type FieldErrorPolicy, type overlapSlices } from "@math3d/core";
import { useId, useMemo, useState } from "react";
import type { FieldExplorerDifferenceSettings, VectorField3DClipBounds, VectorField3DDocument } from "@math3d/core";
import type { FieldExplorerDifferenceSlice } from "./fieldExplorerDifferenceSlice";
import type { analyzeDifference } from "./fieldDifferenceAnalysis";
import { differenceColor, differenceColorDomain, differencePattern } from "./fieldDifferenceColors";
import { slicePlot } from "./sliceSeedPlacement";

// Clip in physical space before mapping to the (possibly nonuniform) sample lattice.
function clipLine(line:import("@math3d/core").FieldRegionRecipe["line"],
  slice:FieldExplorerDifferenceSlice, clip:VectorField3DClipBounds) {
  let lo=0,hi=1;
  for(const j of [0,1] as const){
    const bounds=clip[slice.planeAxes[j]];
    const min=Math.max(bounds[0],slice.coordinates[j][0]!);
    const max=Math.min(bounds[1],slice.coordinates[j].at(-1)!);
    const start=line[0][j], delta=line[1][j]-start;
    if(min>max)return null;
    if(!delta){ if(start<min || start>max)return null; continue; }
    const a=(min-start)/delta,b=(max-start)/delta;
    lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
  }
  return lo<=hi?[transectPoint(line,lo),transectPoint(line,hi)] as const:null;
}

function locationOnAxis(x: number, axis: readonly number[]) {
  const high = axis.findIndex(v=>v>=x);
  if (high < 0) return axis.length-1;
  if (!high) return 0;
  return high-1+(x-axis[high-1]!)/(axis[high]!-axis[high-1]!);
}

export function FieldExplorerDifferenceView({ document, slice, probe, clipBounds, onProbeSelect, zoom = 1, center = [.5, .5], opacity = 1, analysis, selecting = false, overlap = false, interpolation, policy, appearance, firstCorner, transect: line }: {
  overlap?: boolean;
  interpolation?: ReturnType<typeof overlapSlices>["interpolation"] | null;
  policy?: FieldErrorPolicy;
  appearance?: Pick<FieldExplorerDifferenceSettings, "scale" | "palette" | "patterns">;
  transect?: import("@math3d/core").FieldRegionRecipe["line"];
  selecting?: boolean;
  firstCorner?: readonly [number, number, number];
  analysis?: ReturnType<typeof analyzeDifference> | null;
  zoom?: number; center?: readonly [number, number]; opacity?: number;
  document: VectorField3DDocument; slice: FieldExplorerDifferenceSlice;
  probe: readonly [number, number, number] | null; clipBounds: VectorField3DClipBounds;
  onProbeSelect: (point: readonly [number, number, number]) => void;
}) {
  const transect=line && clipLine(line,slice,clipBounds);
  const [first, second] = slice.planeAxes;
  const xAxis = document.source.axes[first]!, yAxis = document.source.axes[second]!;
  const { left, top, width, height } = slicePlot;
  const dx = width / slice.shape[0], dy = height / slice.shape[1];
  const regions = useMemo(() => analysis && thresholdRegions(analysis.cells, slice.shape), [analysis, slice.shape]);
  const magnitude = slice.channel === "magnitude";
  const scale = appearance?.scale ?? "full";
  const palette = appearance?.palette ?? "blue-red";
  const patterns = appearance?.patterns || palette === "grayscale";
  const patternId = useId();
  const { low, high, below, above } = useMemo(() =>
    differenceColorDomain(slice.values, !magnitude, scale), [slice.values, magnitude, scale]);
  const color = (value: number) => differenceColor(value, high, palette);
  const title = magnitude ? "‖A−B‖ vector-difference magnitude" : `A−B signed ${slice.channel} component`;
  const pointAt = (x: number, y: number) => {
    const point: [number, number, number] = [0, 0, 0];
    point[slice.normalAxis] = slice.fixedCoordinate;
    point[first] = slice.coordinates[0][x]!; point[second] = slice.coordinates[1][y]!;
    return point;
  };
  const clipped = (point: readonly number[]) => point.some((value, axis) =>
    value < clipBounds[axis]![0] || value > clipBounds[axis]![1]);
  const select = (x: number, y: number) => { const point = pointAt(x, y);
    if (!clipped(point)) onProbeSelect(point); };
  const probeIndices = probe && Math.abs(probe[slice.normalAxis] - slice.fixedCoordinate) < 1e-9 ?
    slice.planeAxes.map((axis, local) => slice.coordinates[local]!
      .findIndex(value => Math.abs(value - probe[axis]!) < 1e-9)) : [-1, -1];
  const [cursor, setCursor] = useState<readonly [number, number] | null>(null);
  const hasProbe = probeIndices.every(index => index >= 0);
  const keyboardPoint = selecting && cursor && cursor.every((n, i) => n < slice.shape[i]!) ? cursor : null;
  const activeCell = keyboardPoint ?? (hasProbe ? probeIndices : null);
  const cellDescription = (x: number, y: number) => {
    const index = x * slice.shape[1] + y;
    const coordinates = pointAt(x, y).map((value, i) =>
      `${document.source.axes[i]!.label} ${value} ${document.source.axes[i]!.unit}`).join(", ");
    const value = slice.values[index]!;
    if (clipped(pointAt(x, y))) return coordinates + " · outside the clip";
    const cell = analysis?.cells[index];
    return `${coordinates} · ${title} = ${value.toPrecision(6)} ${slice.unit}` +
      (cell ? ` · error ${cell.error?.toPrecision(6) ?? "undefined"} ${analysis?.unit}` +
        (cell.exceeds ? " · exceeds threshold" : "") : "") +
      (value < low || value > high ? " · saturated color" : "");
  };
  return <section aria-label="Difference A−B" data-testid="field-difference-view">
    <h4>Difference · A−B</h4>
    <p>{title}. {patterns && "Backslash marks negative values, slash marks positive values, dots mark saturation and crossings mark threshold exceedance."}</p>
    <figure className="vector-field3d-slice">
      <figcaption>{xAxis.label.toUpperCase()}{yAxis.label.toUpperCase()} plane ·
        {" "}{document.source.axes[slice.normalAxis].label} = {slice.fixedCoordinate} {slice.fixedUnit} ·
        {" "}{slice.shape.join(" × ")} matching samples</figcaption>
      <p className="fex-map-probe" aria-live="polite" aria-atomic="true">
        {activeCell ? cellDescription(activeCell[0]!, activeCell[1]!) : "Focus the map and use arrow keys to inspect samples."}
      </p>
      <svg viewBox={`${640 * center[0] - 320 / zoom} ${560 * center[1] - 280 / zoom} ${640 / zoom} ${560 / zoom}`} role="img" tabIndex={0}
        aria-label={`${title} map from ${slice.min.toPrecision(4)} to ${slice.max.toPrecision(4)} ${slice.unit}. Arrow keys move the linked probe.`}
        onKeyDown={event => {
          if (selecting && event.key === "Enter") {
            event.preventDefault();
            const p = keyboardPoint ?? (hasProbe ? probeIndices : slice.shape.map(n => Math.floor(n / 2)));
            select(p[0]!, p[1]!);
            return;
          }
          const steps: Record<string, readonly [number, number]> = {
            ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] };
          const step = steps[event.key]; if (!step) return;
          event.preventDefault(); event.stopPropagation();
          const current = keyboardPoint ?? (hasProbe ? probeIndices : slice.shape.map(n => Math.floor(n / 2)));
          const x = Math.max(0, Math.min(slice.shape[0] - 1, current[0]! + step[0]));
          const y = Math.max(0, Math.min(slice.shape[1] - 1, current[1]! + step[1]));
          if (selecting) setCursor([x, y]);
          else select(x, y);
        }}>
        {patterns && <defs>
          {Object.entries({ negative: "M0 0L6 6", positive: "M0 6L6 0",
            exceeds: "M0 0L6 6M0 6L6 0" }).map(([name, path]) =>
            <pattern key={name} id={patternId + name} width={6} height={6} patternUnits="userSpaceOnUse">
              <path d={path} stroke="white" strokeWidth={2} /><path d={path} stroke="#111827" />
            </pattern>)}
          <pattern id={patternId + "saturated"} width={6} height={6} patternUnits="userSpaceOnUse">
            <circle cx={3} cy={3} r={1.6} fill="#111827" stroke="white" />
          </pattern>
        </defs>}
        {slice.values.map((value, index) => {
          const x = Math.floor(index / slice.shape[1]), y = index % slice.shape[1];
          const point = pointAt(x, y), outside = clipped(point);
          const cell = analysis?.cells[index];
          const pattern = patterns && differencePattern(value, low, high, !!cell?.exceeds);
          const xPosition = left + x * dx, yPosition = top + (slice.shape[1] - 1 - y) * dy;
          const cellOpacity = opacity * (outside || analysis && !cell ? .2 : 1);
          return <g key={index} opacity={cellOpacity}><rect data-exceeds={cell?.exceeds}
            data-saturated={value < low || value > high ? true : undefined}
            stroke={cell?.exceeds ? "#111827" : undefined} strokeWidth={Math.min(1.6, dx / 4, dy / 4)}
            data-difference-cell={`${x}-${y}`} data-value={value}
            x={xPosition} y={yPosition} width={dx + .3} height={dy + .3} fill={color(value)}
            style={{ cursor: outside ? "default" : "crosshair" }} onClick={() => select(x, y)}>
            <title>{cellDescription(x, y)}</title>
          </rect>{pattern && <rect pointerEvents="none" aria-hidden="true" x={xPosition} y={yPosition}
            width={dx} height={dy} fill={`url(#${patternId}${pattern})`} />}</g>;
        })}
        {transect && <line pointerEvents="none" stroke="#06f6dc" strokeWidth="4"
          x1={left + dx * (.5 + locationOnAxis(transect[0][0],slice.coordinates[0]))}
          x2={left + dx * (.5 + locationOnAxis(transect[1][0],slice.coordinates[0]))}
          y1={top + height - dy * (.5 + locationOnAxis(transect[0][1],slice.coordinates[1]))}
          y2={top + height - dy * (.5 + locationOnAxis(transect[1][1],slice.coordinates[1]))} />}
        {firstCorner && <rect pointerEvents="none" fill="none" stroke="#fef08a" strokeWidth="3"
          strokeDasharray="5 3" data-testid="fex-first-corner"
          x={left + locationOnAxis(firstCorner[first], slice.coordinates[0]) * dx}
          y={top + height - (locationOnAxis(firstCorner[second], slice.coordinates[1]) + 1) * dy}
          width={dx} height={dy} />}
        {keyboardPoint && <rect x={left + keyboardPoint[0] * dx}
          y={top + (slice.shape[1] - 1 - keyboardPoint[1]) * dy} width={dx} height={dy}
          pointerEvents="none" fill="none" stroke="#06b6d4" strokeWidth="4" />}
        {hasProbe && <g data-testid="field-difference-probe" stroke="#fde047" strokeWidth="2" pointerEvents="none">
          <line x1={left + (probeIndices[0]! + .5) * dx} x2={left + (probeIndices[0]! + .5) * dx} y1={top} y2={top + height} />
          <line x1={left} x2={left + width} y1={top + (slice.shape[1] - probeIndices[1]! - .5) * dy}
            y2={top + (slice.shape[1] - probeIndices[1]! - .5) * dy} />
        </g>}
        <text x={left} y={top + height + 21} fill="currentColor">{slice.coordinates[0][0]}</text>
        <text x={left + width} y={top + height + 21} textAnchor="end" fill="currentColor">{slice.coordinates[0].at(-1)}</text>
        <text x={left + width / 2} y={top + height + 43} textAnchor="middle" fill="currentColor">{xAxis.label} ({xAxis.unit})</text>
        <text x={left - 7} y={top + height} textAnchor="end" fill="currentColor">{slice.coordinates[1][0]}</text>
        <text x={left - 7} y={top + 12} textAnchor="end" fill="currentColor">{slice.coordinates[1].at(-1)}</text>
        <text x={16} y={top + height / 2} fill="currentColor"
          transform={`rotate(-90 16 ${top + height / 2})`} textAnchor="middle">{yAxis.label} ({yAxis.unit})</text>
      </svg>
      {scale !== "full" && <p data-testid="fex-saturation">
        {scale === "p95" ? "95th" : "99th"} percentile of |Δ| · {below} below and {above} above the color range.
      </p>}
      <div className="vector-field3d-slice-legend" aria-label={`Difference color legend, ${low.toPrecision(4)} to ${high.toPrecision(4)} ${slice.unit}`}>
        <span>{low.toPrecision(4)}</span><span className="vector-field3d-slice-legend-bar" style={{ background: `linear-gradient(to right, ${magnitude ? "" : color(low || -1) + ", "}${color(0)}, ${color(high || 1)})` }} />
        <span>{high.toPrecision(4)} {slice.unit}</span>
      </div>
      <p role="status" data-testid="field-difference-range">{title}: {slice.min.toPrecision(6)}–{slice.max.toPrecision(6)} {slice.unit};
        {" "}coverage {slice.values.length}/{slice.shape[0] * slice.shape[1]}. {overlap ? "B sampled by verified trilinear interpolation on A within the overlap." :
          "Native-grid samples; no cross-grid interpolation."}</p>
    </figure>
    {regions && analysis && <details><summary>Connected threshold regions ({regions.sizes.length})</summary>
      <p>Four-neighbor connectivity · {regions.valid} defined of {regions.selected} selected samples
        · {slice.values.length} paired of {interpolation?.requestedA ?? slice.values.length} A plane samples.</p>
      <label>Inspect a region peak <select aria-label="Inspect threshold region" value=""
        onChange={event => { if (!event.target.value) return;
          const index = regions.peaks[Number(event.target.value) - 1]!;
          select(Math.floor(index / slice.shape[1]), index % slice.shape[1]); }}>
        <option value="">Choose region</option>{regions.sizes.map((size, i) =>
          <option key={i} value={i + 1}>Region {i + 1} · {size} samples</option>)}</select></label>
      {policy && <button type="button" onClick={() => downloadGraph2DResultJson("field-comparison.json", {
        format: "math3d.field-comparison-report", version: 1, sources: slice.sources, policy, channel: slice.channel,
        units: { field: slice.unit, error: analysis.unit, axes: document.source.axes.map(a => a.unit) },
        clipBounds, region: document.workspace?.overlayRegion, probe, transect: line, shape: slice.shape,
        normalAxis: slice.normalAxis, fixedCoordinate: slice.fixedCoordinate, planeAxes: slice.planeAxes,
        coordinates: slice.coordinates, layout: "first plane axis major", alignment: overlap ? "overlap" : "native",
        interpolation, summary: analysis.summary, componentSizes: regions.sizes,
        samples: slice.values.map((value, i) => ({ a: slice.live[i], b: slice.baseline[i], value,
          cell: analysis.cells[i], region: regions.labels[i] })),
      })}>Export comparison samples and report</button>}
    </details>}
    <details><summary>Difference source pair</summary>{slice.sources.map((source, i) =>
      <p key={i}>{i ? "B" : "A"}: {source.documentId} · revision {source.revision} · {source.structuralHash}</p>)}</details>
  </section>;
}
