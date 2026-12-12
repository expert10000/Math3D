import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isWolframTorusInput, torusReferenceCurvature, torusReferenceMeasurements, TORUS_MAX_RADIUS, type WolframTorusRuntime } from "@math3d/core/wolframTorusContract";
import { SurfaceViewer, type OverlayPolylineGroup } from "./SurfaceViewer";
import { createTorusSource, sampleScientificComputationTorus, torusExpressions, torusPrincipalCurvaturesAtRing, torusRingAngle, TORUS_CURVATURE_FIELDS, TORUS_MAJOR_SEGMENTS, type TorusCurvatureField, type TorusSource } from "../journeys/scientificComputationTorus";
import { currentTorusRecord, loadTorusInvestigation, retainTorusRecord, startWolframTorus, storeTorusInvestigation, type TorusInvestigation } from "../journeys/runWolframTorus";
import { colorFromPalette, getAutoRange } from "../math/colorMaps";
import { TorusCurvatureProfile } from "./TorusCurvatureProfile";
import { WolframTorusChecks, WolframTorusPanel, WolframTorusRecordPanel, type WolframTorusRunState } from "./WolframTorusPanel";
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
type Props = {
  view: ScientificComputationView;
  nativeTools: boolean;
  onViewChange: (view: ScientificComputationView) => void;
  onOpenModule: (view: ScientificComputationView, source: TorusSource, v: number, curvature: TorusCurvatureField) => void;
  onReturnFromModule: () => void;
  onExit: () => void;
};

export function ScientificComputationWorkspace({ view, nativeTools, onViewChange, onOpenModule, onReturnFromModule, onExit }: Props) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [curvature, setCurvature] = useState<TorusCurvatureField>("K");
  const [wireframe, setWireframe] = useState(false);
  const [ring, setRing] = useState(0);
  const [wolframState, setWolframState] = useState<WolframTorusRunState>({ phase: "idle" });
  const [runtime, setRuntime] = useState<WolframTorusRuntime | null>(null);
  const [investigation, setInvestigation] = useState(loadTorusInvestigation);
  const [persisted, setPersisted] = useState(investigation.records.length > 0);
  const investigationRef = useRef(investigation);
  const { source } = investigation;
  const { major, minor, sampleCount } = source.input;
  const [majorDraft, setMajorDraft] = useState(String(major));
  const [minorDraft, setMinorDraft] = useState(String(minor));
  const draftInput = { major: Number(majorDraft), minor: Number(minorDraft), sampleCount };
  const draftValid = /^\d{1,2}$/.test(majorDraft) && /^\d{1,2}$/.test(minorDraft) && isWolframTorusInput(draftInput);
  const radiiChanged = draftInput.major !== major || draftInput.minor !== minor;
  const mesh = useMemo(() => sampleScientificComputationTorus(source.input), [source.input]);
  const expressions = useMemo(() => torusExpressions(source.input), [source.input]);
  const job = useRef<{ handle: ReturnType<typeof startWolframTorus>; cancelled: boolean } | null>(null);
  const checkSequence = useRef(0);
  const checked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const checkEngine = useCallback(async () => {
    checked.current = true;
    const check = ++checkSequence.current;
    const bridge = window.wolframTorus;
    setRuntime(null);
    setWolframState({ phase: "idle" });
    const status = bridge ? await bridge.status(true).catch(() => ({
      available: false, message: "Math3D could not check the local Wolfram kernel.",
    })) : { available: false, message: "Open the desktop development build to use a local Wolfram Engine." };
    if (checkSequence.current === check) setRuntime(status);
  }, []);
  useEffect(() => {
    if (phase === "compute" && !checked.current) void checkEngine();
  }, [checkEngine, phase]);
  useEffect(() => () => {
    checked.current = false;
    checkSequence.current++;
    job.current?.handle.cancel();
    job.current = null;
  }, []);

  function saveInvestigation(next: TorusInvestigation) {
    investigationRef.current = next;
    setInvestigation(next);
    setPersisted(storeTorusInvestigation(next));
  }

  function applyRadii() {
    if (!draftValid || !radiiChanged) return;
    const previous = investigationRef.current;
    const edited = createTorusSource(draftInput, previous.source.identity.revision + 1);
    saveInvestigation({ ...previous, source: edited });
    if (job.current) cancelTorus();
    else setWolframState({ phase: "idle" });
  }

  async function runTorus() {
    const bridge = window.wolframTorus;
    if (!bridge || !runtime?.available || job.current) return;
    const submittedSource = investigationRef.current.source;
    const running = { handle: startWolframTorus(bridge, submittedSource), cancelled: false };
    job.current = running;
    setWolframState({ phase: "running" });
    try {
      const reply = await running.handle.result;
      if (job.current !== running) return;
      if (investigationRef.current.source !== submittedSource) return;
      if (running.cancelled) setWolframState({ phase: "cancelled" });
      else if (reply.ok) {
        saveInvestigation(retainTorusRecord(investigationRef.current, running.handle.record(reply.result)));
        setWolframState({ phase: "idle" });
      } else setWolframState({ phase: "failed", message: reply.message });
    } catch {
      if (job.current === running && investigationRef.current.source === submittedSource) {
        setWolframState({ phase: "failed", message: "The desktop Wolfram connection was interrupted." });
      }
    } finally {
      if (job.current === running) {
        job.current = null;
        if (investigationRef.current.source !== submittedSource) setWolframState({ phase: "superseded" });
      }
    }
  }

  function cancelTorus() {
    const running = job.current;
    if (!running || running.cancelled) return;
    running.cancelled = true;
    setWolframState({ phase: "cancelling" });
    running.handle.cancel();
  }

  function openSetup() {
    void window.wolframTorus?.openSetup().catch(() => {
      setWolframState({ phase: "failed", message: "Could not open the setup guide. Visit support.wolfram.com/46069." });
    });
  }

  const record = currentTorusRecord(investigation);
  const result = record?.result ?? null;
  const referenceSamples = useMemo(() => {
    const rings = Array.from({ length: source.input.sampleCount }, (_, index) => {
      const analytic = torusReferenceCurvature(source.input, torusRingAngle(source.input, index));
      const principal = torusPrincipalCurvaturesAtRing(source.input, index);
      return { K: principal.k2 === 0 ? 0 : analytic.gaussian, H: analytic.mean, ...principal };
    });
    return { K: rings.map(row => row.K), H: rings.map(row => row.H),
      k1: rings.map(row => row.k1), k2: rings.map(row => row.k2) };
  }, [source.input]);
  const wolframSamples = curvature === "K" ? result?.samples.gaussian :
    curvature === "H" ? result?.samples.mean : undefined;
  const values = wolframSamples ?? referenceSamples[curvature];
  const curvatureField = TORUS_CURVATURE_FIELDS[curvature];
  const paintedField = useMemo(() => {
    const range = curvature === "k1" ? { min: values[0], max: values[0] } :
      getAutoRange(values, curvature === "K" || curvature === "k2");
    const colors = new Float32Array(mesh.positions.length);
    values.forEach((value, ring) => {
      const color = colorFromPalette("blueWhiteRed", value, range);
      for (let point = 0; point < TORUS_MAJOR_SEGMENTS; point++) {
        color.toArray(colors, (ring * TORUS_MAJOR_SEGMENTS + point) * 3);
      }
    });
    return { range, colors };
  }, [curvature, mesh.positions.length, values]);
  const ringOverlay = useMemo<OverlayPolylineGroup[]>(() => {
    const angle = torusRingAngle(source.input, ring);
    // Offset along the analytic normal to keep the ring clear of the tessellated surface.
    const radial = major + (minor + .025) * Math.cos(angle);
    const elevation = (minor + .025) * Math.sin(angle);
    const points = Array.from({ length: TORUS_MAJOR_SEGMENTS + 1 }, (_, index) => {
      const u = 2 * Math.PI * index / TORUS_MAJOR_SEGMENTS;
      return { x: radial * Math.cos(u), y: radial * Math.sin(u), z: elevation };
    });
    return [{ lines: [points], color: 0x064c46, radiusWorld: .018 }];
  }, [ring, source.input, major, minor]);

  const viewName = view === "surface" ? "Surface" : "Mesh";
  const reference = torusReferenceMeasurements(source.input);
  const prerequisiteRows = phase === "verify" && !result ? [
    ["Outer equator K", Number(reference.outer.toPrecision(10))],
    ["Inner equator K", Number(reference.inner.toPrecision(10))],
    ["Integrated Gaussian curvature", reference.total],
    ["Surface area", Number(reference.area.toPrecision(10))],
  ] : [
    ["Radii", `R = ${major}, r = ${minor}`],
    ["Parameter domain", "u, v ∈ [0, 2π), periodic in both directions"],
    ["Coordinates", `(${expressions.x}, ${expressions.y}, ${expressions.z})`],
    ["Orientation", "Outward normal"],
  ];
  const showField = phase !== "setup";
  const activeModule = view === "surface" ? "Surfaces" : "Mesh";

  return <section id="scientific-computation-workspace" data-native-tools={nativeTools ? view : undefined}
    aria-labelledby="scientific-computation-heading">
    <div className="scientific-computation-flow-header" data-testid="scientific-computation-flow">
      <div className="scientific-computation-title-row">
        <div><h2 id="scientific-computation-heading" ref={heading} tabIndex={-1}>Scientific Computation</h2>
          <p>Torus curvature · R = {major}, r = {minor} · Revision {source.identity.revision}{nativeTools && ` · ${activeModule} working copy`}</p></div>
        <button type="button" onClick={nativeTools ? onReturnFromModule : onExit}>
          {nativeTools ? "Back to torus journey" : "Exit Scientific Computation"}
        </button>
      </div>
      <nav aria-label="Scientific Computation flow" className="scientific-computation-phases">
        {phases.map(item => <button key={item.id} type="button"
          aria-current={phase === item.id ? "step" : undefined} onClick={() => {
            if (nativeTools) onReturnFromModule();
            setPhase(item.id);
          }}>{item.label}</button>)}
      </nav>
    </div>
    {!nativeTools && <div className="scientific-computation-content">
      <div className="scientific-computation-view">
        <nav className="scientific-computation-views" aria-label="Scientific Computation views">
          {views.map(item => <button key={item.id} type="button"
            aria-pressed={item.id === view} onClick={() => onViewChange(item.id)}>{item.label}</button>)}
          {view === "mesh" && <label><input type="checkbox" checked={wireframe}
            onChange={event => setWireframe(event.target.checked)} /> Wireframe</label>}
          <button type="button" className="torus-open-module"
            onClick={() => onOpenModule(view, source, torusRingAngle(source.input, ring), curvature)}>
            Open in {activeModule} <span aria-hidden="true">↗</span>
          </button>
        </nav>
        <div className="scientific-computation-viewport" aria-label={`Torus ${viewName} viewer`}>
          <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={mesh} surfaceMeshFallbackMode="none"
            surfaceMeshColors={showField ? paintedField.colors : null}
            overlayPolylineGroups={showField ? ringOverlay : null}
            lightPreset="neutral" wireframe={view === "mesh" && wireframe} showOverlayControls={false} />
        </div>
        {showField && <div className="wolfram-torus-legend" aria-label={wolframSamples ? "Wolfram curvature scale" : "Reference curvature scale"}>
          <div className="torus-field-controls" role="group" aria-label="Curvature field">
            {(Object.keys(TORUS_CURVATURE_FIELDS) as TorusCurvatureField[]).map(field => <button key={field}
              type="button" aria-pressed={curvature === field} onClick={() => setCurvature(field)}>
              {TORUS_CURVATURE_FIELDS[field].label}
            </button>)}
          </div>
          <p>{wolframSamples && result ? `Wolfram Engine ${result.version}` : "Math3D analytic reference"} · {curvatureField.label}</p>
          {curvature === "k1" ? <p>Constant at {Number(paintedField.range.min.toPrecision(4))} in inverse model units.</p> : <>
            <div className="wolfram-torus-legend-scale" />
            <div className="wolfram-torus-legend-values"><span>{Number(paintedField.range.min.toPrecision(4))}</span>
              <span>{Number(((paintedField.range.min + paintedField.range.max) / 2).toPrecision(4))}</span>
              <span>{Number(paintedField.range.max.toPrecision(4))}</span></div>
            <p>{curvature === "K" ? "Inverse squared model units · scale centered at zero" :
              curvature === "k2" ? "Inverse model units · scale centered at zero" : "Inverse model units · sampled range"}</p>
          </>}
        </div>}
      </div>
      <aside className="scientific-computation-inspector" aria-label="Scientific Computation task">
        {phase === "setup" && <>
          <h3>Parametric torus</h3>
          <form className="torus-radii-form" onSubmit={event => {
            event.preventDefault();
            applyRadii();
          }}>
            <p id="torus-radii-guide">Use whole numbers with 1 ≤ r &lt; R ≤ {TORUS_MAX_RADIUS} in model units.</p>
            <label>Major radius R
              <input inputMode="numeric" value={majorDraft} onChange={event => setMajorDraft(event.target.value)}
                aria-invalid={!draftValid} aria-describedby="torus-radii-guide" />
            </label>
            <label>Minor radius r
              <input inputMode="numeric" value={minorDraft} onChange={event => setMinorDraft(event.target.value)}
                aria-invalid={!draftValid} aria-describedby="torus-radii-guide" />
            </label>
            {!draftValid && <p role="alert">Enter valid major and minor radii to update the torus.</p>}
            <button type="submit" disabled={!draftValid || !radiiChanged}>Apply radii</button>
          </form>
        </>}
        {phase === "compute" && <>
          <WolframTorusPanel state={wolframState} record={record} runtime={runtime}
            onRun={() => void runTorus()} onCancel={cancelTorus} onCheck={() => void checkEngine()}
            onSetup={window.wolframTorus ? openSetup : undefined}
            onExplore={() => setPhase("explore")} />
          <TorusExactReference />
        </>}
        {phase === "explore" && <>
          <h3>{view === "surface" ? "Surface curvature" : "Sampled torus mesh"}</h3>
          <TorusCurvatureProfile values={values} range={paintedField.range} field={curvature} ring={ring} onRingChange={setRing} />
          {!result && <button type="button" onClick={() => setPhase("compute")}>Compute with Wolfram</button>}
          {view === "mesh" && <p>{mesh.positions.length / 3} vertices · {(mesh.indices?.length ?? 0) / 3} triangles</p>}
        </>}
        {phase === "verify" && (result ? <section className="wolfram-torus-panel" aria-labelledby="wolfram-verify-heading">
          <h3 id="wolfram-verify-heading">Verify the torus result</h3>
          <p>Wolfram Engine {result.version} · {result.input.sampleCount} rings checked · absolute tolerance 10⁻¹⁰</p>
          <WolframTorusChecks result={result} />
        </section> : <h3>Analytic reference values</h3>)}
        {phase === "record" && <WolframTorusRecordPanel records={investigation.records} current={record}
          persisted={persisted} onCompute={() => setPhase("compute")} />}
        {(phase === "setup" || (phase === "verify" && !result)) && <dl>{prerequisiteRows.map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      </aside>
    </div>}
  </section>;
}

function TorusExactReference() {
  return <section className="torus-exact-reference" aria-labelledby="torus-reference-heading">
    <h3 id="torus-reference-heading">Exact formulas for the outward normal</h3>
    <p>Write ρ = R + r cos(v), where v is the angle around the tube.</p>
    <dl>
      <div><dt>First fundamental form</dt><dd>I = diag(ρ², r²)</dd></div>
      <div><dt>Second fundamental form</dt><dd>II = diag(ρ cos(v), r)</dd></div>
      <div><dt>Principal curvatures</dt><dd>k₁ = 1/r, k₂ = cos(v)/ρ</dd></div>
      <div><dt>Gaussian and mean curvature</dt><dd>K = k₁k₂, H = (k₁ + k₂)/2</dd></div>
    </dl>
    <p>The color map uses numeric samples on 24 rings and interpolates between them.</p>
  </section>;
}
