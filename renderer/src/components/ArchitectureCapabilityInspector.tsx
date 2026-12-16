import React, { useState } from "react";
import type { AtlasSurfaceReference } from "@math3d/core";
import type { Workbook } from "@math3d/workbook";
import { ArchitectureTheoryExplorer } from "./ArchitectureTheoryExplorer";
import { ArchitectureExamplesExplorer } from "./ArchitectureExamplesExplorer";
import { ArchitectureEvidenceExplorer } from "./ArchitectureEvidenceExplorer";
import { ArchitectureExecutionFlow } from "./ArchitectureExecutionFlow";
import { ArchitectureDependencyExplorer } from "./ArchitectureDependencyExplorer";
import { ArchitectureImplementationExplorer } from "./ArchitectureImplementationExplorer";
import { ARCHITECTURE_DOMAIN_LABELS, ARCHITECTURE_FAMILY_LABELS, ARCHITECTURE_NODES,
  MATHEMATICAL_INTRINSIC_OPERATORS, MATH3D_PLATFORM_DISCOVERY, SCIENTIFIC_INVENTORY_EVIDENCE,
  type ArchitectureCapability, type ScientificPort, type ScientificOperationDescriptor } from "@math3d/core";

const providerTitle=(id:string)=>ARCHITECTURE_NODES.find(node=>node.id===id)?.title??id;
function Ports({ title, ports }: { title: string; ports: readonly ScientificPort[] }) {
  return <section><h4>{title}</h4>{ports.length?
    <ul>{ports.map(port=><li key={port.name}><strong>{port.name}</strong> · {port.type}{port.units?` · ${port.units}`:""}</li>)}</ul>:
    <p>Not catalogued.</p>}</section>;
}
export function ArchitectureCapabilityInspector({ capability, onNavigateCapability, onOpenWorkflow, onOpenWorkbook, initialAtlas }: { capability: ArchitectureCapability; onNavigateCapability?: (id:string)=>void; onOpenWorkflow?:()=>void; onOpenWorkbook?:(workbook:Workbook)=>void; initialAtlas?:AtlasSurfaceReference }) {
  const local=capability.origin==="native-source";
  const [view,setView]=useState<"overview"|"implementation"|"dependencies"|"execution"|"evidence"|"examples"|"theory">(initialAtlas?"theory":"overview");
  return <article className="architecture-capability-inspector" data-testid="architecture-selected-capability">
    <h3>{capability.title}</h3>
    <nav className="architecture-inspector-tabs" aria-label="Capability inspector views">
      <button type="button" aria-pressed={view==="overview"} onClick={()=>setView("overview")}>Overview</button>
      <button type="button" aria-pressed={view==="implementation"} onClick={()=>setView("implementation")}>Implementation</button>
      <button type="button" aria-pressed={view==="dependencies"} onClick={()=>setView("dependencies")}>Dependencies</button>
      <button type="button" aria-pressed={view==="execution"} onClick={()=>setView("execution")}>Execution</button>
      <button type="button" aria-pressed={view==="evidence"} onClick={()=>setView("evidence")}>Evidence</button>
      <button type="button" aria-pressed={view==="examples"} onClick={()=>setView("examples")}>Examples</button>
      <button type="button" aria-pressed={view==="theory"} onClick={()=>setView("theory")}>Theory &amp; Atlas</button>
    </nav>
    {view==="theory"?<ArchitectureTheoryExplorer capability={capability} initialAtlas={initialAtlas} onOpenWorkbook={onOpenWorkbook}/>:view==="examples"?<ArchitectureExamplesExplorer capability={capability} onOpenWorkflow={onOpenWorkflow} onOpenWorkbook={onOpenWorkbook}/>:view==="evidence"?<ArchitectureEvidenceExplorer capability={capability}/>:view==="execution"?<ArchitectureExecutionFlow capability={capability}/>:view==="dependencies"?<ArchitectureDependencyExplorer key={capability.id} capability={capability} onNavigateCapability={onNavigateCapability}/>:view==="implementation"?<ArchitectureImplementationExplorer capability={capability}/>:<>
    <dl><dt>Capability ID</dt><dd><code>{capability.id}</code></dd>
      <dt>Mathematical domain</dt><dd>{ARCHITECTURE_DOMAIN_LABELS[capability.module]}</dd>
      <dt>Family</dt><dd>{ARCHITECTURE_FAMILY_LABELS[capability.category]??capability.category}</dd>
      <dt>Source</dt><dd>{local?"Native source declaration":"Scientific capability registry"}</dd>
      <dt>Declared providers</dt><dd>{capability.providerIds.map(providerTitle).join(", ")||"Not catalogued"}</dd>
      <dt>Runtime availability</dt><dd>Not probed by the architecture explorer.</dd>
      <dt>Verification</dt><dd>Not run in this view. References are not current-run evidence.</dd>
    </dl>
    {local ? <>
      <p>{capability.source.description}</p>
      <h4>Implementation source</h4>
      <p><code>{capability.source.sourcePath}</code><br/><code>{capability.source.symbol}</code></p>
      <p>Local API declaration; not an independently registered broker operation.</p>
      {capability.id===MATHEMATICAL_INTRINSIC_OPERATORS.laplaceBeltrami&&<section>
        <h4>Mathematical reference</h4>
        <p>Δg f = divg(gradg f), the trace of the covariant Hessian using the inverse metric.</p>
        <dl><dt>Input</dt><dd>ParametricDifferentialPlan and scalar IntrinsicFieldDefinition, evaluated at a two-coordinate point.</dd>
          <dt>Output</dt><dd>IntrinsicFieldResult.laplaceBeltrami (number or null), with diagnostic status.</dd>
          <dt>Limitations</dt><dd>Regular two-dimensional chart in three-dimensional space; binary64, not exact. Singular or invalid derivatives may be unavailable.</dd></dl>
        <h4>Reference example (not executed here)</h4>
        <p>For a sphere of radius 2 with scalar field cos(v), Δg f = −cos(v)/2 at regular chart points. This example is present in the intrinsic differential test suite.</p>
      </section>}
      <h4>Test references</h4>
      {capability.source.testReferences.length?<ul>{capability.source.testReferences.map(path=><li key={path}><code>{path}</code></li>)}</ul>:<p>Not catalogued.</p>}
    </>:<>
      <dl><dt>Catalogue status</dt><dd>{capability.record.status}</dd><dt>Version</dt><dd>{capability.record.version}</dd>
        <dt>Methods</dt><dd>{capability.record.methods.join(", ")||"Not catalogued"}</dd>
        <dt>Validation declarations</dt><dd>{capability.record.validation.join(", ")||"Not catalogued"}</dd></dl>
      <Ports title="Inputs" ports={capability.record.inputs}/>
      <Ports title="Parameters" ports={capability.record.parameters}/>
      <Ports title="Outputs" ports={capability.record.outputs}/>
      <h4>Registered operations</h4>
      {!capability.operations.length&&<p>No operation registered for this catalogue entry.</p>}
      {capability.operations.map(op=>{
        const descriptor=MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",op.id) as ScientificOperationDescriptor|null;
        const refs=[...new Set(SCIENTIFIC_INVENTORY_EVIDENCE.filter(e=>e.operationId===op.id).map(e=>e.reference))];
        return <section key={op.id} className="architecture-operation-card">
          <strong>{descriptor?.title??op.id}</strong>
          <dl><dt>Operation ID</dt><dd><code>{op.id}</code></dd>
            <dt>Implementation key</dt><dd><code>{op.implementationId}</code></dd>
            <dt>Declared environments</dt><dd>{op.environments.join(", ")}</dd>
            <dt>Method</dt><dd>{op.method}</dd></dl>
          {descriptor?.description&&<p>{descriptor.description}</p>}
          {descriptor?.scientificReference&&<>
            <h4>Mathematical reference</h4><p>{descriptor.scientificReference.theory}</p>
            <p>{descriptor.scientificReference.method}</p>
            {descriptor.scientificReference.limitations.length>0&&<ul>{descriptor.scientificReference.limitations.map(item=><li key={item}>{item}</li>)}</ul>}
          </>}
          <h4>Inventory evidence references</h4>
          {refs.length?<ul>{refs.map(path=><li key={path}><code>{path}</code></li>)}</ul>:<p>Not catalogued.</p>}
        </section>;
      })}
    </>}
    </>}
  </article>;
}
