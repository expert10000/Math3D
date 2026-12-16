import { useState } from "react";
import { marchingSquares, type Polyline2 } from "../math/marchingSquares";
import type { SurfaceDocumentBinding } from "../workspace/surfaceDocumentBinding";

const axes = ["x", "y", "z"] as const;
type Axis = typeof axes[number];
const size = 97;

export function revolutionSections(binding: SurfaceDocumentBinding, axis: Axis, level: number) {
  const index = axes.indexOf(axis);
  const coordinates = [0, 1, 2].filter(coordinate => coordinate !== index);
  const { uMin, uMax, vMin, vMax } = binding.domain;
  const samples = new Float64Array(size * size);
  let min = Infinity, max = -Infinity;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const point = binding.point(uMin + (uMax - uMin) * i / (size - 1), vMin + (vMax - vMin) * j / (size - 1));
    const value = point[index];
    samples[j * size + i] = value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const scale = Math.max(Math.abs(min), Math.abs(max), Math.abs(level), Number.MIN_VALUE);
  const coincident = min === max && min === level;
  const chart = level > min && level < max ? marchingSquares({
    nx: size, ny: size, xMin: uMin, xMax: uMax, yMin: vMin, yMax: vMax, level: 0,
    sample: (i, j) => samples[j * size + i] / scale - level / scale,
  }) : [];
  const plane = chart.map(line => line.map(({ x, y }) => {
    const point = binding.point(x, y);
    return { x: point[coordinates[0]], y: point[coordinates[1]] };
  }));
  return { chart, plane, min, max, coincident, axes: coordinates.map(coordinate => axes[coordinate]) };
}

function SectionPlot({ lines, title, labels, equal }: { lines: Polyline2[]; title: string; labels: readonly string[]; equal?: boolean }) {
  const points = lines.flat();
  const x = points.map(point => point.x), y = points.map(point => point.y);
  const left = Math.min(...x), right = Math.max(...x), bottom = Math.min(...y), top = Math.max(...y);
  const scale = Math.max(right - left, top - bottom, 1e-12);
  const width = equal ? scale : Math.max(right - left, 1e-12);
  const height = equal ? scale : Math.max(top - bottom, 1e-12);
  const cx = left / 2 + right / 2, cy = bottom / 2 + top / 2;
  return <figure style={{ margin: "8px 0" }}>
    <figcaption>{title}</figcaption>
    <svg viewBox="0 0 220 225" width="100%" role="img" aria-label={title} style={{ maxWidth: 250 }}>
      <rect x="14" y="12" width="192" height="192" rx="3" fill="none" stroke="currentColor" opacity=".3" />
      {lines.map((line, index) => <polyline key={index} fill="none" stroke="currentColor" strokeWidth="1.5"
        points={line.map(point => `${110 + 171 * (point.x - cx) / width},${108 - 171 * (point.y - cy) / height}`).join(" ")} />)}
      <text x="192" y="219" fontSize="12" fill="currentColor">{labels[0]}</text>
      <text x="2" y="22" fontSize="12" fill="currentColor">{labels[1]}</text>
    </svg>
  </figure>;
}

export function RevolutionSections({ binding }: { binding: SurfaceDocumentBinding }) {
  const [axis, setAxis] = useState<Axis>("x"), [level, setLevel] = useState("0");
  const [result, setResult] = useState<ReturnType<typeof revolutionSections> | null>(null);
  const [issue, setIssue] = useState("");
  return <details>
    <summary>Surface slices and level sets</summary>
    <form onSubmit={event => {
      event.preventDefault();
      const value = Number(level);
      setIssue("");
      try {
        if (!level.trim() || !Number.isFinite(value)) throw new TypeError("Enter a finite slice level.");
        setResult(revolutionSections(binding, axis, value));
      } catch (error) { setIssue(error instanceof Error ? error.message : String(error)); setResult(null); }
    }}>
      <label>Fixed coordinate <select value={axis} onChange={event => { setAxis(event.target.value as Axis); setResult(null); }}>
        {axes.map(axis => <option key={axis}>{axis}</option>)}
      </select></label>
      <label>Slice level <input type="number" step="any" value={level} onChange={event => { setLevel(event.target.value); setResult(null); }} /></label>
      <button type="submit">Compute section</button>
    </form>
    {issue && <p role="alert">{issue}</p>}
    {result && (result.coincident ? <p>The sampled surface lies in this plane.</p> : result.chart.length > 0 ? <>
      <SectionPlot lines={result.plane} title={`Plane section ${axis} = ${level}`} labels={result.axes} equal />
      <SectionPlot lines={result.chart} title={`Level ${axis} = ${level} in the Surface chart`} labels={["u", "v"]} />
      <small>Estimated on a {size} × {size} chart. The chart can split curves at periodic seams.</small>
    </> : <p>No curve resolved at this level. Sampled range {result.min.toPrecision(5)} to {result.max.toPrecision(5)}.</p>)}
  </details>;
}
