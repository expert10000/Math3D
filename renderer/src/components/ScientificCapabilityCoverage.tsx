import React from "react";
import { SCIENTIFIC_WORKSPACE_GROUPS, type ScientificModule,
  type createScientificCapabilityCoverage } from "@math3d/core";

type CoverageRow = ReturnType<typeof createScientificCapabilityCoverage>[number];

export function ScientificCapabilityCoverage({ rows, selectedModule, moduleLabel, onSelectModule,
  onViewOperations }: {
  rows: readonly CoverageRow[];
  selectedModule: ScientificModule;
  moduleLabel: (module: ScientificModule) => string;
  onSelectModule: (module: ScientificModule) => void;
  onViewOperations: () => void;
}) {
  const selected = rows.find(row => row.module === selectedModule);
  if (!selected) return null;
  return <div className="scientific-coverage" data-testid="scientific-capability-coverage">
    <header><div><h2>Scientific capability coverage</h2>
      <p>Workspace features and scientific operations are counted separately.</p></div>
      <button type="button" onClick={onViewOperations}>View operations</button></header>
    <h3>{moduleLabel(selectedModule)}</h3>
    <div className="scientific-coverage-summary">
      <div data-testid="coverage-selected-workspace"><strong>{selected.workspaceFeatures}</strong><span>Workspace features</span></div>
      <div><strong>{selected.scientificCapabilities}</strong><span>Scientific capabilities</span></div>
      <div><strong>{selected.availableHere}</strong><span>Operations available here</span></div>
      <div><strong>{selected.registeredOperations}</strong><span>Registered operations</span></div>
    </div>
    <h4>Workspace features by category</h4>
    <div className="scientific-coverage-categories">
      {SCIENTIFIC_WORKSPACE_GROUPS.map(group => <div key={group} data-testid={`coverage-category-${group}`}>
        <span>{group}</span><strong>{selected.byCategory[group]}</strong></div>)}
    </div>
    <h4>Registered object kinds</h4>
    <div className="scientific-coverage-categories">
      {Object.entries(selected.registeredKinds).map(([kind, count]) => <div key={kind}
        data-testid={`coverage-kind-${kind}`}>
        <span>{kind[0].toUpperCase() + kind.slice(1)}</span><strong>{count}</strong></div>)}
    </div>
    <p>Workspace categories describe where a feature appears. Registry kinds describe what it does.</p>
    <h3>All modules</h3>
    <p>Executable, workflow-ready and validated count operations at C2, C3 and C4 or higher.
      API-ready requires a complete server contract and a matching server binding.</p>
    <div className="scientific-coverage-table-scroll"><table>
      <thead><tr><th scope="col">Module</th><th scope="col">Workspace features</th>
        <th scope="col">Available here</th><th scope="col">Executable</th>
        <th scope="col">Workflow-ready</th><th scope="col">Validated</th>
        <th scope="col">API-ready</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.module} data-testid={`coverage-module-${row.module}`}
        aria-selected={row.module === selectedModule}>
        <th scope="row"><button type="button" onClick={() => onSelectModule(row.module)}>
          {moduleLabel(row.module)}</button></th>
        <td>{row.workspaceFeatures}</td><td>{row.availableHere}</td><td>{row.executable}</td>
        <td>{row.workflowReady}</td><td>{row.validated}</td><td>{row.apiReady}</td>
      </tr>)}</tbody>
    </table></div>
    <p className="scientific-capability-muted">Counts describe registered, bounded operations.
      C4 requires recorded scientific reference, tolerance and benchmark evidence.
      Availability and current-object compatibility are separate from maturity.</p>
  </div>;
}
