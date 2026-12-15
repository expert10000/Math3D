import React, { useSyncExternalStore, useState } from "react";
import type { ArchitectureCapability } from "@math3d/core";
import { getComputeJobs, subscribeComputeJobs } from "../features/computeCenter/scientificJobTelemetry";
import { projectBrokerFlow, publicJobId, type FlowStage } from "./architectureExecution";

export function FlowStages({ stages }: { stages: readonly FlowStage[] }) {
  return <ol className="architecture-flow-stages">{stages.map(stage =>
    <li key={stage.name} data-state={stage.state}><strong>{stage.name}</strong> · {stage.state}<p>{stage.detail}</p></li>)}</ol>;
}
export function ArchitectureExecutionFlow({ capability }: { capability: ArchitectureCapability }) {
  const jobs = useSyncExternalStore(subscribeComputeJobs, getComputeJobs, getComputeJobs);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState("");
  const ids = new Set(capability.origin !== "native-source" ? capability.operations.map(op => op.id) : []);
  const relevant = jobs.filter(job => ids.has(job.operationType) && (filter === "all" || job.status === filter));
  const job = relevant.find(item => item.jobId === selected) ?? relevant[0];
  return <section aria-label="Scientific execution flow">
    <h4>Recorded broker execution</h4>
    <p>Read-only, exact operation-ID matches from the existing Compute Center (up to 50 jobs). Missing stages are not inferred. Raw backend errors and source paths are excluded.</p>
    <label>Status <select value={filter} onChange={e => setFilter(e.target.value)}>
      {["all","routing","running","complete","failed","cancelled"].map(value => <option key={value}>{value}</option>)}
    </select></label>
    {!job ? <p>No matching observed jobs. The conceptual architecture is not a recorded execution.</p> : <>
      <label>Observed job <select value={job.jobId} onChange={e=>setSelected(e.target.value)}>
        {relevant.map(item=><option key={item.jobId} value={item.jobId}>{publicJobId(item.jobId)} · {item.status}</option>)}
      </select></label>
      <p>Last observed: {new Date(job.updatedAt).toISOString()}</p>
      <FlowStages stages={projectBrokerFlow(job)}/>
    </>}
    <p>To cancel an existing broker job use its owning workbench. The explorer does not own those jobs.</p>
  </section>;
}
