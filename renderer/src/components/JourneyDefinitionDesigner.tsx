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
const MAX_DEFINITION_BYTES = 1024 * 1024;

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
export function JourneyDefinitionDesigner() {
  const [draft, setDraft] = useState<EditableJourney>(starter);
  const [json, setJson] = useState(() => JSON.stringify(starter(), null, 2));
  const [mode, setMode] = useState<"form" | "json">("form");
  const [message, setMessage] = useState("");
  const [activeStep, setActiveStep] = useState("");
  const [activeSubstep, setActiveSubstep] = useState("");
  const validation = useMemo(() => validateJourneyDraft(mode === "json" ? json : draft),
    [mode, json, draft]);
  const definition = validation.definition;
  const selectedStep = definition?.steps.find(step => step.id === activeStep) ?? definition?.steps[0];
  const selectedSubstep = selectedStep?.subflow?.steps.find(step => step.id === activeSubstep) ??
    selectedStep?.subflow?.steps[0];

  const edit = (change: (next: EditableJourney) => void) => {
    setDraft(current => { const next = structuredClone(current); change(next); return next; });
    setMessage("");
  };
  const setModeSafely = (nextMode: "form" | "json") => {
    if (nextMode === mode) return;
    if (nextMode === "json") setJson(JSON.stringify(draft, null, 2));
    else {
      const parsed = validateJourneyDraft(json);
      if (!parsed.definition) { setMessage("Fix JSON validation before returning to the form."); return; }
      setDraft(structuredClone(parsed.definition) as EditableJourney);
    }
    setMode(nextMode); setMessage("");
  };
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_DEFINITION_BYTES) throw new RangeError("Definition exceeds 1 MiB.");
      const source = await file.text();
      const imported = loadJourneyDefinition(source);
      setDraft(structuredClone(imported) as EditableJourney);
      setJson(JSON.stringify(imported, null, 2));
      setMode("form"); setActiveStep(""); setActiveSubstep("");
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
  return <details className="journey-designer" data-testid="journey-definition-designer">
    <summary>Journey definition designer</summary>
    <p>Design guided navigation, decisions, and Flow references. Export a validated definition; attaching it to a Project is not available yet.</p>
    <div className="journey-designer-actions">
      <button type="button" aria-pressed={mode === "form"} onClick={() => setModeSafely("form")}>Form</button>
      <button type="button" aria-pressed={mode === "json"} onClick={() => setModeSafely("json")}>JSON</button>
      <label>Import definition <input type="file" accept=".json,application/json" onChange={importFile} /></label>
      <button type="button" onClick={exportFile} disabled={!definition}>Export definition</button>
      <button type="button" onClick={() => { const example = loadJourneyDefinition(catenoidExample);
        setDraft(structuredClone(example) as EditableJourney); setJson(JSON.stringify(example, null, 2));
        setMode("form"); setActiveStep(""); setActiveSubstep(""); setMessage("Loaded Catenoid example.");
      }}>Load example</button>
      <button type="button" onClick={() => { const empty = starter(); setDraft(empty);
        setJson(JSON.stringify(empty, null, 2)); setMode("form"); setActiveStep("");
        setActiveSubstep(""); setMessage(""); }}>New definition</button>
    </div>
    {mode === "json" ? <label className="journey-designer-json">Definition JSON
      <textarea aria-label="Journey definition JSON" spellCheck={false} value={json}
        onChange={event => { setJson(event.target.value); setMessage(""); }} /></label> :
      <div className="journey-designer-form">
        <div className="journey-designer-fields">
          <label>Journey ID <input aria-label="Journey ID" value={draft.id}
            onChange={event => edit(next => { next.id = event.target.value; })} /></label>
          <label>Title <input aria-label="Journey title" value={draft.title}
            onChange={event => edit(next => { next.title = event.target.value; })} /></label>
          <label>Navigation label <input aria-label="Journey navigation label" value={draft.ariaLabel}
            onChange={event => edit(next => { next.ariaLabel = event.target.value; })} /></label>
        </div>
        <section><h4>Flows</h4>
          {draft.flows.map((flow, index) => <div className="journey-designer-card" key={index}>
            <div className="journey-designer-card-heading"><strong>Flow {index + 1}</strong>
              <button type="button" onClick={() => edit(next => { next.flows.splice(index, 1); })}>Remove Flow</button></div>
            <div className="journey-designer-fields">
              <label>ID <input aria-label="Flow ID" value={flow.id}
                onChange={event => edit(next => { next.flows[index].id = event.target.value; })} /></label>
              <label>Route <select aria-label="Flow route" value={flow.route}
                onChange={event => edit(next => { next.flows[index].route = event.target.value as JourneyRoute; })}>
                {JOURNEY_ROUTES.map(route => <option key={route}>{route}</option>)}
              </select></label>
              <CapabilityPicker value={flow.requiredCapabilities} onChange={value =>
                edit(next => { next.flows[index].requiredCapabilities = value; })} />
            </div>
          </div>)}
          <button type="button" onClick={() => edit(next => { next.flows.push({
            id: nextId(next.flows, "flow"), route: JOURNEY_ROUTES[0], requiredCapabilities: [] }); })}>Add Flow</button>
        </section>
        <section><h4>Steps</h4>
          {draft.steps.map((step, index) => <div className="journey-designer-card" key={index}>
            <div className="journey-designer-card-heading"><strong>Step {index + 1}</strong><div>
              <button type="button" disabled={index === 0} onClick={() => edit(next => {
                [next.steps[index - 1], next.steps[index]] = [next.steps[index], next.steps[index - 1]];
              })}>Move up</button>
              <button type="button" disabled={index === draft.steps.length - 1} onClick={() => edit(next => {
                [next.steps[index + 1], next.steps[index]] = [next.steps[index], next.steps[index + 1]];
              })}>Move down</button>
              <button type="button" disabled={draft.steps.length === 1} onClick={() => edit(next => {
                next.steps.splice(index, 1);
              })}>Remove step</button></div></div>
            <StepFields step={step} flows={draft.flows} onChange={value => edit(next => {
              next.steps[index] = value as EditableStep;
            })} />
            {step.subflow ? <div className="journey-designer-subflow">
              <div className="journey-designer-card-heading"><strong>Subflow</strong>
                <button type="button" onClick={() => edit(next => { delete next.steps[index].subflow; })}>Remove subflow</button></div>
              <label>Subflow title <input aria-label="Subflow title" value={step.subflow.title}
                onChange={event => edit(next => { next.steps[index].subflow!.title = event.target.value; })} /></label>
              {step.subflow.steps.map((substep, subIndex) => <div className="journey-designer-card" key={subIndex}>
                <div className="journey-designer-card-heading"><strong>Substep {subIndex + 1}</strong><div>
                  <button type="button" disabled={subIndex === 0} onClick={() => edit(next => {
                    const items = next.steps[index].subflow!.steps;
                    [items[subIndex - 1], items[subIndex]] = [items[subIndex], items[subIndex - 1]];
                  })}>Move up</button>
                  <button type="button" disabled={subIndex === step.subflow!.steps.length - 1}
                    onClick={() => edit(next => { const items = next.steps[index].subflow!.steps;
                      [items[subIndex + 1], items[subIndex]] = [items[subIndex], items[subIndex + 1]];
                    })}>Move down</button>
                  <button type="button" disabled={step.subflow!.steps.length === 1} onClick={() => edit(next => {
                    next.steps[index].subflow!.steps.splice(subIndex, 1);
                  })}>Remove substep</button></div></div>
                <StepFields step={substep} substep flows={draft.flows} onChange={value => edit(next => {
                  next.steps[index].subflow!.steps[subIndex] = value as EditableSubstep;
                })} />
              </div>)}
              <button type="button" disabled={step.subflow.steps.length >= 32} onClick={() => edit(next => {
                const items = next.steps[index].subflow!.steps;
                items.push({ id: nextId(items, "substep"), label: "New substep", detail: "Describe this action.",
                  route: step.route, requiredCapabilities: [], decision: { kind: "automatic" } });
              })}>Add substep</button>
            </div> : <button type="button" onClick={() => edit(next => { next.steps[index].subflow = {
              title: `${step.label} steps`, steps: [{ id: "substep-1", label: "New substep",
                detail: "Describe this action.", route: step.route, requiredCapabilities: [],
                decision: { kind: "automatic" } }] }; })}>Add subflow</button>}
          </div>)}
          <button type="button" disabled={draft.steps.length >= 32} onClick={() => edit(next => { next.steps.push({
            id: nextId(next.steps, "step"), label: "New step", route: JOURNEY_ROUTES[0],
            requiredCapabilities: [], decision: { kind: "automatic" } }); })}>Add step</button>
        </section>
      </div>}
    <p role="status" className={validation.error ? "journey-designer-error" : "journey-designer-valid"}>
      {validation.error ?? "Definition valid · schema version 1"}</p>
    {message && <p role="status">{message}</p>}
    {definition && selectedStep && <section className="journey-designer-preview" aria-label="Journey preview">
      <h4>Preview</h4>
      <CatenoidJourneyWorkflow definition={definition} documentView activeStep={selectedStep.id}
        onSelect={id => { setActiveStep(id); setActiveSubstep(""); }} />
      <p>{selectedStep.decision.kind === "automatic" ? "Automatic step" :
        `${selectedStep.decision.kind === "approval" ? "Approval" : "Manual"}: ${selectedStep.decision.prompt}`}
        {selectedStep.flowRef && ` · Flow ${selectedStep.flowRef}`}</p>
      {selectedSubstep && <><CatenoidJourneySubflowTabs definition={definition}
        mainStep={selectedStep.id} activeSubstep={selectedSubstep.id} onSelect={setActiveSubstep} />
        <p>{selectedSubstep.decision.kind === "automatic" ? "Automatic substep" :
          `${selectedSubstep.decision.kind === "approval" ? "Approval" : "Manual"}: ${selectedSubstep.decision.prompt}`}
          {selectedSubstep.flowRef && ` · Flow ${selectedSubstep.flowRef}`}</p></>}
    </section>}
  </details>;
}
