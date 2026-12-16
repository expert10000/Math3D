import { useId, useState, type FormEvent } from "react";
import type { SurfaceFluxField } from "../surfaceAnalysis/contracts";
import { surfaceChartAxes, surfaceChartBoundsErrors, torusSeamUnavailable,
  type SurfaceChartBounds, type SurfaceChartDomain, type SurfaceChartSeamAxis, type TorusSeamAvailability } from "../surfaceAnalysis/surfaceChartBounds";

export function SurfaceChartBoundsForm({ domain, torusSeams, busy, onRun }: {
  domain: SurfaceChartDomain;
  torusSeams: Record<SurfaceChartSeamAxis, TorusSeamAvailability>;
  busy: boolean;
  onRun: (bounds: SurfaceChartBounds, fluxField?: SurfaceFluxField) => void;
}) {
  const { horizontal, vertical } = surfaceChartAxes(domain);
  const [values, setValues] = useState({
    horizontalMin: String(horizontal.min), horizontalMax: String(horizontal.max),
    verticalMin: String(vertical.min), verticalMax: String(vertical.max),
  });
  const [submitted, setSubmitted] = useState(false);
  const [measureFlux, setMeasureFlux] = useState(false);
  const [fluxField, setFluxField] = useState<SurfaceFluxField>({ x: "0", y: "0", z: "0" });
  const [crossedAxis, setCrossedAxis] = useState<SurfaceChartSeamAxis>();
  const id = useId();
  const parse = (value: string) => value.trim() ? Number(value) : NaN;
  const bounds = {
    horizontalMin: parse(values.horizontalMin), horizontalMax: parse(values.horizontalMax),
    verticalMin: parse(values.verticalMin), verticalMax: parse(values.verticalMax),
    ...(crossedAxis === "u" ? { crossUSeam: true as const } : {}),
    ...(crossedAxis === "v" ? { crossVSeam: true as const } : {}),
  };
  const errors = surfaceChartBoundsErrors(domain, bounds, crossedAxis && torusSeams[crossedAxis] === "full-turn" ? crossedAxis : undefined);
  const fields = [
    ["horizontalMin", crossedAxis === "u" ? "u start" : `${horizontal.label} minimum`],
    ["horizontalMax", crossedAxis === "u" ? "u end" : `${horizontal.label} maximum`],
    ["verticalMin", crossedAxis === "v" ? "v start" : vertical.label + " minimum"],
    ["verticalMax", crossedAxis === "v" ? "v end" : vertical.label + " maximum"],
  ] as const;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = fields.find(([name]) => errors[name]);
    if (invalid) {
      setSubmitted(true);
      (event.currentTarget.elements.namedItem(invalid[0]) as HTMLInputElement | null)?.focus();
    } else {
      setSubmitted(false);
      onRun(bounds, measureFlux ? fluxField : undefined);
    }
  }

  return <details className="surface-chart-bounds" data-testid="surface-chart-bounds">
    <summary>Measure by chart bounds</summary>
    <form noValidate onSubmit={submit}>
      <p>Source chart · {horizontal.label} [{horizontal.min}, {horizontal.max}] · {vertical.label} [{vertical.min}, {vertical.max}]</p>
      {(["u", "v"] as const).map(axis => {
        const availability = torusSeams[axis];
        if (!availability) return null;
        const checked = crossedAxis === axis;
        const seamHelpId = id + "-" + axis + "-seam-help";
        return <div key={axis}>
          <label><input type="checkbox" checked={checked} disabled={busy || availability === "trimmed"}
            aria-describedby={availability === "trimmed" || checked ? seamHelpId : undefined}
            onChange={event => setCrossedAxis(event.target.checked ? axis : undefined)} /> Cross {axis} seam</label>
          {availability === "trimmed" ? <p id={seamHelpId}>{torusSeamUnavailable(axis)}</p>
            : checked && <p id={seamHelpId}>Enter the {axis} start and end in radians, in the direction of increasing {axis} across the seam.</p>}
        </div>;
      })}
      <div className="surface-chart-bounds-fields">
        {fields.map(([name, label]) => {
          const error = submitted && errors[name];
          const fieldId = `${id}-${name}`;
          const errorId = `${fieldId}-error`;
          return <div key={name}>
            <label htmlFor={fieldId}>{label}</label>
            <input id={fieldId} type="number" step="any" name={name} value={values[name]} disabled={busy}
              onChange={event => setValues(previous => ({ ...previous, [name]: event.target.value }))}
              aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} />
            {error && <span id={errorId} className="surface-chart-bounds-error">{error}</span>}
          </div>;
        })}
      </div>
      <label><input type="checkbox" checked={measureFlux} disabled={busy}
        onChange={event => setMeasureFlux(event.target.checked)} /> Measure signed flux</label>
      {measureFlux && <div className="surface-chart-bounds-fields" role="group" aria-label="Vector field in world coordinates">
        {(["x", "y", "z"] as const).map(axis => <label key={axis}>
          F{axis}(x,y,z)
          <input type="text" value={fluxField[axis]} disabled={busy}
            onChange={event => setFluxField(previous => ({ ...previous, [axis]: event.target.value }))} />
        </label>)}
      </div>}
      <div className="surface-convergence-actions"><button type="submit" disabled={busy}>Measure patch</button></div>
    </form>
  </details>;
}
