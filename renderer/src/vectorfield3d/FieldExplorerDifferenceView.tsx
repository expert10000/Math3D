import { transectPoint } from "@math3d/core";
import { useState } from "react";
import type { VectorField3DClipBounds, VectorField3DDocument } from "@math3d/core";
import type { FieldExplorerDifferenceSlice } from "./fieldExplorerDifferenceSlice";
import type { analyzeDifference } from "./fieldDifferenceAnalysis";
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

export function FieldExplorerDifferenceView({ document, slice, probe, clipBounds, onProbeSelect, zoom = 1, center = [.5, .5], opacity = 1, analysis, selecting = false, overlap = false, transect: line }: {
  overlap?: boolean;
  transect?: import("@math3d/core").FieldRegionRecipe["line"];
  selecting?: boolean;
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
  const magnitude = slice.channel === "magnitude";
  const extent = Math.max(Math.abs(slice.min), Math.abs(slice.max));
  const low = magnitude ? 0 : -extent, high = magnitude ? slice.max : extent;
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
  const color = (value: number) => {
    const t = extent ? Math.min(1, Math.abs(value) / extent) : 0;
    const target = !magnitude && value < 0 ? [47, 114, 219] : [220, 65, 70];
    return `rgb(${[241, 245, 249].map((base, i) => Math.round(base + (target[i]! - base) * t)).join(", ")})`;
  };
  return <section aria-label="Difference A−B" data-testid="field-difference-view">
    <h4>Difference · A−B</h4>
    <p>{title}. {magnitude ? "Magnitude of the vector difference; not the difference of magnitudes." :
      "Blue is negative, white is zero, red is positive."}</p>
    <figure className="vector-field3d-slice">
      <figcaption>{xAxis.label.toUpperCase()}{yAxis.label.toUpperCase()} plane ·
        {" "}{document.source.axes[slice.normalAxis].label} = {slice.fixedCoordinate} {slice.fixedUnit} ·
        {" "}{slice.shape.join(" × ")} matching samples</figcaption>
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
        {slice.values.map((value, index) => {
          const x = Math.floor(index / slice.shape[1]), y = index % slice.shape[1];
          const point = pointAt(x, y), outside = clipped(point);
          const cell = analysis?.cells[index];
          return <rect key={index} data-exceeds={cell?.exceeds}
            stroke={cell?.exceeds ? "#111827" : undefined} strokeWidth={Math.min(1.6, dx / 4, dy / 4)}
            data-difference-cell={`${x}-${y}`} data-value={value}
            x={left + x * dx} y={top + (slice.shape[1] - 1 - y) * dy}
            width={dx + .3} height={dy + .3} fill={color(value)} opacity={opacity * (outside || analysis && !cell ? .2 : 1)}
            style={{ cursor: outside ? "default" : "crosshair" }} onClick={() => select(x, y)}>
            <title>{point.map((v, i) => `${document.source.axes[i]!.label}=${v} ${document.source.axes[i]!.unit}`).join(", ")};
              {" "}{title} = {value.toPrecision(6)} {slice.unit}
              {cell && ` · error ${cell.error?.toPrecision(6) ?? "undefined"} ${analysis?.unit}`}</title>
          </rect>;
        })}
        {transect && <line pointerEvents="none" stroke="#06f6dc" strokeWidth="4"
          x1={left + dx * (.5 + locationOnAxis(transect[0][0],slice.coordinates[0]))}
          x2={left + dx * (.5 + locationOnAxis(transect[1][0],slice.coordinates[0]))}
          y1={top + height - dy * (.5 + locationOnAxis(transect[0][1],slice.coordinates[1]))}
          y2={top + height - dy * (.5 + locationOnAxis(transect[1][1],slice.coordinates[1]))} />}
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
      <div className="vector-field3d-slice-legend" aria-label={`Difference color legend, ${low.toPrecision(4)} to ${high.toPrecision(4)} ${slice.unit}`}>
        <span>{low.toPrecision(4)}</span><span className="vector-field3d-slice-legend-bar" style={{ background: magnitude ?
          "linear-gradient(to right, #f1f5f9, #dc4146)" : "linear-gradient(to right, #2f72db, #f1f5f9, #dc4146)" }} />
        <span>{high.toPrecision(4)} {slice.unit}</span>
      </div>
      <p role="status" data-testid="field-difference-range">{title}: {slice.min.toPrecision(6)}–{slice.max.toPrecision(6)} {slice.unit};
        {" "}coverage {slice.values.length}/{slice.shape[0] * slice.shape[1]}. {overlap ? "B sampled by verified trilinear interpolation on A within the overlap." :
          "Native-grid samples; no cross-grid interpolation."}</p>
    </figure>
    <details><summary>Difference source pair</summary>{slice.sources.map((source, i) =>
      <p key={i}>{i ? "B" : "A"}: {source.documentId} · revision {source.revision} · {source.structuralHash}</p>)}</details>
  </section>;
}
