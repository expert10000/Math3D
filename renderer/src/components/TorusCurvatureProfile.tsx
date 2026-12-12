import { useEffect, useRef } from "react";
import type { ValueRange } from "../math/colorMaps";
import { TORUS_CURVATURE_FIELDS, type TorusCurvatureField } from "../journeys/scientificComputationTorus";

const width = 450;
const height = 152;
const plot = { left: 47, right: 432, top: 9, bottom: 124 };
const formatNumber = (value: number) => Number(value.toPrecision(4));

export function TorusCurvatureProfile({ values, range, field, ring, onRingChange }: {
  values: readonly number[];
  range: ValueRange;
  field: TorusCurvatureField;
  ring: number;
  onRingChange: (ring: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { label: fieldLabel, symbol } = TORUS_CURVATURE_FIELDS[field];
  const angleDegrees = ring * 360 / values.length;
  const region = angleDegrees === 0 ? "Outer equator" :
    angleDegrees === 180 ? "Inner equator" :
      angleDegrees === 90 ? "Upper parabolic ring" :
        angleDegrees === 270 ? "Lower parabolic ring" : null;

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const draw = () => {
      const style = getComputedStyle(element);
      const { color: muted, borderTopColor: border, outlineColor: accent } = style;
      const x = (index: number) => plot.left + index / values.length * (plot.right - plot.left);
      const constant = range.min === range.max;
      const y = (value: number) => constant ? (plot.top + plot.bottom) / 2 :
        plot.bottom - (value - range.min) / (range.max - range.min) * (plot.bottom - plot.top);
      context.clearRect(0, 0, width, height);
      context.font = "13px system-ui";
      context.lineWidth = 1;
      context.strokeStyle = border;
      context.fillStyle = muted;
      context.textAlign = "right";
      context.textBaseline = "middle";
      for (const value of constant ? [range.min] : [range.min, (range.min + range.max) / 2, range.max]) {
        context.beginPath();
        context.moveTo(plot.left, y(value));
        context.lineTo(plot.right, y(value));
        context.stroke();
        context.fillText(String(formatNumber(value)), plot.left - 7, y(value));
      }
      context.textAlign = "center";
      for (const [fraction, label] of [[0, "0"], [.25, "π/2"], [.5, "π"], [.75, "3π/2"], [1, "2π"]] as const) {
        context.fillText(label, x(fraction * values.length), height - 12);
      }

      context.strokeStyle = accent;
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(x(0), y(values[0]));
      values.forEach((value, index) => context.lineTo(x(index), y(value)));
      context.lineTo(x(values.length), y(values[0]));
      context.stroke();

      context.beginPath();
      context.lineWidth = 1;
      context.setLineDash([4, 4]);
      context.moveTo(x(ring), plot.top);
      context.lineTo(x(ring), plot.bottom);
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.arc(x(ring), y(values[ring]), 4, 0, 2 * Math.PI);
      context.fillStyle = accent;
      context.fill();
    };
    draw();
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true });
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", draw);
    return () => { theme.disconnect(); scheme.removeEventListener("change", draw); };
  }, [range, ring, values]);

  return <section className="torus-profile" aria-label="Curvature profile">
    <h4>{symbol} along the tube angle <i>v</i></h4>
    <canvas ref={canvas} width={width} height={height} role="img"
      aria-label={`${fieldLabel} by tube angle from zero to two pi radians`}
      onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const position = (event.clientX - bounds.left) * width / bounds.width;
        const chosen = Math.round((position - plot.left) * values.length / (plot.right - plot.left));
        onRingChange(Math.max(0, Math.min(values.length, chosen)) % values.length);
      }} />
    <label className="torus-ring-control">
      <span>Tube angle <i>v</i></span>
      <input type="range" min={0} max={values.length - 1} value={ring}
        aria-valuetext={`${angleDegrees} degrees, ${fieldLabel} ${formatNumber(values[ring])}`}
        onChange={event => onRingChange(Number(event.target.value))} />
    </label>
    <output aria-label="Selected ring" className="torus-ring-readout">
      <span>{region ?? "Selected ring"} · {angleDegrees}°</span><strong>{symbol} = {formatNumber(values[ring])}</strong>
    </output>
  </section>;
}
