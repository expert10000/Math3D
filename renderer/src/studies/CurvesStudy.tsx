import { useMemo, useState } from "react";
import type { AnyCurve } from "@math3d/core";
import { CurveViewer, type CurveViewerGlyph } from "../components/CurveViewer";
import { SurfaceViewer } from "../components/SurfaceViewer";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveMeshSettings } from "../curveAnalysis/curveMesh";
import { captureCurveReportSource } from "../curveAnalysis/curveReportSource";
import { analyzeCurveContacts } from "../curveAnalysis/curveNumericalWorkflows";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { buildGuidedCurveSweep, curveProfile, curveStudy, curveStudyProbe, frameQuality, integratedCurveProfile, recordedChordProbe, recordedStations } from "./curveStudy";
import { scenePolylinePath } from "../curveAnalysis/curveScene";
import { ProfilePlot, readout } from "./ProfilePlot";
import { Measures, StudyDialog, StudyRange } from "./StudyDialog";
import type { LinkedProfile } from "./studyProfile";
import { studySnapshotSource, type GuidedStudyEvidence } from "./guidedStudyEvidence";
import SweepWorker from "../workers/guidedCurveSweepWorker.ts?worker";
import type { GuidedCurveSweepRequest } from "../workers/guidedCurveSweepWorker";
import { useStudyJob } from "./useStudyJob";

type TimedStudy<T> = { value: T; elapsedMs: number; error?: never } | { error: string; value?: never; elapsedMs?: never };

function timedStudy<T>(compute: () => T): TimedStudy<T> {
  const start = performance.now();
  try { return { value: compute(), elapsedMs: performance.now() - start }; }
  catch (error) { return { error: (error as Error).message }; }
}

const examples = [
  ["circle2d", "Unit circle"], ["helix3d", "Circular helix"], ["semicubicalCusp", "Semicubical cusp"],
  ["lissajous2d", "Lissajous"], ["bezierCubic", "Cubic Bézier"], ["bSplineDemo", "B-spline"],
];
const steps = ["Differential fields", "Frames & contacts", "Sweep", "Arc integrals"];
const hints = [
  "Move the station or change the sample count. Compare curvature and torsion with the reference where available.",
  "Inspect the moving frame. A zero tangent interrupts transport. Look for possible self-intersections.",
  "Preview the actual triangles, then send a snapshot to Mesh for quality and solid checks.",
  "Move along the curve by distance and inspect the accumulated curvature and signed torsion at each station.",
];

export function CurvesStudy({ curve, definition, preset, choose, probe: incomingProbe, pick: onProbeChange, publish, mesh, journey, geometry, workspace, close, initialStep = 0, initialDivisions = 96 }: {
  initialStep?: number;
  initialDivisions?: number;
  journey?: (value: SurfaceMeshData) => void;
  geometry: (value: SurfaceMeshData) => void;
  curve: AnyCurve | null; definition: CanonicalCurveDefinition; preset?: string;
  choose: (id: string) => void; probe: number; pick: (u: number) => void;
  publish: (profile: LinkedProfile) => void; mesh: (value: SurfaceMeshData) => void;
  workspace: (tab: "scene" | "definition" | "curvemesh" | "derived" | "analysis") => void; close: () => void;
}) {
  const [step, setStep] = useState(initialStep), [divisions, setDivisions] = useState(initialDivisions);
  const [frameScale, setFrameScale] = useState(.32), [frameCount, setFrameCount] = useState(12);
  const [frame, setFrame] = useState<"frenet" | "bishop">("bishop");
  const [radius, setRadius] = useState(.08), [sides, setSides] = useState(12);
  const [ribbon, setRibbon] = useState(false), [comb, setComb] = useState(false);
  const [showCircle, setShowCircle] = useState(false);
  const [tolerance, setTolerance] = useState(1e-4), [error, setError] = useState("");
  const [picked, setPicked] = useState<{ source: string; incoming: number; value: number } | null>(null);
  const probe = picked?.source === definition.fingerprint && picked.incoming === incomingProbe ? picked.value : incomingProbe;
  const pick = (value: number) => {
    setPicked({ source: definition.fingerprint, incoming: incomingProbe, value });
    onProbeChange(value);
  };
  const unit = definition.units.position;
  const recorded = useMemo(() => {
    if (curve || definition.representation !== "polyline") return null;
    return timedStudy(() => recordedStations(scenePolylinePath(definition), definition.domain.closed));
  }, [curve, definition]);
  const study = useMemo<TimedStudy<ReturnType<typeof curveStudy>>>(() => {
    if (!curve) return { error: "This source has no active evaluator. Select an example or edit its definition." };
    return timedStudy(() => curveStudy(curve, divisions, preset));
  }, [curve, divisions, preset]);
  const result = study.value, rows = result?.field.points;
  const profile = useMemo(() => result && (step === 3 ? integratedCurveProfile : curveProfile)(result, definition.fingerprint, unit),
    [result, definition.fingerprint, unit, step]);
  const index = rows?.reduce((best, row, i) =>
    Math.abs(row.normalizedParameter - probe) < Math.abs(rows[best].normalizedParameter - probe) ? i : best, 0) ?? 0;
  const point = rows?.[index];
  const betweenStations = !!point && Math.abs(point.normalizedParameter - probe) > 16 * Number.EPSILON;
  const retainedProbe = useMemo(() => curve && betweenStations ? curveStudyProbe(curve, probe) : null,
    [curve, betweenStations, probe]);
  const circle = point?.evidence.osculatingCircle;
  const glyphs = useMemo(() => rows?.map((row): CurveViewerGlyph => ({
    point: row.position, tangent: row.tangent,
    normal: frame === "bishop" ? row.bishopNormal : row.frenetNormal,
    binormal: frame === "bishop" ? row.bishopBinormal : row.frenetBinormal,
  })), [rows, frame]);
  const frameGlyphs = useMemo(() => glyphs?.filter((_, i) => i % Math.ceil(glyphs.length / frameCount) === 0),
    [glyphs, frameCount]);
  const markers = useMemo(() => result?.singular.map(i => ({ point: result.samples[i], color: 0xc2410c })),
    [result]);
  const curvatureComb = useMemo(() => comb ? rows?.flatMap(row => row.evidence.curvatureComb ? [row.evidence.curvatureComb] : []) : undefined,
    [comb, rows]);
  const triad = frameQuality(glyphs?.[index]);
  const contacts = useMemo(() => {
    if (step !== 1 || !curve || curve.kind === "polyline") return null;
    return timedStudy(() => analyzeCurveContacts(curve, curve, { mode: "self", tolerance, budget: 257 }));
  }, [curve, step, tolerance]);
  const evaluator = useMemo(() => {
    if (definition.representation === "polyline" && (recorded?.value || curve?.kind === "polyline"))
      return { kind: "definition", definition } as const;
    if (!curve) return null;
    try { return captureCurveReportSource(curve, []); }
    catch { return null; }
  }, [curve, definition, recorded?.value]);
  const sweepBlocked = step === 2 && !!curve && curve.kind !== "polyline" && !!result?.singular.length;
  const sweepSettings = useMemo<Partial<CurveMeshSettings> | null>(() => step === 2 && (result || recorded?.value) && !sweepBlocked ? {
    longitudinalResolution: divisions, radialResolution: sides, framePolicy: definition.representation === "polyline" ? "bishop" : frame, tubeRadius: radius,
    ribbonWidth: 2 * radius, outputMode: ribbon ? "ribbon" : "tube",
  } : null, [step, result, recorded?.value, sweepBlocked, divisions, sides, frame, definition.representation, radius, ribbon]);
  const sweepRequest = useMemo<GuidedCurveSweepRequest | null>(() => evaluator && sweepSettings
    ? { definition, evaluator, settings: sweepSettings } : null, [definition, evaluator, sweepSettings]);
  const sweepJob = useStudyJob<ReturnType<typeof buildGuidedCurveSweep>>(SweepWorker, sweepRequest);
  const localSweep = useMemo(() => curve && !evaluator && sweepSettings
    ? timedStudy(() => buildGuidedCurveSweep(curve, definition, sweepSettings)) : null,
  [curve, definition, evaluator, sweepSettings]);
  const sweepSource = sweepJob.result?.payload.identity;
  const staleSweep = sweepSource && (sweepSource.sourceCurveFingerprint !== definition.fingerprint ||
    sweepSource.sourceCurveRevision !== definition.identity.curveRevision);
  const sweep = staleSweep ? undefined : sweepJob.result ?? localSweep?.value;
  const sweepProgress = sweepJob.pending ? <div className="study-actions"><p role="status">Building sweep…</p>
    <button onClick={sweepJob.cancel}>Cancel sweep</button></div> : sweepJob.cancelled ? <div className="study-actions">
    <p role="status">Sweep cancelled.</p><button onClick={sweepJob.retry}>Rebuild sweep</button></div> : null;
  const select = (i: number) => { if (rows?.[i]) pick(rows[i].normalizedParameter); };
  const sourceEvidence = () => studySnapshotSource(`curve:${definition.identity.curveId}`, definition.fingerprint,
    Math.max(1, definition.identity.curveRevision));
  if (recorded?.value) {
    const { points, distances, turns, total, fractions } = recorded.value;
    const station = fractions.reduce((best, u, i) => Math.abs(u - probe) < Math.abs(fractions[best] - probe) ? i : best, 0);
    const exact = recordedChordProbe(recorded.value, probe);
    const turning: LinkedProfile = {
      source: "Curves", revisionKey: definition.fingerprint, initial: station, locations: fractions,
      axis: "s (" + unit + ")", unit: "deg", x: distances,
      series: [{ label: "Turning angle", values: turns, color: "#00695f", pointsOnly: true }],
    };
    const visit = (i: number) => pick(fractions[i]);
    return <StudyDialog module="Curves" title="Recorded path" steps={["Vertex probe", "Turning angles", "Recorded sweep"]}
      index={Math.min(step, 2)} change={setStep} close={close}
      hint="Inspect the original vertices by distance. A corner angle measures a change in chord direction. Smooth curvature and torsion are unavailable."
      report={{ source: definition.identity, fingerprint: definition.fingerprint, units: definition.units, points, total, turning,
        probe: { fraction: probe, ...exact }, ...(sweep && { sweep: sweep.payload.identity, faces: sweep.payload.faceCount }) }}
      evidence={() => ({ source: sourceEvidence(), status: "numerical", method: "measured chords and vertex turning angles",
        settings: { closed: definition.domain.closed, station, sourceRevision: definition.identity.curveRevision },
        coverage: { points: points.length, pointBudget: 10000, definedTurns: turns.filter(value => value !== null).length },
        coordinateFrame: definition.coordinateSystem, units: { ...definition.units, angle: "deg" },
        warnings: [...definition.warnings, "Vertex turns do not imply smooth curvature or torsion."], elapsedMs: recorded.elapsedMs })}
      controls={<>
        <StudyRange label="Vertex" min={1} max={points.length} value={station + 1} change={i => visit(i - 1)} />
        <StudyRange label="Distance along path (%)" min={0} max={100} step={.1} value={100 * probe} change={value => pick(value / 100)} />
        <button onClick={() => { visit(station); workspace("analysis"); }}>Inspect vertex in Curves</button>
        {Math.abs(fractions[station] - probe) > 16 * Number.EPSILON &&
          <button onClick={() => workspace("analysis")}>Return to exact Curves probe</button>}
        <button onClick={() => workspace("curvemesh")}>CurveMesh tools</button>
        {step === 2 && <>
          <label><input type="checkbox" checked={ribbon} onChange={event => setRibbon(event.target.checked)} />Ribbon</label>
          <StudyRange label={ribbon ? "Half width" : "Tube radius"} min={.01} max={.5} step={.01} value={radius} change={setRadius} />
          {!ribbon && <StudyRange label="Sides" min={4} max={48} value={sides} change={setSides} />}
        </>}
        <button className="primary" disabled={!turns.some(v => v !== null)}
          onClick={() => { try { publish(turning); } catch (e) { setError((e as Error).message); } }}>Plot turns in Graph</button>
      </>}>
      <h3>{definition.identity.label}</h3>
      {(sweepJob.error || error) && <div role="alert">{sweepJob.error || error}</div>}
      {sweepProgress}
      <Measures values={[["Segments", points.length - 1], ["Length", readout(total)], ["Distance s", readout(distances[station])],
        ["Turn (°)", readout(turns[station])], ["Probe distance", readout(exact.distance)],
        ["Probe position", [exact.point.x,exact.point.y,exact.point.z].map(v => readout(v, 4)).join(", ")]]} />
      <div className="study-canvas">{sweep ? <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={sweep.mesh}
        colorMode="solid" showOverlayControls={false} wireframe /> : <CurveViewer samples={points} dimension={definition.dimension}
        probeGlyph={{ point: exact.point }} onSelectSample={visit} closed={definition.domain.closed} />}</div>
      {step === 2 && <><p>Bishop transport uses chord bisectors. Sampling can pass across a corner. Inspect the snapshot in Mesh for solid checks.</p>
        {sweep && <><Measures values={[["Triangles", sweep.payload.faceCount], ["Source mapping", sweep.payload.correspondence.state]]} />
          <button className="primary" onClick={() => mesh(sweep.mesh)}>Open snapshot in Mesh</button></>}
      </>}
      {step === 1 && <><ProfilePlot label="Turning angles" profile={turning} index={station} onPick={visit} />
        <p>Open endpoints and zero-length edges have no defined turn. A closed path repeats the seam at its total length.</p></>}
    </StudyDialog>;
  }
  const problem = recorded?.error || study.error || (sweepBlocked && "Resolve singular stations before sweeping.") ||
    (staleSweep && "The sweep returned a different source revision.") || sweepJob.error || localSweep?.error || contacts?.error || error;
  const evidence = result && rows ? (): GuidedStudyEvidence => ({
    source: sourceEvidence(), status: problem || !result.completeLength || contacts?.value?.samplingLimited ? "heuristic" : "numerical",
    method: ["fixed-grid differential fields", "moving frames and sampled contacts", "transported indexed sweep",
      "trapezoids on chord length"][step],
    coordinateFrame: definition.coordinateSystem, units: definition.units,
    settings: { divisions, frame, station: index, sourceRevision: definition.identity.curveRevision,
      domain: { min: definition.domain.min, max: definition.domain.max, closed: definition.domain.closed },
      derivativeSource: result.field.provenance.derivativeSource,
      speedTolerance: result.field.provenance.regularityTolerance, curvatureTolerance: result.field.provenance.curvatureTolerance,
      ...(contacts?.value && { contactBudget: 257 }), ...(sweep?.payload && { radius, sides, ribbon }) },
    coverage: { stations: rows.length, irregular: result.singular.length, completeChordLength: result.completeLength,
      ...(contacts?.value && { contactCoverage: contacts.value.coverageA, contactSamples: contacts.value.samplesA,
        contactSamplingLimited: contacts.value.samplingLimited }),
      ...(sweep?.payload && { generatedVertices: sweep.payload.vertexCount, generatedFaces: sweep.payload.faceCount }) },
    warnings: [...definition.warnings, ...result.field.warnings, ...(contacts?.value?.warnings ?? []),
      ...(sweep?.payload?.warnings ?? []), ...(problem ? [problem] : [])],
    elapsedMs: (study.elapsedMs ?? 0) + (contacts?.elapsedMs ?? 0) + (localSweep?.elapsedMs ?? sweepJob.elapsedMs),
    ...(contacts?.value && { tolerance: { absolute: contacts.value.tolerance } }),
  }) : undefined;
  return <StudyDialog module="Curves" title="Curve geometry" steps={steps} index={step} change={setStep}
    close={close} hint={hints[step]} report={result && !(step === 2 && (sweepJob.pending || sweepJob.cancelled)) ? {
      source: definition.identity, fingerprint: definition.fingerprint, units: definition.units, divisions, frame,
      frameQuality: triad, selectedIndex: index, ...(step === 3 && { quadrature: "trapezoids on chord length" }),
      provenance: result.field.provenance, selected: point, profile, singular: result.singular,
      length: result.completeLength ? result.length : null, measuredChordLength: result.length,
      reference: result.reference, absoluteErrors: result.errors, warnings: result.field.warnings,
      selfContacts: contacts?.value, sweep: sweep?.payload?.identity, issue: problem,
    } : undefined} evidence={evidence}
    controls={<>
      <label>Curve source<select value={examples.some(([id]) => preset === id) ? preset : ""}
        onChange={e => { if (e.target.value) { setPicked(null); choose(e.target.value); setError(""); } }}>
        <option value="" disabled>{curve?.name ?? "Select an example"}</option>
        {examples.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      <StudyRange label="Intervals" min={16} max={256} step={8} value={divisions} change={setDivisions} />
      <label>Moving frame<select value={frame} onChange={e => setFrame(e.target.value as typeof frame)}>
        <option value="bishop">Bishop transport</option><option value="frenet">Frenet–Serret</option>
      </select></label>
      {step !== 2 && <label><input type="checkbox" checked={comb} onChange={e => setComb(e.target.checked)} />Curvature comb</label>}
      {step === 1 && <>
        <StudyRange label="Frame scale" min={.08} max={1.2} step={.04} value={frameScale} change={setFrameScale} />
        <StudyRange label="Frame count" min={2} max={32} value={frameCount} change={setFrameCount} />
        <label><input type="checkbox" checked={showCircle} onChange={e => setShowCircle(e.target.checked)} />Osculating circle</label>
      </>}
      {step === 3 && rows && result && result.length > 0 && <StudyRange label="Distance along curve (%)"
        min={0} max={100} step={.1} value={Number((100 * rows[index].arcLength / result.length).toFixed(1))}
        change={value => {
          const goal = value * result.length / 100;
          select(rows.reduce((best, p, i) => Math.abs(p.arcLength - goal) < Math.abs(rows[best].arcLength - goal) ? i : best, 0));
        }} />}
      {step === 1 && <label>Contact tolerance<select value={tolerance} onChange={e => setTolerance(+e.target.value)}>
        {[.001,.0001,.00001,.000001].map(v => <option key={v}>{v}</option>)}
      </select></label>}
      {step === 2 && <>
        <label><input type="checkbox" checked={ribbon} onChange={e => setRibbon(e.target.checked)} />Ribbon</label>
        <StudyRange label={ribbon ? "Half width" : "Tube radius"} min={.01} max={.5} step={.01} value={radius} change={setRadius} />
        {!ribbon && <StudyRange label="Sides" min={4} max={48} value={sides} change={setSides} />}
      </>}
      <button onClick={() => workspace("definition")}>Edit source / spline</button>
      <button disabled={!point} onClick={() => { select(index); workspace("analysis"); }}>Inspect station in Curves</button>
      {betweenStations && <button onClick={() => workspace("analysis")}>Return to exact Curves probe</button>}
      <button onClick={() => workspace(step === 1 ? "scene" : "curvemesh")}>{step === 1 ? "Pair intersections" : "CurveMesh tools"}</button>
    </>}>
    {problem && <div role="alert">{problem}</div>}
    {sweepProgress}
    {curve && result && point && rows && profile && <>
      <h3>{curve.name} · {definition.representation} · r{definition.identity.curveRevision}</h3>
      <Measures values={[
        ["Parameter t", readout(point.t)], ["Chord length s", readout(point.arcLength)], ["Speed", readout(point.speed)],
        ["Curvature κ", readout(point.curvature)], ["Torsion τ", readout(point.torsion)], ["Frenet frame", point.frenetDefined ? "Defined" : "Undefined"],
      ]} />
      {retainedProbe && <Measures values={[["Retained probe t", readout(retainedProbe.t, 12)],
        ["Probe curvature κ", readout(retainedProbe.curvature)], ["Probe torsion τ", readout(retainedProbe.torsion)]]} />}
      <div className="study-canvas">
        {sweep ? <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={sweep.mesh} colorMode="solid"
          showOverlayControls={false} wireframe /> : <CurveViewer samples={result.samples} dimension={curve.dimension}
          closed={curve.domain.closed} frameGlyphs={frameGlyphs}
          probeGlyph={retainedProbe ? { point: retainedProbe.position, tangent: retainedProbe.tangent } : glyphs?.[index]}
          showTangent showNormal showBinormal frameScale={frameScale} onSelectSample={select}
          osculatingCircle={step === 1 && showCircle ? circle : null}
          analysisMarkers={markers} curvatureComb={curvatureComb} />}
      </div>
      {step === 2 && sweep && <>
        <Measures values={[["Vertices", sweep.payload.vertexCount], ["Triangles", sweep.payload.faceCount],
          ["Source mapping", sweep.payload.correspondence.state]]} />
        <p>{sweep.payload.warnings.join(" ")} The preview has no solid qualification.</p>
        {journey && <button onClick={() => {
          try { journey(sweep.mesh); } catch (e) { setError((e as Error).message); }
        }}>Start sweep Journey</button>}
        <button className="primary" onClick={() => mesh(sweep.mesh)}>Open snapshot in Mesh</button>
        <button onClick={() => {
          try { geometry(sweep.mesh); } catch (e) { setError((e as Error).message); }
        }}>Save sweep in Geometry</button>
      </>}
      {step !== 2 && <>
        <ProfilePlot label="Curve station" profile={profile} index={index} onPick={select} />
        {step === 3 && <>
          <Measures values={[["∫ κ ds (rad)", readout(profile.series[0].values[index])],
            ["∫ τ ds (rad)", readout(profile.series[1].values[index])],
            ["Total curvature (rad)", readout(profile.series[0].values.at(-1))],
            ["Total signed torsion (rad)", readout(profile.series[1].values.at(-1))]]} />
          <p>Trapezoidal estimates use sampled chord lengths. A gap stops the corresponding integral.
            Increase the interval count to check sensitivity to the grid.</p>
        </>}
        <p>{result.field.provenance.derivativeSource} derivatives · {rows.length} stations ·
          {result.completeLength ? " chord length " : " measured chord length over available spans "} {readout(result.length)} {unit}.
          {" "}{result.singular.length} singular or invalid stations. Blank values indicate unavailable measurements.</p>
        {result.errors && <p>Maximum absolute error against the {preset === "circle2d" ? "unit circle" : "unit helix with rise 0.2 per radian"} ·
          {" "}κ {readout(result.errors.curvature, 3)} · τ {readout(result.errors.torsion, 3)} · total length {readout(result.errors.length, 3)}</p>}
        {step === 1 && <>
          {triad && <Measures values={[["Max |FᵀF − I|", readout(triad.residual, 4)], ["det F", readout(triad.determinant)]]} />}
          {showCircle && (circle
            ? <Measures values={[[`Osculating radius (${unit})`, readout(circle.radius)]]} />
            : <p role="status">No finite osculating circle at this station.</p>)}
          <h3>Frame at t = {readout(point.t)} · {point.regularity}</h3>
          <table><thead><tr><th>Axis</th><th>x</th><th>y</th><th>z</th></tr></thead><tbody>
            {(["tangent", "normal", "binormal"] as const).map(key => <tr key={key}><th>{key}</th>
              {(["x","y","z"] as const).map(axis => <td key={axis}>{readout(glyphs?.[index][key]?.[axis])}</td>)}</tr>)}
          </tbody></table>
          {contacts?.value ? <>
            <p>{contacts.value.contacts.length} self-contact candidates · {contacts.value.samplesA} samples
              {contacts.value.samplingLimited ? " · sample limit reached" : ""}. Finite sampling may miss crossings.</p>
            <div className="study-actions">{contacts.value.contacts.slice(0, 10).map((hit, i) =>
              <button key={i} onClick={() => pick((hit.tA - curve.domain.tMin) / (curve.domain.tMax - curve.domain.tMin))}>
                {hit.kind} · {readout(hit.tA, 4)} / {readout(hit.tB, 4)}</button>)}</div>
          </> : <p>Use the scene contact tools for recorded edges.</p>}
        </>}
        <div className="study-actions">
          <button className="primary" onClick={() => {
            try { publish({ ...profile, initial: index }); } catch (e) { setError((e as Error).message); }
          }}>{step === 3 ? "Plot arc integrals in Graph" : "Plot κ and τ in Graph"}</button>
          {result.singular.length > 0 && <button onClick={() => select(result.singular.find(i => i > index) ?? result.singular[0])}>Next singular station</button>}
        </div>
      </>}
    </>}
  </StudyDialog>;
}
