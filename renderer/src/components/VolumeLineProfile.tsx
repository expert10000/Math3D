import { useEffect, useMemo, useRef, useState } from "react";
import type { VolumeDataset } from "../scene/datasets";
import type { VolumeObject } from "../volume/contracts";
import {
  sampleVolumeLineProfile, VOLUME_LINE_PROFILE_MAX_SAMPLES, VOLUME_LINE_PROFILE_MIN_SAMPLES,
  type PinnedVolumeProbe, type VolumeLineProfile,
} from "../volume/probes";

const plotWidth = 640, plotHeight = 216;
const plotLeft = 86, plotRight = 618, plotTop = 18, plotBottom = 174;
const format = (value: number) => Number(value.toPrecision(6)).toString();

function drawProfile(canvas: HTMLCanvasElement, { distance, samples, positionUnits, valueUnits }: VolumeLineProfile) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const values = samples.flatMap(({ value }) => value === null ? [] : [value]);
  const minimum = Math.min(...values), maximum = Math.max(...values);
  const scale = Number.isFinite(maximum - minimum) ? 1 : 0.5;
  const scaledMin = minimum * scale, scaledSpan = maximum * scale - scaledMin;
  const x = (offset: number) => plotLeft + (plotRight - plotLeft) * (offset / distance);
  const y = (value: number) => scaledSpan === 0 ? (plotTop + plotBottom) / 2
    : plotBottom - (plotBottom - plotTop) * ((value * scale - scaledMin) / scaledSpan);

  context.fillStyle = "#fff";
  context.fillRect(0, 0, plotWidth, plotHeight);
  context.strokeStyle = "#d8e2ef";
  context.fillStyle = "#273f55";
  context.font = "16px system-ui";
  context.lineWidth = 1;
  context.textAlign = "right";
  context.textBaseline = "middle";
  for (const value of minimum === maximum ? [minimum] : [maximum, minimum]) {
    const row = y(value);
    context.beginPath();
    context.moveTo(plotLeft, row);
    context.lineTo(plotRight, row);
    context.stroke();
    const tick = minimum !== maximum && format(minimum) === format(maximum) ? value.toString() : format(value);
    context.fillText(tick, plotLeft - 7, row, plotLeft - 14);
  }
  context.strokeRect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
  context.textBaseline = "top";
  context.textAlign = "center";
  for (const offset of [0, distance / 2, distance]) context.fillText(format(offset), x(offset), plotBottom + 6, 48);
  context.fillText(`Distance (${positionUnits})`, (plotLeft + plotRight) / 2, plotBottom + 24);
  context.textAlign = "left";
  context.fillText(`Value (${valueUnits})`, 4, plotBottom + 24, plotLeft + 25);

  context.strokeStyle = context.fillStyle = "#127e86";
  context.lineWidth = 3;
  context.beginPath();
  let connected = false;
  for (const sample of samples) {
    if (sample.value === null) { connected = false; continue; }
    if (connected) context.lineTo(x(sample.distance), y(sample.value));
    else context.moveTo(x(sample.distance), y(sample.value));
    connected = true;
  }
  context.stroke();
  for (const sample of samples) {
    if (sample.value === null) continue;
    context.beginPath();
    context.arc(x(sample.distance), y(sample.value), 3, 0, 2 * Math.PI);
    context.fill();
  }
}

export function VolumeLineProfilePanel({ grid, volume, first, second, onExport }: {
  grid: VolumeDataset["grid"];
  volume: VolumeObject;
  first: PinnedVolumeProbe;
  second: PinnedVolumeProbe;
  onExport: (profile: VolumeLineProfile) => void;
}) {
  const [sampleCount, setSampleCount] = useState("65");
  const canvas = useRef<HTMLCanvasElement>(null);
  const { profile, reason } = useMemo(() => sampleVolumeLineProfile(grid, volume, first, second, Number(sampleCount)),
    [grid, volume, first, second, sampleCount]);
  const missing = profile?.samples.filter(sample => sample.value === null).length ?? 0;
  const finite = profile ? profile.samples.length - missing : 0;
  useEffect(() => {
    if (profile && canvas.current) drawProfile(canvas.current, profile);
  }, [profile]);
  return <section aria-label="Line profile" data-testid="volume-line-profile" style={{display: "grid", gap: 6, minWidth: 0}}>
    <strong>Line profile</strong>
    <div style={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6}}>
      <label>Samples <input aria-label="Profile samples" type="number" step={1} min={VOLUME_LINE_PROFILE_MIN_SAMPLES}
        max={VOLUME_LINE_PROFILE_MAX_SAMPLES} value={sampleCount} onChange={event => setSampleCount(event.target.value)} style={{width: 62}} /></label>
      <button type="button" disabled={!profile} onClick={() => profile && onExport(profile)}>Export profile CSV</button>
    </div>
    {reason && <div role="status">{reason}</div>}
    {profile && <>
      <div role="status">{format(profile.distance)} {profile.positionUnits} · {finite} finite · {missing} missing</div>
      <div data-testid="volume-line-integral">
        <div>Line integral <strong>{profile.integral.value !== null
          ? `${format(profile.integral.value)} ${profile.valueUnits}·${profile.positionUnits}`
          : profile.integral.status === "missing" ? "Unavailable (missing data)" : "Unavailable (outside numerical range)"}</strong></div>
        <div>{format(profile.integral.coveredDistance)} of {format(profile.distance)} {profile.positionUnits} covered</div>
      </div>
      {finite > 0 && <canvas ref={canvas} width={plotWidth} height={plotHeight} role="img"
        aria-label={`Line profile of value in ${profile.valueUnits} over distance in ${profile.positionUnits}, ${missing} missing samples`}
        style={{width: "100%", height: "auto", display: "block"}} />}
      <details>
        <summary>Profile samples</summary>
        <div style={{maxHeight: 180, overflowY: "auto"}}>
          <table style={{width: "100%"}}>
            <thead><tr><th>Distance ({profile.positionUnits})</th><th>Value ({profile.valueUnits})</th></tr></thead>
            <tbody>{profile.samples.map((sample, index) => <tr key={index}>
              <td>{format(sample.distance)}</td><td>{sample.value === null ? "Missing" : sample.value.toString()}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </>}
  </section>;
}
