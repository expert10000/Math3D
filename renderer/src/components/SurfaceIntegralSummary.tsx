import type { SurfaceIntegralMeasure, SurfaceIntegralPayload } from "../surfaceAnalysis/contracts";

const number = (value: number | null) => value === null ? "—" : Number.isFinite(value) ? value.toPrecision(6) : "—";
function Metric({ name, measure, unit }: { name: string; measure: SurfaceIntegralMeasure; unit: string }) {
  return <div className="surface-integral-metric" title={measure.reason}>
    <span>{name}</span><strong>{number(measure.value)} <small>{measure.value === null ? "" : unit}</small></strong>
    <em>{measure.status}</em>
  </div>;
}

export function SurfaceIntegralSummary({ result, lengthUnit, onCompute, status = "unavailable" }: {
  result: SurfaceIntegralPayload | null; lengthUnit: string; onCompute: () => void; status?: string;
}) {
  const length = lengthUnit === "unitless" ? "unit²" : `${lengthUnit}²`;
  return <div data-testid="surface-integral-summary" className="surface-integral-summary">
    <div className="surface-integral-head"><span>{status} · sampled chart quadrature</span><button type="button" data-testid="surface-integrals-compute-button" onClick={onCompute}>{result ? "Recompute integrals" : "Compute integrals"}</button></div>
    {result ? <>
      <div className="surface-integral-grid">
        <Metric name="Area" measure={result.area} unit={length} />
        <Metric name="∫ K dA" measure={result.gaussian} unit="dimensionless" />
        <Metric name="∫ H dA" measure={result.mean} unit={lengthUnit} />
      </div>
      <p>{result.coveredCellCount.toLocaleString()} / {result.cellCount.toLocaleString()} chart strips covered. {result.area.reason}</p>
      {(result.gaussian.status !== "sampled" || result.mean.status !== "sampled") &&
        <p>Curvature coverage: {result.gaussian.reason}{result.mean.reason !== result.gaussian.reason ? ` ${result.mean.reason}` : ""}</p>}
      {result.selected && <div data-testid="surface-integral-selection"><strong>Selected region · {result.selected.sampleCount} samples</strong>
        <span>Area {number(result.selected.area.value)} {length} · ∫K dA {number(result.selected.gaussian.value)} · ∫H dA {number(result.selected.mean.value)} {lengthUnit}</span>
        <small>Vertex-weighted snapshot at computation time; recompute after changing selection.</small></div>}
      <div data-testid="surface-integral-gauss-bonnet"><strong>Gauss–Bonnet check · {result.gaussBonnet.status}</strong>
        {result.gaussBonnet.status === "sampled" && <span> χ {result.gaussBonnet.eulerCharacteristic} · expected {number(result.gaussBonnet.expected)} · residual {number(result.gaussBonnet.residual)}</span>}
        <small>{result.gaussBonnet.reason}</small></div>
      <small>{result.qualification} Curvature excludes invalid or uncertain samples; hover a value for its coverage reason.</small>
    </> : <p>Compute chart diagnostics and curvature for this source to estimate area and curvature integrals. Unstructured, degenerate and unsupported sources remain unavailable.</p>}
  </div>;
}
