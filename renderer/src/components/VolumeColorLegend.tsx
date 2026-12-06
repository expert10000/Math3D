import { normalizeVolumeTransferFunction, type VolumeTransferFunction } from "../volume/transferFunction";

type Props = { range: readonly number[]; unit: string; transfer?: VolumeTransferFunction;
  probe: number | null; label?: string; grayscale?: boolean };
const number = (value: number) => Number.isFinite(value) ? Number(value.toPrecision(5)).toLocaleString(undefined, { maximumSignificantDigits: 5 }) : "—";
export function VolumeColorLegend({ range, unit, transfer, probe, label, grayscale }: Props) {
  const stops = transfer ? normalizeVolumeTransferFunction(transfer).colorPoints : [];
  const background = grayscale || !stops.length ? "linear-gradient(to right,#000,#fff)" :
    `linear-gradient(to right,${stops.map(point => `rgb(${point.color.map(c => Math.round(c * 255)).join(" ")}) ${point.value * 100}%`).join(",")})`;
  const valid = range.length === 2 && range.every(Number.isFinite);
  return <aside className="volume-color-legend" data-testid="volume-color-legend" aria-label="Volume color scale">
    <div><strong>{label ?? (grayscale ? "Slice window" : transfer?.label ?? "Scalar range")}</strong><span>{unit}</span></div>
    <div className="volume-color-strip" style={{ background }} role="img" aria-label={`Color scale from ${valid ? number(range[0]) : "unavailable"} to ${valid ? number(range[1]) : "unavailable"} ${unit}`} />
    <div className="volume-color-ticks"><span>{valid ? number(range[0]) : "—"}</span><span>{valid ? number(range[1]) : "—"}</span></div>
    <p>Probe <b>{probe != null && Number.isFinite(probe) ? number(probe) : "—"}</b> {unit}</p>
  </aside>;
}
