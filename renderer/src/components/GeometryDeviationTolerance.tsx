import { useMemo } from "react";
import type { GeometryEvidenceField } from "../geometry/evidenceLayers";
import { estimateDeviationToleranceAreas, isDeviationTolerance } from "../geometry/deviationTolerance";

const bands = [
  ["within", "Within tolerance"],
  ["below", "Below −tolerance"],
  ["above", "Above +tolerance"],
  ["unqualified", "Unqualified"],
] as const;

export function GeometryDeviationTolerance({ field, tolerance, onChange }: {
  field: GeometryEvidenceField | null;
  tolerance: number | null;
  onChange: (tolerance: number | null) => void;
}) {
  const color = field?.coloring;
  const valid = isDeviationTolerance(tolerance);
  const current = color?.config.mode === "deviation" && !!color.reference;
  const areas = useMemo(() => field && color && current && valid
    ? estimateDeviationToleranceAreas(field.positions, field.indices, color.values, tolerance)
    : null, [field, color, current, valid, tolerance]);

  return <>
    <label>Deviation tolerance (scene units)
      <input aria-label="Deviation tolerance" type="number" min={0} step="any"
        value={tolerance ?? ""} aria-invalid={tolerance !== null && !valid}
        onChange={event => {
          const value = event.currentTarget.valueAsNumber;
          onChange(Number.isFinite(value) ? value : null);
        }} />
    </label>
    {tolerance !== null && !valid && <p role="alert">Enter a nonnegative tolerance.</p>}
    {current && valid && !areas && <p>No measurable display-triangle area.</p>}
    {areas && <>
      <table className="geometry-evidence-measurements" aria-label="Estimated deviation area by tolerance">
        <thead><tr><th scope="col">Band</th><th scope="col">Area (scene-unit²)</th><th scope="col">Share of total</th></tr></thead>
        <tbody>
          {bands.map(([key, label]) => <tr key={key}>
            <th scope="row">{label}</th>
            <td>{areas[key].toPrecision(6)}</td>
            <td>{(areas[key] / areas.total * 100).toFixed(1)}%</td>
          </tr>)}
        </tbody>
      </table>
      <p>Estimated from linearly interpolated display triangles. Triangles with an undefined vertex are unqualified.</p>
    </>}
  </>;
}
