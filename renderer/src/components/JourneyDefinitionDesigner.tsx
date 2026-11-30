import { useMemo, useState, type ChangeEvent } from "react";
import catenoidExample from "../journeys/definitions/catenoid.v1.json";
import { JOURNEY_CAPABILITIES, JOURNEY_ROUTES, loadJourneyDefinition,
  type JourneyCapability, type JourneyDecision, type JourneyDefinition,
  type JourneyRoute } from "../journeys/journeyDefinition";
import { CatenoidJourneySubflowTabs, CatenoidJourneyWorkflow } from "./CatenoidJourneyWorkflow";
import "./JourneyDefinitionDesigner.css";

type EditableFlow = { id: string; route: JourneyRoute; requiredCapabilities: JourneyCapability[] };
type EditableSubstep = { id: string; label: string; detail: string; route: JourneyRoute;
  requiredCapabilities: JourneyCapability[]; decision: JourneyDecision; flowRef?: string };
type EditableStep = Omit<EditableSubstep, "detail"> & { subflow?: { title: string; steps: EditableSubstep[] } };
type EditableJourney = { schemaVersion: 1; id: string; title: string; ariaLabel: string;
  flows: EditableFlow[]; steps: EditableStep[] };
type Selection = { kind: "step"; index: number } | { kind: "substep"; stepIndex: number; subIndex: number } |
  { kind: "flow"; index: number };
const MAX_DEFINITION_BYTES = 1024 * 1024;
const ROUTE_DESTINATIONS: Record<JourneyRoute, { title: string; detail: string }> = {
  "project.study": { title: "Project Studies", detail: "Open Projects and choose a saved Study." },
  "surface.analysis": { title: "Surface analysis viewer", detail: "Open Surfaces with analysis tools in the main workspace." },
  "mesh.review": { title: "Mesh review viewer", detail: "Open Mesh analysis in the main workspace." },
  "project.comparison": { title: "Project comparisons", detail: "Open Projects and choose saved comparison evidence." },
  "project.workbook": { title: "Project Workbooks", detail: "Open Projects and choose a saved Workbook." },
};

const starter = (): EditableJourney => ({ schemaVersion: 1, id: "new-journey",
  title: "New Journey", ariaLabel: "New Journey steps", flows: [],
  steps: [{ id: "first-step", label: "First step", route: JOURNEY_ROUTES[0],
    requiredCapabilities: [], decision: { kind: "automatic" } }] });

export function validateJourneyDraft(input: unknown):
  { definition: JourneyDefinition; error: null } | { definition: null; error: string } {
  try { return { definition: loadJourneyDefinition(input), error: null }; }
  catch (cause) { return { definition: null, error: cause instanceof Error ? cause.message : String(cause) }; }
}

const nextId = (items: readonly { id: string }[], root: string): string => {
  let index = 1;
  while (items.some(item => item.id === `${root}-${index}`)) index++;
  return `${root}-${index}`;
};

function CapabilityPicker({ value, onChange }: { value: JourneyCapability[];
  onChange: (value: JourneyCapability[]) => void }) {
  return <fieldset className="journey-designer-capabilities"><legend>Required capabilities</legend>
    {JOURNEY_CAPABILITIES.map(capability => <label key={capability}><input type="checkbox"
      checked={value.includes(capability)} onChange={event => onChange(event.target.checked ?
        [...value, capability] : value.filter(item => item !== capability))} />{capability}</label>)}
  </fieldset>;
}

function StepFields({ step, flows, substep = false, onChange }: { step: EditableStep | EditableSubstep;
  flows: EditableFlow[]; substep?: boolean;
  onChange: (step: EditableStep | EditableSubstep) => void }) {
  const patch = (value: Partial<EditableStep & EditableSubstep>) => onChange({ ...step, ...value });
  return <div className="journey-designer-fields">
    <label>ID <input aria-label={`${substep ? "Substep" : "Step"} ID`} value={step.id}
      onChange={event => patch({ id: event.target.value })} /></label>
    <label>Label <input aria-label={`${substep ? "Substep" : "Step"} label`} value={step.label}
      onChange={event => patch({ label: event.target.value })} /></label>
    {substep && <label>Detail <textarea aria-label="Substep detail"
      value={(step as EditableSubstep).detail}
      onChange={event => patch({ detail: event.target.value })} /></label>}
    <label>Route <select aria-label={`${substep ? "Substep" : "Step"} route`} value={step.route}
      onChange={event => patch({ route: event.target.value as JourneyRoute })}>
      {JOURNEY_ROUTES.map(route => <option key={route} value={route}>{route}</option>)}
    </select></label>
    <CapabilityPicker value={step.requiredCapabilities}
      onChange={requiredCapabilities => patch({ requiredCapabilities })} />
    <label>Decision <select aria-label={`${substep ? "Substep" : "Step"} decision`}
      value={step.decision.kind} onChange={event => patch({ decision: event.target.value === "automatic" ?
        { kind: "automatic" } : { kind: event.target.value as "manual" | "approval", prompt: "" } })}>
      <option value="automatic">Automatic</option><option value="manual">Manual</option>
      <option value="approval">Approval</option>
    </select></label>
    {step.decision.kind !== "automatic" && <label>Decision prompt
      <textarea aria-label="Decision prompt" value={step.decision.prompt}
        onChange={event => patch({ decision: { kind: step.decision.kind as "manual" | "approval",
          prompt: event.target.value } })} /></label>}
    <label>Flow reference <select aria-label={`${substep ? "Substep" : "Step"} Flow reference`}
      value={step.flowRef ?? ""} onChange={event => {
        const { flowRef: _flowRef, ...withoutRef } = step;
        onChange(event.target.value ? { ...withoutRef, flowRef: event.target.value } : withoutRef);
      }}>
      <option value="">None</option>
      {flows.map(flow => <option key={flow.id} value={flow.id}>{flow.id}</option>)}
    </select></label>
  </div>;
}

/** Edits the versioned presentation definition. Project storage is owned by the Project portability work. */
export function JourneyDefinitionDesigner({ onOpenRoute }: { onOpenRoute?: (route: JourneyRoute) => void }) {
  const [draft, setDraft] = useState<EditableJourney>(starter);
  const [message, setMessage] = useState("");
  const [selection, setSelection] = useState<Selection>({ kind: "step", index: 0 });
  const validation = useMemo(() => validateJourneyDraft(draft), [draft]);
  const definition = validation.definition;
  const stepIndex = selection.kind === "step" ? selection.index :
    selection.kind === "substep" ? selection.stepIndex : 0;
  const selectedStep = definition?.steps[stepIndex] ?? definition?.steps[0];
  const selectedSubstep = selection.kind === "substep" ?
    selectedStep?.subflow?.steps[selection.subIndex] : selectedStep?.subflow?.steps[0];

  const edit = (change: (next: EditableJourney) => void) => {
    setDraft(current => { const next = structuredClone(current); change(next); return next; });
    setMessage("");
  };
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_DEFINITION_BYTES) throw new RangeError("Definition exceeds 1 MiB.");
      const source = await file.text();
      const imported = loadJourneyDefinition(source);
      setDraft(structuredClone(imported) as EditableJourney);
      setSelection({ kind: "step", index: 0 });
      setMessage(`Imported ${file.name}.`);
    } catch (cause) { setMessage(`Import failed: ${cause instanceof Error ? cause.message : String(cause)}`); }
    event.target.value = "";
  };
  const exportFile = () => {
    if (!definition) return;
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(definition, null, 2)}\n`],
      { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${definition.id}.journey.v1.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const activeDraftStep = draft.steps[stepIndex];
  const selectedFlowIndex = selection.kind === "flow" ? selection.index : null;
  const selectedSubIndex = selection.kind === "substep" ? selection.subIndex : null;
  const activeRoute = selectedFlowIndex !== null ? draft.flows[selectedFlowIndex]?.route :
    selectedSubIndex !== null ? activeDraftStep?.subflow?.steps[selectedSubIndex]?.route : activeDraftStep?.route;
  const substepCount = draft.steps.reduce((count, step) => count + (step.subflow?.steps.length ?? 0), 0);
  const move = (items: EditableStep[] | EditableSubstep[], from: number, to: number) => {
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
  };
  return <section className="journey-designer" data-testid="journey-definition-designer">
    <header className="journey-designer-hero">
      <div><span className="journey-designer-eyebrow">JOURNEY STUDIO · VERSION 1</span>
        <h2>Shape the research path</h2>
        <p>Select a stage, set its destination and decision, then inspect the live preview.</p></div>
      <div className="journey-designer-hero-side">
        <div className="journey-designer-stats" aria-label="Journey structure">
          <span><strong>{draft.steps.length}</strong><small>Stages</small></span>
          <span><strong>{substepCount}</strong><small>Substeps</small></span>
          <span><strong>{draft.flows.length}</strong><small>Flows</small></span>
        </div>
        {activeRoute && <section className="journey-designer-viewer-link" aria-label="Main viewer link">
          <div><small>SELECTED DESTINATION</small><strong>{ROUTE_DESTINATIONS[activeRoute].title}</strong>
            <small>{ROUTE_DESTINATIONS[activeRoute].detail}</small></div>
          <button type="button" disabled={!onOpenRoute} onClick={() => onOpenRoute?.(activeRoute)}>
            Open in main workspace</button>
        </section>}
      </div>
    </header>
    <div className="journey-designer-actions">
      <button type="button" onClick={() => { const example = loadJourneyDefinition(catenoidExample);
        setDraft(structuredClone(example) as EditableJourney);
        setSelection({ kind: "step", index: 0 }); setMessage("Loaded Catenoid example.");
      }}>Load example</button>
      <button type="button" onClick={() => { setDraft(starter());
        setSelection({ kind: "step", index: 0 }); setMessage(""); }}>New Journey</button>
      <label className="journey-designer-import">Import definition
        <input type="file" accept=".json,application/json" onChange={importFile} /></label>
      <button type="button" onClick={exportFile} disabled={!definition}>Export definition</button>
    </div>
    <div className="journey-designer-identity">
      <label>Journey title <input aria-label="Journey title" value={draft.title}
        onChange={event => edit(next => { next.title = event.target.value; })} /></label>
      <label>Journey ID <input aria-label="Journey ID" value={draft.id}
        onChange={event => edit(next => { next.id = event.target.value; })} /></label>
      <label>Navigation label <input aria-label="Journey navigation label" value={draft.ariaLabel}
        onChange={event => edit(next => { next.ariaLabel = event.target.value; })} /></label>
    </div>
    <div className="journey-designer-layout">
      <section className="journey-designer-map" aria-label="Journey path">
        <div className="journey-designer-card-heading"><h4>Journey path</h4>
          <button type="button" disabled={draft.steps.length >= 32} onClick={() => {
            const index = draft.steps.length;
            edit(next => { next.steps.push({ id: nextId(next.steps, "step"), label: "New step",
              route: JOURNEY_ROUTES[0], requiredCapabilities: [], decision: { kind: "automatic" } }); });
            setSelection({ kind: "step", index });
          }}>Add step</button></div>
        <ol className="journey-designer-path">
          {draft.steps.map((step, index) => <li key={index}>
            <button type="button" className="journey-designer-path-step"
              aria-pressed={selection.kind !== "flow" && stepIndex === index}
              data-testid={`journey-designer-step-${index}`}
              onClick={() => setSelection({ kind: "step", index })}>
              <span className="journey-designer-number">{index + 1}</span>
              <span><strong>{step.label || "Untitled step"}</strong><small>{step.route}</small></span>
              <span className="journey-designer-badge">{step.decision.kind}</span>
              {step.subflow && <small>{step.subflow.steps.length} substeps</small>}
            </button>
            {index < draft.steps.length - 1 && <span className="journey-designer-connector" aria-hidden="true">↓</span>}
          </li>)}
        </ol>
        <div className="journey-designer-card-heading"><h4>Flows</h4>
          <button type="button" onClick={() => { const index = draft.flows.length;
            edit(next => { next.flows.push({ id: nextId(next.flows, "flow"),
              route: JOURNEY_ROUTES[0], requiredCapabilities: [] }); });
            setSelection({ kind: "flow", index });
          }}>Add Flow</button></div>
        <div className="journey-designer-flow-list">
          {draft.flows.length === 0 && <small>No Flows declared.</small>}
          {draft.flows.map((flow, index) => <button type="button" key={index}
            aria-pressed={selectedFlowIndex === index} onClick={() => setSelection({ kind: "flow", index })}>
            <strong>{flow.id || "Untitled Flow"}</strong><small>{flow.route}</small>
          </button>)}
        </div>
      </section>
      <section className="journey-designer-inspector" aria-label="Selected item settings">
        {selectedFlowIndex !== null ? <>
          <div className="journey-designer-card-heading"><h4>Flow {selectedFlowIndex + 1}</h4>
            <button type="button" onClick={() => { edit(next => { next.flows.splice(selectedFlowIndex, 1); });
              setSelection({ kind: "step", index: 0 }); }}>Remove Flow</button></div>
          <div className="journey-designer-fields">
            <label>ID <input aria-label="Flow ID" value={draft.flows[selectedFlowIndex].id}
              onChange={event => edit(next => { next.flows[selectedFlowIndex].id = event.target.value; })} /></label>
            <label>Route <select aria-label="Flow route" value={draft.flows[selectedFlowIndex].route}
              onChange={event => edit(next => { next.flows[selectedFlowIndex].route = event.target.value as JourneyRoute; })}>
              {JOURNEY_ROUTES.map(route => <option key={route}>{route}</option>)}
            </select></label>
            <CapabilityPicker value={draft.flows[selectedFlowIndex].requiredCapabilities} onChange={value =>
              edit(next => { next.flows[selectedFlowIndex].requiredCapabilities = value; })} />
          </div>
        </> : activeDraftStep && <>
          <div className="journey-designer-card-heading"><h4>Step {stepIndex + 1}</h4><div>
            <button type="button" disabled={stepIndex === 0} onClick={() => {
              edit(next => move(next.steps, stepIndex, stepIndex - 1));
              setSelection({ kind: "step", index: stepIndex - 1 }); }}>Move up</button>
            <button type="button" disabled={stepIndex === draft.steps.length - 1} onClick={() => {
              edit(next => move(next.steps, stepIndex, stepIndex + 1));
              setSelection({ kind: "step", index: stepIndex + 1 }); }}>Move down</button>
            <button type="button" disabled={draft.steps.length === 1} onClick={() => {
              edit(next => { next.steps.splice(stepIndex, 1); });
              setSelection({ kind: "step", index: Math.max(0, stepIndex - 1) }); }}>Remove step</button>
          </div></div>
          {selection.kind === "step" && <StepFields step={activeDraftStep} flows={draft.flows}
            onChange={value => edit(next => { next.steps[stepIndex] = value as EditableStep; })} />}
          {activeDraftStep.subflow ? <div className="journey-designer-subflow">
            <div className="journey-designer-card-heading"><h4>Substeps</h4><button type="button" onClick={() => {
              edit(next => { delete next.steps[stepIndex].subflow; });
              setSelection({ kind: "step", index: stepIndex }); }}>Remove subflow</button></div>
            <label>Subflow title <input aria-label="Subflow title" value={activeDraftStep.subflow.title}
              onChange={event => edit(next => { next.steps[stepIndex].subflow!.title = event.target.value; })} /></label>
            <div className="journey-designer-substep-list">
              {activeDraftStep.subflow.steps.map((substep, index) => <button type="button" key={index}
                aria-pressed={selectedSubIndex === index}
                onClick={() => setSelection({ kind: "substep", stepIndex, subIndex: index })}>
                {index + 1} {substep.label || "Untitled substep"}</button>)}
              <button type="button" disabled={activeDraftStep.subflow.steps.length >= 32} onClick={() => {
                const subIndex = activeDraftStep.subflow!.steps.length;
                edit(next => { const items = next.steps[stepIndex].subflow!.steps;
                  items.push({ id: nextId(items, "substep"), label: "New substep",
                    detail: "Describe this action.", route: activeDraftStep.route,
                    requiredCapabilities: [], decision: { kind: "automatic" } }); });
                setSelection({ kind: "substep", stepIndex, subIndex });
              }}>Add substep</button>
            </div>
            {selectedSubIndex !== null && <div className="journey-designer-substep-editor">
              <div className="journey-designer-card-heading"><h4>Substep {selectedSubIndex + 1}</h4><div>
                <button type="button" disabled={selectedSubIndex === 0} onClick={() => {
                  edit(next => move(next.steps[stepIndex].subflow!.steps, selectedSubIndex, selectedSubIndex - 1));
                  setSelection({ kind: "substep", stepIndex, subIndex: selectedSubIndex - 1 }); }}>Move up</button>
                <button type="button" disabled={selectedSubIndex === activeDraftStep.subflow!.steps.length - 1}
                  onClick={() => { edit(next => move(next.steps[stepIndex].subflow!.steps,
                    selectedSubIndex, selectedSubIndex + 1));
                    setSelection({ kind: "substep", stepIndex, subIndex: selectedSubIndex + 1 }); }}>Move down</button>
                <button type="button" disabled={activeDraftStep.subflow!.steps.length === 1} onClick={() => {
                  edit(next => { next.steps[stepIndex].subflow!.steps.splice(selectedSubIndex, 1); });
                  setSelection({ kind: "step", index: stepIndex }); }}>Remove substep</button>
              </div></div>
              <StepFields step={activeDraftStep.subflow.steps[selectedSubIndex]} substep flows={draft.flows}
                onChange={value => edit(next => { next.steps[stepIndex].subflow!.steps[selectedSubIndex] =
                  value as EditableSubstep; })} />
            </div>}
          </div> : <button type="button" onClick={() => edit(next => { next.steps[stepIndex].subflow = {
            title: `${activeDraftStep.label} steps`, steps: [{ id: "substep-1", label: "New substep",
              detail: "Describe this action.", route: activeDraftStep.route,
              requiredCapabilities: [], decision: { kind: "automatic" } }] }; })}>Add subflow</button>}
        </>}
      </section>
    </div>
    <p role="status" className={validation.error ? "journey-designer-error" : "journey-designer-valid"}>
      {validation.error ?? "Definition valid · schema version 1"}</p>
    {message && <p role="status">{message}</p>}
    {definition && selectedStep && <section className="journey-designer-preview" aria-label="Journey preview">
      <h4>Preview</h4>
      <CatenoidJourneyWorkflow definition={definition} documentView activeStep={selectedStep.id}
        onSelect={id => setSelection({ kind: "step", index: definition.steps.findIndex(step => step.id === id) })} />
      <p>{selectedStep.decision.kind === "automatic" ? "Automatic step" :
        `${selectedStep.decision.kind === "approval" ? "Approval" : "Manual"}: ${selectedStep.decision.prompt}`}
        {selectedStep.flowRef && ` · Flow ${selectedStep.flowRef}`}</p>
      {selectedSubstep && <><CatenoidJourneySubflowTabs definition={definition}
        mainStep={selectedStep.id} activeSubstep={selectedSubstep.id} onSelect={id => setSelection({
          kind: "substep", stepIndex: definition.steps.findIndex(step => step.id === selectedStep.id),
          subIndex: selectedStep.subflow!.steps.findIndex(step => step.id === id) })} />
        <p>{selectedSubstep.decision.kind === "automatic" ? "Automatic substep" :
          `${selectedSubstep.decision.kind === "approval" ? "Approval" : "Manual"}: ${selectedSubstep.decision.prompt}`}
          {selectedSubstep.flowRef && ` · Flow ${selectedSubstep.flowRef}`}</p></>}
    </section>}
  </section>;
}
