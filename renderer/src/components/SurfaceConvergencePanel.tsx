import type { SurfaceConvergencePayload, SurfaceConvergenceQuantity, SurfaceFluxField } from "../surfaceAnalysis/contracts";
import { surfaceChartAxes, type SurfaceChartBounds, type SurfaceChartDomain, type SurfaceChartSeamAxis, type TorusSeamAvailability } from "../surfaceAnalysis/surfaceChartBounds";
import { SurfaceChartBoundsForm } from "./SurfaceChartBoundsForm";
import { SurfaceConvergenceRegion } from "./SurfaceConvergenceRegion";

export type SurfaceConvergenceControls = {
  result: SurfaceConvergencePayload | null;
  status?: "current" | "historical" | "unavailable";
  wholeAvailable: boolean;
  selectionAvailable: boolean;
  chartPatch?: { sourceKey: string; domain: SurfaceChartDomain; torusSeams: Record<SurfaceChartSeamAxis, TorusSeamAvailability>; onRun: (bounds: SurfaceChartBounds, fluxField?: SurfaceFluxField) => void };
  availability: string;
  progress: number | null;
  error?: string | null;
  onRun: (scope: "whole" | "selection") => void;
  onCancel: () => void;
  onBakePatchMesh?: () => void;
};

const number = (value: number | null) => value === null ? "—" : value.toPrecision(6);
const delta = (value: number) => `${value > 0 ? "+" : ""}${value.toPrecision(3)}`;
const coverage = (count: number | null, requested: number) =>
  count === null || !requested ? "—" : `${count.toLocaleString()} / ${requested.toLocaleString()}`;

export function SurfaceConvergencePanel({ controls, lengthUnit }: {
  controls: SurfaceConvergenceControls;
  lengthUnit: string;
}) {
  const { result, status, progress, chartPatch } = controls;
  return <section className="surface-convergence" data-testid="surface-convergence" aria-label="Surface convergence and Mesh comparison">
    <h3>Convergence &amp; Mesh comparison</h3>
    <div className="surface-convergence-actions">
      <button type="button" disabled={!controls.wholeAvailable || progress !== null} onClick={() => controls.onRun("whole")}>Compare resolutions</button>
      <button type="button" disabled={!controls.selectionAvailable || progress !== null} onClick={() => controls.onRun("selection")}>Compare selected region</button>
      {progress !== null && <button type="button" onClick={controls.onCancel}>Cancel</button>}
    </div>
    <p>{controls.availability}</p>
    {chartPatch && <SurfaceChartBoundsForm key={chartPatch.sourceKey} domain={chartPatch.domain}
      torusSeams={chartPatch.torusSeams} busy={progress !== null} onRun={chartPatch.onRun} />}
    {progress !== null && <p role="status">Evaluating fixed domain · {progress} / 3 resolutions</p>}
    {controls.error && <p role="alert">{controls.error}</p>}
    {status === "historical" && <p role="status">The study belongs to a previous source revision or sampling setup. Recompute to see values.</p>}
    {result && <SurfaceConvergenceEvidence result={result} lengthUnit={lengthUnit} />}
    {controls.onBakePatchMesh && <button type="button" disabled={progress !== null} onClick={controls.onBakePatchMesh}>
      Bake patch and open in Mesh
    </button>}
  </section>;
}

export function SurfaceConvergenceEvidence({ result, lengthUnit }: { result: SurfaceConvergencePayload; lengthUnit: string }) {
  const areaUnit = `${lengthUnit}²`;
  const { domain, patchGaussBonnet, torusVolumeReference, areaQualification, fluxField, fluxQualification } = result;
  const patchAxes = result.scope === "chart-bounds" && (domain.kind === "parameter" || domain.kind === "graph")
    ? surfaceChartAxes(domain) : null;
  const fields: ReadonlyArray<[SurfaceConvergenceQuantity, string, string]> = [
    ["area", "Chart area", areaUnit],
    ["meshArea", "Mesh area", areaUnit],
    ["gaussian", "∫K dA", "dimensionless"],
    ["mean", "∫H dA", lengthUnit],
  ];
  return <>
    <p data-testid="surface-convergence-scope"><strong>{result.scope === "chart-bounds" ? "Chart-bounds patch"
      : result.scope === "selection" ? "Selected region snapshot" : "Whole recorded domain"}</strong>
      {result.footprint && ` · ${result.footprint.selected.reduce((count, flag) => count + Number(!!flag), 0).toLocaleString()} original samples`}
      {" · "}{result.method === "chart-midpoint" ? "Parameter grids" : "Implicit volume grids"}</p>
    {patchAxes && <p data-testid="surface-convergence-patch-bounds">
      {result.seam?.axis === "u" ? <>u start {result.seam.start} → end {result.seam.end} (crosses u seam)</>
        : <>{patchAxes.horizontal.label} [{patchAxes.horizontal.min}, {patchAxes.horizontal.max}]</>} ·{" "}
      {result.seam?.axis === "v" ? <>v start {result.seam.start} → end {result.seam.end} (crosses v seam)</>
        : <>{patchAxes.vertical.label} [{patchAxes.vertical.min}, {patchAxes.vertical.max}]</>}
    </p>}
    <SurfaceConvergenceRegion result={result} />
    {(areaQualification === "offset-disagreement" || areaQualification === "offset-incomplete") &&
      <p role="status" data-testid="surface-convergence-area-qualification"><strong>Surface area unresolved.</strong>{" "}
        {areaQualification === "offset-disagreement"
          ? "Offset samples disagreed with the midpoint grid."
          : "Offset samples did not cover all checked cells."}{" "}
        Area values and coverage are shown as sampled. Area changes and Mesh − chart comparisons are withheld.
      </p>}
    {fluxField && <p data-testid="surface-convergence-flux-field">
      <strong>Vector field</strong> <code>F(x,y,z) = ({fluxField.x}, {fluxField.y}, {fluxField.z})</code>.
      {" "}Uses the oriented chart normal. Whole-patch flux requires complete coverage and a resolved area.
    </p>}
    {(fluxQualification === "offset-disagreement" || fluxQualification === "offset-incomplete") &&
      <p role="status" data-testid="surface-convergence-flux-qualification"><strong>Surface flux unresolved.</strong>{" "}
        {fluxQualification === "offset-disagreement"
          ? "Offset samples disagreed with the midpoint flux."
          : "Offset samples did not cover all checked flux cells."}{" "}
        The whole-patch total is withheld.
      </p>}
    <div className="surface-convergence-table">
      <table aria-label="Surface convergence by resolution">
        <thead><tr><th scope="col">Intervals / axis</th>{result.rows.map((row) => <th key={row.resolution} scope="col">{row.resolution}</th>)}</tr></thead>
        <tbody>
          {fields.map(([quantity, label, unit]) => <tr key={quantity} data-testid={`surface-convergence-${quantity}`}>
            <th scope="row">{label}<small>{unit}</small></th>
            {result.rows.map((row) => <td key={row.resolution}>
              <strong>{number(row.measured[quantity])}</strong>
              {row.change[quantity] !== null && <small>Δ {delta(row.change[quantity])}</small>}
            </td>)}
          </tr>)}
          {fluxField && <>
            <tr data-testid="surface-convergence-flux">
              <th scope="row">Signed flux<small>Field units × {areaUnit}</small></th>
              {result.rows.map(row => <td key={row.resolution}>{number(row.flux?.value ?? null)}</td>)}
            </tr>
            <tr data-testid="surface-convergence-flux-coverage">
              <th scope="row">Flux cells</th>
              {result.rows.map(row => <td key={row.resolution}>{coverage(row.flux?.covered ?? null, row.coverage.requested)}</td>)}
            </tr>
          </>}
          {torusVolumeReference !== undefined && <>
            <tr data-testid="surface-convergence-mesh-volume">
              <th scope="row">Signed mesh volume<small>{lengthUnit}³</small></th>
              {result.rows.map(row => <td key={row.resolution}>{row.signedMeshVolume?.toPrecision(8) ?? "—"}</td>)}
            </tr>
            <tr data-testid="surface-convergence-volume-error">
              <th scope="row">Volume error<small>% of analytic volume</small></th>
              {result.rows.map(row => <td key={row.resolution}>{row.signedMeshVolume == null ? "—"
                : delta(100 * (row.signedMeshVolume - torusVolumeReference) / torusVolumeReference)}</td>)}
            </tr>
          </>}
          {result.method === "chart-midpoint" && <>
            <tr><th scope="row">Mesh − chart<small>{areaUnit}</small></th>{result.rows.map(row => <td key={row.resolution}>{number(row.chartMeshDifference)}</td>)}</tr>
            <tr><th scope="row">Chart cells</th>{result.rows.map(row => <td key={row.resolution}>{coverage(row.coverage.chart, row.coverage.requested)}</td>)}</tr>
            <tr><th scope="row">Curvature cells</th>{result.rows.map(row => <td key={row.resolution}>{coverage(row.coverage.curvature, row.coverage.requested)}</td>)}</tr>
            <tr><th scope="row">Mesh cells</th>{result.rows.map(row => <td key={row.resolution}>{coverage(row.coverage.mesh, row.coverage.requested)}</td>)}</tr>
          </>}
          {result.method === "implicit-isosurface" && <tr><th scope="row">Valid grid points</th>{result.rows.map(row => <td key={row.resolution}>{coverage(row.coverage.mesh, row.coverage.requested)}</td>)}</tr>}
          <tr><th scope="row">Mesh triangles</th>{result.rows.map(row => <td key={row.resolution}>{row.meshTriangles.toLocaleString()}</td>)}</tr>
          {patchGaussBonnet?.status === "measured" && <tr data-testid="surface-patch-gauss-bonnet-residual">
            <th scope="row">Gauss–Bonnet residual<small>dimensionless</small></th>
            {result.rows.map((row, index) => <td key={row.resolution}>{number(patchGaussBonnet.residuals[index])}</td>)}
          </tr>}
        </tbody>
      </table>
    </div>
    {patchGaussBonnet && <section data-testid="surface-patch-gauss-bonnet" aria-label="Gauss–Bonnet check for a Torus patch">
      <strong>Gauss–Bonnet disk check</strong>
      {patchGaussBonnet.status === "unavailable"
        ? <p>A full turn identifies opposite edges. The disk check requires both chart spans to be shorter than a full turn.</p>
        : <>
          <p>Analytic signed ∫k<sub>g</sub> ds (radians) · v minimum {number(patchGaussBonnet.edgeTerms.vMin)}
            {" · "}u end {number(patchGaussBonnet.edgeTerms.uEnd)} · v maximum {number(patchGaussBonnet.edgeTerms.vMax)}
            {" · "}u start {number(patchGaussBonnet.edgeTerms.uStart)}</p>
          <p>Four exterior turns of π/2 · χ = {patchGaussBonnet.eulerCharacteristic} · expected total 2π</p>
          <p>Residual = sampled ∫K dA + analytic boundary integral + exterior turns − 2π. Complete curvature coverage is required.</p>
        </>}
    </section>}
    {torusVolumeReference !== undefined && <p data-testid="surface-convergence-volume-reference">
      <strong>Analytic Torus volume</strong> · {torusVolumeReference.toPrecision(8)} {lengthUnit}³
    </p>}
    {result.reference && <p data-testid="surface-convergence-reference"><strong>{result.reference.label}</strong> · Area {number(result.reference.area)} {areaUnit} · ∫K dA {number(result.reference.gaussian)}</p>}
    {result.notes.map(note => <p key={note}>{note}</p>)}
    <p>Δ compares adjacent complete runs. Partial values cover only the cells counted above. A dash indicates an unavailable value or comparison.</p>
  </>;
}
