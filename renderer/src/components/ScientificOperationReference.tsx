import React from "react";
import katex from "katex";
import { MATH3D_PLATFORM_DISCOVERY, SCIENTIFIC_INVENTORY_EVIDENCE,
  type DiscoveryJsonSchema, type ScientificOperationDescriptor,
  type ScientificWorkflowStoredRun } from "@math3d/core";
import "katex/dist/katex.min.css";

type ReferenceTab = "inputs" | "outputs" | "methods" | "theory" | "tests" | "history";

function schemaFields(schema: DiscoveryJsonSchema, prefix = "", depth = 0): React.ReactNode {
  if (!schema.properties) return null;
  return <ul className="scientific-operation-schema-list">
    {Object.entries(schema.properties).map(([name, field]) => {
      const path = prefix ? `${prefix}.${name}` : name;
      const required = schema.required?.includes(name) ?? false;
      return <li key={path} style={{ marginLeft: Math.min(depth, 4) * 12 }}>
        <div><code>{path}</code> <span>{field.type ?? "JSON"}</span>
          {required && <strong>required</strong>}
          {field.default !== undefined && <span>default {String(field.default)}</span>}
          {(field.minimum !== undefined || field.maximum !== undefined) &&
            <span>range {field.minimum ?? "−∞"} to {field.maximum ?? "∞"}</span>}
          {field.enum && <span>values {field.enum.map(String).join(", ")}</span>}</div>
        {field.description && <small>{field.description}</small>}
        {field.properties && schemaFields(field, path, depth + 1)}
        {field.items && <small>Array items: {field.items.type ?? "JSON"}</small>}
      </li>;
    })}
  </ul>;
}

export function ScientificOperationReference({ descriptor, tab, runs = [] }: {
  descriptor: ScientificOperationDescriptor; tab: ReferenceTab;
  runs?: readonly ScientificWorkflowStoredRun[];
}) {
  const notes = descriptor.scientificReference;
  const evidence = SCIENTIFIC_INVENTORY_EVIDENCE.filter(record => record.operationId === descriptor.id);
  if (tab === "inputs") return <div className="scientific-capability-detail" data-testid="operation-inputs">
    <h3>Input contract</h3>
    {schemaFields(descriptor.inputSchema) ?? <p>Input fields are not described yet.</p>}
    <h3>Parameters</h3>
    {schemaFields(descriptor.parameterSchema) ?? <p>No parameter fields are registered.</p>}
    <p className="scientific-capability-muted">The schema describes accepted values; source compatibility is checked at execution.</p>
  </div>;
  if (tab === "outputs") return <div className="scientific-capability-detail" data-testid="operation-outputs">
    <h3>Output contract</h3>
    {schemaFields(descriptor.outputSchema) ?? <p>Output fields are not described yet.</p>}
    <h3>Presentation and validation</h3>
    <p>Visualizations: {descriptor.visualizationIds.join(", ") || "none registered"}</p>
    <p>Validators: {descriptor.validatorIds.join(", ") || "none registered"}</p>
  </div>;
  if (tab === "methods") return <div className="scientific-capability-detail" data-testid="operation-methods">
    <h3>Computational method</h3>
    <p>{notes?.method ?? "No operation-specific numerical method note has been reviewed."}</p>
    {descriptor.supportedMethods.length ? <ul>{descriptor.supportedMethods.map(id => {
      const method = MATH3D_PLATFORM_DISCOVERY.get("computational-methods", id);
      return <li key={id}><strong>{method?.title ?? id}</strong><br /><code>{id}</code>
        {method?.description && <p>{method.description}</p>}</li>;
    })}</ul> : <p>No computational method is registered.</p>}
    <dl><dt>Deterministic</dt><dd>{descriptor.deterministic ? "Yes" : "No"}</dd>
      <dt>Headless</dt><dd>{descriptor.headlessSupported ? "Supported by contract" : "Not supported"}</dd>
      <dt>Cancellable</dt><dd>{descriptor.cancellable ? "Yes" : "No"}</dd>
      <dt>Cacheable</dt><dd>{descriptor.cacheable ? "Yes" : "No"}</dd></dl>
  </div>;
  if (tab === "theory") return <div className="scientific-capability-detail" data-testid="operation-theory">
    <h3>{notes?.domain ?? descriptor.category}</h3>
    {notes?.reviewStatus === "bounded-summary" && <p className="scientific-capability-muted">
      Bounded implementation summary. A reviewed derivation and general-domain validation are pending.</p>}
    {notes?.formulaLatex && <div className="scientific-operation-formula"
      dangerouslySetInnerHTML={{ __html: katex.renderToString(notes.formulaLatex,
        { displayMode: true, throwOnError: false, trust: false }) }} />}
    <p>{notes?.theory ?? "A reviewed mathematical derivation is not registered for this operation."}</p>
    <h3>Limitations</h3>
    {notes?.limitations.length ? <ul>{notes.limitations.map(item => <li key={item}>{item}</li>)}</ul> :
      <p>Operation-specific limitations have not been reviewed. Inspect the input contract and execution results.</p>}
  </div>;
  if (tab === "tests") return <div className="scientific-capability-detail" data-testid="operation-tests">
    <h3>Recorded validation evidence</h3>
    {evidence.length ? <ul>{evidence.map(record => <li key={record.id}>
      <strong>{record.kind.replaceAll("-", " ")}</strong> · {record.status}<br />
      <code>{record.reference}</code></li>)}</ul> : <p>No execution or validation evidence is recorded.</p>}
    <p>Configured validators: {descriptor.validatorIds.join(", ") || "none"}.</p>
    <p>Validation scope: the stated bounded input contract and recorded fixtures.
      General mathematical domains require separate reference evidence.</p>
    <p className="scientific-capability-muted">A configured validator or passing execution test alone does not prove scientific validation. Reference, tolerance, and benchmark evidence are tracked separately.</p>
  </div>;
  return <div className="scientific-capability-detail" data-testid="operation-history">
    <h3>Contract history</h3>
    <dl><dt>Operation</dt><dd><code>{descriptor.id}</code></dd>
      <dt>Version</dt><dd>{descriptor.version}</dd>
      <dt>Registration</dt><dd>{descriptor.status}</dd>
      <dt>Evidence</dt><dd>{evidence.length} recorded item{evidence.length === 1 ? "" : "s"}</dd></dl>
    <p>Versioned execution history is {evidence.some(item => item.kind === "versioned-execution") ?
      "recorded in the evidence registry." : "not recorded for this operation."}</p>
    <h3>Saved executions</h3>
    {runs.flatMap(run => run.steps.filter(step => step.operationId === descriptor.id)
      .map(step => ({ run, step }))).map(({ run, step }) =>
        <p key={step.result.executionId}>{run.savedAt} · {run.title} · {step.id}</p>)}
    {runs.every(run => run.steps.every(step => step.operationId !== descriptor.id)) &&
      <p>No saved executions for this operation.</p>}
    <p className="scientific-capability-muted">Individual retained outputs appear in Results.
      A workflow run links to the current workspace object only when its captured source identity
      and resolved operation input match an explicit current-object adapter.</p>
  </div>;
}
