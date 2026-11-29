import React, { useEffect, useRef, useState } from "react";
import { createScientificWorkflowDocument, createScientificWorkflowStoredRun,
  generatableScientificWorkflowNodes, MATH3D_PLATFORM_DISCOVERY, scientificParameterFields,
  type ScientificEnvironment, type ScientificWorkflowStoredRun,
  type ScientificWorkflowRun, type ScientificWorkflowStep,
  type DiscoveryJsonSchema, type ScientificOperationDescriptor } from "@math3d/core";
import { deleteScientificWorkflowDocument, loadScientificWorkflowDocuments,
  saveScientificWorkflowDocument, saveScientificWorkflowRun } from "../scientificWorkflowStorage";
import "./ScientificWorkflowEditor.css";

type Draft = { id: string; operationId: string; input: string; parameters: string };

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

export function ScientificWorkflowEditor({ environment, implementations, request, onSavedRun }: {
  environment: ScientificEnvironment; implementations: readonly string[];
  request?: { operationId: string; serial: number } | null;
  onSavedRun?: (run: ScientificWorkflowStoredRun) => void;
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
  const workerRef = useRef<Worker | null>(null);
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  useEffect(() => () => workerRef.current?.terminate(), []);
  useEffect(() => {
    if (!request) return;
    const node = nodes.find(item => item.operationId === request.operationId);
    if (!node) return;
    setSelected(node.operationId);
    setDrafts(current => [...current, { id: `step${Math.max(0, ...current.map(item =>
      Number(item.id.replace(/^step/, "")) || 0)) + 1}`, operationId: node.operationId,
      input: JSON.stringify(scaffold(node.inputSchema), null, 2),
      parameters: JSON.stringify(scaffold(node.parameterSchema), null, 2) }]);
    detailsRef.current?.setAttribute("open", "");
  // The serial changes only for an explicit click. The parent keeps the same node list otherwise.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.serial]);
  if (!nodes.length) return null;

  const addStep = () => {
    const node = nodes.find(item => item.operationId === selected);
    if (!node) return;
    const suffix = drafts.length ? Math.max(...drafts.map(item => Number(item.id.replace(/^step/, "")) || 0)) + 1 : 1;
    setDrafts(current => [...current, { id: `step${suffix}`, operationId: node.operationId,
      input: JSON.stringify(scaffold(node.inputSchema), null, 2),
      parameters: JSON.stringify(scaffold(node.parameterSchema), null, 2) }]);
    setResult(null);
  };
  const update = (index: number, key: "id" | "input" | "parameters", value: string) =>
    setDrafts(current => current.map((item, at) => at === index ? { ...item, [key]: value } : item));
  const parseSteps = (): ScientificWorkflowStep[] => drafts.map(item => ({
    id: item.id, operationId: item.operationId,
    input: JSON.parse(item.input), parameters: JSON.parse(item.parameters),
  }));
  const saveDocument = () => {
    try {
      const document = createScientificWorkflowDocument({
        id: savedDocumentId ?? `workflow_${crypto.randomUUID().replaceAll("-", "")}`,
        title, savedAt: new Date().toISOString(), steps: parseSteps(),
      });
      setDocuments(saveScientificWorkflowDocument(document));
      setSavedDocumentId(document.id);
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const loadDocument = (id: string) => {
    const document = documents.find(item => item.id === id);
    if (!document) return;
    setSavedDocumentId(document.id); setTitle(document.title);
    setDrafts(document.steps.map(step => ({ id: step.id, operationId: step.operationId,
      input: JSON.stringify(step.input, null, 2), parameters: JSON.stringify(step.parameters, null, 2) })));
    setResult(null); setError(null);
  };
  const saveRun = () => {
    if (!result) return;
    try {
      const record = createScientificWorkflowStoredRun({
        id: `run_${crypto.randomUUID().replaceAll("-", "")}`,
        title, savedAt: new Date().toISOString(), steps: lastRunSteps, run: result,
      });
      saveScientificWorkflowRun(record);
      onSavedRun?.(record);
      setSavedRunMessage(`Saved ${record.steps.length} result${record.steps.length === 1 ? "" : "s"}.`);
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
  const run = () => {
    try {
      const steps = parseSteps();
      workerRef.current?.terminate();
      const worker = new Worker(new URL("../workflows/scientificWorkflowWorker.ts",
        import.meta.url), { type: "module" });
      workerRef.current = worker;
      setError(null); setResult(null); setSavedRunMessage(null); setRunning(true);
      setLastRunSteps(steps);
      worker.onmessage = (event: MessageEvent<{ ok: true; result: ScientificWorkflowRun } |
        { ok: false; error: string }>) => {
        setRunning(false);
        if (event.data.ok) setResult(event.data.result);
        else setError(event.data.error);
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };
      worker.onerror = event => {
        setError(event.message || "Workflow failed."); setRunning(false);
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };
      worker.postMessage({ steps });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  return <details ref={detailsRef} data-testid="scientific-workflow-editor" style={{ border: "1px solid #aac9f5",
    borderRadius: 10, padding: 10, background: "white" }}>
    <summary>Workflow editor</summary>
    <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <small>Add verified operations in execution order. Reference an earlier result with
        {" "}<code>{'{"$from":"step1","path":"field"}'}</code> in an input port.
        Connections are checked against each operation contract.</small>
      <div className="scientific-workflow-document">
        <label>Workflow name <input aria-label="Workflow name" value={title}
          onChange={event => setTitle(event.target.value)} maxLength={100} /></label>
        <button type="button" disabled={!drafts.length} onClick={saveDocument}>Save workflow</button>
        <button type="button" onClick={() => { setDrafts([]); setSavedDocumentId(null);
          setTitle("Untitled workflow"); setResult(null); }}>New workflow</button>
        {documents.length > 0 && <><select aria-label="Saved workflows" value={savedDocumentId ?? ""}
          onChange={event => loadDocument(event.target.value)}>
          <option value="">Load saved workflow…</option>
          {documents.map(document => <option key={document.id} value={document.id}>{document.title}</option>)}
        </select><button type="button" disabled={!savedDocumentId} onClick={() => {
          if (!savedDocumentId) return;
          setDocuments(deleteScientificWorkflowDocument(savedDocumentId)); setSavedDocumentId(null);
        }}>Delete saved workflow</button></>}
      </div>
      <div><select aria-label="Workflow operation" value={selected}
        onChange={event => setSelected(event.target.value)}>
        {nodes.map(node => <option key={node.operationId} value={node.operationId}>
          {node.title}</option>)}
      </select> <button type="button" onClick={addStep}>Add step</button></div>
      {drafts.length > 0 && <div className="scientific-workflow-graph" aria-label="Workflow graph">
        {drafts.map((draft, index) => {
          const node = nodes.find(item => item.operationId === draft.operationId);
          const input = parsedObject(draft.input);
          return <React.Fragment key={`graph-${draft.id}-${index}`}>
            {index > 0 && <div className="scientific-workflow-arrow" aria-hidden="true">↓</div>}
            <section className="scientific-workflow-node">
              <small>STEP {index + 1}</small><strong>{draft.id} · {node?.title ?? draft.operationId}</strong>
              <small>{draft.operationId}</small>
              {node?.inputSchema.properties && index > 0 && <div className="scientific-workflow-ports">
                {Object.entries(node.inputSchema.properties).map(([name, target]) => {
                  const options = drafts.slice(0, index).flatMap(previous => {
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
        <small>Ports suggest matching JSON types; execution checks the complete input contract.</small>
      </div>}
      {drafts.map((draft, index) => <fieldset key={`${index}-${draft.operationId}`}
        style={{ border: "1px solid #c9d9ee", display: "grid", gap: 5 }}>
        <legend>{index + 1}. {draft.operationId}</legend>
        <label>Step ID <input aria-label={`Step ${index + 1} ID`} value={draft.id}
          onChange={event => update(index, "id", event.target.value)} /></label>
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
      <div><button type="button" disabled={!drafts.length || running} onClick={run}>
        Run workflow</button>{running && <span role="status"> Running…</span>}</div>
      {error && <div role="alert">{error}</div>}
      {result && <div role="status" style={{ display: "grid", gap: 6 }}>
        {result.steps.map(step => <details key={step.id}><summary>
          {step.id} · {step.operationId} · completed</summary>
          <pre style={{ overflow: "auto", maxHeight: 220 }}>
            {JSON.stringify(step.output, null, 2).slice(0, 12000)}</pre>
        </details>)}
        <button type="button" onClick={saveRun}>Save run and results</button>
        {savedRunMessage && <small>{savedRunMessage}</small>}
      </div>}
    </div>
  </details>;
}
