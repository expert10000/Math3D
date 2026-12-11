import { useEffect, useMemo, useRef, useState } from "react";
import { ParamSurfaceViewer } from "./ParamSurfaceViewer";
import { SurfaceViewer } from "./SurfaceViewer";
import { sampleScientificComputationTorus, TORUS_EXPRESSIONS, TORUS_MAJOR_SEGMENTS, TORUS_PARAMETER_DOMAIN, TORUS_RADII } from "../journeys/scientificComputationTorus";
import { startWolframTorus } from "../journeys/runWolframTorus";
import { colorFromPalette, getAutoRange } from "../math/colorMaps";
import { WolframTorusChecks, WolframTorusPanel, type WolframTorusRunState } from "./WolframTorusPanel";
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
  } satisfies Record<Exclude<Phase, "compute" | "explore">, { title: string; rows: readonly (readonly [string, string])[] }>,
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
  const [wolframState, setWolframState] = useState<WolframTorusRunState>({ phase: "idle" });
  const [runtime, setRuntime] = useState({ available: false, message: "Checking WolframScript…" });
  const job = useRef<ReturnType<typeof startWolframTorus> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    let mounted = true;
    const bridge = window.wolframTorus;
    if (!bridge) setRuntime({ available: false, message: "Open the desktop development build to use a local Wolfram Engine." });
    else void bridge.status().then(status => { if (mounted) setRuntime(status); }, () => {
      if (mounted) setRuntime({ available: false, message: "Math3D could not check WolframScript." });
    });
    return () => {
      mounted = false;
      job.current?.cancel();
      job.current = null;
    };
  }, []);

  async function runTorus() {
    const bridge = window.wolframTorus;
    if (!bridge || job.current) return;
    const running = startWolframTorus(bridge);
    job.current = running;
    setWolframState({ phase: "running" });
    try {
      const reply = await running.result;
      if (job.current !== running) return;
      setWolframState(reply.ok ? { phase: "complete", result: reply.result } : { phase: "failed", message: reply.message });
    } catch {
      if (job.current === running) setWolframState({ phase: "failed", message: "The desktop Wolfram connection was interrupted." });
    } finally {
      if (job.current === running) job.current = null;
    }
  }

  const result = wolframState.phase === "complete" ? wolframState.result : null;
  const paintedField = useMemo(() => {
    if (!result) return null;
    const values = result.samples[curvature === "K" ? "gaussian" : "mean"];
    const range = getAutoRange(values, curvature === "K");
    const colors = new Float32Array(mesh.positions.length);
    values.forEach((value, ring) => {
      const color = colorFromPalette("blueWhiteRed", value, range);
      for (let point = 0; point < TORUS_MAJOR_SEGMENTS; point++) {
        color.toArray(colors, (ring * TORUS_MAJOR_SEGMENTS + point) * 3);
      }
    });
    return { range, colors };
  }, [curvature, mesh.positions.length, result]);

  const viewName = view === "surface" ? "Surface" : "Mesh";
  const step = phase === "explore" || phase === "compute" ? undefined : torusExample.steps[phase];
  const useWolframField = view === "surface" && phase === "explore" && paintedField !== null;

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
        {phase === "compute" ? <WolframTorusPanel state={wolframState} available={runtime.available} runtimeMessage={runtime.message}
          onRun={() => void runTorus()} onCancel={() => { setWolframState({ phase: "cancelling" }); job.current?.cancel(); }}
          onExplore={() => { onViewChange("surface"); setPhase("explore"); }} /> :
        <div className="scientific-computation-viewport" aria-label={`Torus ${viewName} viewer`}>
          {view === "surface" && !useWolframField ? <ParamSurfaceViewer surfaceId="custom"
            customX={TORUS_EXPRESSIONS.x} customY={TORUS_EXPRESSIONS.y} customZ={TORUS_EXPRESSIONS.z}
            paramDomain={TORUS_PARAMETER_DOMAIN} paramResolution={48}
            curvatureDisplayScalar={phase === "explore" ? curvature : null} showOverlayControls={false} />
            : <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={mesh} surfaceMeshFallbackMode="none"
              surfaceMeshColors={useWolframField ? paintedField.colors : null}
              wireframe={view === "mesh" && wireframe} showOverlayControls={false} />}
        </div>}
      </div>
      <aside className="scientific-computation-inspector" aria-label="Scientific Computation task">
        <h3>{phase === "compute" ? "Computation source" : step?.title ?? (view === "surface" ? "Surface curvature" : "Sampled torus mesh")}</h3>
        {phase === "compute" ? <dl>{torusExample.steps.setup.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          : phase === "verify" && result ? <WolframTorusChecks result={result} />
          : phase === "record" && result ? <dl><div><dt>Provider</dt><dd>Wolfram Engine {result.version}</dd></div>
            <div><dt>Source</dt><dd>{torusExample.source}</dd></div><div><dt>Retention</dt><dd>Results are available in this journey session.</dd></div></dl>
          : step ? <dl>{step.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          : view === "surface" ? <>
            <div role="group" aria-label="Curvature field">
              <button type="button" aria-pressed={curvature === "K"} onClick={() => setCurvature("K")}>Gaussian curvature</button>
              <button type="button" aria-pressed={curvature === "H"} onClick={() => setCurvature("H")}>Mean curvature</button>
            </div>
            {useWolframField ? <div className="wolfram-torus-legend" aria-label="Wolfram curvature scale">
              <p>Wolfram Engine {result?.version} · {curvature === "K" ? "Gaussian" : "Mean"} curvature</p>
              <div className="wolfram-torus-legend-scale" />
              <div className="wolfram-torus-legend-values"><span>{Number(paintedField.range.min.toPrecision(4))}</span>
                <span>{curvature === "K" ? "0" : ""}</span><span>{Number(paintedField.range.max.toPrecision(4))}</span></div>
            </div> : <p>Math3D numerical preview. Run Compute to display curvature samples from Wolfram.</p>}
          </> : <>
            <label><input type="checkbox" checked={wireframe} onChange={event => setWireframe(event.target.checked)} /> Wireframe</label>
            <p>{mesh.positions.length / 3} vertices · {(mesh.indices?.length ?? 0) / 3} triangles</p>
            <p>Both parameter seams wrap to shared vertices. The mesh uses the same radii as the Surface view.</p>
          </>}
      </aside>
    </div>
  </section>;
}
