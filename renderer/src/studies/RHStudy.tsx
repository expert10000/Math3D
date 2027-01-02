import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createRHManifest, createRHStudyReport, defaultRHStudy, normalizeRHStudy, readRHManifest, readRHStudyReport,
  RH_LOCAL_PRESETS, RH_MAX_TERMS, RH_STUDIES, rhCompareDomainGrids, rhDefaultFamily, rhExactReal, rhLocalPreset,
  readRHProofExplorerReference, rhProofExplorerLinks, rhStudyExpression, rhStudyRevision, validRHFamily,
  validRHCandidateSource, validRHPrecisionProbe, validRHPrecisionGrid, rhDiscrepancy,
  type Complex, type RHFieldSettings, type RHManifest, type RHSample, type RHStudyId, type RHStudyResult,
  type RHStudyRow, type RHStudyState,
} from "@math3d/core";
import { planeDownload } from "../graph2d/PlaneActions";
import Worker from "../workers/rhStudyWorker?worker";
import { Measures, StudyDialog } from "./StudyDialog";
import { ProfilePlot, readout } from "./ProfilePlot";
import { useStudyJob } from "./useStudyJob";
import { RHDomainPlot } from "./RHDomainPlot";
import { RHChapterLibrary } from "./RHChapterLibrary";
import { RHWorkspace } from "./RHWorkspace";
import { RHSurfaceView } from "./RHSurfaceView";
import type { RHFieldHandoff } from "./RHFieldExplorer";
import { exportRHProject, readRHProject } from "../projects/rhProject";
import { rhCurveHandoff } from "./rhHandoff";
import { rhPreparedScenes } from "./rhPreparedScenes";
import { RHContourInspector } from "./RHContourInspector";
import { RHAdvancedPanels } from "./RHAdvancedPanels";
import { RHLiveProviders } from "./RHLiveProviders";
import { RHTheoryNavigation } from "./RHTheoryNavigation";
import { RHPrecisionGridView } from "./RHPrecisionGridView";
import { RHCriticalLineProfile } from "./RHCriticalLineProfile";
import { RHResearchExperiments } from "./RHResearchExperiments";
import "./rhStudy.css";

const storageKey = "math3d.rh-lab.v1.";
const maxReportBytes = 12 * 1024 * 1024;
const colors = ["#2563aa", "#984422", "#1a7854", "#69449c"];
const familyColors = [...colors, "#845893", "#1a7587", "#a13453"];
const steps = ["Explore", "Inspect", "Report"];

function openStudy(id: RHStudyId) {
  try {
    const saved = normalizeRHStudy(JSON.parse(localStorage.getItem(storageKey + id) ?? "null"));
    if (saved?.id === id) return saved;
  } catch { /* A project can still be imported if automatic browser storage is unavailable. */ }
  return defaultRHStudy(id);
}

function Literal({ label, literal, change, slider }: {
  label: string; literal: string; change: (value: string) => void; slider?: [number, number, number];
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const valid = draft === null || rhExactReal(draft) !== null;
  const value = rhExactReal(literal)!.value;
  return <div className="rh-literal">
    <label>{label} <input value={draft ?? literal} maxLength={96} aria-invalid={!valid}
      onChange={event => {
        const next = event.target.value;
        setDraft(next);
        if (rhExactReal(next)) change(next);
      }} onBlur={() => setDraft(null)} /></label>
    {!valid && <small role="status">Enter a finite decimal or rational.</small>}
    {slider && value >= slider[0] && value <= slider[1] && <input type="range"
      aria-label={label + " slider"} min={slider[0]} max={slider[1]} step={slider[2]} value={value}
      onChange={event => { setDraft(null); change(event.target.value); }} />}
  </div>;
}

function IntegerInput({ label, value, min, max, change }: {
  label: string; value: number; min: number; max: number; change: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label>{label} <input type="number" value={draft ?? value} min={min} max={max}
    onChange={event => {
      const current = event.currentTarget;
      const next = current.valueAsNumber;
      setDraft(current.value);
      if (current.validity.valid && Number.isSafeInteger(next)) change(next);
    }} onBlur={() => setDraft(null)} /></label>;
}

function RHFamilyInput({ id, values, change }: {
  id: RHStudyId; values: readonly string[]; change: (values: readonly string[]) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const entries = draft?.split(",").map(value => value.trim());
  const valid = !entries || validRHFamily(id, entries);
  return <div className="rh-literal">
    <label>{id === "RH-S01" ? "Family exponents b" : "Family real parts σ"}
      <input value={draft ?? values.join(", ")} aria-invalid={!valid} maxLength={700}
        onChange={event => {
          const text = event.target.value, next = text.split(",").map(value => value.trim());
          setDraft(text);
          if (validRHFamily(id, next)) change(next);
        }} onBlur={() => setDraft(null)} /></label>
    {!valid && <small role="status">Enter up to seven distinct exact values separated by commas.</small>}
  </div>;
}

function component(sample: RHSample | undefined, field: "re" | "im" | "modulus" | "phase" | "unwrappedPhase") {
  if (sample?.status !== "ok") return null;
  return field === "re" || field === "im" ? sample.value[field] : sample[field];
}

function Plane({ rows, probe, predecessor, connect, pick }: {
  rows: readonly RHStudyRow[]; probe: RHStudyRow | null; predecessor: RHStudyRow | null;
  connect: boolean; pick: (row: RHStudyRow) => void;
}) {
  const arrowId = useId();
  const maximum = rows.reduce((bound, { sample }) =>
    sample.status === "ok" ? Math.max(bound, Math.abs(sample.value.re), Math.abs(sample.value.im)) : bound, 0);
  const bound = maximum || 1;
  const coords = (sample: RHSample) => sample.status === "ok"
    ? [200 + 173 * (sample.value.re / bound), 200 - 173 * (sample.value.im / bound)] : null;
  let path = "", reset = true;
  const dots = rows.map(row => {
    const point = coords(row.sample);
    if (!point) { reset = true; return null; }
    if (connect) path += (reset ? "M" : "L") + point.join(",");
    reset = false;
    return <circle key={row.key} cx={point[0]} cy={point[1]} r="2.7" fill={colors[0]}
      onClick={() => pick(row)} />;
  });
  const p = probe ? coords(probe.sample) : null, from = predecessor ? coords(predecessor.sample) : null;
  return <figure className="rh-plane">
    <figcaption>Argand plane · axes ±{readout(bound)}</figcaption>
    <svg viewBox="0 0 400 400" role="img" aria-label="Complex values on the Argand plane">
      <defs><marker id={arrowId} markerWidth="5" markerHeight="5" refX="5" refY="2.5" orient="auto">
        <path d="M0,0L5,2.5L0,5Z" fill={colors[1]} />
      </marker></defs>
      <path d="M12,200H386M200,12V386" stroke="currentColor" opacity=".35" />
      <text x="371" y="192">Re</text><text x="207" y="20">Im</text>
      {connect && <path d={path} fill="none" stroke={colors[0]} opacity=".4" />}
      {dots}
      {from && p && <path d={`M${from.join(",")}L${p.join(",")}`} stroke={colors[1]} strokeWidth="3"
        markerEnd={`url(#${arrowId})`} />}
      {p && <circle cx={p[0]} cy={p[1]} r="6" fill={colors[1]} stroke="white" pointerEvents="none" />}
    </svg>
  </figure>;
}

export default function RHStudy({ workspace = false, id, initialManifest, close, command, saveProject, canAttach, handoff, notebook, fieldExplorer, contour }: {
  workspace?: boolean; id: RHStudyId; close: () => void; command: (expression: string) => void;
  initialManifest?: RHManifest | null;
  saveProject?: (manifest: RHManifest, attach: boolean) => Promise<string>;
  canAttach?: boolean;
  handoff?: (view: "graph" | "curves", result: RHStudyResult, manifest: RHManifest) => void;
  notebook?: (source: string, manifest: RHManifest) => void;
  fieldExplorer?: (delivery: RHFieldHandoff) => void;
  contour?: (delivery: RHFieldHandoff) => void;
}) {
  const [state, setState] = useState(() => {
    if (!workspace || initialManifest) return initialManifest?.state ?? openStudy(id);
    try { const saved = readRHManifest(JSON.parse(localStorage.getItem("math3d.rh.workspace") ?? "null")); if (saved) return saved.state; } catch {}
    const base = defaultRHStudy("RH-S09");
    return { ...base, workspaceLayout:{count:2,left:210,right:286,primary:0}, view: "native" as const, surfaceVisible: true, field: { ...base.field!, centerIm: 18, width: 2.5, height: 24, size: 65 as const, candidates: true, mode: "re" as const } };
  });
  const [manifest, setManifest] = useState<RHManifest | null>(() => {
    if (workspace && !initialManifest) try { return readRHManifest(JSON.parse(localStorage.getItem("math3d.rh.workspace") ?? "null")); } catch {}
    return initialManifest ?? null;
  });
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [baseline, setBaseline] = useState<RHStudyResult["field"]>();
  const [viewGeneration, setViewGeneration] = useState(0);
  const showSurface = !!state.surfaceVisible;
  const [surfaceSource, setSurfaceSource] = useState<{ key: string; grid: NonNullable<RHStudyResult["field"]> }>();
  const upload = useRef<HTMLInputElement>(null);
  const importAttempt = useRef(0);
  const revision = rhStudyRevision(state);
  const request = useMemo(() => state, [revision, state.selected]);
  const job = useStudyJob<RHStudyResult>(Worker, request);
  const result = job.result;
  const comparisonField = useMemo(() => baseline && result?.field ? rhCompareDomainGrids(baseline, result.field) : undefined,
    [baseline, result?.field]);
  const probe = result?.probe ?? null;
  const study = RH_STUDIES[state.id];
  const boundManifest = manifest?.state.id === state.id ? manifest : null;
  const experiment = () => createRHManifest(state, boundManifest?.preset ?? null, boundManifest?.external);
  useEffect(() => {
    if (workspace) try { localStorage.setItem("math3d.rh.workspace", JSON.stringify(experiment())); } catch {}
  }, [workspace, state, boundManifest]);
  const externalLinks = boundManifest?.external ? rhProofExplorerLinks(boundManifest.external) : null;
  const expression = rhStudyExpression(state);
  const real = state.id === "RH-S01", power = state.id === "RH-S02";
  const convergence = state.id === "RH-S05", eta = state.id === "RH-S06", zeta = state.id === "RH-S07";
  const euler = state.id === "RH-S12", symmetry = state.id === "RH-S13", primes = state.id === "RH-S14";
  const hardy = state.id === "RH-S10" || state.id === "RH-S11";
  const field = state.field;
  const gridKey = field ? JSON.stringify([state.id, state.end, field.expression, field.centerRe, field.centerIm,
    field.width, field.height, field.size, field.adaptive, field.refinementThreshold, field.refinementDepth]) : "";
  const fieldGrid = result?.field ?? (surfaceSource?.key === gridKey ? surfaceSource.grid : undefined);
  const partial = state.id === "RH-S04" || convergence || eta;
  const canCompareFamily = state.id === "RH-S03" || state.id === "RH-S04";
  const canUseSurface = real || power || !!field || canCompareFamily;
  const slice = power || zeta || symmetry;
  const discrete = !real && !slice && !field && !hardy && !primes;
  const set = <K extends keyof RHStudyState>(key: K, value: RHStudyState[K]) =>
    setState(current => current[key] === value ? current : { ...current, [key]: value });
  useEffect(() => {
    try { localStorage.setItem(storageKey + state.id, JSON.stringify(state)); }
    catch { setNotice("Browser storage is unavailable. Export the study to keep this state."); }
  }, [state]);
  useEffect(() => () => { importAttempt.current++; }, []);
  useEffect(() => {
    if (result?.field) setSurfaceSource(current => current?.key === gridKey ? current : { key: gridKey, grid: result.field! });
  }, [gridKey, result?.field]);
  function chooseStudy(next: RHStudyId) {
    setState(openStudy(next));
    setManifest(null);
    setBaseline(undefined);
    setStep(0);
    setPage(null);
    setNotice("");
  }
  function pick(row: RHStudyRow) {
    setPage(null);
    if (real) {
      const key = state.sweep === "base" ? "a" : "b";
      if (rhExactReal(state[key])?.value !== row.x) set(key, String(row.x));
    } else if (row.baseCoordinate) setState(current => ({ ...current, a: String(row.baseCoordinate!.re), b: String(row.baseCoordinate!.im) }));
    else if (primes) set("a", String(row.x));
    else if (field) set(field.slice === "vertical" ? "t" : "sigma", String(row.x));
    else if (hardy) set("t", String(row.x));
    else if (slice) {
      const key = state.sweep === "base" ? "t" : "sigma";
      set(key, String(rhExactReal(state[key])!.value + row.x));
    } else set("selected", row.key);
  }
  function pickField(point: Complex) {
    setPage(null);
    setState(current => ({ ...current, sigma: String(point.re), t: String(point.im) }));
  }
  function fieldOption<K extends keyof RHFieldSettings>(key: K, value: RHFieldSettings[K]) {
    setState(current => {
      if (!current.field) return current;
      const next = { ...current, field: { ...current.field, [key]: value } };
      return normalizeRHStudy(next) ?? current;
    });
  }
  function changeClip(value: number | undefined) {
    if (!field) return;
    const updated = {...field};
    if (value === undefined) delete updated.clipHeight;
    else updated.clipHeight = value;
    set("field", updated);
  }
  function exportReport() {
    if (!result) return;
    try {
      const report = createRHStudyReport(state, result,
        { buildRevision: import.meta.env.VITE_MATH3D_BUILD_REVISION, elapsedMs: job.elapsedMs });
      planeDownload(`math3d-${state.id.toLowerCase()}.json`, JSON.stringify(report));
      setNotice("");
    } catch (error) { setNotice((error as Error).message); }
  }
  async function importReport(file: File) {
    const attempt = ++importAttempt.current;
    try {
      if (file.size > maxReportBytes) throw Error("The study exceeds the import limit.");
      const raw = await file.text();
      const value = JSON.parse(raw);
      if (value?.format === "math3d.rh-precision-grid") {
        if (state.id !== "RH-S09" || !validRHPrecisionGrid(value)) throw Error("Open a valid bounded precision grid in Critical Strip.");
        if (attempt === importAttempt.current) {
          set("precisionGrid", value);
          setNotice("Imported sampled mpmath grid.");
        }
        return;
      }
      if (value?.format === "math3d.rh-candidates") {
        if (state.id !== "RH-S09" || !validRHCandidateSource(value))
          throw Error("Open a valid candidate list from the Critical strip study.");
        if (attempt === importAttempt.current) {
          if (state.candidateSource) {
            set("comparisonCatalogue", value);
            setNotice("Imported comparison catalogue. The first source remains the reference.");
          } else {
            set("candidateSource", value);
            setNotice("Imported candidates. Their residuals are approximate.");
          }
        }
        return;
      }
      if (value?.format === "math3d.rh-precision-probe") {
        if (!["RH-S07", "RH-S09"].includes(state.id) || !validRHPrecisionProbe(value))
          throw Error("Open a valid independent precision probe from Zeta or Critical strip.");
        if (attempt === importAttempt.current) {
          set("precisionProbe", value);
          setNotice("Imported the independent point reference.");
        }
        return;
      }
      if (value?.format === "math3d.rh-proof-explorer-reference") {
        const external = readRHProofExplorerReference(value);
        if (!external) throw Error("Invalid or unpinned Proof Explorer reference.");
        if (attempt !== importAttempt.current) return;
        setManifest(createRHManifest(state, boundManifest?.preset ?? null, external));
        setNotice("External Proof Explorer source linked to this study.");
        return;
      }
      const incoming = value?.format === "math3d.project-package" ? readRHProject(raw) : readRHManifest(value);
      const next = incoming?.state ?? readRHStudyReport(value);
      if (!next) throw Error("Invalid or incompatible RH study report.");
      if (attempt !== importAttempt.current) return;
      setState(next);
      setViewGeneration(current => current + 1);
      setManifest(incoming);
      setPage(null);
      setNotice("Study opened. Recomputing results from the saved inputs.");
    } catch (error) {
      if (attempt === importAttempt.current) setNotice((error as Error).message);
    }
  }
  async function saveToLibrary(attach: boolean) {
    if (!saveProject || saving) return;
    setSaving(true);
    try { setNotice(await saveProject(experiment(), attach)); }
    catch (error) { setNotice((error as Error).message); }
    finally { setSaving(false); }
  }
  const controls = <>
    <label>Workspace mode <select value={state.view} onChange={event => {
      const view = event.target.value as RHStudyState["view"];
      setState(current => view === "native" && canUseSurface
        ? { ...current, view, surfaceVisible: true, ...(canCompareFamily && !current.familyParameters
          ? { familyParameters: rhDefaultFamily(current.id) } : {}) } : { ...current, view });
    }}>
      <option value="guided">Guided</option><option value="full">Full</option>
      {(canUseSurface || state.view === "native") && <option value="native">Native</option>}
    </select></label>
    <label>Prepared scene <select value="" onChange={event => {
      const scene = rhPreparedScenes.find(entry => entry.id === event.target.value);
      if (!scene) return;
      const next = scene.open();
      chooseStudy(next.id);
      setState(next);
      setViewGeneration(current => current + 1);
    }}>
      <option value="" disabled>Choose a scene</option>
      {rhPreparedScenes.map(scene => <option key={scene.id} value={scene.id}>{scene.caption}</option>)}
    </select></label>
    <label>Study <select value={state.id} onChange={e => chooseStudy(e.target.value as RHStudyId)}>
      {Object.entries(RH_STUDIES).map(([id, definition]) => <option key={id} value={id}>{definition.title}</option>)}
    </select></label>
    <label>Research preset <select value={boundManifest?.preset ?? ""} onChange={e => {
      const preset = rhLocalPreset(e.target.value);
      if (preset) { setManifest(preset); setState(preset.state); setPage(null); }
      else setManifest(null);
    }}>
      <option value="">Custom study</option>
      {Object.entries(RH_LOCAL_PRESETS).map(([id, preset]) => <option key={id} value={id}>{preset.chapter}</option>)}
    </select></label>
    {(real || power) && <Literal label={power ? "Base real part" : "Base a"} literal={state.a}
      change={v => set("a", v)} slider={[-4, 4, .1]} />}
    {real && <>
      <Literal label="Exponent b" literal={state.b} change={v => set("b", v)} slider={[-4, 4, .1]} />
      <div className="rh-presets" aria-label="Exponent presets">
        {["-2", "-1", "0", "1/2", "1", "2", "3"].map(b => <button key={b} type="button" aria-pressed={state.b === b}
          onClick={() => set("b", b)}>{b}</button>)}
      </div>
      <button type="button" onClick={() => {
        const next = openStudy("RH-S02");
        setState({ ...next, a: state.a, b: "0", sigma: state.b, t: "0", branch: 0, view: state.view });
      }}>Open as a complex power</button>
      <button type="button" onClick={() => command("Plot3D[a^b,{a,0.1,4},{b,-2,3}]")}>
        Open positive-base 3D surface
      </button>
      {state.sweep === "base" && <RHFamilyInput key={state.id} id={state.id}
        values={state.familyParameters ?? rhDefaultFamily(state.id)} change={values => set("familyParameters", values)} />}
    </>}
    {power && <Literal label="Base imaginary part" literal={state.b} change={v => set("b", v)} slider={[-4, 4, .1]} />}
    {!real && !primes && <>
      {!hardy && <Literal label={power ? "Exponent real part" : "σ"} literal={state.sigma} change={v => set("sigma", v)} slider={[-4, 4, .05]} />}
      <Literal label={power ? "Exponent imaginary part" : "t"} literal={state.t} change={v => set("t", v)} slider={[-40, 40, .1]} />
      <label>Phase <select value={state.phase} onChange={e => set("phase", e.target.value as RHStudyState["phase"])}>
        <option value="principal">Principal</option><option value="unwrapped">Unwrapped</option>
      </select></label>
    </>}
    {field && <>
      {state.id === "RH-S08" && <>
        <label>Complex expression <input value={field.expression} maxLength={256}
          onChange={event => fieldOption("expression", event.target.value || " ")} /></label>
        <div className="rh-presets">{["z", "z^2", "1/z", "log(z)", "sqrt(z)"].map(expression =>
          <button type="button" key={expression} onClick={() => fieldOption("expression", expression)}>{expression}</button>)}</div>
      </>}
      <Literal label="Region center Re" literal={String(field.centerRe)} change={v => fieldOption("centerRe", rhExactReal(v)!.value)} />
      <Literal label="Region center Im" literal={String(field.centerIm)} change={v => fieldOption("centerIm", rhExactReal(v)!.value)} />
      <Literal label="Region width" literal={String(field.width)} change={v => fieldOption("width", rhExactReal(v)!.value)} />
      <Literal label="Region height" literal={String(field.height)} change={v => fieldOption("height", rhExactReal(v)!.value)} />
      <label>Grid resolution <select value={field.size} onChange={e => fieldOption("size", Number(e.target.value) as RHFieldSettings["size"])}>
        {[33, 65, 129].map(n => <option key={n} value={n}>{n} × {n}</option>)}
      </select></label>
      <label>Slice direction <select value={field.slice ?? "horizontal"} onChange={e =>
        fieldOption("slice", e.target.value as RHFieldSettings["slice"])}>
        <option value="horizontal">Fixed Im(s)</option><option value="vertical">Fixed Re(s)</option>
      </select></label>
      <label>Field <select value={field.mode} onChange={e => fieldOption("mode", e.target.value as RHFieldSettings["mode"])}>
        <option value="phase">Domain coloring</option><option value="re">Real</option><option value="im">Imaginary</option>
        <option value="modulus">Modulus</option><option value="log-modulus">Log modulus</option>
      </select></label>
      <label><input type="checkbox" checked={field.adaptive ?? false}
        onChange={e => fieldOption("adaptive", e.target.checked)} /> Refine cells with sharp variation</label>
      {field.adaptive && <label>Refinement threshold <select value={field.refinementThreshold ?? 1}
        onChange={e => fieldOption("refinementThreshold", Number(e.target.value))}>
        {[.25,.5,1,2].map(value => <option key={value}>{value}</option>)}</select></label>}
      {field.adaptive && <label>Refinement passes <select value={field.refinementDepth ?? 1}
        onChange={e => fieldOption("refinementDepth",e.target.value === "2" ? 2 : 1)}>
        <option value="1">Midpoints</option><option value="2">Midpoints and priority subcells</option></select></label>}
      <div className="rh-presets">
        <button type="button" onClick={() => set("field", { ...field, width: Math.max(2e-8, field.width / 2),
          height: Math.max(2e-8, field.height / 2), centerRe: Math.max(-400, Math.min(400, rhExactReal(state.sigma)!.value)),
          centerIm: Math.max(-400, Math.min(400, rhExactReal(state.t)!.value)) })}>Zoom to probe</button>
        <button type="button" onClick={() => set("field", defaultRHStudy(state.id).field)}>Reset region</button>
      </div>
      {state.id === "RH-S09" && <label><input type="checkbox" checked={field.overlays}
        onChange={e => fieldOption("overlays", e.target.checked)} /> Critical boundaries and line</label>}
      {state.id === "RH-S09" && <label><input type="checkbox" checked={field.candidates ?? false}
        onChange={e => fieldOption("candidates", e.target.checked)} /> Numerical candidate markers</label>}
    </>}
    {hardy && <>
      <Literal label="First t" literal={state.a} change={v => set("a", v)} />
      <Literal label="Last t" literal={state.b} change={v => set("b", v)} />
    </>}
    {primes && <>
      <Literal label="Probe x" literal={state.a} change={v => set("a", v)} />
      <IntegerInput label="Prime search cutoff" value={state.end} min={2} max={RH_MAX_TERMS} change={v => set("end", v)} />
    </>}
    {power && <IntegerInput label="Logarithm sheet k" value={state.branch} min={-1000} max={1000} change={v => set("branch", v)} />}
    {(real || slice) && <label>Sweep <select value={state.sweep} onChange={e => set("sweep", e.target.value as RHStudyState["sweep"])}>
      <option value="base">{real ? "Base a" : power ? "Imaginary exponent" : "Vary t"}</option>
      <option value="exponent">{real ? "Exponent b" : power ? "Real exponent" : "Vary σ"}</option>
      {power && <option value="cut">Circle around the origin</option>}
    </select></label>}
    {power && state.sweep === "cut" && <label><input type="checkbox" checked={state.connect}
      onChange={e => set("connect", e.target.checked)} /> Track the logarithm sheet across the cut</label>}
    {discrete && <>
      <IntegerInput label={euler ? "First displayed prime" : "First displayed n"} value={state.start}
        min={partial ? 0 : euler ? 0 : 1} max={state.end} change={v => set("start", v)} />
      <IntegerInput label={euler ? "Prime cutoff" : "Last computed n"} value={state.end}
        min={state.start} max={RH_MAX_TERMS} change={v => set("end", v)} />
      <IntegerInput label={euler ? "Selected prime" : "Selected n"} value={state.selected} min={0} max={RH_MAX_TERMS}
        change={v => { set("selected", v); setPage(null); }} />
      <label><input type="checkbox" checked={state.connect} onChange={e => set("connect", e.target.checked)} /> Connect discrete points</label>
      {!euler && <div className="rh-presets" aria-label="Step through the sequence">
        <button type="button" disabled={state.selected <= (partial ? state.start : Math.max(1, state.start))}
          onClick={() => set("selected", state.selected - 1)}>Previous n</button>
        <button type="button" disabled={state.selected >= state.end}
          onClick={() => set("selected", state.selected + 1)}>Next n</button>
      </div>}
    </>}
    {canCompareFamily && <>
      <label><input type="checkbox" checked={!!state.familyParameters} onChange={event => {
        if (event.target.checked) set("familyParameters", rhDefaultFamily(state.id));
        else setState(({ familyParameters: omitted, ...current }) => current);
      }} /> Compare σ family</label>
      {state.familyParameters && <RHFamilyInput key={state.id} id={state.id}
        values={state.familyParameters} change={values => set("familyParameters", values)} />}
    </>}
    {(zeta || state.id === "RH-S09" || hardy || symmetry) && <IntegerInput label="Continuation work budget"
      value={state.end} min={1} max={RH_MAX_TERMS} change={v => set("end", v)} />}
    {convergence && <>
      <Literal label="Absolute tolerance" literal={state.b} change={v => set("b", v)} />
      {typeof result?.details["Planned N"] === "number" && result.details["Planning status"] === "BOUNDED" &&
        <button type="button" onClick={() => set("selected", result.details["Planned N"] as number)}>Select planned N</button>}
    </>}
    {(real && state.sweep === "base" || discrete) && <label>Horizontal scale
      <select value={state.display} onChange={e => set("display", e.target.value as RHStudyState["display"])}>
        <option value="linear">Linear</option><option value="log">Logarithmic</option>
      </select></label>}
    <div className="study-actions">
      {job.pending && <button type="button" onClick={job.cancel}>Cancel calculation</button>}
      {(job.cancelled || job.error) && <button type="button" onClick={job.retry}>Run again</button>}
      <button type="button" onClick={() => upload.current?.click()}>Open study file</button>
      <input ref={upload} type="file" accept=".json,.m3dproject,application/json" hidden onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void importReport(file);
      }} />
    </div>
  </>;

  const sample = probe?.sample;
  const rows = result?.rows ?? [];
  const selectedIndex = probe ? rows.findIndex(row => row.key === probe.key) : -1;
  const currentPage = Math.min(page ?? Math.floor(Math.max(0, selectedIndex) / 20), Math.max(0, Math.ceil(rows.length / 20) - 1));
  // Keep the full exact table. Thin plotted marks only, retaining the probe and gaps.
  const stride = primes ? 1 : Math.max(1, Math.ceil(rows.length / 1200));
  const displayRows = rows.filter((row, i) => i % stride === 0 || i === rows.length - 1 || row.key === probe?.key ||
    row.sample.status !== "ok" || rows[i - 1]?.sample.status !== "ok");
  const log = state.display === "log" && (real && state.sweep === "base" || discrete);
  const plotted = log ? displayRows.filter(row => row.x > 0) : displayRows;
  const family = result?.family;
  const profile = {
    axis: log ? (real ? "log₁₀ a" : euler ? "log₁₀ p" : "log₁₀ n") : real ? state.sweep === "base" ? "a" : "b" :
      power ? "Exponent offset" : zeta || symmetry ? state.sweep === "base" ? "t offset" : "σ offset" :
        field ? field.slice === "vertical" ? "Im(s)" : "Re(s)" : hardy ? "t" : euler ? "p" : primes ? "x" : "n",
    unit: real ? "aᵇ" : primes ? "Prime functions" : "Complex value",
    x: plotted.map(row => log ? Math.log10(row.x) : row.x),
    series: primes ? [
      { label: "π", color: colors[0], step: true, values: plotted.map(row => row.primePi ?? null) },
      { label: "θ", color: colors[1], step: true, values: plotted.map(row => row.primeTheta ?? null) },
      { label: "ψ", color: colors[2], step: true, values: plotted.map(row => component(row.sample, "re")) },
      { label: "x", color: colors[3], values: plotted.map(row => row.x) },
    ] : (real ? ["re"] as const : ["re", "im", "modulus", state.phase === "principal" ? "phase" : "unwrappedPhase"] as const)
      .map((field, i) => ({
        label: ["Re", "Im", "Modulus", "Phase (rad)"][i], color: colors[i],
        pointsOnly: discrete && !state.connect,
        values: plotted.map(row => component(row.sample, field)),
      })),
  };
  const fieldActions = field && result?.field && <>
        {fieldExplorer && probe && <button type="button" onClick={() =>
          fieldExplorer({ grid: result.field!, state: { ...state, field }, probe: probe.sample, method: result.method,
            manifest: experiment() })}>Open in Field Explorer</button>}
        {contour && state.id === "RH-S08" && probe && <button type="button" onClick={() => {
          try { contour({ grid: result.field!, state: { ...state, field }, probe: probe.sample, method: result.method,
            manifest: experiment() }); }
          catch (error) { setNotice((error as Error).message); }
        }}>Open native contour tools</button>}
  </>;
  const graph = <div className="rh-charts">
    {plotted.length > 0 && <ProfilePlot profile={profile} label="Study components"
      index={plotted.findIndex(row => row.key === probe?.key)} onPick={index => pick(plotted[index])} />}
    {!real && !field && !hardy && !primes && <Plane rows={displayRows} probe={probe} predecessor={result?.predecessor ?? null}
      connect={slice || state.connect && stride === 1} pick={pick} />}
    {field && result?.field && <div>
      <RHDomainPlot grid={result.field} settings={field}
        point={{ re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value }} strip={state.id === "RH-S09"}
        candidates={result.candidates} contour={state.contour} pick={pickField} external={state.candidateSource}
        pickExternal={(sigma, t) => setState(current => ({ ...current, sigma, t }))} />
      <div className="study-actions">
        <button type="button" onClick={() => setBaseline(result.field)}>Pin grid for comparison</button>
        {baseline && <button type="button" onClick={() => setBaseline(undefined)}>Clear grid comparison</button>}
        {fieldActions}
      </div>
      {comparisonField === null && <p role="status">Comparison requires the same coordinates and resolution.</p>}
      {comparisonField && <p role="status">{comparisonField.filter(value => value !== null).length} compatible values ·
        {" maximum modulus difference " + readout(comparisonField.reduce<number>((maximum, value) =>
          value === null ? maximum : Math.max(maximum, value), -Infinity), 8)}</p>}
    </div>}
    {stride > 1 && <small>Plot marks are thinned. The table and export retain every computed index.</small>}
  </div>;
  const comparison = plotted.length > 0 && (eta || convergence || hardy || euler || symmetry) && <ProfilePlot
    profile={{ ...profile, unit: eta ? "Real component" : hardy ? "Hardy Z diagnostics" : "Convergence evidence",
      series: hardy ? [
        { label: "ζ real", color: colors[0], values: plotted.map(row => component(row.comparison, "re")) },
        { label: "ζ imaginary", color: colors[1], values: plotted.map(row => component(row.comparison, "im")) },
        { label: "Continuous θ", color: colors[2], values: plotted.map(row => row.theta ?? null) },
        { label: "Imaginary leakage", color: colors[3], values: plotted.map(row => row.leakage ?? null) },
      ] : euler || symmetry ? [
        { label: euler ? "Finite prime product Re" : "ξ(s) Re", color: colors[0], values: plotted.map(row => component(row.sample, "re")) },
        { label: euler ? "Finite Dirichlet sum Re" : "ξ(1−s) Re", color: colors[1], values: plotted.map(row => component(row.comparison, "re")) },
      ] : eta ? [
        { label: "Alternating sum Re", color: colors[0], values: plotted.map(row => component(row.sample, "re")) },
        { label: "Ordinary sum Re", color: colors[1], values: plotted.map(row => component(row.comparison, "re")) },
      ] : [
        { label: "Absolute tail bound", color: colors[0], values: plotted.map(row => row.bound ?? null) },
        { label: "Cancellation ratio", color: colors[1], values: plotted.map(row => row.cancellation ?? null) },
      ] }} label={eta ? "Ordinary and alternating sums" : hardy ? "Zeta and Hardy diagnostics" :
        euler ? "Prime product and Dirichlet sum" : symmetry ? "Reflected completed zeta" : "Tail bound and cancellation"}
    index={plotted.findIndex(row => row.key === probe?.key)} onPick={index => pick(plotted[index])} />;
  const rowOrdinals = new Map(rows.map((row, i) => [row.key, i]));
  const symmetryResidual = symmetry && <ProfilePlot label="Xi symmetry residual by offset"
    profile={{ ...profile, unit: "Absolute numerical discrepancy", series: [{
      label: "|ξ(s) − ξ(1−s)|, direct paths", color: colors[0], values: plotted.map(row => {
        const real = rhExactReal(state.sigma)!.value + (state.sweep === "base" ? 0 : row.x);
        return real > 0 && real < 1 && row.comparison ? rhDiscrepancy(row.sample, row.comparison) : null;
      }),
    }] }} index={plotted.findIndex(row => row.key === probe?.key)} onPick={index => pick(plotted[index])} />;
  const familyPlot = family && plotted.length > 0 && <ProfilePlot
    profile={{ ...profile, series: family.map((series, i) => ({ label: "b = " + series.exponent,
      color: familyColors[i],
      values: series.values.filter((_, j) => !log || rows[j].x > 0) })) }} label="Real exponent family"
    index={plotted.findIndex(row => row.key === probe?.key)} onPick={index => pick(plotted[index])} />;
  const dirichletFamily = result?.dirichletFamily && plotted.length > 0 && <ProfilePlot
    profile={{ ...profile, unit: state.id === "RH-S03" ? "Term modulus" : "Partial sum modulus",
      series: result.dirichletFamily.map((series, i) => ({
        label: "σ = " + series.sigma, color: familyColors[i], pointsOnly: !state.connect,
        values: plotted.map(row => series.magnitudes[rowOrdinals.get(row.key)!] ?? null),
      })) }} label="Dirichlet family" index={plotted.findIndex(row => row.key === probe?.key)}
    onPick={index => pick(plotted[index])} />;
  const measure = (label: string, value: number | null): readonly [string, ReactNode] => [label, readout(value, 12)];
  const inspector = <>
    {probe ? <Measures values={[
      ["Sample", String(probe.x)],
      ["Status", sample?.status === "ok" ? "OK" : sample?.reason],
      measure(primes ? "ψ" : "Real", component(sample, "re")), ...(!real && !primes ? [
        measure("Imaginary", component(sample, "im")), measure("Modulus", component(sample, "modulus")),
        ["Phase", sample?.status === "ok" && sample.phase === null ? "Undefined at zero" :
          sample?.status === "ok" && sample.modulus <= 1e-12 ? "Unreliable near zero" :
          readout(component(sample, state.phase === "principal" ? "phase" : "unwrappedPhase"), 12)] as const,
      ] : []),
      ...Object.entries(result?.details ?? {}).map(([key, value]) => [key, String(value ?? "—")] as const),
      ...(euler ? [
        ["Prime index", String(probe.primeIndex ?? "—")] as const,
        measure("Prime factor Re", component(probe.term ?? undefined, "re")),
        measure("Prime factor Im", component(probe.term ?? undefined, "im")),
      ] : []),
      ...(partial ? [
        measure("Term Re", component(probe.term ?? undefined, "re")),
        measure("Term Im", component(probe.term ?? undefined, "im")),
        measure("Predecessor Re", component(result?.predecessor?.sample, "re")),
        measure("Predecessor Im", component(result?.predecessor?.sample, "im")),
        measure("Cancellation ratio", probe.cancellation ?? null),
      ] : []),
    ]} /> : <p role="status">The selected sample is outside the available results.</p>}
    {partial && <p>The cancellation ratio describes the vector sum. It carries no error bound.</p>}
    {handoff && result && (state.id === "RH-S03" || state.id === "RH-S04") && <div className="study-actions">
      <button type="button" disabled={sample?.status !== "ok"} onClick={() => {
        try { handoff("graph", result, experiment()); } catch (error) { setNotice((error as Error).message); }
      }}>Open exact rows in Graph</button>
      <button type="button" disabled={!rhCurveHandoff(result)} onClick={() => {
        try { handoff("curves", result, experiment()); } catch (error) { setNotice((error as Error).message); }
      }}>Open discrete embedding in Curves</button>
    </div>}
  </>;
  const table = <div className="rh-table">
    <table><caption>Computed samples</caption><thead><tr><th>Coordinate</th><th>{primes ? "ψ" : "Re"}</th>{!real && !primes && <th>Im</th>}<th>Status</th></tr></thead>
      <tbody>{rows.slice(currentPage * 20, currentPage * 20 + 20).map(row => <tr key={row.key}>
        <th scope="row"><button type="button" aria-pressed={row.key === probe?.key} onClick={() => pick(row)}>{row.x}</button></th>
        <td>{readout(component(row.sample, "re"), 12)}</td>
        {!real && !primes && <td>{readout(component(row.sample, "im"), 12)}</td>}
        <td>{row.sample.status}</td>
      </tr>)}</tbody></table>
    <div className="study-actions">
      <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous samples</button>
      <button type="button" disabled={(currentPage + 1) * 20 >= rows.length} onClick={() => setPage(currentPage + 1)}>Next samples</button>
    </div>
  </div>;
  const candidates = result?.candidates && <div className="rh-table">
    <table><caption>Numerical root candidates</caption>
      <thead><tr><th>Selected t</th><th>Bracket</th><th>Residual</th><th>Iterations</th><th>Termination</th></tr></thead>
      <tbody>{result.candidates.map(item => <tr key={item.t}>
        <td><button type="button" aria-pressed={item.t === (field ? rhExactReal(state.t)?.value : probe?.x)}
          onClick={() => field ? pickField({ re: .5, im: item.t! }) : set("t", String(item.t))}>{item.t}</button></td>
        <td>[{item.lo}, {item.hi}]</td><td>{item.residual}</td><td>{item.iterations}</td><td>{item.termination}</td>
      </tr>)}</tbody>
    </table>
    {!!result.unresolved?.length && <details><summary>Unresolved intervals ({result.unresolved.length})</summary>
      <ul>{result.unresolved.map(item => <li key={item.lo}>[{item.lo}, {item.hi}] · {item.termination}</li>)}</ul>
    </details>}
  </div>;
  const enclosures = result?.zeroEnclosures && <div className="rh-table">
    <p>FLINT Arb receipts use opposite Hardy Z signs and a strict derivative sign. Each listed segment encloses one simple critical-line zero.</p>
    <table><caption>Verified critical-line enclosures</caption>
      <thead><tr><th>Index</th><th>Exact lower t</th><th>Exact upper t</th><th>Provider</th></tr></thead>
      <tbody>{result.zeroEnclosures.map(row => <tr key={row.index}>
        <th scope="row"><button type="button" onClick={() => set("t", row.lower)}>Probe near {row.index}</button></th>
        <td>{row.lower}</td><td>{row.upper}</td><td>{row.provider.name} {row.provider.flint} · {row.provider.bits} bits</td>
      </tr>)}</tbody>
    </table>
    {result.zeroEnclosures.length === 0 && <p>No bundled enclosure fits wholly inside this interval.</p>}
  </div>;
  const report = <div className="rh-report">
    <Measures values={[["Method", result?.method], ["Precision", "binary64 · 53 bits"],
      ["Source revision", result?.revision], ["Coverage", String(rows.length) + " displayed source rows"],
      ["Result status", result?.status], ["Evidence", "Numerical experiment · NOT_CERTIFIED"],
      ["Compute time", readout(job.elapsedMs, 4) + " ms"]]}/>
    {expression && <code>{expression}</code>}
    <details open={workspace || undefined}>
      <summary>Proof Explorer handoff</summary>
      <Measures values={[
        ["Research source", boundManifest?.external?.revision ?? boundManifest?.source.revision ?? "Local experiment"],
        ["Theorem", boundManifest?.theoremId ?? "Unbound"],
        ["Formal status", boundManifest?.formalStatus ?? "unsupported"],
        ["Lean evidence", boundManifest?.leanEvidence ?? "NOT_RUN"],
      ]} />
      {boundManifest && <><p>{boundManifest.statement}</p>
        {boundManifest.assumptions.length > 0 && <p>Assumptions · {boundManifest.assumptions.join(", ")}</p>}
        <p>{boundManifest.unresolved.join(" ")}</p>
        {boundManifest.preset && <a href={"?rhPreset=" + boundManifest.preset}>Open the reference preset</a>}
      </>}
      {externalLinks && boundManifest?.external && <div className="study-actions">
        <span>Chapter {boundManifest.external.chapterId} · volume {boundManifest.external.volume}</span>
        <a href={externalLinks.lean} target="_blank" rel="noreferrer">Open pinned Lean source</a>
        <a href={externalLinks.certificate} target="_blank" rel="noreferrer">Open pinned chapter certificate</a>
        {boundManifest.external.declaration && <p>
          Archived declaration {boundManifest.external.declaration.name} ·
          {" "}A axioms {boundManifest.external.declaration.axiomsA.join(", ") || "none"} ·
          {" "}O axioms {boundManifest.external.declaration.axiomsO.join(", ") || "none"}
        </p>}
      </div>}
    </details>
    <div className="study-actions">
      <button type="button" disabled={!result} onClick={exportReport}>Export study report</button>
      <button type="button" disabled={!result || !expression} onClick={() => { if (expression) command(expression); }}>
        Open native command
      </button>
      {notebook && <button type="button" disabled={!result || !expression} onClick={() => {
        if (expression) notebook(expression, experiment());
      }}>Open in Notebook</button>}
      <button type="button" onClick={() => planeDownload("math3d-rh-handoff.json", JSON.stringify(experiment()))}>Export handoff</button>
      <button type="button" onClick={() => {
        try { planeDownload("math3d-rh-project.resources.json", exportRHProject(experiment())); }
        catch (error) { setNotice((error as Error).message); }
      }}>Export Project</button>
      {saveProject && <button type="button" disabled={saving} onClick={() => { void saveToLibrary(false); }}>Save Project</button>}
      {saveProject && canAttach && <button type="button" disabled={saving}
        onClick={() => { void saveToLibrary(true); }}>Attach to open Project</button>}
    </div>
  </div>;
  const surface = (workspace || showSurface && (step === 0 || state.view !== "guided")) && (real || power || field && fieldGrid || canCompareFamily && result) &&
      <RHSurfaceView landscape={workspace} key={state.id + ":" + viewGeneration} grid={fieldGrid} mode={field?.mode ?? "re"}
        changeHeight={workspace && field ? mode => fieldOption("mode", mode) : undefined}
        clip={field?.clipHeight} changeClip={workspace && field ? changeClip : undefined}
        pose={state.surfaceCamera} changePose={pose => set("surfaceCamera", pose)}
        power={power ? { base: { re: rhExactReal(state.a)!.value, im: rhExactReal(state.b)!.value }, branch: state.branch } : undefined}
        dirichlet={canCompareFamily ? result : undefined}
        point={real ? { re: rhExactReal(state.a)!.value, im: rhExactReal(state.b)!.value } :
          canCompareFamily ? { re: state.selected, im: rhExactReal(state.sigma)!.value } :
            { re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value }}
        sample={probe?.sample} pick={real ? point => setState(current => ({
          ...current, a: String(point.re), b: String(point.im),
        })) : canCompareFamily ? point => {
          const sigma = state.familyParameters?.find(value => rhExactReal(value)!.value === point.im);
          if (sigma) setState(current => ({ ...current, selected: point.re, sigma }));
        } : pickField} />;
  if (workspace) return <RHWorkspace state={state} choose={next => { const layout = state.view; chooseStudy(next); setState(current => ({ ...current, view: layout, workspaceLayout:{...(state.workspaceLayout ?? {count:2,left:210,right:286}),primary:0} })); }}
    prepare={next => { chooseStudy(next.id); setState({ ...next, view: state.view, workspaceLayout: state.workspaceLayout }); }}
    changeLayout={value => set("workspaceLayout",value)} changeMode={view => set("view", view)} close={close} controls={controls} inspector={<>{inspector}{fieldActions}
      {result?.field && <button onClick={() => setBaseline(result.field)}>Pin grid for comparison</button>}
      {baseline && <button onClick={() => setBaseline(undefined)}>Clear grid comparison</button>}
      {comparisonField === null && <p>Comparison requires the same coordinates and resolution.</p>}</>}
    surface={surface} profile={<ProfilePlot profile={profile} label="Selected slice" index={plotted.findIndex(row => row.key === probe?.key)} onPick={i => pick(plotted[i])} />}
    domain={field && result?.field ? <RHDomainPlot grid={result.field} settings={{ ...field, mode: "phase" }} point={{ re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value }}
      discrepancies={comparisonField} changeContour={value => set("contour", value)}
      changePhaseContour={degrees => {
        const next = { ...field };
        if (degrees === undefined) delete next.phaseContour; else next.phaseContour = degrees;
        set("field", next);
      }}
      strip={state.id === "RH-S09"} candidates={result.candidates} pick={pickField} contour={state.contour}
      external={state.candidateSource} pickExternal={(sigma,t)=>setState(current=>({...current,sigma,t}))} /> : null}
    samples={<>{state.id === "RH-S09" && fieldGrid && <RHCriticalLineProfile region={fieldGrid.region} budget={state.end}
      t={rhExactReal(state.t)!.value} pick={t=>setState(current=>({...current,sigma:"1/2",t:String(t)}))} />}{table}</>}
    comparison={comparison || dirichletFamily || familyPlot}
    research={open => <RHResearchExperiments manifest={experiment()} open={open} change={settings=>set("research",settings)}
      replay={loaded=>{chooseStudy(loaded.state.id);setState(loaded.state);setManifest(loaded);}} />}
    precisionGrid={state.precisionGrid && <RHPrecisionGridView state={state} fieldOption={fieldOption}
      select={(sigma,t)=>setState(current=>({...current,sigma,t}))} changePose={pose=>set("precisionCamera",pose)}
      setComparison={receipt=>set("comparisonPrecisionGrid",receipt)} changeClip={changeClip} />}
    report={showViewer => <><RHChapterLibrary active={boundManifest?.external} bind={pin=>setManifest(createRHManifest(state,boundManifest?.preset ?? null,pin))}/>
      <RHTheoryNavigation state={state} pinned={boundManifest?.external} bind={pin=>setManifest(createRHManifest(state,boundManifest?.preset ?? null,pin))}
        openExperiment={(next,pin)=>{
          const prepared = {...next, ...(state.workspaceLayout && {workspaceLayout:state.workspaceLayout}), view:"native" as const};
          chooseStudy(next.id);
          setState(prepared);
          setManifest(createRHManifest(prepared,null,pin));
          showViewer();
        }}/>{report}</>}
    openReference={file=>void importReport(file)}
    openPreset={id=>{const preset=rhLocalPreset(id);if(preset){setManifest(preset);setState({...preset.state,view:state.view,workspaceLayout:state.workspaceLayout});}}}
    evidence={<>{enclosures}{candidates}{symmetryResidual}
      {(zeta || state.id === "RH-S09") && <RHLiveProviders key={state.id} state={state} change={set} />}
      {field && <RHContourInspector contour={state.contour} source={state.id==="RH-S09"?"ζ":field.expression} change={value=>set("contour",value)}/>}
      <RHAdvancedPanels state={state} setParameter={set} current={sample} change={(sigma,t) => setState(current => ({...current,sigma,t}))} /></>}
    message={notice || job.error || (job.pending ? "Calculating…" : "")} scope={study.scope} />;
  return <StudyDialog module="Graph" title={"Complex Analysis · " + study.title} steps={steps} index={step}
    change={setStep} close={close} controls={controls} hint={study.scope} full={state.view !== "guided"}
    toggleView={() => set("view", state.view === "guided" ? "full" : "guided")}>
    <p className="rh-equation">{study.equation}</p>
    {notice && <p role="status">{notice}</p>}
    {job.pending && <p role="status">Calculating study…</p>}
    {job.cancelled && <p role="status">Calculation cancelled.</p>}
    {job.error && <p role="alert">{job.error}</p>}
    {canUseSurface && (step === 0 || state.view !== "guided") &&
      <button type="button" aria-pressed={showSurface} onClick={() => setState(current => ({
        ...current, surfaceVisible: !showSurface, ...(!showSurface && canCompareFamily && !current.familyParameters
          ? { familyParameters: rhDefaultFamily(current.id) } : {}),
      }))}>3D surface</button>}
    {surface}
    {result && <>
      {(step === 0 || state.view !== "guided") && (state.view !== "native" || field) &&
        <>{graph}{state.view !== "native" && <>{familyPlot}{dirichletFamily}{comparison}</>}</>}
      {(step !== 2 || state.view !== "guided") && inspector}
      {field && (step === 1 || state.view !== "guided") &&
        <RHContourInspector key={state.id} source={state.id === "RH-S09" ? "ζ" : field.expression}
          contour={state.contour} change={value => set("contour", value)}
          inspectBounds={state.id === "RH-S09" ? (contour, [a, b, c, d]) => {
            const centerRe = (a + b) / 2, centerIm = (c + d) / 2;
            setState(current => ({ ...current, contour, sigma: String(centerRe), t: String(centerIm),
              field: { ...current.field!, centerRe, centerIm, width: 2 * (b - a), height: 2 * (d - c) } }));
          } : undefined} />}
      {(step === 1 || state.view !== "guided") &&
        <RHAdvancedPanels key={state.id} state={state} setParameter={set} current={sample} change={(sigma, t) =>
          setState(current => ({ ...current, sigma, t }))} />}
      {(step === 1 || state.view === "full") && <>{enclosures}{candidates}{table}</>}
      {(step === 2 || state.view !== "guided") && report}
    </>}
  </StudyDialog>;
}
