import { useId, useState, type FormEvent } from "react";
import { surfaceChartAxes, surfaceChartBoundsErrors, TORUS_U_SEAM_UNAVAILABLE,
  type SurfaceChartBounds, type SurfaceChartDomain, type TorusUSeamAvailability } from "../surfaceAnalysis/surfaceChartBounds";

export function SurfaceChartBoundsForm({ domain, torusUSeam, busy, onRun }: {
  domain: SurfaceChartDomain;
  torusUSeam: TorusUSeamAvailability;
  busy: boolean;
  onRun: (bounds: SurfaceChartBounds) => void;
}) {
  const { horizontal, vertical } = surfaceChartAxes(domain);
  const [values, setValues] = useState({
    horizontalMin: String(horizontal.min), horizontalMax: String(horizontal.max),
    verticalMin: String(vertical.min), verticalMax: String(vertical.max),
  });
  const [submitted, setSubmitted] = useState(false);
  const [crossUSeam, setCrossUSeam] = useState(false);
  const id = useId();
  const seamHelpId = `${id}-u-seam-help`;
  const parse = (value: string) => value.trim() ? Number(value) : NaN;
  const bounds = {
    horizontalMin: parse(values.horizontalMin), horizontalMax: parse(values.horizontalMax),
    verticalMin: parse(values.verticalMin), verticalMax: parse(values.verticalMax),
    ...(crossUSeam ? { crossUSeam: true as const } : {}),
  };
  const errors = surfaceChartBoundsErrors(domain, bounds, torusUSeam === "full-turn");
  const fields = [
    ["horizontalMin", crossUSeam ? "u start" : `${horizontal.label} minimum`],
    ["horizontalMax", crossUSeam ? "u end" : `${horizontal.label} maximum`],
    ["verticalMin", `${vertical.label} minimum`], ["verticalMax", `${vertical.label} maximum`],
  ] as const;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = fields.find(([name]) => errors[name]);
    if (invalid) {
      setSubmitted(true);
      (event.currentTarget.elements.namedItem(invalid[0]) as HTMLInputElement | null)?.focus();
    } else {
      setSubmitted(false);
      onRun(bounds);
    }
  }

  return <details className="surface-chart-bounds" data-testid="surface-chart-bounds">
    <summary>Measure by chart bounds</summary>
    <form noValidate onSubmit={submit}>
      <p>Source chart · {horizontal.label} [{horizontal.min}, {horizontal.max}] · {vertical.label} [{vertical.min}, {vertical.max}]</p>
      {torusUSeam && <>
        <label><input type="checkbox" checked={crossUSeam} disabled={busy || torusUSeam === "trimmed"}
          aria-describedby={torusUSeam === "trimmed" || crossUSeam ? seamHelpId : undefined}
          onChange={event => setCrossUSeam(event.target.checked)} /> Cross u seam</label>
        {torusUSeam === "trimmed" ? <p id={seamHelpId}>{TORUS_U_SEAM_UNAVAILABLE}</p>
          : crossUSeam && <p id={seamHelpId}>Enter the u start and end in radians, in the direction of increasing u across the seam.</p>}
      </>}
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
      <div className="surface-convergence-actions"><button type="submit" disabled={busy}>Measure patch</button></div>
    </form>
  </details>;
}
