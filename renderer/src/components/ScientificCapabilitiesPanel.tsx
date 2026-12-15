import React, { useEffect, useState } from "react";
import { createScientificCapabilityCoverage, createScientificCapabilityInventory,
  MATH3D_PLATFORM_DISCOVERY,
  SCIENTIFIC_CAPABILITY_REGISTRY, SCIENTIFIC_INVENTORY_EVIDENCE, SCIENTIFIC_MODULES,
  resolveScientificOperationAvailability, scientificOperationMarkdown,
  scientificWorkflowNode,
  type ScientificCapability, type ScientificEnvironment, type ScientificInventoryCurrentObject,
  type ScientificModule, type ScientificResult,
  type ScientificOperationDescriptor } from "@math3d/core";
import { loadScientificRunEvidence, loadScientificWorkflowRuns } from "../scientificWorkflowStorage";
import { MODULE_WORKSPACE_ENTRY, MODULE_WORKSPACE_FEATURES,
  type ModuleWorkspaceFeature } from "./moduleWorkspaceFeatures";
import { ParametricCurvaturePanel } from "./ParametricCurvaturePanel";
import { ScientificCapabilityCoverage } from "./ScientificCapabilityCoverage";
import { ScientificWorkflowEditor } from "./ScientificWorkflowEditor";
import { JourneyDefinitionDesigner } from "./JourneyDefinitionDesigner";
import type { JourneyRoute } from "../journeys/journeyDefinition";
import { ScientificOperationReference } from "./ScientificOperationReference";
import { SCIENTIFIC_OPERATION_BINDINGS } from "../scientificOperationBindings";
import "./ScientificCapabilitiesPanel.css";

const MODULE_LABELS: Record<ScientificModule, string> = {
  graph2d: "Graph 2D", graph3d: "Graph 3D", curve: "Curves", surface: "Surfaces",
  mesh: "Mesh", geometry: "Geometry", volume: "Volume", topology: "Topology",
  cas: "CAS / Algebra", "number-theory": "Number Theory", complex: "Complex Analysis",
  field: "Field Explorer", quantum: "Quantum",
};

type BrowserSection = "capabilities" | "operations" | "workspace";
type ViewMode = "compact" | "cards" | "reference";
type InspectorTab = "overview" | "inputs" | "outputs" | "methods" | "theory" |
  "api" | "workflow" | "tests" | "history" | "current" | "results" | "compute";
const GROUP_ORDER: readonly ModuleWorkspaceFeature["group"][] =
  ["Create", "Edit", "View", "Analyze", "Export", "Study"];

export function scientificCapabilityGroups(module: ScientificModule, environment: ScientificEnvironment,
  implementations: readonly string[]) {
  const capabilities = SCIENTIFIC_CAPABILITY_REGISTRY.forModule(module);
  const operations = MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
    .filter((entry): entry is ScientificOperationDescriptor =>
      entry.kind === "scientific-operations" && (entry as ScientificOperationDescriptor).module === module);
  const available = operations.filter(operation =>
    resolveScientificOperationAvailability(operation.id, { environment, implementations }).available);
  const availableIds = new Set(available.flatMap(operation => operation.capabilityIds));
  const registeredFunctions = (["constructors", "commands", "visualizations", "exporters"] as const)
    .flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, kind));
  return {
    workspaceFeatures: MODULE_WORKSPACE_FEATURES[module],
    registeredFunctions,
    available,
    unavailableOperations: operations.filter(operation => !available.some(item => item.id === operation.id)),
    registered: capabilities.filter(capability => capability.status === "operation-registered" &&
      !availableIds.has(capability.id)),
    planned: capabilities.filter(capability => capability.status === "catalogued"),
  };
}

function schemaSummary(schema: ScientificOperationDescriptor["inputSchema"]): string {
  if (schema.type === "object" && schema.properties) {
    const fields = Object.keys(schema.properties);
    return fields.length > 4 ? `${fields.slice(0, 4).join(", ")} +${fields.length - 4} more` :
      fields.join(", ") || "No fields";
  }
  return schema.type ?? "JSON";
}

function CapabilityRow({ capability, mode }: { capability: ScientificCapability; mode: ViewMode }) {
  return <div className="scientific-capability-row scientific-capability-unbound"
    data-testid={`capability-${capability.id}`}>
    <strong>{capability.title}</strong>
    {mode !== "compact" && <small>{capability.id}</small>}
    {mode === "reference" && capability.outputs.length > 0 &&
      <small>Outputs: {capability.outputs.map(output => output.name).join(", ")}</small>}
  </div>;
}

export function ScientificCapabilitiesPanel({ initialModule, environment, implementations,
  currentObject = null, scientificResults = [], onOpenOperation,
  onOpenWorkspace, onOpenJourneyRoute, onDesignerOpenChange, onClose,
  projectId, catenoidJourney = false, workflowDocumentRequest }: {
  initialModule: ScientificModule;
  environment: ScientificEnvironment;
  implementations: readonly string[];
  currentObject?: ScientificInventoryCurrentObject | null;
  scientificResults?: readonly ScientificResult[];
  projectId?: string;
  catenoidJourney?: boolean;
  workflowDocumentRequest?: { workflowId: string; module: ScientificModule; serial: number } | null;
  onOpenOperation: (id: string) => void;
  onOpenWorkspace: (module: ScientificModule, group: ModuleWorkspaceFeature["group"] | "All",
    featureId?: string) => void;
  onOpenJourneyRoute?: (route: JourneyRoute) => void;
  onDesignerOpenChange?: (open: boolean) => void;
  onClose: () => void;
}) {
  const [module, setModule] = useState(initialModule);
  const [section, setSection] = useState<BrowserSection>(initialModule === "geometry" ? "workspace" : "operations");
  const [viewMode, setViewMode] = useState<ViewMode>("compact");
  const [wide, setWide] = useState(false);
  const [designerOpen, setDesignerOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [inspectorFocused, setInspectorFocused] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("overview");
  const [savedRuns, setSavedRuns] = useState(loadScientificWorkflowRuns);
  const savedEvidence = loadScientificRunEvidence();
  const [selectedOperationId, setSelectedOperationId] = useState<string | null>(null);
  const [selectedCapabilityId, setSelectedCapabilityId] = useState<string | null>(null);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [workflowRequest, setWorkflowRequest] = useState<{ operationId: string; serial: number } | null>(null);
  useEffect(() => {
    if (!workflowDocumentRequest) return;
    setModule(workflowDocumentRequest.module);
    setSection("operations"); setInspectorTab("workflow"); setInspectorFocused(true);
  }, [workflowDocumentRequest?.serial]);
  const [query, setQuery] = useState("");
  const [featureGroup, setFeatureGroup] = useState<ModuleWorkspaceFeature["group"] | "All">("All");
  const groups = scientificCapabilityGroups(module, environment, implementations);
  const inventory = createScientificCapabilityInventory({ module,
    host: { environment, implementations },
    workspaceFeatures: groups.workspaceFeatures.map(feature => ({
      id: feature.id, title: feature.title, description: feature.detail, group: feature.group,
    })), currentObject, results: scientificResults, workflowRuns: savedRuns });
  const coverageRows = createScientificCapabilityCoverage({
    workspaceFeatures: MODULE_WORKSPACE_FEATURES,
    host: { environment, implementations }, apiBindings: SCIENTIFIC_OPERATION_BINDINGS,
  });
  const textQuery = query.trim().toLowerCase();
  const matches = (item: { id: string; title: string; detail?: string; description?: string; group?: string;
    family?: string }) =>
    `${item.id} ${item.title} ${item.detail ?? item.description ?? ""} ${item.group ?? ""} ${item.family ?? ""}`
      .toLowerCase().includes(textQuery);
  const visibleAvailable = groups.available.filter(matches);
  const visibleUnavailable = groups.unavailableOperations.filter(matches);
  const visibleRegistered = groups.registered.filter(matches);
  const visibleFunctions = groups.registeredFunctions.filter(matches);
  const visiblePlanned = groups.planned.filter(matches);
  const visibleCapabilities = inventory.capabilities.filter(matches);
  const matchingWorkspace = groups.workspaceFeatures.filter(matches);
  const visibleWorkspace = matchingWorkspace.filter(item => featureGroup === "All" || item.group === featureGroup);
  const selectedOperation = [...visibleAvailable, ...visibleUnavailable]
    .find(item => item.id === selectedOperationId) ?? visibleAvailable[0] ?? visibleUnavailable[0] ?? null;
  const selectedFeature = visibleWorkspace.find(item => item.id === selectedFeatureId) ?? visibleWorkspace[0] ?? null;
  const selectedFeatureRoles = selectedFeature ?
    (["constructors", "commands", "visualizations", "validators", "exporters"] as const)
      .flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, kind)
        .filter(role => "workspaceFeatureId" in role && role.workspaceFeatureId === selectedFeature.id)) : [];
  const selectedCapability = visibleCapabilities.find(item => item.id === selectedCapabilityId) ??
    visibleCapabilities[0] ?? null;
  const selectedCapabilityContract = selectedCapability &&
    SCIENTIFIC_CAPABILITY_REGISTRY.getCapability(selectedCapability.id);
  const availableSelected = selectedOperation && groups.available.some(item => item.id === selectedOperation.id);
  const node = availableSelected && selectedOperation
    ? scientificWorkflowNode(selectedOperation, { environment, implementations }) : null;

  const requestWorkflow = (id: string, tab: InspectorTab = "compute") => {
    setSection("operations");
    setSelectedOperationId(id);
    setInspectorTab(tab);
    setInspectorFocused(true);
    setWorkflowRequest(current => ({ operationId: id, serial: (current?.serial ?? 0) + 1 }));
  };
  const changeModule = (value: ScientificModule) => {
    setModule(value);
    setInspectorFocused(false);
    setSelectedOperationId(null);
    setSelectedCapabilityId(null);
    setSelectedFeatureId(null);
    setSection(value === "geometry" ? "workspace" : "operations");
    setFeatureGroup("All");
    setInspectorTab("overview");
    setQuery("");
  };
  const operationRow = (operation: ScientificOperationDescriptor, available: boolean) =>
    <div key={operation.id} data-testid={`${available ? "available" : "unavailable"}-operation-${operation.id}`}
      className={`scientific-capability-row ${selectedOperation?.id === operation.id ? "is-selected" : ""}`}>
      <button type="button" className="scientific-capability-row-select"
        aria-current={selectedOperation?.id === operation.id ? "true" : undefined}
        onClick={() => { setSelectedOperationId(operation.id); setInspectorTab("overview");
          setInspectorFocused(true); }}>
        <strong>{operation.title}</strong>
        {viewMode !== "compact" && <small>{operation.id}</small>}
        {viewMode === "reference" && <span>{operation.description}</span>}
        <small>{inventory.operationMaturity[operation.id]} · {available
          ? `${operation.method[0].toUpperCase()}${operation.method.slice(1)} method` :
            "Unavailable in this host"}</small>
      </button>
      {available && operation.category === "reference-operation" &&
        <button type="button" className="scientific-capability-quick-action"
          onClick={() => requestWorkflow(operation.id)}>Add to workflow</button>}
      {available && operation.id !== "surface.curvature.parametric" &&
        operation.category !== "reference-operation" &&
        <button type="button" className="scientific-capability-quick-action"
          onClick={() => onOpenOperation(operation.id)}>Open computation</button>}
    </div>;

  return <section data-testid="scientific-capabilities-panel" aria-label="Scientific capabilities"
    className={`scientific-capabilities-dock${wide || coverageOpen ? " is-wide" : ""}${designerOpen ? " is-designer" : ""}${inspectorFocused &&
      section === "operations" && !coverageOpen ? " is-inspecting" : ""}`}>
    <header className="scientific-capabilities-header">
      <div><strong>{designerOpen ? "Journey designer" : "Scientific capabilities"}</strong>
        <small>{designerOpen ? "Build paths and preview their destinations" : MODULE_LABELS[module]}</small></div>
      {!designerOpen && <label>Module <select data-testid="scientific-capabilities-module" value={module}
        onChange={event => changeModule(event.target.value as ScientificModule)}>
        {SCIENTIFIC_MODULES.map(id => <option key={id} value={id}>{MODULE_LABELS[id]}</option>)}
      </select></label>}
      <button type="button" data-testid="open-journey-designer" aria-pressed={designerOpen}
        onClick={() => { onDesignerOpenChange?.(!designerOpen); setDesignerOpen(!designerOpen);
          setCoverageOpen(false); }}>
        {designerOpen ? "Back to capabilities" : "Journey designer"}</button>
      {!coverageOpen && !designerOpen && <button type="button" onClick={() => setWide(value => !value)}
        aria-label={wide ? "Narrow capabilities" : "Expand capabilities"}>
        {wide ? "Narrow" : "Expand"}</button>}
      <button type="button" onClick={() => { onDesignerOpenChange?.(false); onClose(); }}
        aria-label="Close capabilities">Close</button>
    </header>
    {designerOpen && <div className="scientific-capabilities-designer">
      <JourneyDefinitionDesigner onOpenRoute={onOpenJourneyRoute} />
    </div>}
    <div className="scientific-capabilities-regular" hidden={designerOpen}>
    <div className="scientific-capabilities-toolbar">
      <button type="button" data-testid="capabilities-open-architecture" onClick={() => window.dispatchEvent(new Event("math3d:open-architecture"))}>Architecture</button>
      <button type="button" aria-pressed={coverageOpen}
        onClick={() => { setInspectorFocused(false); setCoverageOpen(value => !value); }}>Coverage</button>
      {!coverageOpen && <><input aria-label="Search capabilities" placeholder="Search capabilities" value={query}
        onChange={event => setQuery(event.target.value)} />
      <div role="group" aria-label="Capability display mode">
        {(["compact", "cards", "reference"] as const).map(mode =>
          <button key={mode} type="button" aria-pressed={viewMode === mode}
            onClick={() => setViewMode(mode)}>{mode === "compact" ? "List" :
              mode === "cards" ? "Cards" : "Reference"}</button>)}
      </div></>}
    </div>
    {coverageOpen ? <ScientificCapabilityCoverage rows={coverageRows} selectedModule={module}
      moduleLabel={id => MODULE_LABELS[id]} onSelectModule={changeModule}
      onViewOperations={() => { setSection("operations"); setCoverageOpen(false); }} /> :
    <div className="scientific-capabilities-body">
      <div className="scientific-capabilities-browser">
        <div className="scientific-capabilities-section-tabs" role="group" aria-label="Browse capabilities">
          <button type="button" aria-pressed={section === "capabilities"}
            onClick={() => { setSection("capabilities"); setInspectorFocused(false); }}>Capabilities</button>
          <button type="button" aria-pressed={section === "operations"}
            onClick={() => { setSection("operations"); setInspectorFocused(false); }}>Operations</button>
          <button type="button" aria-pressed={section === "workspace"}
            onClick={() => { setSection("workspace"); setInspectorFocused(false); }}>In Math3D</button>
        </div>
        {section === "capabilities" ? <div className={`scientific-capabilities-list mode-${viewMode}`}>
          <h3>Scientific capabilities ({visibleCapabilities.length})</h3>
          {visibleCapabilities.map(capability => <button type="button" key={capability.id}
            data-testid={`inventory-capability-${capability.id}`}
            className={`scientific-capability-row scientific-capability-row-select ${
              selectedCapability?.id === capability.id ? "is-selected" : ""}`}
            onClick={() => setSelectedCapabilityId(capability.id)}>
            <strong>{capability.title}</strong>
            <small>{capability.maturity} · {capability.operationIds.length} registered operation{
              capability.operationIds.length === 1 ? "" : "s"}</small>
            {viewMode !== "compact" && <small>{capability.id}</small>}
          </button>)}
          {visibleCapabilities.length === 0 && <p>No capability matches the search.</p>}
        </div> : section === "operations" ? <div className={`scientific-capabilities-list mode-${viewMode}`}>
          <h3>Available here ({visibleAvailable.length})</h3>
          {visibleAvailable.length === 0 && <p>{textQuery ? "No available scientific operation matches the search." :
            `No verified operation in this app for ${MODULE_LABELS[module]}.`}</p>}
          {visibleAvailable.map(operation => operationRow(operation, true))}
          {visibleUnavailable.length > 0 && <><h3>Registered operations, unavailable here ({visibleUnavailable.length})</h3>
            {visibleUnavailable.map(operation => operationRow(operation, false))}</>}
          {visibleRegistered.length > 0 && <><h3>Registered, not available here ({visibleRegistered.length})</h3>
            {visibleRegistered.map(capability => <CapabilityRow key={capability.id}
              capability={capability} mode={viewMode} />)}</>}
          {visibleFunctions.length > 0 && <><h3>Registered workspace functions ({visibleFunctions.length})</h3>
            {visibleFunctions.map(role => <button type="button" key={role.id}
              data-testid={`registered-function-${role.id}`}
              className="scientific-capability-row scientific-capability-row-select"
              onClick={() => { setSection("workspace"); setFeatureGroup("All");
                setSelectedFeatureId(role.workspaceFeatureId);
                setInspectorFocused(true); }}>
              <strong>{role.title}</strong><small>{role.kind.replace(/s$/, "")} · workspace control</small>
              {viewMode !== "compact" && <small>{role.id}</small>}
            </button>)}</>}
          {visiblePlanned.length > 0 && <><h3>Planned ({visiblePlanned.length})</h3>
            {visiblePlanned.map(capability => <CapabilityRow key={capability.id}
              capability={capability} mode={viewMode} />)}</>}
          {visibleAvailable.length + visibleUnavailable.length + visibleRegistered.length + visibleFunctions.length +
            visiblePlanned.length === 0 && <p>No operation matches the search.</p>}
        </div> : <div className={`scientific-capabilities-list mode-${viewMode}`}>
          <h3>In Math3D ({visibleWorkspace.length})</h3>
          <small>{MODULE_WORKSPACE_ENTRY[module]}</small>
          {matchingWorkspace.length > 0 && <div className="scientific-capabilities-feature-groups"
            role="group" aria-label="Feature groups">
            {(["All", ...GROUP_ORDER] as const).map(group => {
              const count = group === "All" ? matchingWorkspace.length :
                matchingWorkspace.filter(item => item.group === group).length;
              return count > 0 && <button key={group} type="button" aria-pressed={featureGroup === group}
                onClick={() => { setFeatureGroup(group); setSelectedFeatureId(null); }}>{group} ({count})</button>;
            })}
          </div>}
          {visibleWorkspace.length === 0 && <p>{matchingWorkspace.length === 0
            ? "No dedicated workspace feature is recorded for this module in this build."
            : "No feature in this group matches the search."}</p>}
          {visibleWorkspace.map((feature, index) => <React.Fragment key={feature.id}>
            {feature.family && (index === 0 || feature.family !== visibleWorkspace[index - 1].family) &&
              <h4 className="scientific-workspace-family">{feature.family}</h4>}
            <button type="button"
            data-testid={`workspace-feature-${feature.id}`}
            className={`scientific-capability-row scientific-capability-row-select ${
              selectedFeature?.id === feature.id ? "is-selected" : ""}`}
            onClick={() => setSelectedFeatureId(feature.id)}>
            <strong>{feature.title}</strong><small>C0 · {feature.group}{feature.availability === "registered-only"
              ? " · registered only" : feature.availability === "limited" ? " · limited" : ""}</small>
            {viewMode === "reference" && <span>{feature.detail}</span>}
          </button></React.Fragment>)}
        </div>}
      </div>
      <aside className="scientific-capabilities-inspector" aria-label="Capability inspector">
        {section === "capabilities" ? selectedCapability && selectedCapabilityContract ? <>
          <header><small>{selectedCapability.id} · {selectedCapabilityContract.category}</small>
            <h2>{selectedCapability.title}</h2></header>
          <div className="scientific-capability-detail">
            <dl><dt>Maturity</dt><dd>{selectedCapability.maturity}</dd>
              <dt>Inputs</dt><dd>{selectedCapabilityContract.inputs.map(port => port.name).join(", ") || "Not described"}</dd>
              <dt>Outputs</dt><dd>{selectedCapabilityContract.outputs.map(port => port.name).join(", ") || "Not described"}</dd>
              <dt>Methods</dt><dd>{selectedCapabilityContract.methods.join(", ") || "Not described"}</dd></dl>
            <h3>Registered operations</h3>
            {selectedCapability.operationIds.length === 0 && <p>No operation contract is registered.</p>}
            {selectedCapability.operationIds.map(id => <button key={id} type="button"
              onClick={() => { setSection("operations"); setSelectedOperationId(id); setInspectorTab("overview");
                setInspectorFocused(true); }}>
              {MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", id)?.title ?? id}</button>)}
          </div>
        </> : <p>Select a capability.</p> : section === "workspace" ? selectedFeature ? <>
          <header><small>Workspace feature · {selectedFeature.group}{selectedFeature.family
            ? ` · ${selectedFeature.family}` : ""}</small><h2>{selectedFeature.title}</h2></header>
          <p>{selectedFeature.detail}</p>
          {selectedFeatureRoles.map(role => <p key={role.id} data-testid={`workspace-role-${role.id}`}>
            <strong>Registry kind:</strong> {role.kind.replace(/s$/, "")} · {role.description}</p>)}
          <p className="scientific-capability-muted">{selectedFeature.availability === "registered-only"
            ? "This command has no execution adapter in this build. Open Geometry to inspect its availability."
            : "This workspace entry may need a compatible source or runtime."}</p>
          {module !== "graph3d" && <button type="button"
            onClick={() => onOpenWorkspace(module, featureGroup, selectedFeature.id)}>
            {module === "field" ? "Open Graphs" : module === "quantum" ?
              "Open verified examples" : "Open workspace"}</button>}
        </> : <p>Select a workspace feature.</p> : selectedOperation ? <>
          <header>{inspectorFocused && <button type="button" className="scientific-capability-back"
            onClick={() => setInspectorFocused(false)}>← Back to operations</button>}
            <small>{availableSelected ? "Available here" : "Unavailable here"} · {selectedOperation.id}</small>
            <h2>{selectedOperation.title}</h2></header>
          <nav className="scientific-capabilities-inspector-tabs" aria-label="Operation details">
            {([
              ["Reference", ["overview", "inputs", "outputs", "methods", "theory"]],
              ["Use", ["current", "results", "compute", "api", "workflow"]],
              ["Evidence", ["tests", "history"]],
            ] as const).map(([label, tabs]) => <div className="scientific-capability-tab-group"
              role="group" aria-label={`${label} tabs`} key={label}>
              <span>{label}</span><div>{tabs.map(tab =>
                <button key={tab} type="button" aria-pressed={inspectorTab === tab}
                  onClick={() => setInspectorTab(tab)}>{tab === "api" ? "API" : tab === "current" ?
                    "Current object" : tab[0].toUpperCase() + tab.slice(1)}</button>)}</div>
            </div>)}
          </nav>
          {(["inputs", "outputs", "methods", "theory", "tests", "history"] as const)
            .includes(inspectorTab as "inputs" | "outputs" | "methods" | "theory" | "tests" | "history") &&
            <ScientificOperationReference descriptor={selectedOperation}
              runs={savedRuns}
              tab={inspectorTab as "inputs" | "outputs" | "methods" | "theory" | "tests" | "history"} />}
          {inspectorTab === "overview" && <div className="scientific-capability-detail">
            <p>{selectedOperation.description}</p>
            <dl><dt>Maturity</dt><dd>{inventory.operationMaturity[selectedOperation.id]}</dd>
              <dt>Input</dt><dd>{schemaSummary(selectedOperation.inputSchema)}</dd>
              <dt>Output</dt><dd>{schemaSummary(selectedOperation.outputSchema)}</dd>
              <dt>Method</dt><dd>{selectedOperation.method}</dd>
              <dt>Validation</dt><dd>{selectedOperation.validatorIds.join(", ") || "None registered"}</dd>
              <dt>Contract</dt><dd>{selectedOperation.schemaCompleteness}</dd></dl>
            <details><summary>What maturity means</summary>
              <p>C0 discovered · C1 described · C2 executable · C3 workflow-ready ·
                C4 scientifically validated · C5 reproducible.</p>
              <p>Host availability, current-object compatibility and result validation are separate.</p>
            </details>
            <details><summary>Recorded evidence</summary><ul>
              {SCIENTIFIC_INVENTORY_EVIDENCE.filter(record => record.operationId === selectedOperation.id)
                .map(record => <li key={record.id}>{record.kind}: {record.reference}</li>)}
            </ul></details>
            {!availableSelected && <p role="status">{resolveScientificOperationAvailability(
              selectedOperation.id, { environment, implementations }).reason}</p>}
            {availableSelected && selectedOperation.id !== "surface.curvature.parametric" &&
              selectedOperation.category !== "reference-operation" &&
              <button type="button" onClick={() => onOpenOperation(selectedOperation.id)}>Open computation</button>}
            {availableSelected && selectedOperation.category === "reference-operation" &&
              <button type="button" onClick={() => requestWorkflow(selectedOperation.id)}>Add to workflow</button>}
          </div>}
          {inspectorTab === "current" && <div className="scientific-capability-detail"
            data-testid="scientific-inventory-current-object">
            {inventory.currentObject ? <><p><strong>{inventory.currentObject.label}</strong></p>
              <small>{inventory.currentObject.sourceReference}</small>
              <p>Execution requires a verified input adapter for this exact source.</p></> :
              <p>No current {MODULE_LABELS[module]} object is connected to this inventory view.</p>}
            <ul>{inventory.contextual.map(item => <li key={item.operationId}>
              <button type="button" onClick={() => setSelectedOperationId(item.operationId)}>
                {item.title}</button> · {item.applicability.replaceAll("-", " ")}
              {item.availableHere ? " · available in this host" : " · unavailable in this host"}
            </li>)}</ul>
          </div>}
          {inspectorTab === "results" && <div className="scientific-capability-detail"
            data-testid="scientific-inventory-results">
            <p>{inventory.results.length} contract-checked shared result{inventory.results.length === 1 ? "" : "s"}
              {inventory.currentObject ? " for this source" : " for the current object"}.</p>
            {inventory.results.length === 0 && <p>Module results without a shared result adapter remain in their workspace.</p>}
            {inventory.results.map(result => <article key={result.executionId}>
              <strong>{result.operationId}</strong><small>{result.sourceReference}</small>
              <p>Scientific reference validation: not recorded</p>
              <ul>{result.metrics.map(metric => <li key={metric.id}>
                {metric.id}: {metric.value}{metric.units ? ` ${metric.units}` : ""}</li>)}</ul>
              <p>Retained artifacts: {result.artifacts.filter(artifact => artifact.retained)
                .map(artifact => artifact.id).join(", ") || "none"}</p>
            </article>)}
            <h3>Saved workflow results</h3>
            {savedRuns.flatMap(run => run.steps.filter(step => step.operationId === selectedOperation.id)
              .map(step => ({ run, step }))).map(({ run, step }) =>
                <details key={step.result.executionId}><summary>{run.title} · {run.savedAt}</summary>
                  <p>Workflow: {run.workflowId ?? "legacy standalone"} · Experiment: {run.experimentId ?? "not recorded"}</p>
                  {run.projectId && <p>Project: {run.projectId}{run.journeyId ? ` · Journey: ${run.journeyId}` : ""}</p>}
                  <p>Source: {step.result.sourceReference} (workflow input)</p>
                  {inventory.results.some(result => result.executionId === step.result.executionId) &&
                    <p>Linked to current object: {inventory.currentObject?.sourceReference}</p>}
                  <p>Metrics: {step.result.metrics.map(metric =>
                    `${metric.id} = ${metric.value}${metric.units ? ` ${metric.units}` : ""}`)
                    .join(", ") || "none registered for this output"}</p>
                  <p>Retained output: {step.result.artifacts[0]?.reference}</p>
                  {(() => {
                    const evidence = savedEvidence.find(item => item.runId === run.id);
                    return evidence ? <><p>Checks: {evidence.validation.map(check =>
                      `${check.id} ${check.status}`).join(", ") || "none recorded"}</p>
                      {evidence.conclusions.map((text, index) =>
                        <p key={index}>Conclusion: {text}</p>)}</> :
                      <p>Run evidence: no separate record.</p>;
                  })()}
                  <pre>{JSON.stringify(step.output, null, 2).slice(0, 12000)}</pre>
                </details>)}
            {savedRuns.every(run => run.steps.every(step => step.operationId !== selectedOperation.id)) &&
              <p>No saved workflow run for this operation.</p>}
          </div>}
          {inspectorTab === "compute" && <div className="scientific-capability-detail">
            {!availableSelected ? <p>Execution is unavailable in this host.</p> :
              selectedOperation.id === "surface.curvature.parametric" ? <ParametricCurvaturePanel /> :
                selectedOperation.category === "reference-operation" ?
                  <button type="button" onClick={() => requestWorkflow(selectedOperation.id)}>
                    Add selected operation</button> :
                  <button type="button" onClick={() => onOpenOperation(selectedOperation.id)}>
                    Open computation</button>}
          </div>}
          {inspectorTab === "api" && <div className="scientific-capability-detail">
            <p>Version {selectedOperation.version} · {selectedOperation.environments.join(", ")}</p>
            <pre>{scientificOperationMarkdown(selectedOperation)}</pre>
          </div>}
          {inspectorTab === "workflow" && <div className="scientific-capability-detail">
            <p>{node ? `Workflow node: ${node.id}` : "No workflow node is available in this host."}</p>
            {node && (["C0", "C1", "C2"] as const).some(level =>
              inventory.operationMaturity[selectedOperation.id] === level) &&
              <p>Workflow output is not yet connected to a retained scientific result.</p>}
            {node && <button type="button" onClick={() => requestWorkflow(selectedOperation.id, "workflow")}>
              Add to workflow</button>}
          </div>}
          <div className="scientific-capabilities-workflow" hidden={inspectorTab !== "compute" && inspectorTab !== "workflow"}>
            <ScientificWorkflowEditor environment={environment} implementations={implementations}
              currentObject={currentObject}
              projectId={projectId} catenoidJourney={catenoidJourney}
              documentRequest={workflowDocumentRequest}
              request={workflowRequest} onSavedRun={() => setSavedRuns(loadScientificWorkflowRuns())}
              onOpenJourneyDesigner={() => { onDesignerOpenChange?.(true); setDesignerOpen(true); }} />
          </div>
        </> : <p>Select an operation to inspect its contract.</p>}
      </aside>
    </div>}</div>
  </section>;
}
