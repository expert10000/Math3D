import { useMemo, useState, type ReactNode } from "react";
import { sphereInspectorSurface, type GeometryInvariant, type InspectedSphere } from "../geometry/objectInspector";
import { measureSphereDisplayMesh, sphereDisplayMeshErrors } from "../geometry/sphereMeshComparison";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { GeometryInspectorFacts, GeometryInspectorSection } from "./GeometryObjectInspector";

type Representation = "source" | "parametric" | "editable" | "display" | "comparison";
type Facts = readonly { label: string; value: ReactNode }[];
const fallbackResolution = { longitude: 32, latitude: 20 };
const ratio = fallbackResolution.latitude / fallbackResolution.longitude;
const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 9 });
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumSignificantDigits: 3 });
const format = (value: number | null) => value != null && Number.isFinite(value) ? number.format(value) : "Unavailable";

function SphereMeshComparison({ mesh, sphere, scale, invariants, resolution, onResolution }: {
  mesh: SurfaceMeshData;
  sphere: InspectedSphere;
  scale: number;
  invariants: readonly GeometryInvariant[];
  resolution: { longitude: number; latitude: number };
  onResolution?: (longitude: number, latitude: number) => void;
}) {
  const measurements = useMemo(() => measureSphereDisplayMesh(mesh), [mesh]);
  const errors = sphereDisplayMeshErrors(measurements, sphere.radius, scale);
  const exact = (label: string) => invariants.find(row => row.label === label)?.exact ?? "Unavailable";
  const rows = [
    { label: "Surface area", analytic: exact("Surface area"), mesh: errors.values.area, error: errors.area },
    { label: "Enclosed volume", analytic: exact("Volume"), mesh: errors.values.volume, error: errors.volume },
    { label: "Gaussian curvature", analytic: exact("Gaussian curvature"), mesh: errors.values.gaussian, error: errors.gaussian },
  ];
  return <>
    <label className="geometry-representation-resolution">
      <span>Tessellation resolution <output>{resolution.longitude} × {resolution.latitude} segments</output></span>
      <input type="range" min={3} max={128} step={1} value={resolution.longitude} disabled={!onResolution}
        aria-label="Tessellation resolution" aria-valuetext={`${resolution.longitude} longitude and ${resolution.latitude} latitude segments`}
        onChange={event => {
          const longitude = event.currentTarget.valueAsNumber;
          onResolution?.(longitude, Math.max(2, Math.round(longitude * ratio)));
        }} />
    </label>
    <table className="geometry-object-inspector-invariants" data-testid="geometry-sphere-mesh-comparison">
      <thead><tr><th scope="col">Quantity</th><th scope="col">Analytic</th><th scope="col">Display mesh</th><th scope="col">Relative error</th></tr></thead>
      <tbody>
        {rows.map(row => <tr key={row.label}>
          <th scope="row">{row.label}</th><td>{row.analytic}</td><td>{format(row.mesh)}</td>
          <td data-relative-error={row.error ?? undefined}>{row.error == null ? "—" : percent.format(row.error)}</td>
        </tr>)}
        <tr><th scope="row">Euler characteristic</th><td>2</td><td>{format(measurements.euler)}</td>
          <td>{measurements.euler == null ? "Unavailable"
            : measurements.closed && measurements.euler === 2 ? "Validated" : "Check topology"}</td></tr>
      </tbody>
    </table>
    <p>{measurements.closed
      ? "The mesh has one closed manifold component with consistent winding."
      : "Volume and curvature require one closed manifold component with consistent winding."}</p>
    {measurements.validCurvatureVertices > 0 && <p>Mesh curvature is the median angle-defect estimate across {number.format(measurements.validCurvatureVertices)} valid vertices.</p>}
  </>;
}

export function GeometryRepresentationInspector({
  source, definition, equation, invariants, displayMesh, displayFacts, sphere, scale,
  resolution = fallbackResolution, onResolution, onOpenSurface, editableMesh,
}: {
  source: string;
  definition: string;
  equation: string | null;
  invariants: readonly GeometryInvariant[];
  displayMesh: SurfaceMeshData | null;
  displayFacts: Facts;
  sphere: InspectedSphere | null;
  scale: number;
  resolution?: { longitude: number; latitude: number };
  onResolution?: (longitude: number, latitude: number) => void;
  onOpenSurface?: () => void;
  editableMesh?: ReactNode;
}) {
  const [selected, setSelected] = useState<Representation>(displayMesh ? "display" : "source");
  const available: Record<Representation, boolean> = {
    source: true,
    parametric: Boolean(sphere),
    editable: Boolean(editableMesh),
    display: Boolean(displayMesh),
    comparison: Boolean(sphere && displayMesh),
  };
  const view = available[selected] ? selected : available.display ? "display" : "source";
  const surface = view === "parametric" && sphere ? sphereInspectorSurface(sphere) : null;
  return <GeometryInspectorSection title="Representation" testId="geometry-properties-mesh">
    <GeometryInspectorFacts rows={[
      { label: "Source", value: source },
      { label: "Display", value: displayMesh ? "Triangle mesh" : "No display mesh" },
    ]} />
    <label className="geometry-representation-select">Inspect representation
      <select value={view} onChange={event => setSelected(event.currentTarget.value as Representation)}>
        <optgroup label="Source"><option value="source">Mathematical definition</option></optgroup>
        {(available.parametric || available.editable) && <optgroup label="Derived representations">
          {available.parametric && <option value="parametric">Parametric surface</option>}
          {available.editable && <option value="editable">Editable mesh document</option>}
        </optgroup>}
        {available.display && <optgroup label="Display representation"><option value="display">Display triangle mesh</option></optgroup>}
        {available.comparison && <option value="comparison">Compare analytic and mesh</option>}
      </select>
    </label>
    {view === "source" && <>
      <div className="geometry-object-inspector-formula">{equation ?? definition}</div>
      {invariants.length > 0 && <GeometryInspectorFacts rows={invariants.map(row => ({ label: row.label, value: row.exact }))} />}
    </>}
    {surface && <>
      <GeometryInspectorFacts rows={[
        { label: "x(u, v)", value: surface.x }, { label: "y(u, v)", value: surface.y }, { label: "z(u, v)", value: surface.z },
        { label: "Domain", value: "0 ≤ u < 2π, 0 ≤ v ≤ π" },
      ]} />
      {onOpenSurface && <button type="button" onClick={onOpenSurface}>Open parametric surface</button>}
    </>}
    {view === "editable" && editableMesh}
    {view === "display" && <GeometryInspectorFacts rows={displayFacts} />}
    {view === "comparison" && sphere && displayMesh && <SphereMeshComparison mesh={displayMesh}
      sphere={sphere} scale={scale} invariants={invariants} resolution={resolution} onResolution={onResolution} />}
  </GeometryInspectorSection>;
}
