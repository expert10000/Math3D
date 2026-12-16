import React, { useEffect, useRef, useState } from "react";
import { createScientificWorkflowDocument, createScientificWorkflowStoredRun,
  createScientificExperiment, createScientificRunEvidence, createScientificJourneyDocument,
  catenoidScientificJourney, instantiateScientificSubflow,
  generatableScientificWorkflowNodes, MATH3D_PLATFORM_DISCOVERY, scientificParameterFields,
  planScientificWorkflowGraph, validateDiscoveryJsonValue,
  type ScientificWorkflowExecutionMode, type ScientificWorkflowPreflight,
  type ScientificEnvironment, type ScientificInventoryCurrentObject,
  type ScientificWorkflowStoredRun,
  type ScientificWorkflowDocument,
  type ScientificWorkflowRun, type ScientificWorkflowStep,
  type DiscoveryJsonSchema, type ScientificOperationDescriptor } from "@math3d/core";
import { deleteScientificWorkflowDocument, loadScientificWorkflowDocuments, loadScientificWorkflowRuns,
  loadScientificExperiments, loadScientificJourneys, loadScientificSubflows, saveScientificExperiment,
  saveScientificJourney, saveScientificRunEvidence, saveScientificSubflow,
  saveScientificWorkflowDocument, saveScientificWorkflowRun } from "../scientificWorkflowStorage";
import "./ScientificWorkflowEditor.css";

type Draft = { id: string; operationId: string; input: string; parameters: string;
  sourceReference?: string; groupId?: string };

function scaffold(schema: DiscoveryJsonSchema): unknown {
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (schema.anyOf) return scaffold(schema.anyOf[0]);
  if (schema.type === "object") return Object.fromEntries((schema.required ?? []).map(key =>
    [key, scaffold(schema.properties?.[key] ?? { type: "null" })]));
  if (schema.type === "array") return [];
  if (schema.type === "string") return schema.enum?.[0] ?? "";
  if (schema.type === "integer" || schema.type === "number") return schema.minimum ?? 0;
  if (schema.type === "boolean") return false;
  return null;
}

function parsedObject(source: string): Record<string, unknown> {
  try {
    const value = JSON.parse(source) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch { return {}; }
}

function reusableSavedRun(documentSteps: readonly ScientificWorkflowStep[],
  runs: readonly ScientificWorkflowStoredRun[]): ScientificWorkflowRun | null {
  const saved = runs.find(run => run.steps.length === documentSteps.length &&
    documentSteps.every(step => {
      const prior = run.steps.find(item => item.id === step.id);
      return prior?.operationId === step.operationId &&
        prior.sourceReference === step.sourceReference &&
        JSON.stringify(prior.input) === JSON.stringify(step.input) &&
        JSON.stringify(prior.parameters) === JSON.stringify(step.parameters);
    }));
  return saved ? { steps: saved.steps.map(step => ({ id: step.id, operationId: step.operationId,
    resolvedInput: step.resolvedInput, resolvedParameters: step.resolvedParameters,
    output: step.output, operationVersion: step.operationVersion,
    implementationId: step.implementationId, sourceReference: step.sourceReference })) } : null;
}

export function ScientificWorkflowEditor({ environment, implementations, request, onSavedRun,
  currentObject, projectId, catenoidJourney = false, documentRequest, onOpenJourneyDesigner }: {
  environment: ScientificEnvironment; implementations: readonly string[];
  request?: { operationId: string; serial: number } | null;
  onSavedRun?: (run: ScientificWorkflowStoredRun) => void;
  currentObject?: ScientificInventoryCurrentObject | null;
  projectId?: string;
  catenoidJourney?: boolean;
  documentRequest?: { workflowId: string; serial: number } | null;
  onOpenJourneyDesigner?: () => void;
}) {
  const nodes = generatableScientificWorkflowNodes({ environment, implementations });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState(nodes[0]?.operationId ?? "");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScientificWorkflowRun | null>(null);
  const [lastRunSteps, setLastRunSteps] = useState<ScientificWorkflowStep[]>([]);
  const [title, setTitle] = useState("Untitled workflow");
  const [savedDocumentId, setSavedDocumentId] = useState<string | null>(null);
  const [documents, setDocuments] = useState(loadScientificWorkflowDocuments);
  const [savedRunMessage, setSavedRunMessage] = useState<string | null>(null);
  const [presentation, setPresentation] = useState<"guided" | "graph">("graph");
  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [skipUnchanged, setSkipUnchanged] = useState(false);
  const [checkpoint, setCheckpoint] = useState<ScientificWorkflowRun | null>(null);
  const [dryReport, setDryReport] = useState<ScientificWorkflowPreflight | null>(null);
  const [savedRuns, setSavedRuns] = useState(loadScientificWorkflowRuns);
  const [leftRunId, setLeftRunId] = useState("");
  const [rightRunId, setRightRunId] = useState("");
  const [journeys, setJourneys] = useState(loadScientificJourneys);
  const [selectedJourneyId, setSelectedJourneyId] = useState(catenoidJourney && projectId ?
    catenoidScientificJourney(projectId).id : "");
  const [journeyTitle, setJourneyTitle] = useState("");
  const [journeyObjective, setJourneyObjective] = useState("");
  const [stageTitle, setStageTitle] = useState("");
  const [stageInstructions, setStageInstructions] = useState("");
  const [stageKind, setStageKind] = useState<"manual" | "approval">("manual");
  const [experimentTitle, setExperimentTitle] = useState("Baseline experiment");
  const [experiments, setExperiments] = useState(loadScientificExperiments);
  const [selectedExperimentId, setSelectedExperimentId] = useState("");
  const [conclusion, setConclusion] = useState("");
  const [subflows, setSubflows] = useState(loadScientificSubflows);
  const [selectedSubflowId, setSelectedSubflowId] = useState("");
  const [subflowGroup, setSubflowGroup] = useState("");
  const workerRef = useRef<Worker | null>(null);
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  useEffect(() => () => workerRef.current?.terminate(), []);
  useEffect(() => {
    if (!projectId || !catenoidJourney) return;
    const defaultJourney = catenoidScientificJourney(projectId);
    if (!loadScientificJourneys().some(item => item.id === defaultJourney.id &&
      item.projectId === projectId))
      setJourneys(saveScientificJourney(defaultJourney));
    setSelectedJourneyId(defaultJourney.id);
  }, [projectId, catenoidJourney]);
  const objectInputFor = (operationId: string): unknown | null => {
    const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", operationId) as
      ScientificOperationDescriptor | null;
    const input = currentObject?.operationInputs?.[operationId];
    return descriptor?.kind === "scientific-operations" &&
      descriptor.module === currentObject?.module && input !== undefined &&
      validateDiscoveryJsonValue(descriptor.inputSchema, input) ? input : null;
  };
  const draftFor = (operationId: string, id: string): Draft => {
    const node = nodes.find(item => item.operationId === operationId)!;
    const objectInput = objectInputFor(operationId);
    return { id, operationId, input: JSON.stringify(objectInput ?? scaffold(node.inputSchema), null, 2),
      parameters: JSON.stringify(scaffold(node.parameterSchema), null, 2),
      sourceReference: objectInput === null ? undefined : currentObject?.sourceReference };
  };
  useEffect(() => {
    if (!request) return;
    const node = nodes.find(item => item.operationId === request.operationId);
    if (!node) return;
    setSelected(node.operationId);
    setDrafts(current => [...current, draftFor(node.operationId,
      `step${Math.max(0, ...current.map(item => Number(item.id.replace(/^step/, "")) || 0)) + 1}`)]);
    detailsRef.current?.setAttribute("open", "");
  // The serial changes only for an explicit click. The parent keeps the same node list otherwise.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.serial]);

  const addStep = () => {
    const node = nodes.find(item => item.operationId === selected);
    if (!node) return;
    const suffix = drafts.length ? Math.max(...drafts.map(item => Number(item.id.replace(/^step/, "")) || 0)) + 1 : 1;
    setDrafts(current => [...current, draftFor(node.operationId, `step${suffix}`)]);
    setResult(null); setCheckpoint(null); setDryReport(null);
  };
  const update = (index: number, key: "id" | "input" | "parameters", value: string) =>
    setDrafts(current => current.map((item, at) => at === index ? { ...item, [key]: value } : item));
  const parseSteps = (): ScientificWorkflowStep[] => drafts.map(item => ({
    id: item.id, operationId: item.operationId,
    input: JSON.parse(item.input), parameters: JSON.parse(item.parameters),
    sourceReference: item.sourceReference, groupId: item.groupId,
  }));
  const linkJourney = (workflow: ScientificWorkflowDocument) => {
    if (!workflow.journeyId || !workflow.projectId) return;
    const journey = loadScientificJourneys().find(item => item.id === workflow.journeyId &&
      item.projectId === workflow.projectId);
    if (!journey) throw new TypeError("Select a saved Journey in this Project.");
    if (!journey.stages.some(stage => stage.workflowId === workflow.id)) {
      const linked = createScientificJourneyDocument({ ...journey,
        stages: [...journey.stages, { id: `flow_${workflow.id}`.slice(0, 64),
          title: workflow.title, kind: "workflow", workflowId: workflow.id,
          instructions: "Run this saved scientific workflow and inspect its retained result." }] },
      loadScientificWorkflowDocuments());
      setJourneys(saveScientificJourney(linked));
    }
  };
  const createJourney = () => {
    try {
      if (!projectId) throw new TypeError("Open a Project before creating a Journey.");
      const journey = createScientificJourneyDocument({ schemaVersion: 1,
        id: `journey_${crypto.randomUUID().replaceAll("-", "")}`, projectId,
        title: journeyTitle, objective: journeyObjective,
        stages: [{ id: "investigate", title: "Investigate", kind: "manual",
          instructions: journeyObjective }] });
      setJourneys(saveScientificJourney(journey)); setSelectedJourneyId(journey.id);
      setJourneyTitle(""); setJourneyObjective(""); setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const addJourneyStage = () => {
    try {
      const journey = loadScientificJourneys().find(item => item.id === selectedJourneyId &&
        item.projectId === projectId);
      if (!journey) throw new TypeError("Select a saved Journey.");
      const next = createScientificJourneyDocument({ ...journey,
        stages: [...journey.stages, { id: `stage_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`,
          title: stageTitle, kind: stageKind, instructions: stageInstructions }] },
      loadScientificWorkflowDocuments());
      setJourneys(saveScientificJourney(next)); setStageTitle(""); setStageInstructions(""); setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const saveDocument = () => {
    try {
      const document = createScientificWorkflowDocument({
        id: savedDocumentId ?? `workflow_${crypto.randomUUID().replaceAll("-", "")}`,
        title, savedAt: new Date().toISOString(), steps: parseSteps(),
        projectId, journeyId: selectedJourneyId || undefined,
      });
      setDocuments(saveScientificWorkflowDocument(document));
      setSavedDocumentId(document.id);
      linkJourney(document);
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const loadDocument = (id: string) => {
    const latestDocuments = loadScientificWorkflowDocuments();
    const latestRuns = loadScientificWorkflowRuns();
    const document = latestDocuments.find(item => item.id === id);
    if (!document) return;
    setDocuments(latestDocuments); setSavedRuns(latestRuns);
    setSavedDocumentId(document.id); setTitle(document.title);
    setSelectedJourneyId(document.journeyId ?? "");
    setDrafts(document.steps.map(step => ({ id: step.id, operationId: step.operationId,
      input: JSON.stringify(step.input, null, 2), parameters: JSON.stringify(step.parameters, null, 2),
      sourceReference: step.sourceReference, groupId: step.groupId })));
    setSelectedExperimentId("");
    setResult(null); setCheckpoint(reusableSavedRun(document.steps, latestRuns));
    setDryReport(null); setError(null);
  };
  useEffect(() => {
    if (!documentRequest) return;
    loadDocument(documentRequest.workflowId);
    detailsRef.current?.setAttribute("open", "");
  // An explicit request serial starts navigation. The saved list is read when the editor mounts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentRequest?.serial]);
  const saveRun = () => {
    if (!result) return;
    try {
      const matching = documents.find(item => item.id === savedDocumentId &&
        item.projectId === projectId && item.journeyId === (selectedJourneyId || undefined) &&
        JSON.stringify(item.steps) === JSON.stringify(lastRunSteps));
      const document = matching ?? createScientificWorkflowDocument({
        id: `workflow_${crypto.randomUUID().replaceAll("-", "")}`,
        title, savedAt: new Date().toISOString(), steps: lastRunSteps,
        projectId, journeyId: selectedJourneyId || undefined });
      setDocuments(saveScientificWorkflowDocument(document)); setSavedDocumentId(document.id);
      linkJourney(document);
      const previousExperiment = experiments.find(item => item.id === selectedExperimentId);
      if (previousExperiment && (previousExperiment.workflowId !== document.id ||
          JSON.stringify(previousExperiment.steps) !== JSON.stringify(lastRunSteps)))
        throw new TypeError("The selected experiment has a different workflow or configuration.");
      const experiment = previousExperiment ?? createScientificExperiment({ schemaVersion: 1,
        id: `experiment_${crypto.randomUUID().replaceAll("-", "")}`,
        workflowId: document.id, projectId: document.projectId,
        journeyId: document.journeyId, title: experimentTitle,
        savedAt: new Date().toISOString(), steps: lastRunSteps }, document);
      if (!previousExperiment) {
        setExperiments(saveScientificExperiment(experiment)); setSelectedExperimentId(experiment.id);
      }
      const record = createScientificWorkflowStoredRun({
        id: `run_${crypto.randomUUID().replaceAll("-", "")}`,
        title, savedAt: new Date().toISOString(), steps: lastRunSteps, run: result,
        workflowId: document.id, experimentId: experiment.id,
        projectId: document.projectId, journeyId: document.journeyId,
      });
      setSavedRuns(saveScientificWorkflowRun(record));
      saveScientificRunEvidence(createScientificRunEvidence(record, experiment, {
        validation: [{ id: "registered_contract", status: "passed",
          detail: "Resolved inputs and outputs match registered schemas; independent mathematical validation is not implied." }],
        conclusions: conclusion.trim() ? [conclusion.trim()] : [],
      }));
      onSavedRun?.(record);
      setSavedRunMessage(`Saved ${record.steps.length} result${record.steps.length === 1 ? "" : "s"}. Experiment, run, and evidence retained.`);
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const connect = (index: number, inputName: string, value: string) => {
    try {
      const input = JSON.parse(drafts[index].input) as Record<string, unknown>;
      if (!input || typeof input !== "object" || Array.isArray(input))
        throw new TypeError("The step input must be a JSON object.");
      if (value) {
        const [from, path] = value.split("|");
        input[inputName] = { $from: from, path };
      } else delete input[inputName];
      update(index, "input", JSON.stringify(input, null, 2));
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const updateParameter = (index: number, name: string, value: string | boolean, type: string) => {
    try {
      const parameters = JSON.parse(drafts[index].parameters) as Record<string, unknown>;
      if (!parameters || typeof parameters !== "object" || Array.isArray(parameters))
        throw new TypeError("The parameters must be a JSON object.");
      parameters[name] = type === "boolean" ? value : type === "number" || type === "integer" ?
        Number(value) : value;
      update(index, "parameters", JSON.stringify(parameters, null, 2));
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const run = (mode: ScientificWorkflowExecutionMode = "all", dryRun = false) => {
    try {
      const steps = parseSteps();
      if (selectedExperimentId && !experiments.some(item => item.id === selectedExperimentId &&
        item.workflowId === savedDocumentId && JSON.stringify(item.steps) === JSON.stringify(steps)))
        setSelectedExperimentId("");
      const selectedId = mode === "selected" || mode === "downstream" ?
        selectedNodeId || drafts[0]?.id : undefined;
      const options = { mode, selectedId, skipUnchanged,
        previousRun: checkpoint ?? result };
      workerRef.current?.terminate();
      const worker = new Worker(new URL("../workflows/scientificWorkflowWorker.ts",
        import.meta.url), { type: "module" });
      workerRef.current = worker;
      setError(null); setResult(null); setDryReport(null); setSavedRunMessage(null); setRunning(true);
      setLastRunSteps(steps);
      worker.onmessage = (event: MessageEvent<{ ok: true; result?: ScientificWorkflowRun;
        progress?: ScientificWorkflowRun; report?: ScientificWorkflowPreflight } |
        { ok: false; error: string }>) => {
        if (event.data.ok && event.data.progress) {
          setCheckpoint(event.data.progress);
          return;
        }
        setRunning(false);
        if (event.data.ok && event.data.result) {
          setResult(event.data.result); setCheckpoint(event.data.result);
        } else if (event.data.ok && event.data.report) setDryReport(event.data.report);
        else if (!event.data.ok) setError(event.data.error);
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };
      worker.onerror = event => {
        setError(event.message || "Workflow failed."); setRunning(false);
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };
      worker.postMessage({ steps, options, dryRun });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  let graphPlan: ReturnType<typeof planScientificWorkflowGraph> | null = null;
  let graphError: string | null = null;
  if (drafts.length) {
    try { graphPlan = planScientificWorkflowGraph(parseSteps()); }
    catch (cause) { graphError = cause instanceof Error ? cause.message : String(cause); }
  }
  const graphOrder = graphPlan?.steps.map(step => step.id) ?? drafts.map(draft => draft.id);
  const rowByLevel = new Map<number, number>();
  const positions = new Map<string, { x: number; y: number }>();
  for (const id of graphOrder) {
    const level = graphPlan?.levels[id] ?? 0;
    const row = rowByLevel.get(level) ?? 0;
    positions.set(id, { x: 12 + level * 248, y: 12 + row * 190 });
    rowByLevel.set(level, row + 1);
  }
  const graphWidth = Math.max(240, ...[...positions.values()].map(point => point.x + 224));
  const graphHeight = Math.max(190, ...[...positions.values()].map(point => point.y + 174));
  const guidedGroups = new Map<string, Draft[]>();
  for (const id of graphOrder) {
    const draft = drafts.find(item => item.id === id);
    if (!draft) continue;
    const group = draft.groupId || "Steps";
    guidedGroups.set(group, [...(guidedGroups.get(group) ?? []), draft]);
  }
  const comparisonLeft = savedRuns.find(item => item.id === leftRunId);
  const comparisonRight = savedRuns.find(item => item.id === rightRunId);
  const activeJourney = journeys.find(item => item.id === selectedJourneyId && item.projectId === projectId);
  if (!nodes.length) return onOpenJourneyDesigner ?
    <button type="button" onClick={onOpenJourneyDesigner}>Open Journey designer</button> : null;
  return <details ref={detailsRef} data-testid="scientific-workflow-editor" style={{ border: "1px solid #aac9f5",
    borderRadius: 10, padding: 10, background: "white" }}>
    <summary>Workflow editor</summary>
    <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <div className="scientific-workflow-document">
        <strong>Research context</strong>
        <small>{projectId ? `Project ${projectId}` : "Standalone workflow"}</small>
        {projectId && <><label>Journey <select aria-label="Workflow Journey"
          value={selectedJourneyId} onChange={event => setSelectedJourneyId(event.target.value)}>
          <option value="">No Journey</option>
          {journeys.filter(item => item.projectId === projectId).map(item =>
            <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        {activeJourney && <details><summary>{activeJourney.title} · research stages</summary>
          <p>{activeJourney.objective}</p>
          <ol>{activeJourney.stages.map(stage => <li key={stage.id}>
            <strong>{stage.title}</strong> · {stage.kind === "workflow" ? "executable workflow" :
              stage.kind === "approval" ? "user approval" : "interactive research"}
            {stage.workflowId && <small> · {stage.workflowId}</small>}
          </li>)}</ol>
          <label>Stage type <select aria-label="Journey stage type" value={stageKind}
            onChange={event => setStageKind(event.target.value as "manual" | "approval")}>
            <option value="manual">Interactive research</option><option value="approval">User approval</option>
          </select></label>
          <label>Stage title <input aria-label="Journey stage title" value={stageTitle}
            onChange={event => setStageTitle(event.target.value)} /></label>
          <label>Instructions <input aria-label="Journey stage instructions" value={stageInstructions}
            onChange={event => setStageInstructions(event.target.value)} /></label>
          <button type="button" onClick={addJourneyStage}>Add guided stage</button>
        </details>}
        <details><summary>Create guided Journey</summary>
          <label>Journey title <input aria-label="Journey title" value={journeyTitle}
            onChange={event => setJourneyTitle(event.target.value)} /></label>
          <label>Research objective <input aria-label="Research objective" value={journeyObjective}
            onChange={event => setJourneyObjective(event.target.value)} /></label>
          <button type="button" onClick={createJourney}>Create Journey</button>
        </details></>}
        <small>A Journey may include manual research and approvals. This editor runs only its explicit operation graph.</small>
      </div>
      {onOpenJourneyDesigner && <button type="button" onClick={onOpenJourneyDesigner}>
        Open Journey designer</button>}
      <small>Add verified operations and connect output ports to other nodes. Reference a result with
        {" "}<code>{'{"$from":"step1","path":"field"}'}</code> in an input port.
        Branches and joins run in dependency order; cycles and contracts are checked.</small>
      <div className="scientific-workflow-document">
        <label>Workflow name <input aria-label="Workflow name" value={title}
          onChange={event => setTitle(event.target.value)} maxLength={100} /></label>
        <button type="button" disabled={!drafts.length} onClick={saveDocument}>Save workflow</button>
        <button type="button" disabled={!drafts.length} onClick={() => {
          try {
            const fork = createScientificWorkflowDocument({ id: `workflow_${crypto.randomUUID().replaceAll("-", "")}`,
              title: `${title.slice(0, 93)} fork`, savedAt: new Date().toISOString(), steps: parseSteps(),
              projectId, journeyId: selectedJourneyId || undefined });
            setDocuments(saveScientificWorkflowDocument(fork)); setSavedDocumentId(fork.id);
            setSelectedExperimentId(""); linkJourney(fork); setTitle(fork.title); setError(null);
          } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
        }}>Fork workflow</button>
        <button type="button" onClick={() => { setDrafts([]); setSavedDocumentId(null);
          setSelectedExperimentId(""); setTitle("Untitled workflow"); setResult(null);
          setCheckpoint(null); setDryReport(null); }}>New workflow</button>
        {documents.length > 0 && <><select aria-label="Saved workflows" value={savedDocumentId ?? ""}
          onChange={event => loadDocument(event.target.value)}>
          <option value="">Load saved workflow…</option>
          {documents.map(document => <option key={document.id} value={document.id}>{document.title}</option>)}
        </select><button type="button" disabled={!savedDocumentId} onClick={() => {
          if (!savedDocumentId) return;
          try {
            setDocuments(deleteScientificWorkflowDocument(savedDocumentId)); setSavedDocumentId(null);
            setError(null);
          } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
        }}>Delete saved workflow</button></>}
      </div>
      <div><select aria-label="Workflow operation" value={selected}
        onChange={event => setSelected(event.target.value)}>
        {nodes.map(node => <option key={node.operationId} value={node.operationId}>
          {node.title}</option>)}
      </select> <button type="button" onClick={addStep}>Add step</button></div>
      <div className="scientific-workflow-document">
        <strong>Reusable subflows</strong>
        <label>Group <select aria-label="Subflow group to save" value={subflowGroup}
          onChange={event => setSubflowGroup(event.target.value)}>
          <option value="">Choose a group…</option>
          {[...guidedGroups.keys()].filter(group => group !== "Steps").map(group =>
            <option key={group} value={group}>{group}</option>)}
        </select></label>
        <button type="button" disabled={!subflowGroup} onClick={() => {
          try {
            const steps = parseSteps().filter(step => step.groupId === subflowGroup);
            const saved = saveScientificSubflow({ schemaVersion: 1,
              id: `subflow_${crypto.randomUUID().replaceAll("-", "")}`,
              title: subflowGroup, steps });
            setSubflows(saved); setSelectedSubflowId(saved[0].id); setError(null);
          } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
        }}>Save group as subflow</button>
        <label>Saved subflow <select aria-label="Saved subflow" value={selectedSubflowId}
          onChange={event => setSelectedSubflowId(event.target.value)}>
          <option value="">Choose a subflow…</option>
          {subflows.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <button type="button" disabled={!selectedSubflowId} onClick={() => {
          try {
            const subflow = subflows.find(item => item.id === selectedSubflowId);
            if (!subflow) return;
            const prefix = `instance${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
            const inserted = instantiateScientificSubflow(subflow, prefix, drafts.map(item => item.id));
            setDrafts(current => [...current, ...inserted.map(step => ({
              id: step.id, operationId: step.operationId,
              input: JSON.stringify(step.input, null, 2), parameters: JSON.stringify(step.parameters, null, 2),
              sourceReference: step.sourceReference, groupId: step.groupId }))]);
            setResult(null); setCheckpoint(null); setDryReport(null); setError(null);
          } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
        }}>Insert subflow</button>
      </div>
      {drafts.length > 0 && <div className="scientific-workflow-view-switch">
        <button type="button" aria-pressed={presentation === "guided"}
          onClick={() => setPresentation("guided")}>Guided view</button>
        <button type="button" aria-pressed={presentation === "graph"}
          onClick={() => setPresentation("graph")}>Dependency graph</button>
        <small>Both views use this workflow's saved nodes and connections.</small>
      </div>}
      {drafts.length > 0 && presentation === "guided" && <div className="scientific-workflow-guided"
        aria-label="Guided workflow">
        {graphError && <small role="alert">Graph: {graphError}</small>}
        {[...guidedGroups].map(([group, members]) => <details key={group} open={group === "Steps" ? true : undefined}>
          <summary>{group === "Steps" ? "Guided steps" : `Subflow: ${group}`} ({members.length})</summary>
          <ol>{members.map(draft => <li key={draft.id}>
            <button type="button" aria-pressed={selectedNodeId === draft.id}
              onClick={() => setSelectedNodeId(draft.id)}>{draft.id} · {nodes.find(node =>
                node.operationId === draft.operationId)?.title ?? draft.operationId}</button>
            <small>{graphPlan?.edges.filter(edge => edge.to === draft.id).map(edge => edge.from)
              .join(", ") || "Starts independently"}</small>
          </li>)}</ol>
        </details>)}
      </div>}
      {drafts.length > 0 && presentation === "graph" && <div className="scientific-workflow-graph" aria-label="Workflow graph">
        {graphError && <small role="alert">Graph: {graphError}</small>}
        <div className="scientific-workflow-canvas-scroll">
        <div className="scientific-workflow-canvas" style={{ width: graphWidth, height: graphHeight }}
          aria-label="Branching workflow graph">
        <svg className="scientific-workflow-edges" width={graphWidth} height={graphHeight}
          aria-hidden="true">
          {graphPlan?.edges.map((edge, at) => {
            const from = positions.get(edge.from), to = positions.get(edge.to);
            if (!from || !to) return null;
            const x1 = from.x + 210, y1 = from.y + 70, x2 = to.x, y2 = to.y + 70;
            return <path key={`${edge.from}-${edge.to}-${at}`}
              d={`M ${x1} ${y1} C ${x1 + 20} ${y1}, ${x2 - 20} ${y2}, ${x2} ${y2}`}
              fill="none" stroke="#3273c5" strokeWidth="2" />;
          })}
        </svg>
        {drafts.map((draft, index) => {
          const node = nodes.find(item => item.operationId === draft.operationId);
          const input = parsedObject(draft.input);
          const point = positions.get(draft.id) ?? { x: 12, y: 12 + index * 190 };
          return <React.Fragment key={`graph-${draft.id}-${index}`}>
            <section className="scientific-workflow-node" style={{ left: point.x, top: point.y }}>
              <small>NODE {index + 1}{draft.groupId ? ` · ${draft.groupId}` : ""}</small>
              <button type="button" aria-pressed={selectedNodeId === draft.id}
                onClick={() => setSelectedNodeId(draft.id)}>{draft.id} · {node?.title ?? draft.operationId}</button>
              <small>{draft.operationId}</small>
              {node?.inputSchema.properties && drafts.length > 1 && <div className="scientific-workflow-ports">
                {Object.entries(node.inputSchema.properties).map(([name, target]) => {
                  const options = drafts.filter((_, at) => at !== index).flatMap(previous => {
                    const source = nodes.find(item => item.operationId === previous.operationId);
                    return Object.entries(source?.outputSchema.properties ?? {})
                      .filter(([, output]) => output.type === target.type && Boolean(output.type))
                      .map(([path]) => ({ value: `${previous.id}|${path}`,
                        label: `${previous.id}.${path} → ${name}` }));
                  });
                  if (!options.length) return null;
                  const connection = input[name] as { $from?: string; path?: string } | undefined;
                  const selectedConnection = connection?.$from && connection.path ?
                    `${connection.$from}|${connection.path}` : "";
                  return <label key={name}>{name} <select aria-label={`Connect ${draft.id} ${name}`}
                    value={selectedConnection} onChange={event => connect(index, name, event.target.value)}>
                    <option value="">Use entered value</option>
                    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select></label>;
                })}
              </div>}
            </section>
          </React.Fragment>;
        })}
        </div></div>
        <small>Ports suggest matching JSON types; execution checks the complete input contract.</small>
      </div>}
      {drafts.map((draft, index) => <fieldset key={`${index}-${draft.operationId}`}
        style={{ border: "1px solid #c9d9ee", display: "grid", gap: 5 }}>
        <legend>{index + 1}. {draft.operationId}</legend>
        {objectInputFor(draft.operationId) !== null && <button type="button"
          onClick={() => setDrafts(current => current.map((item, at) => at === index ? {
            ...item, input: JSON.stringify(objectInputFor(item.operationId), null, 2),
            sourceReference: currentObject?.sourceReference,
          } : item))}>Use current object</button>}
        {draft.sourceReference && <><small>Captured source: {draft.sourceReference}</small>
          <button type="button" onClick={() => setDrafts(current => current.map((item, at) =>
            at === index ? { ...item, sourceReference: undefined } : item))}>
            Clear captured source</button></>}
        <label>Step ID <input aria-label={`Step ${index + 1} ID`} value={draft.id}
          onChange={event => update(index, "id", event.target.value)} /></label>
        <label>Subflow group <input aria-label={`Step ${index + 1} subflow group`}
          placeholder="Optional group name" value={draft.groupId ?? ""}
          onChange={event => setDrafts(current => current.map((item, at) => at === index ?
            { ...item, groupId: event.target.value || undefined } : item))} /></label>
        <label>Input JSON <textarea aria-label={`Step ${index + 1} input`} rows={6}
          value={draft.input} onChange={event => update(index, "input", event.target.value)} /></label>
        <label>Parameters JSON <textarea aria-label={`Step ${index + 1} parameters`} rows={3}
          value={draft.parameters}
          onChange={event => update(index, "parameters", event.target.value)} /></label>
        {(() => {
          const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", draft.operationId) as
            ScientificOperationDescriptor | undefined;
          const fields = descriptor?.kind === "scientific-operations" ?
            scientificParameterFields(descriptor).filter(field => field.editable) : [];
          const values = parsedObject(draft.parameters);
          return fields.length > 0 && <div className="scientific-workflow-parameters"
            aria-label={`Step ${index + 1} parameter form`}>
            {fields.map(field => <label key={field.name}>{field.name}
              {field.schema.type === "boolean" ? <input type="checkbox"
                checked={Boolean(values[field.name] ?? field.schema.default ?? false)}
                onChange={event => updateParameter(index, field.name, event.target.checked, "boolean")} /> :
                <input type={field.schema.type === "number" || field.schema.type === "integer" ? "number" : "text"}
                  value={String(values[field.name] ?? field.schema.default ?? "")}
                  min={field.schema.minimum} max={field.schema.maximum}
                  step={field.schema.type === "integer" ? 1 : "any"}
                  onChange={event => updateParameter(index, field.name, event.target.value,
                    field.schema.type ?? "string")} />}</label>)}
          </div>;
        })()}
        <button type="button" onClick={() => setDrafts(current =>
          current.filter((_, at) => at !== index))}>Remove step</button>
      </fieldset>)}
      {drafts.length > 0 && <div className="scientific-workflow-execution">
        <label>Selected node <select aria-label="Selected workflow node"
          value={selectedNodeId || drafts[0].id} onChange={event => setSelectedNodeId(event.target.value)}>
          {drafts.map(draft => <option key={draft.id} value={draft.id}>{draft.id}</option>)}
        </select></label>
        <label><input type="checkbox" checked={skipUnchanged}
          onChange={event => setSkipUnchanged(event.target.checked)} /> Skip unchanged</label>
        <button type="button" disabled={running || Boolean(graphError)} onClick={() => run("all")}>Run workflow</button>
        <button type="button" disabled={running || Boolean(graphError)} onClick={() => run("selected")}>Run selected node</button>
        <button type="button" disabled={running || Boolean(graphError)} onClick={() => run("downstream")}>Run downstream</button>
        <button type="button" disabled={running || Boolean(graphError)} onClick={() => run("missing")}>Run missing</button>
        <button type="button" disabled={running || Boolean(graphError)} onClick={() => run("all", true)}>Dry run</button>
        <button type="button" disabled={running || !checkpoint || Boolean(graphError)}
          onClick={() => run("missing")}>Resume execution</button>
        {running && <span role="status"> Running…</span>}
      </div>}
      {dryReport && <div role="status">Preflight: {dryReport.checks.length} nodes checked;
        {" "}{dryReport.checks.filter(check => check.status === "needs-upstream-output").length}
        {" "}input contracts require upstream output before they can be checked.</div>}
      {error && <div role="alert">{error}</div>}
      {result && <div role="status" style={{ display: "grid", gap: 6 }}>
        {result.steps.map(step => <details key={step.id}><summary>
          {step.id} · {step.operationId} · completed{step.reused ? " (reused)" : ""}</summary>
          <pre style={{ overflow: "auto", maxHeight: 220 }}>
            {JSON.stringify(step.output, null, 2).slice(0, 12000)}</pre>
        </details>)}
        <label>Experiment <select aria-label="Workflow experiment" value={selectedExperimentId}
          onChange={event => setSelectedExperimentId(event.target.value)}>
          <option value="">New experiment</option>
          {experiments.filter(item => item.workflowId === savedDocumentId &&
            JSON.stringify(item.steps) === JSON.stringify(lastRunSteps)).map(item =>
            <option key={item.id} value={item.id}>{item.title} · {item.savedAt}</option>)}
        </select></label>
        <label>Experiment name <input aria-label="Experiment name" value={experimentTitle}
          onChange={event => setExperimentTitle(event.target.value)} maxLength={160}
          disabled={Boolean(selectedExperimentId)} /></label>
        <label>Scientific conclusion <textarea aria-label="Scientific conclusion" value={conclusion}
          onChange={event => setConclusion(event.target.value)} rows={2}
          placeholder="Optional interpretation; independent validation is recorded separately." /></label>
        <button type="button" disabled={result.steps.length !== lastRunSteps.length}
          onClick={saveRun}>Save run and results</button>
        {result.steps.length !== lastRunSteps.length && <small>Run the full workflow to save a comparable run.</small>}
        {savedRunMessage && <small>{savedRunMessage}</small>}
      </div>}
      {savedRuns.length > 1 && <details className="scientific-workflow-comparison">
        <summary>Compare saved runs</summary>
        <div><select aria-label="First workflow run" value={leftRunId}
          onChange={event => setLeftRunId(event.target.value)}>
          <option value="">First run…</option>
          {savedRuns.map(run => <option key={run.id} value={run.id}>{run.title} · {run.savedAt}</option>)}
        </select><select aria-label="Second workflow run" value={rightRunId}
          onChange={event => setRightRunId(event.target.value)}>
          <option value="">Second run…</option>
          {savedRuns.map(run => <option key={run.id} value={run.id}>{run.title} · {run.savedAt}</option>)}
        </select></div>
        {comparisonLeft && comparisonRight && comparisonLeft.id !== comparisonRight.id &&
          <ul>{[...new Set([...comparisonLeft.steps.map(step => step.id),
            ...comparisonRight.steps.map(step => step.id)])].map(id => {
              const left = comparisonLeft.steps.find(step => step.id === id);
              const right = comparisonRight.steps.find(step => step.id === id);
              const status = !left || !right ? "present in one run" :
                left.operationId !== right.operationId ? "operation changed" :
                JSON.stringify(left.resolvedInput) !== JSON.stringify(right.resolvedInput) ||
                JSON.stringify(left.resolvedParameters) !== JSON.stringify(right.resolvedParameters) ?
                  "input or parameters changed" :
                JSON.stringify(left.output) === JSON.stringify(right.output) ? "same output" : "output changed";
              return <li key={id}><details><summary>{id}: {status}</summary>
                <div className="scientific-workflow-run-pair">
                  {[comparisonLeft, comparisonRight].map((run, at) => {
                    const step = at === 0 ? left : right;
                    return <section key={run.id}><strong>{run.title} · {run.savedAt}</strong>
                      <small>Operation: {step?.operationId ?? "absent"}</small>
                      {step && <><small>Input and parameters</small>
                        <pre>{JSON.stringify({ input: step.resolvedInput,
                          parameters: step.resolvedParameters }, null, 2).slice(0, 4000)}</pre>
                        <small>Result metrics and output</small>
                        <pre>{JSON.stringify({ metrics: step.result.metrics,
                          output: step.output }, null, 2).slice(0, 4000)}</pre></>}
                    </section>;
                  })}
                </div>
              </details></li>;
            })}</ul>}
      </details>}
    </div>
  </details>;
}
