import React,{useState} from "react";
import { SCIENTIFIC_INVENTORY_EVIDENCE, type ArchitectureCapability } from "@math3d/core";
import { loadScientificWorkflowRuns, loadScientificRunEvidence } from "../scientificWorkflowStorage";
import { ARCHITECTURE_BUILD_REVISION, projectArchitectureEvidence } from "./architectureEvidence";

export function ArchitectureEvidenceExplorer({capability}:{capability:ArchitectureCapability}) {
  const operationIds=new Set(capability.origin==="native-source"?[]:capability.operations.map(op=>op.id));
  const refs=capability.origin==="native-source"?capability.source.testReferences:
    [...new Set(SCIENTIFIC_INVENTORY_EVIDENCE.filter(e=>operationIds.has(e.operationId)).map(e=>e.reference))];
  const [filter,setFilter]=useState("all");
  const [revision,setRevision]=useState("");
  const [date,setDate]=useState("");
  const records=projectArchitectureEvidence(loadScientificWorkflowRuns(),loadScientificRunEvidence(),operationIds);
  const filtered=records.filter(row=>(filter==="all"||row.status===filter)&&(!revision||row.revision?.startsWith(revision))&&(!date||row.date.startsWith(date)));
  return <section aria-label="Scientific verification evidence">
    <h4>Test catalogue — not execution evidence</h4>
    {refs.length?<ul>{refs.map(ref=><li key={ref}><code>{ref}</code> · catalogued</li>)}</ul>:<p>No catalogued test references.</p>}
    <h4>Retained workflow evidence</h4>
    <p>Source: local scientific workflow run and evidence stores, not imported CI. Platform: this renderer's registered workflow pathway. Build revision: {ARCHITECTURE_BUILD_REVISION??"not supplied"}.</p>
    <p>Only recorded independent reference comparisons can pass. Unbound and stale receipts do not qualify the current build.</p>
    <label>Status <select value={filter} onChange={e=>setFilter(e.target.value)}>
      {["all","pass","fail","inconclusive","stale","unbound","not-run","skipped","unsupported"].map(v=><option key={v}>{v}</option>)}
    </select></label>
    <label>Revision prefix <input value={revision} onChange={e=>setRevision(e.target.value)} maxLength={40}/></label>
    <label>Saved date <input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
    {!filtered.length?<p>No matching retained evidence.</p>:filtered.map(row=><details key={row.runId+":"+row.stepId} className="architecture-operation-card">
      <summary>{row.status} · observed {row.observed} · {row.operationId} · {row.date}</summary>
      <dl><dt>Run / step</dt><dd>{row.runId}:{row.stepId}</dd><dt>Implementation</dt><dd>{row.implementationId??"unknown"} · {row.operationVersion??"unknown"}</dd>
        <dt>Revision</dt><dd>{row.revision??"unknown"}</dd><dt>Reference check</dt><dd>{row.detail}</dd></dl>
      <pre className="architecture-json">{JSON.stringify({input:row.input,parameters:row.parameters,output:row.output,source:row.sourceReference},null,2)}</pre>
    </details>)}
  </section>;
}
