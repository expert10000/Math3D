import {reconcileGraphContacts} from "@math3d/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { MATH3D_PLATFORM_DISCOVERY, graph2DPinnedProbeState, graphReportCsv,
  GRAPH_REPORT_OPERATIONS, GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE, graphReportSingularityEvents, graph2DSingularityLoopChoices, prepareGraphReportSingularityLoop,
  type ParametricSingularityEvent, type SingularityLoopChoice, graphReportAlgorithmWarning, graphReportResultCurrent, graphReportPublicationHtml, parseProjectGraphReport, graphReportWorkspaceResults, graphReportRevisionChanges,
  type Graph2DDocument, type Graph2DProbeContext, type Graph2DPublicationTable, type Math3DProject,
  type GraphReportResult, type GraphReportSettings, type GraphReportTarget, type GraphReportOperation,
  type ProjectGraphReport, type GraphReportLayout } from "@math3d/core";
import { useGraphReportQueue } from "./useGraphReportQueue";
import { captureGraphReportFigure, graphReportRaster } from "./captureGraphReportFigure";
import "./graph2dReport.css";
import { GraphReportStudyMap } from "./GraphReportStudyMap";

const features = (["constructors", "commands", "visualizations", "exporters"] as const)
  .flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", kind));
export const graphReportCurrent = (document: Graph2DDocument, table: Graph2DPublicationTable) => {
  const source = table.publication.provenance.source;
  return source.documentId === document.identity.id && source.revision === document.identity.revision && source.structuralHash === document.identity.structuralHash;
};
const download = (name: string, value: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([value], { type: mime }));
  const anchor = globalThis.document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const names: Record<GraphReportOperation, string> = { critical: "Roots, extrema and inflections", integral: "Integral / polar swept area",
  "arc-length": "Arc length", intersections: "Pair intersections", comparison: "Difference curve and intersections",
  "area-between": "Area between functions", sweep: "Parameter sweep",
  derivatives: "First and second derivatives", intervals: "Monotonicity and concavity", differential: "Curve differential",
  "parametric-length": "Parametric traversal length", "parametric-area": "Parametric signed loop area",
  "parametric-self-crossings": "Parametric self-crossings", "parametric-singularities": "Parametric singularities", "parametric-singularity-loop": "Linked loop measurements", regression: "Data fitting and residuals", ode: "ODE events and equilibria",
  "sweep-metrics": "Measurement parameter sweep", convergence: "Convergence and uncertainty", "study-map": "Two-parameter measurement map", workspace: "Existing workspace evidence" };
const family = (r: GraphReportResult) => {
  if (r.label.includes("pinned probe")) return "Probes";
  const key = `${r.operation} ${r.publication?.publication.provenance.operation.type ?? ""}`;
  return /regression|fitting/.test(key) ? "Fitting" : /ode|phase|trajectory/.test(key) ? "Dynamics" : /sweep|comparison|intersections|area-between|convergence|study-map/.test(key) ? "Studies" :
    /parametric|polar|differential/.test(key) ? "Curves" : "Calculus";
};
const compatible = (kind: string): GraphReportOperation[] => kind === "explicit-cartesian" ? ["critical", "derivatives", "intervals", "differential", "integral", "arc-length"] :
  kind === "parametric" ? ["differential", "parametric-length", "parametric-singularities"] : kind === "polar" ? ["differential", "integral", "arc-length"] : kind === "point-series" ? ["regression"] :
    ["phase-portrait", "trajectory", "time-ode"].includes(kind) ? ["ode"] : [];
const initialSettings = (document: Graph2DDocument): GraphReportSettings => {
  const parameter = document.source.variables.find(p => p.control);
  return { min: document.display.viewport.xMin, max: document.display.viewport.xMax, tolerance: 1e-6,
    maxEvaluations: 12000, closureTolerance: GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE, secondObjectId: "", parameter: parameter?.name ?? "", parameterMin: parameter?.control?.min ?? -1,
    parameterMax: parameter?.control?.max ?? 1, samples: 17, fixedX: 0 };
};
function StudyChart({ result }: { result: GraphReportResult }) {
  const points = result.segments.flatMap(s => s.points);
  if (!points.length) return null;
  const xs = points.map(p => p.x), ys = points.map(p => p.y), minX = Math.min(...xs), maxX = Math.max(...xs),
    minY = Math.min(...ys), maxY = Math.max(...ys), dx = maxX - minX || 1, dy = maxY - minY || 1;
  return <figure className="graph2d-report-study"><svg viewBox="0 0 640 230" role="img" aria-label={`${result.label} sampled curve`}>
    <path d="M50 10V190H620" fill="none" stroke="currentColor" />
    {result.segments.map((s, i) => <polyline key={i} points={s.points.map(p => `${50 + (p.x - minX) / dx * 570},${180 - (p.y - minY) / dy * 160}`).join(" ")}
      fill="none" stroke="#0f766e" strokeWidth="2.5" />)}
    <text x="50" y="210">{minX.toPrecision(4)}</text><text x="550" y="210">{maxX.toPrecision(4)}</text>
    <text x="4" y="25">{maxY.toPrecision(4)}</text><text x="4" y="180">{minY.toPrecision(4)}</text>
  </svg><figcaption>{result.operation === "sweep" || result.operation === "sweep-metrics" ? `Horizontal: ${result.settings.parameter}; vertical: ${result.operation === "sweep" ? `y at x=${result.settings.fixedX}` : result.settings.sweepMetric ?? "integral"}.` : result.operation === "regression" ? "Horizontal: authored data x; vertical: fitted y." : "Horizontal: authored x; vertical: f(x) − g(x)."} Sampled geometry; gaps retained.</figcaption></figure>;
}
function ScalarOdeCoverage({ result }: { result: GraphReportResult }) {
  if (result.publication?.publication.provenance.operation.type !== "graph2d.time-ode-events") return null;
  const summary = result.publication.publication.summary as Record<string, unknown>;
  const range = (value: unknown) => {
    const r = value as { min?: unknown; max?: unknown } | null;
    return r && typeof r.min === "number" && Number.isFinite(r.min) && typeof r.max === "number" && Number.isFinite(r.max) ?
      `[${Number(r.min.toPrecision(8))}, ${Number(r.max.toPrecision(8))}]` : "Unavailable";
  };
  return <section aria-label="Scalar ODE search coverage" data-scalar-direction={typeof summary.direction === "string" ? summary.direction : undefined}><div className="graph2d-report-fit-metrics">
    {(["requestedInterval", "achievedInterval", "coveredInterval"] as const).map(key => <div key={key}><small>{({ requestedInterval: "Requested t", achievedInterval: "Achieved t", coveredInterval: "Covered t" })[key]}</small><strong>{range(summary[key])}</strong></div>)}
  </div><p className="graph2d-report-attention">Crossing filter: {String(summary.direction ?? "Unavailable")} · {typeof summary.publishedCrossings === "number" ? summary.publishedCrossings : "Unavailable"} matching sampled crossings · backward: {String(summary.backwardStop ?? "Unavailable")} · forward: {String(summary.forwardStop ?? "Unavailable")}.
    {result.status === "unsupported" ? " Search unavailable for these time bounds." : result.status === "incomplete" ? " Search incomplete; inspect uncovered time, level contacts or event limits in the evidence." : " Finite sampled observations; absence between samples is not established."}</p></section>;
}
const rerunKinds = (results: readonly GraphReportResult[]) => [...new Set(results.filter(r => graphReportAlgorithmWarning(r))
  .map(r => r.operation === "parametric-length" ? "traversal-length" : r.operation === "parametric-singularities" ? "singularity" : r.operation === "parametric-singularity-loop" ? "linked loop" : "signed-area"))];
function ParametricSingularityCoverage({ result }: { result: GraphReportResult }) {
  if (result.operation !== "parametric-singularities" || !result.publication || graphReportAlgorithmWarning(result)) return null;
  const summary = result.publication.publication.summary;
  return <section aria-label="Parametric singularity search coverage"><p className="graph2d-report-attention">
    {result.rows.length} published observations · {result.status === "incomplete" ? "Partial or unresolved evidence" : "Finite scan finished"}.
    No certified completeness; retraced intervals are candidates.
  </p><details className="graph2d-report-provenance"><summary>Coverage and native jet / branch evidence</summary>
    <p>Algorithm version: {result.publication.publication.provenance.operation.algorithmVersion}</p>
    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 220, overflow: "auto" }}>{JSON.stringify(summary.coverage, null, 2)}</pre>
    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 320, overflow: "auto" }}>{JSON.stringify(summary.events, null, 2)}</pre>
  </details></section>;
}
function SingularityLoopActions({ event, siblings, disabled, onMeasure }: { siblings:readonly ParametricSingularityEvent[]; event: ParametricSingularityEvent; disabled: boolean; onMeasure: (choice: SingularityLoopChoice) => void }) {
  const [reverse,setReverse]=useState(false);
  const choices=graph2DSingularityLoopChoices(event,siblings), [index,setIndex]=useState(0);
  const choice=choices[index]??choices[0];
  if (!choice) return null;
  return <div className="graph2d-linked-loop-actions">
    {choices.length>1 ? <label>Traversal interval<select aria-label="Choose linked traversal" value={String(index)} disabled={disabled} onClick={e=>e.stopPropagation()} onChange={e=>setIndex(Number(e.target.value))}>
      {choices.map((c,i)=><option key={i} value={i}>{c.label}: [{Number(c.min.toPrecision(8))}, {Number(c.max.toPrecision(8))}]</option>)}
    </select></label> : <small>t: [{Number(choice.min.toPrecision(8))}, {Number(choice.max.toPrecision(8))}]</small>}
    <label onClick={e=>e.stopPropagation()}><input type="checkbox" checked={reverse} disabled={disabled} onChange={e=>setReverse(e.target.checked)}/> Reverse traversal</label>
    <button disabled={disabled} onClick={e=>{e.stopPropagation();onMeasure({...choice,reverse});}}>Measure signed area + traversal length</button>
    <small>Closure rechecked; no closing chord.</small>
  </div>;
}
function ParametricMeasurementValidation({ result }: { result: GraphReportResult }) {
  if (!result.publication || !["parametric-area", "parametric-length"].includes(result.operation) || graphReportAlgorithmWarning(result)) return null;
  const length = result.operation === "parametric-length", quantity = length ? "length" : "area";
  const summary = result.publication?.publication.summary as Record<string, unknown> | undefined;
  const validation = summary?.validation as { checks?: unknown; disagreements?: unknown } | undefined;
  const version = result.publication?.publication.provenance.operation.algorithmVersion;
  return <section aria-label={length ? "Traversal length validation" : "Signed area validation"}><p>{length ? "Traversal-length" : "Signed-area"} algorithm v{version} · Nonuniform validation: {String(validation?.checks ?? "Unavailable")} checks; {String(validation?.disagreements ?? "Unavailable")} disagreements requiring refinement.</p>
    {result.status === "incomplete" && <p className="graph2d-report-attention">Full {quantity} and error withheld. {result.warnings.find(w => /candidate cells failed nonuniform/.test(w)) ?? "Integration or closure remains unresolved within the sample budget."}</p>}</section>;
}
export function Graph2DReport({ computationEvidence, inspectorRange, open, document, selectionEpoch = 0, singularityFocus, analyses, context, project, onSaveReport, onDeleteReport,
  onClose, onSelect, onAnalyze, onExport, onLocate, onLocateProbe, onDifference }: {
  computationEvidence?:import("react").ReactNode;
  inspectorRange?:{objectId:string;interval:{min:number;max:number};secondObjectId?:string;thirdObjectId?:string}|null;
  open: boolean; document: Graph2DDocument; selectionEpoch?: number; singularityFocus?: { resultId: string; eventId: string }; analyses: readonly Graph2DPublicationTable[]; context: Graph2DProbeContext;
  project?: Math3DProject | null; onSaveReport?: (report: ProjectGraphReport) => void; onDeleteReport?: (id: string) => void;
  onClose: () => void; onSelect: (id: string) => void; onAnalyze: () => void; onExport: () => void;
  onLocate?: (result: GraphReportResult, target: GraphReportTarget) => void;
  onLocateProbe?: (id: string) => void; onDifference?: (result: GraphReportResult) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null), opener = useRef<HTMLElement | null>(null), preview = useRef<HTMLIFrameElement>(null);
  const latest = useRef(document); latest.current = document;
  const [tab, setTab] = useState("Analysis"), [scope, setScope] = useState("selected"), [query, setQuery] = useState("");
  const [category, setCategory] = useState("All evidence"), [expanded, setExpanded] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [imported, setImported] = useState<GraphReportResult[]>([]);
  const [settings, setSettings] = useState(() => initialSettings(document));
  const [plan, setPlan] = useState<ProjectGraphReport["plan"]>({ scope: "selected", objectIds: [], operations: ["critical", "integral", "arc-length"] });
  const [operations, setOperations] = useState<GraphReportOperation[]>(["critical", "integral", "arc-length"]);
  const [name, setName] = useState(`${document.metadata.title} report`.slice(0, 160));
  const [figureCapture, setFigureCapture] = useState<{ hash: string; image: string | null } | null>(null);
  const image = figureCapture?.hash === document.identity.structuralHash ? figureCapture.image : null;
  const [loaded, setLoaded] = useState<ProjectGraphReport | null>(null), [notice, setNotice] = useState(""), [saving, setSaving] = useState(false);
  const [layout, setLayout] = useState<GraphReportLayout>({ title: document.metadata.title, annotation: "", resultIds: [], orientation: "portrait" });
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null), [html, setHtml] = useState<{ key: string; value: string } | null>(null);
  const [layoutError, setLayoutError] = useState("");
  const [pdf, setPdf] = useState<{ url: string; key: string } | null>(null), [pdfBusy, setPdfBusy] = useState(false);
  const [focusedResult, setFocusedResult] = useState<string | null>(null), [focusedRow, setFocusedRow] = useState<number | null>(null);
  const plotSelection = JSON.stringify([document.selection, selectionEpoch]);
  const previousSelection = useRef(plotSelection);
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);
  const queue = useGraphReportQueue(document, open, context);
  const workspaceEvidence = useMemo(() => !open ? [] : [...graphReportWorkspaceResults(document, analyses, initialSettings(document)),
    ...(document.display.pinnedProbes ?? []).filter(p => graph2DPinnedProbeState(document, p, context) === "current").map(p => ({
      id: `probe-${p.id}-${document.identity.structuralHash.slice(7, 23)}`, source: { ...document.identity }, objectId: p.objectId,
      label: `${document.source.objects.find(o => o.id === p.objectId)?.label ?? p.objectId} · pinned probe ${p.label}`,
      operation: "workspace" as const, status: "complete" as const, method: "checked saved probe", settings: initialSettings(document),
      columns: ["Label", "x", "y", "Parameter", "Validity"], rows: [[p.label, p.x, p.y, p.parameter ?? null, "current"]],
      targets: [{ label: p.label, objectId: p.objectId, point: { x: p.x, y: p.y } }], segments: [], publication: null,
      warnings: ["Checked against the current source and available evidence. Integrated/sample-linked probes remain approximate observations; coordinates do not imply dimensional compatibility."] } as GraphReportResult))], [open, document, analyses, context]);
  useEffect(() => {
    if (!open) return;
    setImported(old => {
      const merged = [...new Map([...old.filter(r => graphReportResultCurrent(document, r)), ...workspaceEvidence].map(r => [r.id, r])).values()].slice(-32);
      return merged.map(r => r.id).join() === old.map(r => r.id).join() ? old : merged;
    });
  }, [open, workspaceEvidence]);
  useEffect(() => {
    const dialog = ref.current!;
    if (open) {
      setFigureCapture({ hash: document.identity.structuralHash, image: captureGraphReportFigure() });
      if (!dialog.open) { opener.current = globalThis.document.activeElement as HTMLElement;
        dialog.show(); dialog.querySelector<HTMLButtonElement>("button")?.focus(); }
    } else if (dialog.open) { dialog.close(); opener.current?.focus(); }
  }, [open, document.identity.id, document.identity.structuralHash]);
  const current = [...new Map([...imported, ...queue.results].filter(r => graphReportResultCurrent(document, r)).map(r => [r.id, r])).values()];
  const historical = queue.results.filter(r => !graphReportResultCurrent(document, r)).length;
  const workspaceTables = analyses.filter(t => graphReportCurrent(document, t));
  const snapshotResults = loaded ? loaded.results : current;
  useEffect(() => {
    if (!open || previousSelection.current === plotSelection) return;
    previousSelection.current = plotSelection;
    const candidates = current.filter(r => r.objectId === document.selection.objectId || r.targets.some(t => t.secondaryObjectId === document.selection.objectId));
    if (!candidates.length) { setFocusedResult(null); return; }
    let result = candidates.find(r => r.id === focusedResult) ?? candidates[0]!, row: number | null = null;
    const probe = document.selection.probe;
    if (probe) {
      let distance = Infinity;
      for (const candidate of candidates) candidate.targets.forEach((target, i) => {
        if (!target.point) return;
        const d = Math.hypot((target.point.x - probe.x) / (document.display.viewport.xMax - document.display.viewport.xMin),
          (target.point.y - probe.y) / (document.display.viewport.yMax - document.display.viewport.yMin));
        if (d < distance) { distance = d; result = candidate; row = i; }
      });
      // Only a nearby actual result marker is a row match; a curve selection still reveals its source card.
      if (distance > .025) row = null;
    }
    setFocusedResult(result.id); setFocusedRow(row); setCategory("All evidence"); setQuery(""); setTab("Analysis");
  }, [open, plotSelection]);
  useEffect(() => {
    if (!open || !singularityFocus) return;
    const result=current.find(r=>r.id===singularityFocus.resultId);
    if (!result) return;
    const row=graphReportSingularityEvents(document,result).findIndex(e=>e.id===singularityFocus.eventId);
    if(row<0) return;
    setFocusedResult(result.id);setFocusedRow(row);setCategory("All evidence");setQuery("");setTab("Analysis");
  }, [open,singularityFocus?.resultId,singularityFocus?.eventId]);
  useEffect(() => { if (!focusedResult || tab !== "Analysis") return;
    const timer = setTimeout(() => { const card = ref.current?.querySelector(`[data-result-id="${CSS.escape(focusedResult)}"]`);
      (card?.querySelector('[data-row-selected="true"]') ?? card)?.scrollIntoView({ block: "nearest" }); }, 50);
    return () => clearTimeout(timer);
  }, [focusedResult, focusedRow, tab]);
  const selection = (selectedIds ?? snapshotResults.map(r => r.id)).filter(id => snapshotResults.some(r => r.id === id));
  const buildSnapshot = async (): Promise<ProjectGraphReport> => {
    if (selection.length > 48) throw new Error("Choose at most 48 result cards in Publication before saving or exporting.");
    const identity = { ...document.identity };
    const figure = loaded ? loaded.figure : await graphReportRaster(image);
    if (!loaded && !graphReportResultCurrent(latest.current, { source: identity })) throw new Error("Source changed while capturing. Reopen the report and recompute.");
    return parseProjectGraphReport({ format: "math3d.graph-report.v1", id: loaded?.id ?? crypto.randomUUID(), name: name.trim(),
      createdAt: loaded?.createdAt ?? Date.now(), source: loaded?.source ?? identity, settings: loaded?.settings ?? settings,
      results: snapshotResults.filter(r => selection.includes(r.id)), plan: loaded?.plan ?? plan, figure, units: loaded?.units ?? { x: document.display.axes.axisLabels?.xUnit || "unspecified", y: document.display.axes.axisLabels?.yUnit || "unspecified" },
      layout: { ...layout, resultIds: selection }, recipe: loaded?.recipe ?? { id: crypto.randomUUID(), revision: 1, parentId: null,
        sourceDocument: document, changes: ["Initial saved recipe and checked evidence."] } });
  };
  const layoutKey = open && tab === "Publication" ? JSON.stringify({ source: document.identity, loaded, name, layout, selection, settings, plan, results: snapshotResults, image }) : "";
  useEffect(() => {
    if (!open || tab !== "Publication") return;
    let stopped = false;
    setLayoutError("");
    const timer = setTimeout(() => { buildSnapshot().then(snapshot => { if (!stopped) setHtml({ key: layoutKey, value: graphReportPublicationHtml(snapshot) }); })
      .catch(error => { if (!stopped) setLayoutError((error as Error).message); }); }, 150);
    return () => { stopped = true; clearTimeout(timer); };
  }, [open, tab, layoutKey]);
  const run = (requested = operations, compatibleOnly = false) => {
    setLoaded(null); setSelectedIds(null); setNotice("");
    const ids = scope === "scene" ? document.source.objects.map(o => o.id) : document.selection.objectId ? [document.selection.objectId] : [];
    const selectedOperations=requested.filter(o=>o!=="parametric-singularity-loop");
    const {singularityLoop: _link, ...regularSettings}=settings;
    setSettings(regularSettings);
    setPlan({ scope: scope as "selected" | "scene", objectIds: ids, operations: selectedOperations, compatibleOnly });
    void queue.start(ids, selectedOperations, regularSettings, compatibleOnly ? (id, operation) => compatible(document.source.objects.find(o => o.id === id)?.kind ?? "").includes(operation) : undefined);
  };
  const runLinkedLoop = (parent: GraphReportResult, eventId: string, choice: SingularityLoopChoice) => {
    try {
      const linked=prepareGraphReportSingularityLoop(document,parent,eventId,choice,settings);
      setLoaded(null);setSelectedIds(null);setNotice("Replaying the selected source-linked singularity and checking numerical closure. The saved recipe will rerun this linked measurement.");
      setSettings(linked);setPlan({scope:"selected",objectIds:[parent.objectId],operations:["parametric-singularity-loop"]});setOperations(["parametric-singularity-loop"]);setScope("selected");
      void queue.start([parent.objectId],["parametric-singularity-loop"],linked);
    } catch (e) {setNotice((e as Error).message);}
  };
  const runCompatible = () => {
    const sources = document.source.objects.filter(o => scope === "scene" || o.id === document.selection.objectId);
    const requested = [...new Set(sources.flatMap(o => compatible(o.kind)))];
    setOperations(requested); run(requested, true);
  };
  const save = async () => {
    try { setSaving(true); if (!onSaveReport) throw new Error("Project persistence is unavailable in this host.");
      if (loaded && !graphReportResultCurrent(document, loaded)) throw new Error("Historical evidence cannot be saved as current. Export it or recompute for this source.");
      const snapshot = await buildSnapshot();
      const saved = { ...snapshot, id: crypto.randomUUID(), createdAt: Date.now(), recipe: loaded && snapshot.recipe ? { ...snapshot.recipe,
        revision: snapshot.recipe.revision + 1, parentId: loaded.id, changes: ["Saved a new publication revision; retained checked numerical evidence."] } : snapshot.recipe };
      onSaveReport(saved); setLoaded(saved);
      setNotice("Named report saved inside the Project. It is retained across restarts and Project export.");
    } catch (e) { setNotice((e as Error).message); } finally { setSaving(false); }
  };
  const rerun = async (base: ProjectGraphReport) => {
    try {
      if (!onSaveReport) throw new Error("Project persistence is unavailable in this host.");
      if (base.source.id !== document.identity.id || base.plan.objectIds.some(id => !document.source.objects.some(o => o.id === id))) throw new Error("Recipe sources are missing or belong to another document. Open the original Project; sources are never guessed.");
      if (base.plan.operations.includes("parametric-singularity-loop") && !graphReportResultCurrent(document,base)) throw new Error("Linked measurement is historical. Recompute the source singularity scan and choose a new interval.");
      if (!base.plan.operations.length || base.plan.operations.every(op => op === "workspace")) throw new Error("This snapshot has no rerunnable operations. Compute a report and save its recipe first.");
      setSaving(true); setNotice(""); setTab("Analysis"); setLoaded(null); setSelectedIds(null);
      const source = document, captured = captureGraphReportFigure();
      setSettings(base.settings); setPlan(base.plan); setOperations(base.plan.operations); setScope(base.plan.scope);
      const run = await queue.start(base.plan.objectIds, base.plan.operations, base.settings,
        base.plan.compatibleOnly ? (id, op) => compatible(source.source.objects.find(o => o.id === id)?.kind ?? "").includes(op) : undefined);
      if (!run || run.cancelled || run.failed || !run.results.length) throw new Error("Rerun cancelled or failed. No saved revision was created; completed evidence remains available.");
      if (!graphReportResultCurrent(latest.current, { source: source.identity })) throw new Error("Source changed. Rerun evidence cannot be saved as current.");
      const figure = await graphReportRaster(captured);
      if (!graphReportResultCurrent(latest.current, { source: source.identity })) throw new Error("Source changed during capture; revision withheld.");
      const revision = (base.recipe?.revision ?? 1) + 1;
      // Linked recipes replay the selected measurement and validate its parent scan.
      // Keep other recorded current-source observations in that saved publication.
      const replayed = base.plan.operations.includes("parametric-singularity-loop") ?
        [...new Map([...base.results,...run.results].map(r=>[r.id,r])).values()] : run.results;
      const snapshot = parseProjectGraphReport({ ...base, id: crypto.randomUUID(), createdAt: Date.now(), source: source.identity,
        results: replayed, figure, units: { x: source.display.axes.axisLabels?.xUnit || "unspecified", y: source.display.axes.axisLabels?.yUnit || "unspecified" },
        layout: { ...base.layout, resultIds: replayed.map(r => r.id) },
        recipe: { id: base.recipe?.id ?? base.id, revision, parentId: base.id, sourceDocument: source,
          changes: [`Source r${base.source.revision} → r${source.identity.revision}; ${base.source.structuralHash === source.identity.structuralHash ? "source unchanged" : "source changed"}.`, ...graphReportRevisionChanges(base.results, replayed)] } });
      onSaveReport(snapshot); queue.load(replayed); setLoaded(snapshot); setName(snapshot.name); setLayout(snapshot.layout);
      setNotice(`Recipe revision ${revision} saved in Project. Review changes in Saved. Incomplete results retain their status.`);
    } catch (e) { setNotice((e as Error).message); } finally { setSaving(false); }
  };
  const renderPdf = async (exportFile: boolean) => {
    try {
      if (!window.graphReportPdf) throw new Error("Direct PDF export requires the desktop host. Use Print publication → Save as PDF in this browser.");
      setPdfBusy(true); setNotice("");
      const snapshot = await buildSnapshot(), key = layoutKey;
      const output = await window.graphReportPdf.render(graphReportPublicationHtml(snapshot), exportFile);
      const url = URL.createObjectURL(new Blob([new Uint8Array(output.bytes)], { type: "application/pdf" }));
      setPdf({ url, key });
      setNotice(output.saved ? "PDF exported. The paginated preview below shows the same PDF bytes." : output.cancelled ? "PDF save cancelled. The page preview remains available." : "PDF page preview ready. Export PDF saves the matching layout.");
    } catch (e) { setNotice((e as Error).message); } finally { setPdfBusy(false); }
  };
  const matches = (label: string) => label.toLowerCase().includes(query.toLowerCase());
  const visibleResults = [...current, ...queue.results.filter(r => !graphReportResultCurrent(document, r))].filter(r =>
    matches(`${r.label} ${r.method} ${r.rows.slice(0, 8).flat().join(" ")}`) && (category === "All evidence" || family(r) === category));
  const saved = project?.graphReports ?? [];
  if (!open) return <dialog ref={ref} className="graph2d-report" />;
  return <dialog ref={ref} className="graph2d-report" aria-labelledby="graph-report-title" data-testid="graph2d-report" data-expanded={expanded} data-files-open={filesOpen}
    onKeyDown={e => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); onClose(); } }}
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <header><div><small>GRAPHS / ANALYSIS WORKSPACE</small><h2 id="graph-report-title">Graph Report</h2>
      <p>{document.metadata.title} · source r{document.identity.revision} · {project?.metadata.title ?? "Project created when saving"}</p></div>
      <button onClick={() => setExpanded(value => !value)}>{expanded ? "Restore split view" : "Expand report"}</button>
      <button onClick={onClose}>Close Graph Report</button></header>
    <button className="graph2d-report-mobile-files" aria-expanded={filesOpen} aria-controls="graph-report-file-actions" onClick={() => setFilesOpen(value => !value)}>Save and export</button>
    <div className="graph2d-report-actions" id="graph-report-file-actions"><label>Report name<input maxLength={160} value={name} onChange={e => setName(e.target.value)} /></label>
      <button disabled={saving || queue.busy} onClick={() => void save()}>{saving ? "Saving…" : "Save to Project"}</button>
      <button onClick={() => void buildSnapshot().then(s => download("graph-report.json", JSON.stringify(s, null, 2), "application/json")).catch(e => setNotice(e.message))}>JSON</button>
      <button onClick={() => { try { download("graph-report.csv", graphReportCsv(current), "text/csv"); } catch (e) { setNotice((e as Error).message); } }}>CSV</button>
      <button onClick={() => setTab("Publication")}>Publication preview</button><button onClick={onExport}>Graph image/data export</button></div>
    {notice && <p role="status">{notice}</p>}
    <div className="graph2d-report-summary"><span>{document.source.objects.length} scene objects</span><span>{current.length} current report results</span>
      <span>{historical} historical results withheld</span><span>{analyses.length - workspaceTables.length} stale tables withheld</span><span>{saved.length} Project reports</span></div>
    {rerunKinds(snapshotResults).map(kind => <p key={kind} className="graph2d-report-attention" role="note">Earlier {kind} algorithm evidence requires rerun. Recorded values are retained; use the recipe Rerun action in Saved to compute a new revision.</p>)}
    <nav aria-label="Graph report sections" role="tablist" onKeyDown={e => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
      const at = tabs.indexOf(e.target as HTMLButtonElement), next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (at + (e.key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length;
      e.preventDefault(); tabs[next]?.click(); tabs[next]?.focus();
    }}>{["Analysis", "Compare", "Publication", "Lineage", "Registry", "Saved"].map(name =>
      <button key={name} role="tab" aria-selected={tab === name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</nav>
    <div className="graph2d-report-content">
    {computationEvidence && <section><h3>Session calculation</h3>{computationEvidence}</section>}
    <div className="graph2d-report-filters"><label>Compute scope<select value={scope} onChange={e => setScope(e.target.value)}><option value="selected">Selected graph</option><option value="scene">Whole scene</option></select></label>
      <label>Find in report<input value={query} onChange={e => setQuery(e.target.value)} /></label></div>
    {(tab === "Analysis" || tab === "Compare") && <>
      <section className="graph2d-report-overview"><div><small>CHECKED EVIDENCE</small><h3>{current.length ? "Your analysis is ready to explore" : "Build an analysis for this scene"}</h3>
        <p>{imported.length} existing workspace cards included automatically. Results stay linked to their source and can be selected for publication.</p></div>
        <button disabled={queue.busy} onClick={runCompatible}>Compute compatible analyses</button></section>
      <div className="graph2d-report-families">{["All evidence", "Calculus", "Curves", "Fitting", "Dynamics", "Studies", "Probes"].map(name => <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name} <b>{name === "All evidence" ? current.length : current.filter(r => family(r) === name).length}</b></button>)}</div>
      {tab === "Compare" && <section><h3>Function measurement summary</h3><p>Each row retains its own interval, units and status. Bounded root candidates are observations, not a proof of all roots.</p><div className="graph2d-report-table"><table><thead><tr><th>Function / measurement</th><th>Requested interval</th><th>Value / candidates</th><th>Estimated error</th><th>Status</th></tr></thead><tbody>
        {current.filter(r => ["integral", "arc-length", "parametric-length", "critical", "area-between"].includes(r.operation)).map(r => <tr key={r.id}><td>{r.label}</td><td>[{r.settings.min}, {r.settings.max}]</td><td>{r.operation === "critical" ? r.rows.filter(row => row[0] === "zero").length : String(r.rows[0]?.[r.operation === "parametric-length" ? 2 : 0] ?? "Unavailable")}</td><td>{r.operation === "critical" ? "Residuals in evidence" : String(r.rows[0]?.[r.operation === "parametric-length" ? 3 : 1] ?? "Unavailable")}</td><td>{graphReportAlgorithmWarning(r) ? "recorded — rerun required" : r.status}</td></tr>)}
      </tbody></table></div></section>}
      <section className="graph2d-report-results"><h3>Analysis evidence <small>{visibleResults.length} cards · source r{document.identity.revision}</small></h3>
      {visibleResults.map(result => {
        const valid = graphReportResultCurrent(document, result), algorithmWarning = graphReportAlgorithmWarning(result);
        const singularityEvents=valid&&!algorithmWarning?graphReportSingularityEvents(document,result):[];
        const clusters=singularityEvents.length?reconcileGraphContacts(document,result,current):[];
        return <article className="graph2d-report-evidence" key={result.id} data-result-id={result.id} data-selected={focusedResult === result.id} data-status={!valid ? "historical" : algorithmWarning ? "rerun-required" : result.status}>
          <div className="graph2d-report-result-heading"><div><small>{family(result)} · {result.operation === "workspace" ? "WORKSPACE" : "REPORT JOB"}</small><h3>{result.label}</h3><p>{result.method}</p></div><strong className="graph2d-report-badge">{!valid ? "historical — values withheld" : algorithmWarning ? "recorded — rerun required" : result.status}</strong></div>
          {algorithmWarning && <p className="graph2d-report-attention">{algorithmWarning}</p>}
          {clusters.length>0&&<details><summary>Visit and crossing evidence</summary>
            {clusters.map(c=><p key={c.event.id}>{c.event.kind} · {c.event.evidence} · {c.visits.length} visits · {c.pairs.length} matched pairs
              {c.pairs.flatMap(p=>p.evidence.map(o=><span key={o.id}> · {o.algorithm} t={o.tA}, {o.tB} · residual {o.residual}</span>))}</p>)}
            <small>A bounded scan can miss contacts. Matches preserve the original evidence level.</small></details>}
          {valid && <><ScalarOdeCoverage result={result} /><ParametricMeasurementValidation result={result} /><ParametricSingularityCoverage result={result} /><details className="graph2d-report-provenance"><summary>Source, settings and numerical validity · r{result.source.revision}</summary><code>{result.source.structuralHash}</code><ul>{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            {result.publication && <p>Original kernel settings: {JSON.stringify(result.publication.publication.provenance.operation.parameters)}</p>}</details>
            {result.status === "unsupported" && <p className="graph2d-report-attention">{result.warnings.find(w => /requires|missing|unverified|unavailable|undefined|outside|Choose|Select|needs/.test(w)) ?? result.warnings.at(-1) ?? "No compatible analysis is available for this source."}</p>}
            {result.operation === "area-between" && result.status === "incomplete" &&
              <p className="graph2d-report-attention">{result.publication?.publication.diagnostics[0]?.message}</p>}
            {family(result) === "Fitting" && <div className="graph2d-report-fit-metrics">{["n", "sse", "residualSD", "rSquared", "excluded"].map(key => { const summary = result.publication?.publication.summary as Record<string, unknown> | undefined; const value = summary?.[key]; return typeof value === "number" || value === null ? <div key={key}><small>{({ n: "Observations", sse: "SSE", residualSD: "Residual SD", rSquared: "R²", excluded: "Excluded rows" })[key]}</small><strong>{typeof value === "number" ? Number(value.toPrecision(6)) : "Unavailable"}</strong></div> : null; })}</div>}
            {family(result) === "Fitting" && (() => { const summary = result.publication?.publication.summary as Record<string, unknown> | undefined;
              return Array.isArray(summary?.coefficients) ? <details className="graph2d-report-provenance"><summary>Model and coefficients · {String(summary.model ?? "fit")}</summary>
                <p>{typeof summary.basis === "string" ? summary.basis : "Model parameters in the original kernel parameterization."} {typeof summary.center === "number" && `center=${summary.center}; scale=${summary.scale}`}</p>
                <table><thead><tr><th>Coefficient</th><th>Value</th></tr></thead><tbody>{summary.coefficients.map((v, i) => <tr key={i}><td>c{i}</td><td>{typeof v === "number" ? Number(v.toPrecision(12)) : "Unavailable"}</td></tr>)}</tbody></table></details> : null; })()}
            {["comparison", "sweep", "sweep-metrics", "regression"].includes(result.operation) ? <StudyChart result={result} /> : null}
            {result.operation === "study-map" && result.rows.length > 0 && <GraphReportStudyMap result={result} />}
            {result.operation === "comparison" && result.status !== "unsupported" && <div className="graph2d-report-actions">
              <button onClick={() => onLocate?.(result, { label: result.label, objectId: result.objectId, interval: { min: result.settings.min, max: result.settings.max } })}>Show difference in plot</button>
              <button onClick={() => { try { onDifference?.(result); } catch (e) { setNotice((e as Error).message); } }}>Add difference curve to scene</button></div>}
            {result.operation==="parametric-singularity-loop" && <p className="graph2d-report-attention">Linked event: {result.settings.singularityLoop?.eventId ?? "Unavailable"}. Signed area is not geometric union area; length counts repeated traversal.</p>}
            {result.columns.length > 0 && <div className="graph2d-report-table"><table><thead><tr>{result.columns.map((c, i) => <th key={i}>{c}</th>)}<th>Plot link</th></tr></thead><tbody>{result.rows.slice(0, 256).map((row, i) => <tr key={i} data-row-selected={focusedResult === result.id && focusedRow === i}
              onClick={() => { setFocusedResult(result.id); setFocusedRow(i); if (!algorithmWarning && result.targets[i]) onLocate?.(result, result.targets[i]!); }}>
              {row.map((v, j) => <td key={j}>{v === null ? "Unavailable" : typeof v === "number" ? Number(v.toPrecision(8)) : v}</td>)}<td>{result.targets[i] && <button disabled={!!algorithmWarning} onClick={event => { event.stopPropagation(); setFocusedResult(result.id); setFocusedRow(i); onLocate?.(result, result.targets[i]!); }}>Locate {result.targets[i]!.label}</button>}{singularityEvents[i] && <SingularityLoopActions siblings={singularityEvents} key={singularityEvents[i]!.id} event={singularityEvents[i]!} disabled={queue.busy || saving} onMeasure={choice=>runLinkedLoop(result,singularityEvents[i]!.id,choice)}/>}</td></tr>)}</tbody></table></div>}
            {result.status !== "unsupported" && !result.rows.length && <p>No candidates found within this bounded scan. This does not prove absence.</p>}
          </>}
        </article>;
      })}
      {!visibleResults.length && <p>No matching evidence yet. Compute compatible analyses above, or select another family.</p>}</section>
      <details className="graph2d-report-compute" open><summary>{tab === "Compare" ? "Configure function and parameter comparisons" : "Configure and compute analyses"}</summary>
        {inspectorRange&&inspectorRange.objectId===document.selection.objectId&&!loaded&&<button type="button" disabled={queue.busy||saving} onClick={()=>{
          setScope("selected");setOperations(inspectorRange.secondObjectId?["area-between"]:["integral"]);
          setSettings(({ singularityLoop, thirdObjectId: _previous, ...rest }) => ({ ...rest, ...inspectorRange.interval,
            secondObjectId: inspectorRange.secondObjectId ?? "",
            ...(inspectorRange.thirdObjectId && { thirdObjectId: inspectorRange.thirdObjectId }) }));
        }}>Use inspector bounds [{inspectorRange.interval.min}, {inspectorRange.interval.max}]</button>}
        <p>Each job uses the captured source, authored domains and bounded numerical kernels. Up to 48 jobs per run; each worker has a 10 second deadline. The work allowance applies to sampling, fitting rows or the primary kernel; derivative/interval classification retains its fixed kernel policy.</p>
        <p>Numerical tolerance applies to derivative and integration kernels; critical-point scans retain their own policy. Intersections retain their kernel tolerance; sweeps are finite point samples.</p>
        {operations.includes("parametric-length") && <p>Parametric traversal length uses t bounds and absolute length tolerance. It integrates authored speed magnitude independently of the plot, counting retracing without cancellation. Candidate cells must pass nonuniform quadrature agreement. The shared budget counts all speed samples including validation (up to four expression evaluations each). Supported symbolic coordinate derivatives are required; finite zero speed is valid. Undefined cells, unresolved validation or an exhausted budget withhold the full length and error. Finite agreement is not certification.</p>}
        {operations.includes("parametric-area") && <>
          <p>Signed loop area uses the t bounds below, wholly inside the authored domain with included endpoints. It integrates ½(x y′ − y x′) from the source, independently of the viewport. Counterclockwise traversal is positive; repeated loops count and opposite lobes cancel. This is not geometric union area. Choose this operation explicitly for a closed parametric loop.</p>
          <p>Numerical tolerance is absolute area tolerance. Endpoint closure tolerance is a separate absolute coordinate-distance tolerance. No closing chord is inserted. Candidate cells must also pass nonuniform quadrature agreement within the same sample budget. Open loops, undefined source cells or unresolved validation withhold the full area. The error estimate does not certify closure or bound all undetected oscillations/discontinuities.</p>
          <label>Endpoint closure tolerance<input type="number" step="any" min="0" value={Number.isFinite(settings.closureTolerance ?? GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE) ? settings.closureTolerance ?? GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE : ""}
            onChange={e => setSettings(s => ({ ...s, closureTolerance: e.target.value.trim() ? Number(e.target.value) : NaN }))} /></label>
        </>}
        {operations.includes("parametric-self-crossings") && <p>Self-crossings use t bounds and the numerical tolerance as a maximum coordinate residual. The search compares separate branches within the chosen interval and reports where the scan is incomplete.</p>}
        {operations.includes("area-between") && <p>Area between functions integrates the absolute vertical gap between the selected graph and the second function. The x bounds are trimmed to their shared domain. Choose included endpoints.</p>}
        {operations.includes("parametric-singularities") && !operations.includes("parametric-area") && <label>Linked loop endpoint closure tolerance<input type="number" step="any" min="0" value={Number.isFinite(settings.closureTolerance ?? GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE) ? settings.closureTolerance ?? GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE : ""}
            onChange={e=>setSettings(s=>({...s,closureTolerance:e.target.value.trim()?Number(e.target.value):NaN}))}/></label>}
        {operations.includes("parametric-singularity-loop") && <p>The last recipe is a linked loop measurement. Select another singularity row to measure it, or use Saved → Rerun to replay the saved linked recipe.</p>}
        {operations.includes("parametric-singularities") && <p>Singularities use t bounds and a shared raw-expression evaluation budget to search for crossings, tangencies, cusps, stationary parameters and repeated visits. Retraced intervals are candidates; a completed scan does not prove absence of other singularities.</p>}
        <div className="graph2d-report-options">{(["min", "max", "tolerance", "maxEvaluations"] as const).map(key => <label key={key}>{({
          min: operations.some(o => o === "parametric-self-crossings" || o === "parametric-singularities") ? "From x / t / θ" : "From x / θ",
          max: operations.some(o => o === "parametric-self-crossings" || o === "parametric-singularities") ? "To x / t / θ" : "To x / θ",
          tolerance: "Numerical tolerance", maxEvaluations: "Evaluation budget" })[key]}
          <input type="number" step="any" value={Number.isFinite(settings[key]) ? settings[key] : ""} onChange={e => setSettings(s => ({ ...s, [key]: e.target.value.trim() ? Number(e.target.value) : NaN }))} /></label>)}</div>
        <fieldset><legend>Operations</legend>{GRAPH_REPORT_OPERATIONS.filter(o => o !== "workspace" && o !== "parametric-singularity-loop").map(operation => <label key={operation}><input type="checkbox" checked={operations.includes(operation)}
          onChange={e => setOperations(old => e.target.checked ? [...old, operation] : old.filter(o => o !== operation))} />{names[operation]}</label>)}</fieldset>
        <div className="graph2d-report-options"><label>Evaluation coordinate x / t / θ<input type="number" step="any" value={Number.isFinite(settings.fixedX) ? settings.fixedX : ""} onChange={e => setSettings(s => ({ ...s, fixedX: e.target.value.trim() ? Number(e.target.value) : NaN }))} /></label>
          {operations.includes("ode") && <label>Event horizontal level y<input type="number" step="any" value={settings.eventLevel ?? 0} onChange={e => setSettings(s => ({ ...s, eventLevel: e.target.valueAsNumber }))} /></label>}</div>
        {operations.includes("ode") && document.source.objects.some(o => o.kind === "time-ode" && (scope === "scene" || o.id === document.selection.objectId)) && <>
          <label>Scalar ODE crossing direction<select aria-label="Scalar ODE crossing direction" value={settings.eventDirection ?? "both"} onChange={e => setSettings(s => ({ ...s, eventDirection: e.target.value as GraphReportSettings["eventDirection"] }))}>
            <option value="both">Both directions</option><option value="rising">Rising only</option><option value="falling">Falling only</option></select></label>
          <p>For scalar time ODEs, the bounds above are time t and the horizontal event level is state x(t). One IVP has one trajectory, including its shared seed once. Direction uses increasing physical time. Requested and achieved coverage are retained; truncated searches are incomplete. One-sided endpoint hits are labelled. This filter applies only to scalar time ODEs; event times remain sample-interpolated.</p>
        </>}
        {operations.includes("regression") && <div className="graph2d-report-options"><label>Fitting model<select aria-label="Fitting model" value={settings.regressionModel ?? "linear"} onChange={e => setSettings(s => ({ ...s, regressionModel: e.target.value as GraphReportSettings["regressionModel"] }))}>{["linear", "quadratic", "cubic", "quartic", "spline", "exponential-decay", "logistic-growth"].map(m => <option key={m}>{m}</option>)}</select></label>
          {(["smoothing", "fitAmplitude", "fitRate", "fitMidpoint"] as const).map(key => <label key={key}>{({ smoothing: "Spline smoothing", fitAmplitude: "Initial amplitude / capacity", fitRate: "Initial rate", fitMidpoint: "Initial midpoint" })[key]}<input type="number" step="any" value={settings[key] ?? (key === "smoothing" ? .001 : key === "fitMidpoint" ? 0 : 1)} onChange={e => setSettings(s => ({ ...s, [key]: e.target.valueAsNumber }))} /></label>)}</div>}
        {(tab === "Compare" || operations.some(o => ["comparison", "intersections", "area-between", "sweep", "sweep-metrics", "study-map"].includes(o))) && <div className="graph2d-report-options">
          <label>Second function<select aria-label="Second function" value={settings.secondObjectId} onChange={e => {
            const secondObjectId = e.target.value;
            setSettings(({ thirdObjectId, ...rest }) => ({ ...rest, secondObjectId,
              ...(thirdObjectId && secondObjectId && thirdObjectId !== secondObjectId && { thirdObjectId }) }));
          }}><option value="">Choose a second function</option>
            {document.source.objects.filter(o => o.kind === "explicit-cartesian").map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
          {operations.includes("area-between") && settings.secondObjectId && <label>Third function<select value={settings.thirdObjectId ?? ""}
            onChange={e => {
              const thirdObjectId = e.target.value;
              setSettings(({ thirdObjectId: _previous, ...rest }) => ({ ...rest, ...(thirdObjectId && { thirdObjectId }) }));
            }}>
            <option value="">Pair only</option>{document.source.objects.filter(o => o.kind === "explicit-cartesian" && o.id !== settings.secondObjectId)
              .map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select></label>}
          <label>Sweep parameter<select aria-label="Sweep parameter" value={settings.parameter} onChange={e => setSettings(s => ({ ...s, parameter: e.target.value }))}><option value="">Choose a saved parameter</option>{document.source.variables.filter(p => p.control).map(p => <option key={p.name}>{p.name}</option>)}</select></label>
          {(["parameterMin", "parameterMax", "samples", "fixedX"] as const).map(key => <label key={key}>{({ parameterMin: "Parameter from", parameterMax: "Parameter to", samples: "Sweep samples (2–64)", fixedX: "Fixed authored x" })[key]}
            <input type="number" step="any" value={Number.isFinite(settings[key]) ? settings[key] : ""} onChange={e => setSettings(s => ({ ...s, [key]: e.target.value.trim() ? Number(e.target.value) : NaN }))} /></label>)}</div>}
        {operations.some(op => ["sweep-metrics", "convergence", "study-map"].includes(op)) && <label>Measurement to sweep<select value={settings.sweepMetric ?? "integral"} onChange={e => setSettings(s => ({ ...s, sweepMetric: e.target.value as GraphReportSettings["sweepMetric"] }))}><option value="integral">Signed integral</option><option value="arc-length">Arc length</option><option value="zero-count">Bounded zero candidate count</option></select></label>}
        {operations.includes("convergence") && <label>Refinement levels (3–6)<input type="number" min={3} max={6} value={settings.refinementLevels ?? 4} onChange={e => setSettings(s => ({ ...s, refinementLevels: e.target.valueAsNumber }))} /></label>}
        {operations.includes("study-map") && <div className="graph2d-report-options"><label>Second sweep parameter<select aria-label="Second sweep parameter" value={settings.parameter2 ?? ""} onChange={e => setSettings(s => ({ ...s, parameter2: e.target.value }))}><option value="">Choose a different saved parameter</option>{document.source.variables.filter(p => p.control).map(p => <option key={p.name}>{p.name}</option>)}</select></label>
          {(["parameter2Min", "parameter2Max", "mapSize"] as const).map(key => <label key={key}>{({ parameter2Min: "Second parameter from", parameter2Max: "Second parameter to", mapSize: "Map size per axis (2–12)" })[key]}<input type="number" step="any" value={settings[key] ?? (key === "mapSize" ? 5 : key === "parameter2Min" ? -1 : 1)} onChange={e => setSettings(s => ({ ...s, [key]: e.target.valueAsNumber }))} /></label>)}
          <p>Evaluation budget is shared across all cells or refinement levels. Incomplete values stay masked; control ranges and authored function domains are respected.</p></div>}
        <div className="graph2d-report-actions"><button disabled={queue.busy} onClick={() => run()}>Compute report</button><button disabled={!queue.busy} onClick={queue.cancel}>Cancel computation</button>
          <button disabled={queue.busy} onClick={() => { queue.load([]); setLoaded(null); setSelectedIds(null); setNotice("Computed report results cleared; saved Project reports retained."); }}>Clear computed results</button>
          <button onClick={onAnalyze}>Other workspace tools</button></div>
        <p role="status">{queue.busy ? "Computing" : "Idle"} · {queue.jobs.filter(j => !["queued", "running"].includes(j.status)).length}/{queue.jobs.length} jobs finished</p>
        {queue.error && <p role="alert">{queue.error}</p>}
        <ol className="graph2d-report-jobs">{queue.jobs.map(j => <li key={j.id}>{j.label} · {names[j.operation]} · <b>{j.status}</b>{j.error && ` — ${j.error}`}</li>)}</ol>
      </details>
      <section><h3>Scene sources</h3><div className="graph2d-report-cards">{document.source.objects.filter(o => matches(`${o.label} ${o.kind}`)).map(o => <article key={o.id}><h4>{o.label}</h4><p>{o.kind} · {document.display.objects.find(s => s.objectId === o.id)?.visible ? "visible" : "hidden"}</p><button aria-pressed={o.id === document.selection.objectId} onClick={() => onSelect(o.id)}>Focus {o.label}</button></article>)}</div></section>
      <section><h3>Saved probe evidence</h3>{(document.display.pinnedProbes ?? []).map(p => { const state = graph2DPinnedProbeState(document, p, context); return <p key={p.id}>{p.label} · {state} · {p.objectId} <button disabled={state !== "current"} onClick={() => onLocateProbe?.(p.id)}>Locate probe {p.label}</button></p>; })}
        {!document.display.pinnedProbes?.length && <p>No saved probes.</p>}</section>
    </>}
    {tab === "Publication" && <section><h3>Publication layout</h3><p>{loaded && !graphReportResultCurrent(document, loaded) ? "Historical saved evidence — original source and values retained." : "Current source evidence."} Preview and HTML export use the same rendered layout.</p>
      {!loaded && <button disabled={expanded} title={expanded ? "Restore split view to capture the plot" : undefined} onClick={() => setFigureCapture({ hash: document.identity.structuralHash, image: captureGraphReportFigure() })}>Refresh figure from plot</button>}
      {!snapshotResults.length && <div className="graph2d-report-overview"><p>No analysis cards yet. Compute results to populate this publication.</p><button disabled={queue.busy} onClick={() => { setTab("Analysis"); runCompatible(); }}>Compute results for publication</button></div>}
      <div className="graph2d-report-options"><label>Publication title<input maxLength={160} value={layout.title} onChange={e => setLayout(s => ({ ...s, title: e.target.value }))} /></label>
        <label>Page orientation<select aria-label="Page orientation" value={layout.orientation} onChange={e => setLayout(s => ({ ...s, orientation: e.target.value as GraphReportLayout["orientation"] }))}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label></div>
      <label>Figure annotation<textarea maxLength={2000} value={layout.annotation} onChange={e => setLayout(s => ({ ...s, annotation: e.target.value }))} /></label>
      <fieldset><legend>Result cards to include</legend>{snapshotResults.map(r => <label key={r.id}><input type="checkbox" checked={selection.includes(r.id)} onChange={e => setSelectedIds(e.target.checked ? [...selection, r.id] : selection.filter(id => id !== r.id))} />{r.label} · {graphReportAlgorithmWarning(r) ? "recorded — rerun required" : r.status}</label>)}</fieldset>
      {layoutError ? <p role="alert">{layoutError}</p> : html?.key !== layoutKey ? <p role="status">Preparing checked layout…</p> : <>
        <div className="graph2d-report-actions"><button disabled={pdfBusy} onClick={() => void renderPdf(true)}>{pdfBusy ? "Rendering PDF…" : "Export PDF"}</button><button disabled={pdfBusy} onClick={() => void renderPdf(false)}>Preview PDF pages</button><button onClick={() => download("graph-publication.html", html.value, "text/html")}>Export publication HTML</button>
          <button onClick={() => preview.current?.contentWindow?.print()}>Print publication</button></div>
        {pdf?.key === layoutKey && <iframe title="Graph PDF page preview" className="graph-report-pdf-preview" src={pdf.url} />}
        <iframe ref={preview} title="Graph publication layout preview" data-testid="graph2d-report-layout-preview" sandbox="allow-same-origin allow-modals" srcDoc={html.value} />
      </>}
    </section>}
    {tab === "Lineage" && <section><h3>Source lineage and validity</h3><p>Document r{document.identity.revision} · <code>{document.identity.structuralHash}</code></p>{document.source.objects.map(o => <article key={o.id}><h4>{o.label}</h4><p>{o.id} · {o.kind}</p>
      <p>{"sourceObjectId" in o ? `Derived from ${o.sourceObjectId}` : "sourceFieldId" in o ? `Integrated from field ${o.sourceFieldId}` : "derivativeOrigin" in o && o.derivativeOrigin ? `Derived from ${o.derivativeOrigin.sourceObjectId}` : "Authored source"}</p>
      {"table" in o && <p>Table {o.table.id} · checksum {o.table.checksum}</p>}</article>)}</section>}
    {tab === "Registry" && <section><h3>Graph feature registry</h3>{features.filter(f => matches(`${f.title} ${f.id}`)).map(f => <article key={f.id}><h4>{f.title}</h4><p>{f.kind} · {f.status}</p><small>{f.description}</small></article>)}</section>}
    {tab === "Saved" && <section><h3>Reports saved inside Projects</h3><p>Named evidence, settings, selected result cards and raster figures are part of the Project. Historical sources are never relabelled current.</p>
      {saved.map(report => <article key={report.id}><h4>{report.name}</h4><p>{new Date(report.createdAt).toLocaleString()} · r{report.source.revision} · {graphReportResultCurrent(document, report) ? "current source" : "historical or different source"}</p>
        {rerunKinds(report.results).map(kind => <p key={kind} className="graph2d-report-attention">Earlier {kind} algorithm evidence requires rerun. Original values and provenance remain recorded.</p>)}
        <p>Recipe revision {report.recipe?.revision ?? 1} · {report.plan.objectIds.length} sources · {report.plan.operations.map(op => names[op]).join(", ")}</p>
        {report.recipe && <details><summary>Revision changes and source recipe</summary><ul>{report.recipe.changes.map((change, i) => <li key={i}>{change}</li>)}</ul><p>Parent report: {report.recipe.parentId ?? "initial"}. Full source document snapshot retained with domains, variables and settings. Data sidecars must still be available for data fitting.</p><code>{JSON.stringify(report.settings)}</code></details>}
        <button disabled={queue.busy || saving} onClick={() => void rerun(report)}>Rerun recipe {report.name} revision {report.recipe?.revision ?? 1}</button>
        <button onClick={() => { queue.load(report.results); setLoaded(report); setName(report.name); setSettings(report.settings); setOperations(report.plan.operations); setScope(report.plan.scope); setPlan(report.plan); setLayout(report.layout); setSelectedIds(report.layout.resultIds); setTab("Publication"); }}>Open saved report {report.name}</button>
        <button onClick={() => download("saved-graph-report.json", JSON.stringify(report, null, 2), "application/json")}>Export saved report {report.name}</button>
        <button onClick={() => { try { onDeleteReport?.(report.id); setNotice("Project report removed."); } catch (e) { setNotice((e as Error).message); } }}>Remove report {report.name}</button>
      </article>)}{!saved.length && <p>No Graph reports saved in this Project.</p>}</section>}
    </div>
  </dialog>;
}
