import type { ScalarColorScale } from "../math/colorMaps";
import "./scalarColorLegend.css";

export const scalarLegendValue = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value) ? "—" : String(Number(value.toPrecision(4)));

export function ScalarColorLegend({ label, scale }: { label: string; scale: ScalarColorScale }) {
  const { range, signed, gradient } = scale;
  return <div className="scalar-color-legend" aria-label={label}>
    <strong>{label}</strong>
    <div className="scalar-color-legend__ramp" aria-hidden="true" style={{ background: gradient }} />
    <div className="scalar-color-legend__ticks">
      <span>{scalarLegendValue(range.min)}</span>
      {signed && range.max !== 0 && <span>0</span>}
      <span>{scalarLegendValue(range.max)}</span>
    </div>
  </div>;
}
