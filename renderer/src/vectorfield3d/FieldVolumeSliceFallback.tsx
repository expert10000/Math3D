import { useState } from "react";
import type { Graph2DScientificVolume, ScientificCoordinateSystem } from "@math3d/core";

export function FieldVolumeSliceFallback({ volume, coordinate, label, unit, range, normal = 2,
  picked, onProbe }: {
  volume: Graph2DScientificVolume; coordinate: ScientificCoordinateSystem; label: string;
  unit: string; range: readonly [number, number];
  normal?: 0 | 1 | 2;
  picked?: readonly [number, number, number];
  onProbe?: (point: [number, number, number]) => void;
}) {
  const [layer, setLayer] = useState(Math.floor(volume.sampleShape[normal] / 2));
  const [reading, setReading] = useState("");
  const spans = [0, 1, 2].filter(axis => axis !== normal);
  const [horizontal, vertical] = spans as [number, number];
  const width = volume.sampleShape[horizontal]!, height = volume.sampleShape[vertical]!;
  const samplePosition = (axis: number, index: number) => coordinate.origin[axis]! + coordinate.spacing[axis]! *
    (volume.sampleShape[axis] === 1 ? 0 : Math.round(index * (volume.sourceShape[axis]! - 1) /
      (volume.sampleShape[axis]! - 1)));
  const planeName = spans.map(i => coordinate.axes[i]!.name.toUpperCase()).join("/");
  const selected = picked && Array.from({ length: volume.sampleShape[normal] }, (_, n) => n)
    .find(n => samplePosition(normal, n) === picked[normal]);
  const plane = selected ?? layer;
  return <figure aria-label={onProbe ? `${planeName} scalar slice` : `Verified volume for ${label}`}
    className="graph2d-scientific-volume">
    <figcaption>{label} ({unit}) · verified {planeName} sample plane</figcaption>
    <label>{coordinate.axes[normal]?.name} sample layer <input type="range" min={0}
      max={volume.sampleShape[normal] - 1} step={1} value={plane}
      onChange={event => {
        const index = event.target.valueAsNumber;
        setLayer(index); setReading("");
        if (picked && onProbe) {
          const point = [...picked] as [number, number, number];
          point[normal] = samplePosition(normal, index); onProbe(point);
        }
      }} /></label>
    <p>{coordinate.axes[normal]?.name} = {samplePosition(normal, plane)} {coordinate.axes[normal]?.unit}.</p>
    <svg role="img" aria-label={`Verified ${planeName} slice values`} viewBox={`0 0 ${width} ${height}`}
      style={{ maxWidth: 450, width: "100%", maxHeight: 420 }}>
      {Array.from({ length: width * height }, (_, i) => {
        const x = Math.floor(i / height), y = i % height, indices = [0, 0, 0];
        indices[horizontal] = x; indices[vertical] = y; indices[normal] = plane;
        const [nx, ny, nz] = indices;
        const value = volume.values[(nx! * volume.sampleShape[1] + ny!) * volume.sampleShape[2] + nz!]!;
        const point = indices.map((n, axis) => samplePosition(axis, n)) as [number, number, number];
        const t = range[1] > range[0] ? Math.max(0, Math.min(1, (value - range[0]) / (range[1] - range[0]))) : .5;
        const label = `(${point.join(", ")}): ${value} ${unit}`;
        const probe = () => { setReading(label); onProbe?.(point); };
        const active = picked?.every((n, axis) => n === point[axis]);
        return <rect key={i} x={x} y={height - 1 - y} width={1} height={1}
          data-scalar-sample={`${x}-${y}`} stroke={active ? "#fff" : undefined} strokeWidth={.18}
          fill={`hsl(${210 - 170 * t}, 65%, ${32 + 42 * t}%)`} onClick={probe}>
          <title>{label}</title>
        </rect>;
      })}
    </svg>
    <output>{reading}</output>
  </figure>;
}
