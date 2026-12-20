import { stageLabDraft, useLabDraft } from "../kernel/labDraft";
import { GRAPH2D_MAX_OBJECTS, validateGraph2DFunctionDraft, validateGraph2DParametricDraft,
  validateGraph2DPolarDraft, validateGraph2DImplicitDraft, validateGraph2DInequalityDraft,
  validateGraph2DSlopeFieldDraft,
  validateGraph2DTrajectoryDraft,
  validateGraph2DPhasePortraitDraft,
  validateGraph2DTimeOdeDraft,
  validateGraph2DPiecewiseDraft,
  previewGraph2DPointImport, graph2DPointDomain,
  type Graph2DAuthoringAction, type Graph2DDocument, type Graph2DFunctionDraft,
  type Graph2DParametricDraft, type Graph2DPolarDraft, type Graph2DImplicitDraft,
  type Graph2DInequalityDraft, type Graph2DPointSeriesDraft, type Graph2DPiecewiseDraft, type Graph2DSlopeFieldDraft,
  type Graph2DTrajectoryDraft, type Graph2DPhasePortraitDraft, type Graph2DTimeOdeDraft } from "@math3d/core";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { pointTableStore } from "./pointTableStore";
import { graph2DAuthoringPresets, type Graph2DAuthoringPresetMode, type PointDraftState } from "./graph2dAuthoringPresets";
import { Graph2DFormulaInput } from "./Graph2DFormulaInput";
import { Graph2DAuthoringPresetDialog } from "./Graph2DAuthoringPresetDialog";
import { buildGraph2DDraftPlotPreview, Graph2DDraftPlotPreview } from "./Graph2DDraftPlotPreview";

export type Graph2DLeftPalette = "classic" | "geometry";
type Props = { document: Graph2DDocument; onCommit?: (action: Graph2DAuthoringAction) => void;
  onSelect?: (objectId: string) => void; palette: Graph2DLeftPalette;
  onPaletteChange: (palette: Graph2DLeftPalette) => void; onBrowsePhasePortraits?: (opener: HTMLButtonElement) => void;
  editRequest?: Readonly<{ objectId: string; sequence: number }> | null; placement?: "desktop" | "compact" | "modal-only" };
const initialDraft = () => graph2DAuthoringPresets.explicit[0]!.draft();
const initialParametricDraft = () => graph2DAuthoringPresets.parametric[0]!.draft();
const initialPolarDraft = () => graph2DAuthoringPresets.polar[0]!.draft();
const initialImplicitDraft = () => graph2DAuthoringPresets.implicit[0]!.draft();
const initialSlopeFieldDraft = () => graph2DAuthoringPresets["slope-field"][0]!.draft();
const initialTrajectoryDraft = (sourceFieldId: string): Graph2DTrajectoryDraft => ({
  label: "Solution", sourceFieldId, seed: { x: 0, y: 0 },
  style: { visible: true, color: "#e11d48", lineWidth: 2.5, lineStyle: "solid" },
});
const initialPhasePortraitDraft = () => graph2DAuthoringPresets["phase-portrait"][0]!.draft();
const initialTimeOdeDraft = () => graph2DAuthoringPresets["time-ode"][0]!.draft();
const initialInequalityDraft = () => graph2DAuthoringPresets.inequality[0]!.draft();
const initialPointDraft = () => graph2DAuthoringPresets["point-series"][0]!.draft();
const initialPiecewiseDraft = () => graph2DAuthoringPresets.piecewise[0]!.draft();

const errorField = (error: string): { label: string; selector: string } => {
  if (/label/i.test(error)) return { label: "Name", selector: 'input[aria-label*="name" i]' };
  if (/x\(t\)/i.test(error)) return { label: "x(t) expression", selector: 'input[aria-label="Parametric x expression"]' };
  if (/y\(t\)/i.test(error)) return { label: "y(t) expression", selector: 'input[aria-label="Parametric y expression"]' };
  if (/r\(θ\)/i.test(error)) return { label: "Polar expression", selector: 'input[aria-label="Polar radius expression"]' };
  if (/Y bound/i.test(error)) return { label: "Y domain", selector: 'input[aria-label*="y minimum" i]' };
  if (/State minimum/i.test(error)) return { label: "State domain", selector: 'input[aria-label="ODE state minimum"]' };
  if (/Time horizon/i.test(error)) return { label: "Time horizon", selector: 'input[aria-label="Phase portrait time horizon"]' };
  if (/Field density/i.test(error)) return { label: "Arrow density", selector: 'input[aria-label="Phase portrait arrow density"]' };
  if (/initial point/i.test(error)) return { label: "Initial point", selector: 'input[aria-label="Trajectory initial x"], input[aria-label^="Phase seed"]' };
  if (/initial time/i.test(error)) return { label: "Initial time", selector: 'input[aria-label="ODE initial time"]' };
  if (/slope field/i.test(error)) return { label: "Slope field", selector: 'select[aria-label="Trajectory slope field"]' };
  if (/domain|bound|minimum|maximum|angular|parameter|time direction/i.test(error))
    return { label: "Domain", selector: 'input[aria-label*="minimum" i], input[type="number"]' };
  if (/color|line width|line style/i.test(error)) return { label: "Style", selector: 'input[type="color"], input[aria-label*="width" i]' };
  if (/row|point table|data series/i.test(error)) return { label: "Data", selector: "textarea" };
  if (/seed/i.test(error)) return { label: "Initial value", selector: 'input[aria-label*="initial" i], input[aria-label^="Phase seed"]' };
  return { label: "Expression", selector: '.graph2d-formula-input input, .graph2d-function-editor input:not([type="checkbox"])' };
};

export function Graph2DAuthoringPanel({ document, onCommit, onSelect, palette, onPaletteChange, onBrowsePhasePortraits,
  editRequest, placement = "desktop" }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const chooserRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const returningFromPreviewRef = useRef(false);
  const pendingCreateCount = useRef<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const labDraft = useLabDraft("graph");
  const [draft, setDraft] = useState<Graph2DFunctionDraft>(initialDraft);
  const [parametricDraft, setParametricDraft] = useState<Graph2DParametricDraft>(initialParametricDraft);
  const [polarDraft, setPolarDraft] = useState<Graph2DPolarDraft>(initialPolarDraft);
  const [implicitDraft, setImplicitDraft] = useState<Graph2DImplicitDraft>(initialImplicitDraft);
  const [slopeFieldDraft, setSlopeFieldDraft] = useState<Graph2DSlopeFieldDraft>(initialSlopeFieldDraft);
  const [trajectoryDraft, setTrajectoryDraft] = useState<Graph2DTrajectoryDraft>(initialTrajectoryDraft(""));
  const [phaseDraft, setPhaseDraft] = useState<Graph2DPhasePortraitDraft>(initialPhasePortraitDraft);
  const [timeOdeDraft, setTimeOdeDraft] = useState<Graph2DTimeOdeDraft>(initialTimeOdeDraft);
  const [inequalityDraft, setInequalityDraft] = useState<Graph2DInequalityDraft>(initialInequalityDraft);
  const [pointDraft, setPointDraft] = useState<PointDraftState>(initialPointDraft);
  const [piecewiseDraft, setPiecewiseDraft] = useState<Graph2DPiecewiseDraft>(initialPiecewiseDraft);
  const [mode, setMode] = useState<"explicit" | "parametric" | "polar" | "implicit" | "inequality" | "point-series" | "piecewise" | "slope-field" | "trajectory" | "phase-portrait" | "time-ode">("explicit");
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewPlot, setPreviewPlot] = useState<ReturnType<typeof buildGraph2DDraftPlotPreview> | null>(null);
  const [message, setMessage] = useState("");
  const [presetId, setPresetId] = useState("");
  const [presetBrowserMode, setPresetBrowserMode] = useState<Graph2DAuthoringPresetMode | null>(null);
  const presetBrowserOpener = useRef<HTMLButtonElement | null>(null);
  const closePresetBrowser = () => {
    setPresetBrowserMode(null);
    requestAnimationFrame(() => presetBrowserOpener.current?.focus());
  };
  const closeEditor = () => { setOpen(false); setChoosing(false); setPreviewing(false); setPreviewPlot(null); setMessage("");
    requestAnimationFrame(() => openerRef.current?.isConnected && openerRef.current.focus()); };
  const showEditor = () => { setChoosing(false); setPreviewing(false); setPreviewPlot(null); setOpen(true); };
  useLayoutEffect(() => {
    if (!open) return;
    const target = previewing ? ".graph2d-editor-preview button" : returningFromPreviewRef.current
      ? '.graph2d-function-editor button[type="submit"]' : ".graph2d-function-editor input, .graph2d-function-editor textarea, .graph2d-function-editor select";
    dialogRef.current?.querySelector<HTMLElement>(target)?.focus();
    returningFromPreviewRef.current = false;
  }, [open, choosing, previewing, mode]);
  const focusError = (error: string) => {
    const field = dialogRef.current?.querySelector<HTMLElement>(errorField(error).selector);
    field?.scrollIntoView({ block: "center" });
    field?.focus();
  };
  useLayoutEffect(() => { if (choosing) chooserRef.current?.querySelector<HTMLElement>(".graph2d-type-grid button")?.focus(); }, [choosing]);
  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest(".graph2d-formula-dialog, .graph2d-preset-dialog")) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeEditor(); return; }
    if (event.key !== "Tab") return;
    const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]'));
    const first = focusable[0], last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && window.document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && window.document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const variables = ["x", ...document.source.variables.map((entry) => entry.name)];
  const parameterValues = Object.fromEntries(document.source.variables.map(entry => [entry.name, entry.value]));
  const parameters = document.source.variables.map(entry => entry.name);
  useLayoutEffect(() => {
    if (pendingCreateCount.current === null || document.source.objects.length <= pendingCreateCount.current) return;
    pendingCreateCount.current = null;
    const created = document.source.objects.at(-1);
    if (created) onSelect?.(created.id);
  }, [document.source.objects, onSelect]);
  const pointPreview = mode === "point-series" ? previewGraph2DPointImport(pointDraft.text) : null;
  const errors = mode === "explicit" ? validateGraph2DFunctionDraft(draft, variables) :
    mode === "point-series" ? [...(pointPreview?.errors ?? []),
      ...(!pointDraft.label.trim() || pointDraft.label !== pointDraft.label.trim() || pointDraft.label.length > 160 ?
        ["Enter a label of 1–160 characters without surrounding spaces."] : [])] :
    mode === "piecewise" ? validateGraph2DPiecewiseDraft(piecewiseDraft, variables) :
    mode === "inequality" ? validateGraph2DInequalityDraft(inequalityDraft,
      ["x", "y", ...document.source.variables.map((entry) => entry.name)]) :
    mode === "implicit" ? validateGraph2DImplicitDraft(implicitDraft,
      ["x", "y", ...document.source.variables.map((entry) => entry.name)]) :
    mode === "slope-field" ? validateGraph2DSlopeFieldDraft(slopeFieldDraft,
      ["x", "y", ...document.source.variables.map((entry) => entry.name)]) :
    mode === "trajectory" ? validateGraph2DTrajectoryDraft(trajectoryDraft, document) :
    mode === "phase-portrait" ? validateGraph2DPhasePortraitDraft(phaseDraft,
      ["x", "y", ...document.source.variables.map((entry) => entry.name)]) :
    mode === "time-ode" ? validateGraph2DTimeOdeDraft(timeOdeDraft,
      ["t", "x", ...document.source.variables.map((entry) => entry.name)]) :
    mode === "parametric" ? validateGraph2DParametricDraft(parametricDraft,
      ["t", ...document.source.variables.map((entry) => entry.name)]) :
      validateGraph2DPolarDraft(polarDraft, ["theta", ...document.source.variables.map((entry) => entry.name)]);
  const commit = (action: Graph2DAuthoringAction) => {
    try {
      if (!onCommit) throw new Error("Graph editing is unavailable.");
      if (action.type.startsWith("create")) pendingCreateCount.current = document.source.objects.length;
      onCommit(action); setMessage(""); return true;
    } catch (error) { pendingCreateCount.current = null; setMessage(String((error as Error).message ?? error)); return false; }
  };
  const beginCreate = () => { setMode("explicit"); setEditingId(null); setDraft(initialDraft()); setPresetId(graph2DAuthoringPresets.explicit[0]!.id); setMessage(""); showEditor(); };
  const beginCreateParametric = () => { setMode("parametric"); setEditingId(null);
    setParametricDraft(initialParametricDraft()); setPresetId(graph2DAuthoringPresets.parametric[0]!.id); setMessage(""); showEditor(); };
  const beginCreatePolar = () => { setMode("polar"); setEditingId(null);
    setPolarDraft(initialPolarDraft()); setPresetId(graph2DAuthoringPresets.polar[0]!.id); setMessage(""); showEditor(); };
  const beginCreateImplicit = () => { setMode("implicit"); setEditingId(null);
    setImplicitDraft(initialImplicitDraft()); setPresetId(graph2DAuthoringPresets.implicit[0]!.id); setMessage(""); showEditor(); };
  const beginCreateSlopeField = () => { setMode("slope-field"); setEditingId(null);
    setSlopeFieldDraft(initialSlopeFieldDraft()); setPresetId(graph2DAuthoringPresets["slope-field"][0]!.id); setMessage(""); showEditor(); };
  const beginCreateTrajectory = (sourceFieldId: string) => { setMode("trajectory"); setEditingId(null);
    setTrajectoryDraft(initialTrajectoryDraft(sourceFieldId)); setMessage(""); showEditor(); };
  const beginCreatePhasePortrait = () => { setMode("phase-portrait"); setEditingId(null);
    setPhaseDraft(initialPhasePortraitDraft()); setPresetId(graph2DAuthoringPresets["phase-portrait"][0]!.id); setMessage(""); showEditor(); };
  const beginCreateTimeOde = () => { setMode("time-ode"); setEditingId(null);
    setTimeOdeDraft(initialTimeOdeDraft()); setPresetId(graph2DAuthoringPresets["time-ode"][0]!.id); setMessage(""); showEditor(); };
  const beginCreateInequality = () => { setMode("inequality"); setEditingId(null);
    setInequalityDraft(initialInequalityDraft()); setPresetId(graph2DAuthoringPresets.inequality[0]!.id); setMessage(""); showEditor(); };
  const beginCreatePointSeries = () => { setMode("point-series"); setEditingId(null);
    setPointDraft(initialPointDraft()); setPresetId(graph2DAuthoringPresets["point-series"][0]!.id); setMessage(""); showEditor(); };
  const beginCreatePiecewise = () => { setMode("piecewise"); setEditingId(null);
    setPiecewiseDraft(initialPiecewiseDraft()); setPresetId(graph2DAuthoringPresets.piecewise[0]!.id); setMessage(""); showEditor(); };
  const applyPreset = (kind: Graph2DAuthoringPresetMode, id: string) => {
    setPresetId(id);
    setMessage("");
    switch (kind) {
      case "explicit": setDraft(graph2DAuthoringPresets.explicit.find(item => item.id === id)!.draft()); break;
      case "parametric": setParametricDraft(graph2DAuthoringPresets.parametric.find(item => item.id === id)!.draft()); break;
      case "polar": setPolarDraft(graph2DAuthoringPresets.polar.find(item => item.id === id)!.draft()); break;
      case "implicit": setImplicitDraft(graph2DAuthoringPresets.implicit.find(item => item.id === id)!.draft()); break;
      case "slope-field": setSlopeFieldDraft(graph2DAuthoringPresets["slope-field"].find(item => item.id === id)!.draft()); break;
      case "phase-portrait": setPhaseDraft(graph2DAuthoringPresets["phase-portrait"].find(item => item.id === id)!.draft()); break;
      case "time-ode": setTimeOdeDraft(graph2DAuthoringPresets["time-ode"].find(item => item.id === id)!.draft()); break;
      case "inequality": setInequalityDraft(graph2DAuthoringPresets.inequality.find(item => item.id === id)!.draft()); break;
      case "piecewise": setPiecewiseDraft(graph2DAuthoringPresets.piecewise.find(item => item.id === id)!.draft()); break;
      case "point-series": setPointDraft(graph2DAuthoringPresets["point-series"].find(item => item.id === id)!.draft()); break;
    }
  };
  const presetPicker = (kind: Graph2DAuthoringPresetMode) => !editingId && <div className="graph2d-preset-picker">
    <label>Start from preset <select value={presetId}
      onChange={event => applyPreset(kind, event.target.value)}>
      {graph2DAuthoringPresets[kind].map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>
    <small>{graph2DAuthoringPresets[kind].find(item => item.id === presetId)?.detail}</small>
    <button type="button" onClick={event => {
      presetBrowserOpener.current = event.currentTarget;
      setPresetBrowserMode(kind);
    }}>Browse presets</button>
  </div>;
  const beginEdit = (id: string) => {
    const object = document.source.objects.find((entry) => entry.id === id);
    const style = document.display.objects.find((entry) => entry.objectId === id);
    if (!object || !style) return;
    if (object.kind === "derivative-curve") {
      setMessage("Edit the source function to update this saved derivative recipe.");
      return;
    }
    setEditingId(id);
    setPresetId("");
    if (object.kind === "explicit-cartesian") {
      setMode("explicit"); setDraft({ label: object.label, expression: object.expression.source, domain: object.domain,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "parametric") {
      setMode("parametric"); setParametricDraft({ label: object.label,
        xExpression: object.xExpression.source, yExpression: object.yExpression.source, domain: object.domain,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "polar") {
      setMode("polar"); setPolarDraft({ label: object.label, rExpression: object.rExpression.source,
        domain: object.domain,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "implicit") {
      setMode("implicit"); setImplicitDraft({ label: object.label, expression: object.expression.source,
        domain: object.domain, yDomain: object.yDomain,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "slope-field") {
      setMode("slope-field"); setSlopeFieldDraft({ label: object.label, expression: object.expression.source,
        domain: object.domain, yDomain: object.yDomain,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "trajectory") {
      setMode("trajectory"); setTrajectoryDraft({ label: object.label, sourceFieldId: object.sourceFieldId,
        seed: object.seed, style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "phase-portrait") {
      setMode("phase-portrait"); setPhaseDraft({ label: object.label, xDerivative: object.xDerivative.source,
        yDerivative: object.yDerivative.source, domain: object.domain, yDomain: object.yDomain,
        timeSpan: object.timeSpan, seeds: object.seeds.map(seed => ({ ...seed })),
        fieldDensity: object.fieldDensity ?? 12, fieldUnits: object.fieldUnits ?? { x: "", y: "", time: "" },
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "time-ode") {
      setMode("time-ode"); setTimeOdeDraft({ label: object.label, expression: object.expression.source,
        domain: object.domain, stateDomain: object.stateDomain, seed: object.seed,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "inequality") {
      setMode("inequality"); setInequalityDraft({ label: object.label,
        clauses: object.clauses.map((clause) => ({ expression: clause.source, comparator: clause.comparator })),
        operator: object.operator, domain: object.domain, yDomain: object.yDomain,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    } else if (object.kind === "point-series") {
      const rows = pointTableStore.resolve(object.table);
      setMode("point-series"); setPointDraft({ label: object.label, mode: object.mode,
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth,
          lineStyle: style.lineStyle },
        text: rows ? `x,y\n${rows.map((row) => `${row.x},${row.y ?? ""}`).join("\n")}` : "" });
    } else {
      setMode("piecewise"); setPiecewiseDraft({ label: object.label,
        pieces: object.pieces.map((piece) => ({ expression: piece.expression.source, domain: piece.domain })),
        style: { visible: style.visible, color: style.color, lineWidth: style.lineWidth, lineStyle: style.lineStyle } });
    }
    setMessage(""); showEditor();
  };
  useLayoutEffect(() => {
    if (!editRequest) return;
    const compact = window.matchMedia("(max-width: 700px)").matches;
    if ((placement === "desktop" && compact) || (placement === "compact" && !compact)) return;
    openerRef.current = null;
    beginEdit(editRequest.objectId);
  // A new sequence represents a distinct Inspector edit request.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editRequest?.sequence]);
  const draftAction = (): Graph2DAuthoringAction => mode === "explicit" ?
    editingId ? { type: "edit", objectId: editingId, draft } : { type: "create", draft } :
    mode === "piecewise" ? editingId ? { type: "edit-piecewise", objectId: editingId, draft: piecewiseDraft } :
      { type: "create-piecewise", draft: piecewiseDraft } :
    mode === "inequality" ? editingId ? { type: "edit-inequality", objectId: editingId, draft: inequalityDraft } :
      { type: "create-inequality", draft: inequalityDraft } :
    mode === "implicit" ? editingId ? { type: "edit-implicit", objectId: editingId, draft: implicitDraft } :
      { type: "create-implicit", draft: implicitDraft } :
    mode === "slope-field" ? editingId ? { type: "edit-slope-field", objectId: editingId, draft: slopeFieldDraft } :
      { type: "create-slope-field", draft: slopeFieldDraft } :
    mode === "trajectory" ? editingId ? { type: "edit-trajectory", objectId: editingId, draft: trajectoryDraft } :
      { type: "create-trajectory", draft: trajectoryDraft } :
    mode === "phase-portrait" ? editingId ? { type: "edit-phase-portrait", objectId: editingId, draft: phaseDraft } :
      { type: "create-phase-portrait", draft: phaseDraft } :
    mode === "time-ode" ? editingId ? { type: "edit-time-ode", objectId: editingId, draft: timeOdeDraft } :
      { type: "create-time-ode", draft: timeOdeDraft } :
    mode === "parametric" ? editingId ? { type: "edit-parametric", objectId: editingId, draft: parametricDraft } :
      { type: "create-parametric", draft: parametricDraft } :
      editingId ? { type: "edit-polar", objectId: editingId, draft: polarDraft } :
        { type: "create-polar", draft: polarDraft };
  const preview = () => {
    if (errors.length) return;
    try {
      setPreviewPlot(mode === "point-series" ? buildGraph2DDraftPlotPreview(document, null, pointPreview!.rows,
        { ...pointDraft.style, objectId: "draft-point-series" }) :
        buildGraph2DDraftPlotPreview(document, draftAction()));
      setMessage(""); setPreviewing(true);
    } catch (error) { setMessage(String((error as Error).message ?? error)); }
  };
  const previewLabel = mode === "explicit" ? draft.label : mode === "parametric" ? parametricDraft.label :
    mode === "polar" ? polarDraft.label : mode === "implicit" ? implicitDraft.label :
    mode === "slope-field" ? slopeFieldDraft.label : mode === "trajectory" ? trajectoryDraft.label :
    mode === "phase-portrait" ? phaseDraft.label : mode === "time-ode" ? timeOdeDraft.label :
    mode === "inequality" ? inequalityDraft.label : mode === "piecewise" ? piecewiseDraft.label : pointDraft.label;
  const previewExpressions = mode === "explicit" ? [`y = ${draft.expression}`] :
    mode === "parametric" ? [`x(t) = ${parametricDraft.xExpression}`, `y(t) = ${parametricDraft.yExpression}`] :
    mode === "polar" ? [`r(θ) = ${polarDraft.rExpression}`] :
    mode === "implicit" ? [`F(x,y) = ${implicitDraft.expression} = 0`] :
    mode === "slope-field" ? [`dy/dx = ${slopeFieldDraft.expression}`] :
    mode === "trajectory" ? [`Initial point (${trajectoryDraft.seed.x}, ${trajectoryDraft.seed.y})`] :
    mode === "phase-portrait" ? [`x′ = ${phaseDraft.xDerivative}`, `y′ = ${phaseDraft.yDerivative}`] :
    mode === "time-ode" ? [`x′ = ${timeOdeDraft.expression}`] :
    mode === "inequality" ? inequalityDraft.clauses.map(item => `${item.expression} ${item.comparator} 0`) :
    mode === "piecewise" ? piecewiseDraft.pieces.map(item => `${item.expression} on [${item.domain.min}, ${item.domain.max}]`) :
      [`${pointPreview?.rows.length ?? 0} data rows`];
  const previewDraft = mode === "explicit" ? draft : mode === "parametric" ? parametricDraft :
    mode === "polar" ? polarDraft : mode === "implicit" ? implicitDraft :
    mode === "slope-field" ? slopeFieldDraft : mode === "trajectory" ? trajectoryDraft :
    mode === "phase-portrait" ? phaseDraft : mode === "time-ode" ? timeOdeDraft :
    mode === "inequality" ? inequalityDraft : mode === "piecewise" ? piecewiseDraft : pointDraft;
  const labOrigin = mode==="polar"?polarDraft.labOrigin:mode==="implicit"?implicitDraft.labOrigin:mode === "parametric" ? parametricDraft.labOrigin : mode === "explicit" ? draft.labOrigin : undefined;
  const save = () => {
    if (errors.length) return;
    if (mode === "point-series") {
      try {
        const rows = pointPreview!.rows;
        const table = pointTableStore.publish(rows);
        const pointSeries: Graph2DPointSeriesDraft = { label: pointDraft.label, mode: pointDraft.mode,
          table, domain: graph2DPointDomain(rows), style: pointDraft.style };
        const action: Graph2DAuthoringAction = editingId ?
          { type: "edit-point-series", objectId: editingId, draft: pointSeries } :
          { type: "create-point-series", draft: pointSeries };
        if (commit(action)) { closeEditor(); setEditingId(null); setPointDraft(initialPointDraft()); }
      } catch (error) { setMessage(String((error as Error).message ?? error)); }
      return;
    }
    if (commit(draftAction())) {
      closeEditor(); setEditingId(null); setDraft(initialDraft()); setParametricDraft(initialParametricDraft());
      setPolarDraft(initialPolarDraft());
      setImplicitDraft(initialImplicitDraft());
      setSlopeFieldDraft(initialSlopeFieldDraft());
      setTrajectoryDraft(initialTrajectoryDraft(""));
      setPhaseDraft(initialPhasePortraitDraft());
      setTimeOdeDraft(initialTimeOdeDraft());
      setInequalityDraft(initialInequalityDraft());
      setPointDraft(initialPointDraft());
      setPiecewiseDraft(initialPiecewiseDraft());
    }
  };
  const chooseType = (event: MouseEvent<HTMLButtonElement>, begin: () => void) => {
    if (!openerRef.current) openerRef.current = event.currentTarget;
    begin();
  };
  return <div className="graph2d-authoring" data-palette={palette} data-modal-only={placement === "modal-only"}>
    {placement !== "modal-only" && <>
    {labDraft && !labDraft.field && <button type="button" disabled={!onCommit || open || choosing} onClick={()=>{
      if(labDraft.review){
        const {review} = labDraft;
        setEditingId(null); setPresetId(""); setMessage("");
        setMode(review.kind);
        if(review.kind==="parametric") setParametricDraft(review.draft);
        else if(review.kind==="polar")setPolarDraft(review.draft);
        else if(review.kind==="implicit")setImplicitDraft(review.draft);
        else setDraft(review.draft);
        showEditor();
      }else if(labDraft.pieces){
        beginCreatePiecewise();setPiecewiseDraft({...initialPiecewiseDraft(),label:"Wolfram derivative",pieces:labDraft.pieces});
      }else{
        beginCreate();const initial=initialDraft();
        setDraft({...initial,label:"Kernel Lab",expression:labDraft.formula,domain:labDraft.domain??initial.domain});
      }
      stageLabDraft("graph");
    }}>Review Kernel Lab {labDraft.review?.kind==="parametric" ? "curve" : labDraft.review?.kind==="polar"?"polar":labDraft.review?.kind==="implicit"?"contour":"function"} · {labDraft.formula.slice(0,60)}</button>}
    <div className="graph2d-left-palette" role="group" aria-label="Graph left panel palette">
      <span>Panel palette</span>
      {(["classic", "geometry"] as const).map((option) => (
        <button key={option} type="button" data-testid={`graph2d-left-palette-${option}`}
          aria-pressed={palette === option} onClick={() => onPaletteChange(option)}>
          {option === "classic" ? "Classic" : "Geometry"}
        </button>
      ))}
    </div>
    <div className="graph2d-authoring-header"><h2>Graph objects</h2>
      <button type="button" onClick={event => { openerRef.current = event.currentTarget; setChoosing(true); }}
        disabled={document.source.objects.length >= GRAPH2D_MAX_OBJECTS}>Add Graph</button></div>
    <p className="graph2d-entry-help">Add Graph creates an object in this scene. Gallery lets you preview curated scenes before opening one.</p>
    {document.source.objects.length ? <ol className="graph2d-function-list">
      {document.source.objects.map((object, index) => {
        const style = document.display.objects[index]!;
        return <li key={object.id} data-graph2d-id={object.id}>
          <div className="graph2d-function-summary"><span className="graph2d-function-swatch" style={{ background: style.color }} />
            <div><strong>{object.label}</strong><code>{object.kind === "derivative-curve" ?
              `d${object.order}y/dx${object.order} · ${object.method === "finite-difference" ?
                "approximate numerical fallback" : "symbolic rules"}` :
              object.kind === "explicit-cartesian" ?
              `y = ${object.expression.source}` : object.kind === "parametric" ?
                `x(t) = ${object.xExpression.source}; y(t) = ${object.yExpression.source}` :
                object.kind === "polar" ? `r(θ) = ${object.rExpression.source}` :
                  object.kind === "implicit" ? `F(x,y) = ${object.expression.source} = 0` :
                    object.kind === "slope-field" ? `dy/dx = ${object.expression.source}` :
                    object.kind === "trajectory" ? `from ${object.sourceFieldId}: y(${object.seed.x}) = ${object.seed.y}` :
                    object.kind === "phase-portrait" ? `x' = ${object.xDerivative.source}; y' = ${object.yDerivative.source} · ${object.seeds.length} initial points` :
                    object.kind === "time-ode" ? `x′ = ${object.expression.source}; x(${object.seed.t}) = ${object.seed.x}` :
                    object.kind === "inequality" ? object.clauses.map((clause) =>
                      `${clause.source} ${clause.comparator} 0`).join(object.operator === "all" ? " AND " : " OR ") :
                      object.kind === "point-series" ? `${object.table.rowCount} rows · ${object.mode} · missing y: gap` :
                        object.pieces.map((piece) => piece.expression.source).join("; ")}</code>
              {!style.visible && <small>Hidden</small>}</div></div>
          <div className="graph2d-function-actions">
            <button type="button" aria-label={"Select " + object.label} aria-pressed={document.selection.objectId === object.id}
              onClick={() => onSelect?.(object.id)}>Select</button>
            <button type="button" aria-label={(style.visible ? "Hide " : "Show ") + object.label}
              onClick={() => commit({ type: "visibility", objectId: object.id })}>{style.visible ? "Hide" : "Show"}</button>
            <details className="graph2d-function-more" onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault(); event.stopPropagation(); event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }}>
              <summary aria-label={`More actions for ${object.label}`}>More</summary>
              <div className="graph2d-function-more-actions" onClick={(event) => {
                if (!(event.target as HTMLElement).closest("button")) return;
                const details = event.currentTarget.closest("details");
                const list = event.currentTarget.closest(".graph2d-function-list");
                if (details) details.open = false;
                requestAnimationFrame(() => (details?.isConnected ? details.querySelector<HTMLElement>("summary") :
                  list?.querySelector<HTMLElement>("button"))?.focus());
              }}>
                <button type="button" aria-label={"Duplicate " + object.label} disabled={document.source.objects.length >= GRAPH2D_MAX_OBJECTS}
                  onClick={() => commit({ type: "duplicate", objectId: object.id })}>Duplicate</button>
                <button type="button" aria-label={"Move " + object.label + " up"} disabled={index === 0}
                  onClick={() => commit({ type: "reorder", objectId: object.id, toIndex: index - 1 })}>Move up</button>
                <button type="button" aria-label={"Move " + object.label + " down"} disabled={index === document.source.objects.length - 1}
                  onClick={() => commit({ type: "reorder", objectId: object.id, toIndex: index + 1 })}>Move down</button>
                <button type="button" aria-label={"Delete " + object.label} onClick={() => commit({ type: "delete", objectId: object.id })}>Delete</button>
              </div>
            </details>
          </div>
        </li>;
      })}
    </ol> : <p className="graph2d-muted">No graph objects yet. Choose Add Graph to begin.</p>}
    </>}
    {choosing && createPortal(<div className="graph2d-authoring-overlay" onMouseDown={event => {
      if (event.target === event.currentTarget) closeEditor();
    }}><div ref={chooserRef} className="graph2d-authoring-dialog graph2d-type-dialog" role="dialog" aria-modal="true" aria-label="Choose graph type"
      onKeyDown={handleDialogKeyDown}>
      <header><div><h2>Add Graph</h2><p>Choose a type, then select a preset or edit its expression.</p></div>
        <button type="button" aria-label="Close Add Graph" onClick={closeEditor}>×</button></header>
      <div className="graph2d-type-grid">
        {([ ["Function", beginCreate], ["Parametric", beginCreateParametric], ["Polar", beginCreatePolar],
          ["Implicit contour", beginCreateImplicit], ["Slope field", beginCreateSlopeField],
          ["Phase portrait", beginCreatePhasePortrait], ["Time-dependent ODE", beginCreateTimeOde],
          ["Inequality", beginCreateInequality], ["Piecewise", beginCreatePiecewise],
          ["Data series", beginCreatePointSeries] ] as const).map(([label, begin]) =>
          <button key={label} type="button" onClick={event => chooseType(event, begin)}>{label}</button>)}
        {document.source.objects.some(object => object.kind === "slope-field") && <button type="button" onClick={event => {
          const selected = document.source.objects.find(object => object.id === document.selection.objectId && object.kind === "slope-field");
          const source = selected ?? document.source.objects.find(object => object.kind === "slope-field")!;
          chooseType(event, () => beginCreateTrajectory(source.id));
        }}>Trajectory</button>}
      </div>
    </div></div>, window.document.body)}
    {open && createPortal(<div className="graph2d-authoring-overlay" onMouseDown={event => {
      if (event.target === event.currentTarget) closeEditor();
    }}><div ref={dialogRef} className="graph2d-authoring-dialog" role="dialog" aria-modal="true"
      aria-label={editingId ? `Edit ${previewLabel}` : "Create graph"} onKeyDown={handleDialogKeyDown}>
      <header><div><h2>{editingId ? `Edit ${previewLabel}` : "Add Graph"}</h2>
        <p>{previewing ? "Review the graph before saving." : "Edit the expression and properties. Formula fields include a live preview."}</p></div>
        <button type="button" aria-label="Close graph editor" onClick={closeEditor}>×</button></header>
      {labOrigin && <p>Editable Kernel Lab snapshot · layer {labOrigin.layer+1} · {labOrigin.iterator} → {mode==="parametric"?"t":mode==="polar"?"theta":mode==="implicit"?"x, y":"x"}
        {labOrigin.control && <> · {labOrigin.control.name} = {labOrigin.control.value} (fixed)</>}</p>}
      {!previewing && errors.length > 0 && <div className="graph2d-editor-error-summary" aria-label="Graph fields to correct">
        {errors.map((error, index) => <button key={`${index}-${error}`} type="button" onClick={() => focusError(error)}
          aria-label={`Go to ${errorField(error).label}: ${error}`}>{errorField(error).label}: {error}</button>)}
      </div>}
      {previewing ? <div className="graph2d-editor-preview" aria-label="Graph preview">
        <h3>{previewLabel}</h3><p>{mode.replaceAll("-", " ")}</p><pre>{previewExpressions.join("\n")}</pre>
        {previewPlot && <Graph2DDraftPlotPreview preview={previewPlot} />}
        <dl><dt>Color</dt><dd><span className="graph2d-inspector-swatch" style={{ background: previewDraft.style.color }} />{previewDraft.style.color}</dd>
          <dt>Visible</dt><dd>{previewDraft.style.visible ? "Yes" : "No"}</dd>
          {"domain" in previewDraft && <><dt>Domain</dt><dd>{previewDraft.domain.min} to {previewDraft.domain.max}</dd></>}
        </dl>
        {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
        {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
        <div className="graph2d-function-actions"><button type="button" onClick={() => { returningFromPreviewRef.current = true; setPreviewing(false); }}>Back to editor</button>
          <button type="button" disabled={errors.length > 0} onClick={save}>{editingId ? "Save changes" : "Create graph"}</button>
          <button type="button" onClick={closeEditor}>Cancel</button></div>
      </div> : <>
    {open && mode === "explicit" && <form className="graph2d-function-editor" aria-label={editingId ? "Edit function" : "New function"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit function" : "New function"}</h3>
      {presetPicker("explicit")}
      <label>Name <input aria-label="Function name" value={draft.label} maxLength={160}
        onChange={(event) => setDraft({ ...draft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="y =" ariaLabel="Function expression" value={draft.expression}
        variables={variables} axes={["x"]} ranges={[draft.domain]} parameterValues={parameterValues}
        onChange={expression => setDraft(current => ({ ...current, expression }))} />
      <div className="graph2d-domain-row">
        <label>From <input aria-label="Domain minimum" type="number" value={draft.domain.min}
          onChange={(event) => setDraft({ ...draft, domain: { ...draft.domain, min: Number(event.target.value) } })} /></label>
        <label>To <input aria-label="Domain maximum" type="number" value={draft.domain.max}
          onChange={(event) => setDraft({ ...draft, domain: { ...draft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label><input type="checkbox" checked={draft.domain.includeMin}
          onChange={(event) => setDraft({ ...draft, domain: { ...draft.domain, includeMin: event.target.checked } })} /> Include start</label>
        <label><input type="checkbox" checked={draft.domain.includeMax}
          onChange={(event) => setDraft({ ...draft, domain: { ...draft.domain, includeMax: event.target.checked } })} /> Include end</label>
      </div>
      <div className="graph2d-domain-row">
        <label>Color <input aria-label="Function color" type="color" value={draft.style.color}
          onChange={(event) => setDraft({ ...draft, style: { ...draft.style, color: event.target.value } })} /></label>
        <label>Width <input aria-label="Line width" type="number" min="0.5" max="12" step="0.5" value={draft.style.lineWidth}
          onChange={(event) => setDraft({ ...draft, style: { ...draft.style, lineWidth: Number(event.target.value) } })} /></label>
      </div>
      <label>Line <select aria-label="Line style" value={draft.style.lineStyle}
        onChange={(event) => setDraft({ ...draft, style: { ...draft.style, lineStyle: event.target.value as Graph2DFunctionDraft["style"]["lineStyle"] } })}>
        <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
      </select></label>
      <label><input type="checkbox" checked={draft.style.visible}
        onChange={(event) => setDraft({ ...draft, style: { ...draft.style, visible: event.target.checked } })} /> Visible</label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "parametric" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit parametric" : "New parametric"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit parametric" : "New parametric"}</h3>
      {presetPicker("parametric")}
      <label>Name <input aria-label="Parametric name" value={parametricDraft.label} maxLength={160}
        onChange={(event) => setParametricDraft({ ...parametricDraft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="x(t) =" ariaLabel="Parametric x expression" value={parametricDraft.xExpression}
        variables={["t", ...parameters]} axes={["t"]} ranges={[parametricDraft.domain]} parameterValues={parameterValues}
        onChange={xExpression => setParametricDraft(current => ({ ...current, xExpression }))} />
      <Graph2DFormulaInput label="y(t) =" ariaLabel="Parametric y expression" value={parametricDraft.yExpression}
        variables={["t", ...parameters]} axes={["t"]} ranges={[parametricDraft.domain]} parameterValues={parameterValues}
        onChange={yExpression => setParametricDraft(current => ({ ...current, yExpression }))} />
      <div className="graph2d-domain-row">
        <label>From t <input aria-label="Parameter minimum" type="number" value={parametricDraft.domain.min}
          onChange={(event) => setParametricDraft({ ...parametricDraft, domain: { ...parametricDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>To t <input aria-label="Parameter maximum" type="number" value={parametricDraft.domain.max}
          onChange={(event) => setParametricDraft({ ...parametricDraft, domain: { ...parametricDraft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label><input type="checkbox" checked={parametricDraft.domain.includeMin}
          onChange={(event) => setParametricDraft({ ...parametricDraft, domain: { ...parametricDraft.domain, includeMin: event.target.checked } })} /> Include start</label>
        <label><input type="checkbox" checked={parametricDraft.domain.includeMax}
          onChange={(event) => setParametricDraft({ ...parametricDraft, domain: { ...parametricDraft.domain, includeMax: event.target.checked } })} /> Include end</label>
      </div>
      <div className="graph2d-domain-row">
        <label>Color <input aria-label="Parametric color" type="color" value={parametricDraft.style.color}
          onChange={(event) => setParametricDraft({ ...parametricDraft, style: { ...parametricDraft.style, color: event.target.value } })} /></label>
        <label>Width <input aria-label="Parametric line width" type="number" min="0.5" max="12" step="0.5" value={parametricDraft.style.lineWidth}
          onChange={(event) => setParametricDraft({ ...parametricDraft, style: { ...parametricDraft.style, lineWidth: Number(event.target.value) } })} /></label>
      </div>
      <label>Line <select aria-label="Parametric line style" value={parametricDraft.style.lineStyle}
        onChange={(event) => setParametricDraft({ ...parametricDraft, style: { ...parametricDraft.style,
          lineStyle: event.target.value as Graph2DParametricDraft["style"]["lineStyle"] } })}>
        <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
      </select></label>
      <label><input type="checkbox" checked={parametricDraft.style.visible}
        onChange={(event) => setParametricDraft({ ...parametricDraft, style: { ...parametricDraft.style, visible: event.target.checked } })} /> Visible</label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "polar" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit polar" : "New polar"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit polar" : "New polar"}</h3>
      {presetPicker("polar")}
      <label>Name <input aria-label="Polar name" value={polarDraft.label} maxLength={160}
        onChange={(event) => setPolarDraft({ ...polarDraft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="r(θ) =" ariaLabel="Polar radius expression" value={polarDraft.rExpression}
        variables={["theta", ...parameters]} axes={["theta"]} ranges={[polarDraft.domain]} parameterValues={parameterValues}
        onChange={rExpression => setPolarDraft(current => ({ ...current, rExpression }))} />
      <div className="graph2d-domain-row">
        <label>From θ <input aria-label="Angle minimum" type="number" value={polarDraft.domain.min}
          onChange={(event) => setPolarDraft({ ...polarDraft, domain: { ...polarDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>To θ <input aria-label="Angle maximum" type="number" value={polarDraft.domain.max}
          onChange={(event) => setPolarDraft({ ...polarDraft, domain: { ...polarDraft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label><input type="checkbox" checked={polarDraft.domain.includeMin}
          onChange={(event) => setPolarDraft({ ...polarDraft, domain: { ...polarDraft.domain, includeMin: event.target.checked } })} /> Include start</label>
        <label><input type="checkbox" checked={polarDraft.domain.includeMax}
          onChange={(event) => setPolarDraft({ ...polarDraft, domain: { ...polarDraft.domain, includeMax: event.target.checked } })} /> Include end</label>
      </div>
      <div className="graph2d-domain-row">
        <label>Color <input aria-label="Polar color" type="color" value={polarDraft.style.color}
          onChange={(event) => setPolarDraft({ ...polarDraft, style: { ...polarDraft.style, color: event.target.value } })} /></label>
        <label>Width <input aria-label="Polar line width" type="number" min="0.5" max="12" step="0.5" value={polarDraft.style.lineWidth}
          onChange={(event) => setPolarDraft({ ...polarDraft, style: { ...polarDraft.style, lineWidth: Number(event.target.value) } })} /></label>
      </div>
      <label>Line <select aria-label="Polar line style" value={polarDraft.style.lineStyle}
        onChange={(event) => setPolarDraft({ ...polarDraft, style: { ...polarDraft.style,
          lineStyle: event.target.value as Graph2DPolarDraft["style"]["lineStyle"] } })}>
        <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
      </select></label>
      <label><input type="checkbox" checked={polarDraft.style.visible}
        onChange={(event) => setPolarDraft({ ...polarDraft, style: { ...polarDraft.style, visible: event.target.checked } })} /> Visible</label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "slope-field" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit slope field" : "New slope field"}
      onSubmit={event => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit slope field" : "New slope field"}</h3>
      {presetPicker("slope-field")}
      <p>Direction segments for dy/dx = f(x,y). This field shows local slopes, not solution curves. Linear axes only.</p>
      <label>Name <input aria-label="Slope field name" value={slopeFieldDraft.label} maxLength={160}
        onChange={event => setSlopeFieldDraft({ ...slopeFieldDraft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="dy/dx =" ariaLabel="Slope field expression" value={slopeFieldDraft.expression}
        variables={["x", "y", ...parameters]} axes={["x", "y"]} previewMode="slope-field"
        ranges={[slopeFieldDraft.domain, slopeFieldDraft.yDomain]} parameterValues={parameterValues}
        onChange={expression => setSlopeFieldDraft(current => ({ ...current, expression }))} />
      <div className="graph2d-domain-row">
        <label>X from <input aria-label="Slope field x minimum" type="number" value={slopeFieldDraft.domain.min}
          onChange={event => setSlopeFieldDraft({ ...slopeFieldDraft,
            domain: { ...slopeFieldDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>X to <input aria-label="Slope field x maximum" type="number" value={slopeFieldDraft.domain.max}
          onChange={event => setSlopeFieldDraft({ ...slopeFieldDraft,
            domain: { ...slopeFieldDraft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label>Y from <input aria-label="Slope field y minimum" type="number" value={slopeFieldDraft.yDomain.min}
          onChange={event => setSlopeFieldDraft({ ...slopeFieldDraft,
            yDomain: { ...slopeFieldDraft.yDomain, min: Number(event.target.value) } })} /></label>
        <label>Y to <input aria-label="Slope field y maximum" type="number" value={slopeFieldDraft.yDomain.max}
          onChange={event => setSlopeFieldDraft({ ...slopeFieldDraft,
            yDomain: { ...slopeFieldDraft.yDomain, max: Number(event.target.value) } })} /></label>
      </div>
      <label>Color <input aria-label="Slope field color" type="color" value={slopeFieldDraft.style.color}
        onChange={event => setSlopeFieldDraft({ ...slopeFieldDraft,
          style: { ...slopeFieldDraft.style, color: event.target.value } })} /></label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "time-ode" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit time-dependent ODE" : "New time-dependent ODE"}
      onSubmit={event => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit time-dependent ODE" : "New time-dependent ODE"}</h3>
      {presetPicker("time-ode")}
      <p>Approximate x(t) forward and backward from an initial value. Horizontal axis: time t; vertical axis: state x. Linear axes only.</p>
      <label>Name <input aria-label="ODE name" value={timeOdeDraft.label} maxLength={160}
        onChange={event => setTimeOdeDraft({ ...timeOdeDraft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="x′ =" ariaLabel="ODE derivative f(t,x)" value={timeOdeDraft.expression}
        variables={["t", "x", ...parameters]} axes={["t", "x"]} previewMode="time-ode"
        previewContext={{ timeOde: { seed: timeOdeDraft.seed } }}
        ranges={[timeOdeDraft.domain, timeOdeDraft.stateDomain]} parameterValues={parameterValues}
        onChange={expression => setTimeOdeDraft(current => ({ ...current, expression }))} />
      <div className="graph2d-domain-row">
        <label>Time from <input aria-label="ODE time minimum" type="number" step="any" value={timeOdeDraft.domain.min}
          onChange={event => setTimeOdeDraft({ ...timeOdeDraft, domain: { ...timeOdeDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>Time to <input aria-label="ODE time maximum" type="number" step="any" value={timeOdeDraft.domain.max}
          onChange={event => setTimeOdeDraft({ ...timeOdeDraft, domain: { ...timeOdeDraft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label>State from <input aria-label="ODE state minimum" type="number" step="any" value={timeOdeDraft.stateDomain.min}
          onChange={event => setTimeOdeDraft({ ...timeOdeDraft, stateDomain: { ...timeOdeDraft.stateDomain, min: Number(event.target.value) } })} /></label>
        <label>State to <input aria-label="ODE state maximum" type="number" step="any" value={timeOdeDraft.stateDomain.max}
          onChange={event => setTimeOdeDraft({ ...timeOdeDraft, stateDomain: { ...timeOdeDraft.stateDomain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label>Initial time t₀ <input aria-label="ODE initial time" type="number" step="any" value={timeOdeDraft.seed.t}
          onChange={event => setTimeOdeDraft({ ...timeOdeDraft, seed: { ...timeOdeDraft.seed, t: Number(event.target.value) } })} /></label>
        <label>Initial value x₀ <input aria-label="ODE initial value" type="number" step="any" value={timeOdeDraft.seed.x}
          onChange={event => setTimeOdeDraft({ ...timeOdeDraft, seed: { ...timeOdeDraft.seed, x: Number(event.target.value) } })} /></label>
      </div>
      <label>Color <input aria-label="ODE color" type="color" value={timeOdeDraft.style.color}
        onChange={event => setTimeOdeDraft({ ...timeOdeDraft, style: { ...timeOdeDraft.style, color: event.target.value } })} /></label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "phase-portrait" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit phase portrait" : "New phase portrait"}
      onSubmit={event => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit phase portrait" : "New phase portrait"}</h3>
      {presetPicker("phase-portrait")}
      <p>Planar system with direction arrows and solution orbits. Linear axes only; each seed integrates forward and backward in time.</p>
      {onBrowsePhasePortraits && <button type="button" onClick={event => onBrowsePhasePortraits(event.currentTarget)}>Browse phase portrait examples</button>}
      <label>Name <input aria-label="Phase portrait name" value={phaseDraft.label} maxLength={160}
        onChange={event => setPhaseDraft({ ...phaseDraft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="x′ =" ariaLabel="Phase portrait x derivative" value={phaseDraft.xDerivative}
        variables={["x", "y", ...parameters]} axes={["x", "y"]} previewMode="phase-portrait"
        previewContext={{ phasePortrait: { xDerivative: phaseDraft.xDerivative, yDerivative: phaseDraft.yDerivative,
          editing: "x", seeds: phaseDraft.seeds, timeSpan: phaseDraft.timeSpan } }}
        ranges={[phaseDraft.domain, phaseDraft.yDomain]} parameterValues={parameterValues}
        onChange={xDerivative => setPhaseDraft(current => ({ ...current, xDerivative }))} />
      <Graph2DFormulaInput label="y′ =" ariaLabel="Phase portrait y derivative" value={phaseDraft.yDerivative}
        variables={["x", "y", ...parameters]} axes={["x", "y"]} previewMode="phase-portrait"
        previewContext={{ phasePortrait: { xDerivative: phaseDraft.xDerivative, yDerivative: phaseDraft.yDerivative,
          editing: "y", seeds: phaseDraft.seeds, timeSpan: phaseDraft.timeSpan } }}
        ranges={[phaseDraft.domain, phaseDraft.yDomain]} parameterValues={parameterValues}
        onChange={yDerivative => setPhaseDraft(current => ({ ...current, yDerivative }))} />
      <div className="graph2d-domain-row">
        <label>X from <input aria-label="Phase portrait x minimum" type="number" step="any" value={phaseDraft.domain.min}
          onChange={event => setPhaseDraft({ ...phaseDraft, domain: { ...phaseDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>X to <input aria-label="Phase portrait x maximum" type="number" step="any" value={phaseDraft.domain.max}
          onChange={event => setPhaseDraft({ ...phaseDraft, domain: { ...phaseDraft.domain, max: Number(event.target.value) } })} /></label>
        <label>Y from <input aria-label="Phase portrait y minimum" type="number" step="any" value={phaseDraft.yDomain.min}
          onChange={event => setPhaseDraft({ ...phaseDraft, yDomain: { ...phaseDraft.yDomain, min: Number(event.target.value) } })} /></label>
        <label>Y to <input aria-label="Phase portrait y maximum" type="number" step="any" value={phaseDraft.yDomain.max}
          onChange={event => setPhaseDraft({ ...phaseDraft, yDomain: { ...phaseDraft.yDomain, max: Number(event.target.value) } })} /></label>
      </div>
      <label>Time horizon in each direction <input aria-label="Phase portrait time horizon" type="number" step="any" min="0.000001" max="100" value={phaseDraft.timeSpan}
        onChange={event => setPhaseDraft({ ...phaseDraft, timeSpan: Number(event.target.value) })} /></label>
      <label>Arrow density (longest side) <input aria-label="Phase portrait arrow density" type="number" step="1" min="4" max="24"
        value={phaseDraft.fieldDensity ?? 12}
        onChange={event => setPhaseDraft({ ...phaseDraft, fieldDensity: Number(event.target.value) })} /></label>
      <div className="graph2d-domain-row">
        {(["x", "y", "time"] as const).map(axis => <label key={axis}>{axis === "time" ? "Time" : axis.toUpperCase()} unit
          <input aria-label={`Phase portrait ${axis} unit`} maxLength={24} value={phaseDraft.fieldUnits?.[axis] ?? ""}
            onChange={event => setPhaseDraft({ ...phaseDraft, fieldUnits: {
              x: phaseDraft.fieldUnits?.x ?? "", y: phaseDraft.fieldUnits?.y ?? "", time: phaseDraft.fieldUnits?.time ?? "",
              [axis]: event.target.value } })} /></label>)}
      </div>
      <p>Arrow length indicates speed relative to the median sampled vector. Unit labels appear in the Inspector; enter consistent units for both derivatives.</p>
      {phaseDraft.seeds.map((seed, index) => <div className="graph2d-domain-row" key={index}>
        <label>Seed {index + 1} x <input aria-label={`Phase seed ${index + 1} x`} type="number" step="any" value={seed.x}
          onChange={event => setPhaseDraft({ ...phaseDraft, seeds: phaseDraft.seeds.map((entry, i) => i === index ? { ...entry, x: Number(event.target.value) } : entry) })} /></label>
        <label>y <input aria-label={`Phase seed ${index + 1} y`} type="number" step="any" value={seed.y}
          onChange={event => setPhaseDraft({ ...phaseDraft, seeds: phaseDraft.seeds.map((entry, i) => i === index ? { ...entry, y: Number(event.target.value) } : entry) })} /></label>
        <button type="button" onClick={() => setPhaseDraft({ ...phaseDraft, seeds: phaseDraft.seeds.filter((_, i) => i !== index) })}>Remove seed {index + 1}</button>
      </div>)}
      {phaseDraft.seeds.length === 0 && <p>No initial points. Add one here or place it on the graph after saving.</p>}
      <button type="button" disabled={phaseDraft.seeds.length >= 8} onClick={() => setPhaseDraft({ ...phaseDraft, seeds: [...phaseDraft.seeds, { x: 1, y: 0 }] })}>Add initial point</button>
      <label>Color <input aria-label="Phase portrait color" type="color" value={phaseDraft.style.color}
        onChange={event => setPhaseDraft({ ...phaseDraft, style: { ...phaseDraft.style, color: event.target.value } })} /></label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "trajectory" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit trajectory" : "New trajectory"}
      onSubmit={event => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit trajectory" : "New trajectory"}</h3>
      <p>Numerical solution of the linked slope field in both x directions. Integration stops at field bounds, a singularity, or a work limit.</p>
      <label>Name <input aria-label="Trajectory name" value={trajectoryDraft.label} maxLength={160}
        onChange={event => setTrajectoryDraft({ ...trajectoryDraft, label: event.target.value })} /></label>
      <label>Slope field <select aria-label="Trajectory slope field" value={trajectoryDraft.sourceFieldId}
        onChange={event => setTrajectoryDraft({ ...trajectoryDraft, sourceFieldId: event.target.value })}>
        {document.source.objects.filter(object => object.kind === "slope-field").map(object =>
          <option key={object.id} value={object.id}>{object.label}</option>)}</select></label>
      <div className="graph2d-domain-row">
        <label>Initial x <input aria-label="Trajectory initial x" type="number" step="any" value={trajectoryDraft.seed.x}
          onChange={event => setTrajectoryDraft({ ...trajectoryDraft, seed: { ...trajectoryDraft.seed, x: Number(event.target.value) } })} /></label>
        <label>Initial y <input aria-label="Trajectory initial y" type="number" step="any" value={trajectoryDraft.seed.y}
          onChange={event => setTrajectoryDraft({ ...trajectoryDraft, seed: { ...trajectoryDraft.seed, y: Number(event.target.value) } })} /></label>
      </div>
      <label>Color <input aria-label="Trajectory color" type="color" value={trajectoryDraft.style.color}
        onChange={event => setTrajectoryDraft({ ...trajectoryDraft, style: { ...trajectoryDraft.style, color: event.target.value } })} /></label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "implicit" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit implicit" : "New implicit"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit implicit contour" : "New implicit contour"}</h3>
      {presetPicker("implicit")}
      <label>Name <input aria-label="Implicit name" value={implicitDraft.label} maxLength={160}
        onChange={(event) => setImplicitDraft({ ...implicitDraft, label: event.target.value })} /></label>
      <Graph2DFormulaInput label="F(x,y) =" ariaLabel="Implicit expression" value={implicitDraft.expression} suffix=" = 0"
        variables={["x", "y", ...parameters]} axes={["x", "y"]} previewMode="implicit"
        ranges={[implicitDraft.domain, implicitDraft.yDomain]} parameterValues={parameterValues}
        onChange={expression => setImplicitDraft(current => ({ ...current, expression }))} />
      <div className="graph2d-domain-row">
        <label>X from <input aria-label="Implicit x minimum" type="number" value={implicitDraft.domain.min}
          onChange={(event) => setImplicitDraft({ ...implicitDraft, domain: { ...implicitDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>X to <input aria-label="Implicit x maximum" type="number" value={implicitDraft.domain.max}
          onChange={(event) => setImplicitDraft({ ...implicitDraft, domain: { ...implicitDraft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label>Y from <input aria-label="Implicit y minimum" type="number" value={implicitDraft.yDomain.min}
          onChange={(event) => setImplicitDraft({ ...implicitDraft, yDomain: { ...implicitDraft.yDomain, min: Number(event.target.value) } })} /></label>
        <label>Y to <input aria-label="Implicit y maximum" type="number" value={implicitDraft.yDomain.max}
          onChange={(event) => setImplicitDraft({ ...implicitDraft, yDomain: { ...implicitDraft.yDomain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label>Color <input aria-label="Implicit color" type="color" value={implicitDraft.style.color}
          onChange={(event) => setImplicitDraft({ ...implicitDraft, style: { ...implicitDraft.style, color: event.target.value } })} /></label>
        <label>Width <input aria-label="Implicit line width" type="number" min="0.5" max="12" step="0.5"
          value={implicitDraft.style.lineWidth}
          onChange={(event) => setImplicitDraft({ ...implicitDraft, style: { ...implicitDraft.style, lineWidth: Number(event.target.value) } })} /></label>
      </div>
      <label>Line <select aria-label="Implicit line style" value={implicitDraft.style.lineStyle}
        onChange={(event) => setImplicitDraft({ ...implicitDraft, style: { ...implicitDraft.style,
          lineStyle: event.target.value as Graph2DImplicitDraft["style"]["lineStyle"] } })}>
        <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
      </select></label>
      <label><input type="checkbox" checked={implicitDraft.style.visible}
        onChange={(event) => setImplicitDraft({ ...implicitDraft, style: { ...implicitDraft.style, visible: event.target.checked } })} /> Visible</label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "inequality" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit inequality" : "New inequality"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit filled region" : "New filled region"}</h3>
      {presetPicker("inequality")}
      <label>Name <input aria-label="Inequality name" value={inequalityDraft.label} maxLength={160}
        onChange={(event) => setInequalityDraft({ ...inequalityDraft, label: event.target.value })} /></label>
      {inequalityDraft.clauses.map((clause, index) => <div className="graph2d-domain-row" key={index}>
        <Graph2DFormulaInput label={`F${index + 1}(x,y)`} ariaLabel={`Region expression ${index + 1}`}
          value={clause.expression} variables={["x", "y", ...parameters]} axes={["x", "y"]} previewMode="inequality"
          previewContext={{ region: { clauses: inequalityDraft.clauses, operator: inequalityDraft.operator, editingIndex: index } }}
          ranges={[inequalityDraft.domain, inequalityDraft.yDomain]} parameterValues={parameterValues}
          onChange={expression => setInequalityDraft(current => ({ ...current,
            clauses: current.clauses.map((item, at) => at === index ? { ...item, expression } : item) }))} />
        <label>Comparison <select aria-label={`Region comparison ${index + 1}`} value={clause.comparator}
          onChange={(event) => setInequalityDraft({ ...inequalityDraft,
            clauses: inequalityDraft.clauses.map((item, at) => at === index ? { ...item,
              comparator: event.target.value as Graph2DInequalityDraft["clauses"][number]["comparator"] } : item) })}>
          <option value="<">&lt; 0</option><option value="<=">≤ 0</option>
          <option value=">">&gt; 0</option><option value=">=">≥ 0</option>
        </select></label>
        {inequalityDraft.clauses.length > 1 && <button type="button" aria-label={`Remove condition ${index + 1}`}
          onClick={() => setInequalityDraft({ ...inequalityDraft,
            clauses: inequalityDraft.clauses.filter((_, at) => at !== index) })}>Remove</button>}
      </div>)}
      <div className="graph2d-domain-row">
        <button type="button" disabled={inequalityDraft.clauses.length >= 8}
          onClick={() => setInequalityDraft({ ...inequalityDraft,
            clauses: [...inequalityDraft.clauses, { expression: "y", comparator: ">=" }] })}>Add condition</button>
        <label>Combine <select aria-label="Region combine" value={inequalityDraft.operator}
          onChange={(event) => setInequalityDraft({ ...inequalityDraft,
            operator: event.target.value as Graph2DInequalityDraft["operator"] })}>
          <option value="all">AND</option><option value="any">OR</option>
        </select></label>
      </div>
      <div className="graph2d-domain-row">
        <label>X from <input aria-label="Region x minimum" type="number" value={inequalityDraft.domain.min}
          onChange={(event) => setInequalityDraft({ ...inequalityDraft,
            domain: { ...inequalityDraft.domain, min: Number(event.target.value) } })} /></label>
        <label>X to <input aria-label="Region x maximum" type="number" value={inequalityDraft.domain.max}
          onChange={(event) => setInequalityDraft({ ...inequalityDraft,
            domain: { ...inequalityDraft.domain, max: Number(event.target.value) } })} /></label>
      </div>
      <div className="graph2d-domain-row">
        <label>Y from <input aria-label="Region y minimum" type="number" value={inequalityDraft.yDomain.min}
          onChange={(event) => setInequalityDraft({ ...inequalityDraft,
            yDomain: { ...inequalityDraft.yDomain, min: Number(event.target.value) } })} /></label>
        <label>Y to <input aria-label="Region y maximum" type="number" value={inequalityDraft.yDomain.max}
          onChange={(event) => setInequalityDraft({ ...inequalityDraft,
            yDomain: { ...inequalityDraft.yDomain, max: Number(event.target.value) } })} /></label>
      </div>
      <label>Color <input aria-label="Region color" type="color" value={inequalityDraft.style.color}
        onChange={(event) => setInequalityDraft({ ...inequalityDraft,
          style: { ...inequalityDraft.style, color: event.target.value } })} /></label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "piecewise" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit piecewise function" : "New piecewise function"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit piecewise function" : "New piecewise function"}</h3>
      {presetPicker("piecewise")}
      <label>Name <input aria-label="Piecewise name" value={piecewiseDraft.label} maxLength={160}
        onChange={(event) => setPiecewiseDraft({ ...piecewiseDraft, label: event.target.value })} /></label>
      {piecewiseDraft.pieces.map((piece, index) => <fieldset key={index}>
        <legend>Piece {index + 1}</legend>
        <Graph2DFormulaInput label="y =" ariaLabel={`Piece ${index + 1} expression`} value={piece.expression}
          variables={variables} axes={["x"]} ranges={[piece.domain]} parameterValues={parameterValues}
          onChange={expression => setPiecewiseDraft(current => ({ ...current, pieces: current.pieces.map((entry, at) =>
            at === index ? { ...entry, expression } : entry) }))} />
        <div className="graph2d-domain-row">
          <label>From <input aria-label={`Piece ${index + 1} minimum`} type="number" value={piece.domain.min}
            onChange={(event) => setPiecewiseDraft({ ...piecewiseDraft, pieces: piecewiseDraft.pieces.map((entry, at) =>
              at === index ? { ...entry, domain: { ...entry.domain, min: Number(event.target.value) } } : entry) })} /></label>
          <label>To <input aria-label={`Piece ${index + 1} maximum`} type="number" value={piece.domain.max}
            onChange={(event) => setPiecewiseDraft({ ...piecewiseDraft, pieces: piecewiseDraft.pieces.map((entry, at) =>
              at === index ? { ...entry, domain: { ...entry.domain, max: Number(event.target.value) } } : entry) })} /></label>
        </div>
        <div className="graph2d-domain-row">
          <label><input type="checkbox" checked={piece.domain.includeMin}
            onChange={(event) => setPiecewiseDraft({ ...piecewiseDraft, pieces: piecewiseDraft.pieces.map((entry, at) =>
              at === index ? { ...entry, domain: { ...entry.domain, includeMin: event.target.checked } } : entry) })} /> Include start</label>
          <label><input type="checkbox" checked={piece.domain.includeMax}
            onChange={(event) => setPiecewiseDraft({ ...piecewiseDraft, pieces: piecewiseDraft.pieces.map((entry, at) =>
              at === index ? { ...entry, domain: { ...entry.domain, includeMax: event.target.checked } } : entry) })} /> Include end</label>
          <button type="button" disabled={piecewiseDraft.pieces.length === 1}
            onClick={() => setPiecewiseDraft({ ...piecewiseDraft,
              pieces: piecewiseDraft.pieces.filter((_, at) => at !== index) })}>Remove piece {index + 1}</button>
        </div>
      </fieldset>)}
      <button type="button" disabled={piecewiseDraft.pieces.length >= 16}
        onClick={() => { const previous = piecewiseDraft.pieces.at(-1)!;
          setPiecewiseDraft({ ...piecewiseDraft, pieces: [...piecewiseDraft.pieces,
            { expression: "x", domain: { min: previous.domain.max, max: previous.domain.max + 1,
              includeMin: !previous.domain.includeMax, includeMax: true } }] }); }}>Add piece</button>
      <label>Color <input aria-label="Piecewise color" type="color" value={piecewiseDraft.style.color}
        onChange={(event) => setPiecewiseDraft({ ...piecewiseDraft,
          style: { ...piecewiseDraft.style, color: event.target.value } })} /></label>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
    {open && mode === "point-series" && <form className="graph2d-function-editor"
      aria-label={editingId ? "Edit data series" : "New data series"}
      onSubmit={(event) => { event.preventDefault(); preview(); }}>
      <h3>{editingId ? "Edit data series" : "New data series"}</h3>
      {presetPicker("point-series")}
      <label>Name <input aria-label="Data series name" value={pointDraft.label} maxLength={160}
        onChange={(event) => setPointDraft({ ...pointDraft, label: event.target.value })} /></label>
      <label>CSV or TSV (x,y) <textarea aria-label="Data series import" value={pointDraft.text}
        onChange={(event) => setPointDraft({ ...pointDraft, text: event.target.value })} rows={7} spellCheck={false} /></label>
      <div className="graph2d-domain-row">
        <label>Plot <select aria-label="Data series mode" value={pointDraft.mode}
          onChange={(event) => setPointDraft({ ...pointDraft, mode: event.target.value as "points" | "line" })}>
          <option value="points">Points</option><option value="line">Connected line</option>
        </select></label>
        <label>Color <input aria-label="Data series color" type="color" value={pointDraft.style.color}
          onChange={(event) => setPointDraft({ ...pointDraft, style: { ...pointDraft.style, color: event.target.value } })} /></label>
      </div>
      <div data-testid="graph2d-import-preview" aria-label="Import preview">
        <strong>{pointPreview?.rows.length ?? 0} rows · {pointPreview?.missingCount ?? 0} missing y (gaps)</strong>
        {pointPreview && pointPreview.rows.length > 0 && <table><thead><tr><th>Row</th><th>x</th><th>y</th></tr></thead>
          <tbody>{pointPreview.rows.slice(0, 5).map((row) => <tr key={row.id}><td>{row.id}</td>
            <td>{row.x}</td><td>{row.y ?? "gap"}</td></tr>)}</tbody></table>}
      </div>
      {errors.length > 0 && <p className="graph2d-draft-error" role="alert">{errors[0]}</p>}
      {message && <p className="graph2d-draft-error" role="alert">{message}</p>}
      <div className="graph2d-function-actions"><button type="submit" disabled={errors.length > 0}>Preview</button>
        <button type="button" onClick={() => { closeEditor(); }}>Cancel</button></div>
    </form>}
      </>}
    </div></div>, window.document.body)}
    {presetBrowserMode && <Graph2DAuthoringPresetDialog mode={presetBrowserMode} selectedId={presetId}
      onApply={id => { applyPreset(presetBrowserMode, id); closePresetBrowser(); }} onClose={closePresetBrowser} />}
  </div>;
}
