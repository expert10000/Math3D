import { useEffect, useRef, useState } from "react";
import { ParamSurfaceViewer } from "./ParamSurfaceViewer";
import { SurfaceViewer } from "./SurfaceViewer";
import { sampleScientificComputationTorus, TORUS_EXPRESSIONS, TORUS_PARAMETER_DOMAIN, TORUS_RADII } from "../journeys/scientificComputationTorus";
import "./scientificComputationWorkspace.css";

export type ScientificComputationView = "surface" | "mesh";
const views = [{ id: "surface", label: "Surface" }, { id: "mesh", label: "Mesh" }] as const;

const phases = [
  { id: "setup", label: "Set up" },
  { id: "compute", label: "Compute" },
  { id: "explore", label: "Explore" },
  { id: "verify", label: "Verify" },
  { id: "record", label: "Record" },
] as const;
type Phase = (typeof phases)[number]["id"];

const torusExample = {
  name: "Torus curvature",
  source: `R = ${TORUS_RADII.major}, r = ${TORUS_RADII.minor}`,
  steps: {
    setup: { title: "Parametric torus", rows: [
      ["Radii", `R = ${TORUS_RADII.major}, r = ${TORUS_RADII.minor}`],
      ["Parameter domain", "u, v ∈ [0, 2π), periodic in both directions"],
      ["Orientation", "Outward normal"],
    ] },
    compute: { title: "Exact reference formulas", rows: [
      ["First fundamental form", "diag((3 + cos v)², 1)"],
      ["Gaussian curvature", "K(v) = cos(v) / (3 + cos(v))"],
      ["Mean curvature", "H(v) = (3 + 2 cos(v)) / (2(3 + cos(v)))"],
    ] },
    verify: { title: "Analytic reference values", rows: [
      ["Outer equator", "K(0) = 1/4"],
      ["Inner equator", "K(π) = −1/2"],
      ["Integrated Gaussian curvature", "0"],
    ] },
    record: { title: "Investigation record preview", rows: [
      ["Source", "Torus curvature · R = 3, r = 1"],
      ["Evidence", "Reference formulas and sampled views"],
      ["Project retention", "Planned"],
    ] },
  } satisfies Record<Exclude<Phase, "explore">, { title: string; rows: readonly (readonly [string, string])[] }>,
};

type Props = {
  view: ScientificComputationView;
  onViewChange: (view: ScientificComputationView) => void;
  onExit: () => void;
};

export function ScientificComputationWorkspace({ view, onViewChange, onExit }: Props) {
  const [phase, setPhase] = useState<Phase>("explore");
  const [curvature, setCurvature] = useState<"K" | "H">("K");
  const [wireframe, setWireframe] = useState(true);
  const [mesh] = useState(sampleScientificComputationTorus);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const viewName = view === "surface" ? "Surface" : "Mesh";
  const step = phase === "explore" ? undefined : torusExample.steps[phase];

  return <section id="scientific-computation-workspace" aria-labelledby="scientific-computation-heading">
    <div className="scientific-computation-flow-header" data-testid="scientific-computation-flow">
      <div className="scientific-computation-title-row">
        <div><h2 id="scientific-computation-heading" ref={heading} tabIndex={-1}>Scientific Computation</h2>
          <p>{torusExample.name} · {torusExample.source}</p></div>
        <button type="button" onClick={onExit}>Exit Scientific Computation</button>
      </div>
      <nav aria-label="Scientific Computation flow" className="scientific-computation-phases">
        {phases.map(item => <button key={item.id} type="button"
          aria-current={phase === item.id ? "step" : undefined} onClick={() => setPhase(item.id)}>{item.label}</button>)}
      </nav>
    </div>
    <div className="scientific-computation-content">
      <div className="scientific-computation-view">
        <nav className="scientific-computation-views" aria-label="Scientific Computation views">
          {views.map(item => <button key={item.id} type="button"
            aria-pressed={item.id === view} onClick={() => onViewChange(item.id)}>{item.label}</button>)}
        </nav>
        <div className="scientific-computation-viewport" aria-label={`Torus ${viewName} viewer`}>
          {view === "surface" ? <ParamSurfaceViewer surfaceId="custom"
            customX={TORUS_EXPRESSIONS.x} customY={TORUS_EXPRESSIONS.y} customZ={TORUS_EXPRESSIONS.z}
            paramDomain={TORUS_PARAMETER_DOMAIN} paramResolution={48}
            curvatureDisplayScalar={phase === "explore" ? curvature : null} showOverlayControls={false} />
            : <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={mesh} surfaceMeshFallbackMode="none"
              wireframe={wireframe} showOverlayControls={false} />}
        </div>
      </div>
      <aside className="scientific-computation-inspector" aria-label="Scientific Computation task">
        <h3>{step?.title ?? (view === "surface" ? "Surface curvature" : "Sampled torus mesh")}</h3>
        {step ? <dl>{step.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          : view === "surface" ? <>
            <div role="group" aria-label="Curvature field">
              <button type="button" aria-pressed={curvature === "K"} onClick={() => setCurvature("K")}>Gaussian curvature</button>
              <button type="button" aria-pressed={curvature === "H"} onClick={() => setCurvature("H")}>Mean curvature</button>
            </div>
            <p>Math3D samples this field from the parametric surface. The Compute phase shows its exact reference formula.</p>
          </> : <>
            <label><input type="checkbox" checked={wireframe} onChange={event => setWireframe(event.target.checked)} /> Wireframe</label>
            <p>{mesh.positions.length / 3} vertices · {(mesh.indices?.length ?? 0) / 3} triangles</p>
            <p>Both parameter seams wrap to shared vertices. The mesh uses the same radii as the Surface view.</p>
          </>}
        {phase === "compute" && <p>Reference formulas are available here. Wolfram execution is planned.</p>}
      </aside>
    </div>
  </section>;
}
