import { MathRuntimeManager } from "../../components/MathRuntimeManager";
import React, { useCallback, useEffect, useRef, useSyncExternalStore, useState } from "react";
import { cgalHealth } from "../../services/cgalMeshClient";
import { getMeshBackendCapabilities } from "../../services/meshBackend";
import { getPythonWorkerDiagnostics, type PythonWorkerDiagnosticsSnapshot } from "../../services/pythonWorkerDiagnosticsClient";
import { sageExecutionRegistry, type SageBackend } from "../../services/sageOperationExecution";
import type { ScientificBackendCapabilitySnapshot } from "@math3d/kernel";
import { discoverScientificBackendReport, getComputeJobs, presentComputeJob, presentComputeWorker, subscribeComputeJobs,
  type BrokerDiscoveryFailure, type ComputeJobRecord } from "./scientificJobTelemetry";
import { buildRuntimeCapabilityReport, runtimeOperationAdmissions, type RuntimeCapabilityReport, type RuntimeProbeResult, type RuntimeState } from "./runtimeCapabilityReport";
import { createRuntimeCapabilityReceipt } from "./runtimeCapabilityReceipt";
import ComputeEngineManagerPanel from "../computeEngines/ComputeEngineManagerPanel";
import SageRuntimeInspector from "./SageRuntimeInspector";

type MemorySnapshot = Awaited<ReturnType<NonNullable<Window["appDiagnostics"]>["getRendererMemory"]>>;
type Health = { ok: boolean; error?: string };

const card: React.CSSProperties = { border: "1px solid #dbe4f0", borderRadius: 10, background: "#f8fbff", padding: 14 };
const button: React.CSSProperties = { border: "1px solid #bfd2ed", borderRadius: 7, background: "#fff", padding: "5px 10px", color: "#183b70", cursor: "pointer" };
const labelFor = (job: ComputeJobRecord) => ({
  "curve.analyze": "Curve analysis",
  "volume.contour": "Volume isosurface",
  "mesh.analyze.differential": "Mesh curvature field",
  "symbolic.simplify": "Symbolic simplification",
  "polynomial.factor": "Exact polynomial factorization",
  "polynomial.roots.exact": "Exact polynomial roots",
  "symbolic.gradient": "Symbolic gradient",
  "symbolic.hessian": "Symbolic Hessian",
  "symbolic.expand": "Symbolic expansion",
  "symbolic.factor": "Symbolic factorization",
  "symbolic.solve": "Symbolic solve",
  "symbolic.singularities": "Symbolic singularities",
  "matrix.eigen.exact": "Exact matrix eigenvalues",
  "matrix.charpoly": "Characteristic polynomial",
  "algebra.groebner": "Gröbner basis",
  "number-theory.gcd": "Greatest common divisor",
  "number-theory.mod-inverse": "Modular inverse",
  "sage.console.execute": "Sage Console",
} as Record<string, string>)[job.operationType] ?? job.operationType;
const statusColor = (status: RuntimeState) => status === "ready" ? "#16803e" :
  status === "unavailable" ? "#a2530b" : "#64748b";
const formatBytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

export default function ComputeCenterPanel({ onClose, initialTab = "overview" }: { onClose: () => void; initialTab?: "overview" | "runtimes" }) {
  const [activeTab, setActiveTab] = useState<"overview" | "runtimes">(initialTab);
  const jobs = useSyncExternalStore(subscribeComputeJobs, getComputeJobs, getComputeJobs);
  const [python, setPython] = useState<PythonWorkerDiagnosticsSnapshot | null>(null);
  const [cgal, setCgal] = useState<Health | null>(null);
  const [engines, setEngines] = useState<ComputeEngineSnapshot | null>(null);
  const [memory, setMemory] = useState<MemorySnapshot | null>(null);
  const [brokerBackends, setBrokerBackends] = useState<readonly ScientificBackendCapabilitySnapshot[]>([]);
  const [brokerFailures, setBrokerFailures] = useState<readonly BrokerDiscoveryFailure[]>([]);
  const [sageProbes, setSageProbes] = useState<Partial<Record<SageBackend, RuntimeProbeResult>>>({});
  const [checkedAt, setCheckedAt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedOperation, setSelectedOperation] = useState("");
  const [receiptStatus, setReceiptStatus] = useState<string | null>(null);
  const preparedReceiptRef = useRef<{ report: RuntimeCapabilityReport; failures: readonly BrokerDiscoveryFailure[] } | null>(null);
  const capabilities = getMeshBackendCapabilities();
  const vtkBridge = capabilities.vtkPreviewImplicit || capabilities.vtkMeshCleanNormals || capabilities.vtkMeshDecimate || capabilities.vtkMeshSmooth || capabilities.vtkMeshBoolean;

  const refreshLive = useCallback(async () => {
    const [pythonResult, memoryResult] = await Promise.allSettled([
      getPythonWorkerDiagnostics(),
      window.appDiagnostics?.getRendererMemory() ?? Promise.resolve(null),
    ]);
    if (pythonResult.status === "fulfilled") setPython(pythonResult.value);
    if (memoryResult.status === "fulfilled") setMemory(memoryResult.value);
    return pythonResult.status === "fulfilled" ? pythonResult.value : null;
  }, []);

  const refresh = useCallback(async (retryWorker = false) => {
    setRefreshing(true);
    setPython(null); setCgal(null); setEngines(null); setBrokerBackends([]); setBrokerFailures([]);
    setSageProbes({}); setCheckedAt(0); setError(null);
    preparedReceiptRef.current = null; setReceiptStatus(null);
    let retryError: string | null = null;
    if (retryWorker) {
      try { await window.pythonWorkerDiagnostics?.retry?.(); }
      catch { retryError = "Python worker retry could not complete."; }
    }
    const [[healthResult, engineResult, brokerResult], sageResults] = await Promise.all([
      Promise.allSettled([cgalHealth(),
        window.computeEngines?.getStatus() ?? Promise.resolve(null), discoverScientificBackendReport()]),
      Promise.allSettled((["local", "docker", "private"] as const)
        .map(backend => sageExecutionRegistry.probeBackend(backend))),
    ]);
    const cgal = healthResult.status === "fulfilled" ? healthResult.value : { ok: false, error: "State check failed" };
    const engines = engineResult.status === "fulfilled" ? engineResult.value : null;
    const broker = brokerResult.status === "fulfilled" ? brokerResult.value.backends : [];
    const failures: readonly BrokerDiscoveryFailure[] = brokerResult.status === "fulfilled" ? brokerResult.value.failures :
      [{ name: "broker", reason: "probe-failed" }];
    const sage = Object.fromEntries((["local", "docker", "private"] as const).map((backend, index) => {
      const result = sageResults[index];
      return [backend, result?.status === "fulfilled" ? { probe: result.value } :
        { error: result?.reason instanceof Error ? result.reason.message : "Route probe failed" }];
    })) as Record<SageBackend, RuntimeProbeResult>;
    setCgal(cgal); setEngines(engines); setBrokerBackends(broker); setBrokerFailures(failures); setSageProbes(sage);
    setError(engineResult.status === "rejected" ? "Compute engine status could not be read." : retryError);
    const python = await refreshLive();
    const checkedAt = Date.now();
    setCheckedAt(checkedAt);
    setRefreshing(false);
    preparedReceiptRef.current = { report: buildRuntimeCapabilityReport({ webWorker: typeof Worker !== "undefined",
      python, cgal, vtkBridge, engines, broker, sage, checkedAt }), failures };
  }, [refreshLive, vtkBridge]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refreshLive(); }, 3000);
    return () => window.clearInterval(timer);
  }, [refresh, refreshLive]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const runtimeReport = buildRuntimeCapabilityReport({ webWorker: typeof Worker !== "undefined",
    python, cgal, vtkBridge, engines, broker: brokerBackends, sage: sageProbes, checkedAt });
  const localRoutes = runtimeReport.routes.filter(route => route.group === "local");
  const sageRoutes = runtimeReport.routes.filter(route => route.group === "sage");
  const brokerRoutes = runtimeReport.routes.filter(route => route.group === "broker");
  const listedOperations = [...new Set([...sageRoutes, ...brokerRoutes]
    .flatMap(route => [...(route.operations ?? []), ...(route.operationCatalog?.map(item => item.operationType) ?? [])]))].sort();
  const inspectedOperation = listedOperations.includes(selectedOperation) ? selectedOperation : listedOperations[0] ?? "";
  const admissions = inspectedOperation ? runtimeOperationAdmissions(runtimeReport, inspectedOperation) : [];
  const activeBrokerJobs = jobs.filter((job) => job.status === "routing" || job.status === "running").length;
  const exportReceipt = () => {
    const prepared = preparedReceiptRef.current;
    if (!prepared || Date.now() - prepared.report.checkedAt > 60_000) {
      void refresh().then(() => setReceiptStatus("Capabilities refreshed. Click Export again to download."));
      return;
    }
    const receipt = createRuntimeCapabilityReceipt(prepared.report, getComputeJobs(), prepared.failures);
    const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url; link.download = "math3d-runtime-capabilities.json";
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setReceiptStatus(null);
  };

  return <div data-testid="compute-center-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, zIndex: 2650, background: "rgba(15, 23, 42, 0.4)", display: "grid", placeItems: "center", padding: 12 }}>
    <div role="dialog" aria-modal="true" aria-labelledby="compute-center-title" data-testid="compute-center" style={{ width: "min(900px, 96vw)", maxHeight: "90vh", overflow: "auto", border: "1px solid #cbd5e1", borderRadius: 12, background: "white", boxShadow: "0 18px 42px rgba(15, 23, 42, 0.24)", padding: 18, display: "grid", gap: 14 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 10 }}>
        <div><h2 id="compute-center-title" style={{ margin: 0, color: "#183b70", fontSize: 19 }}>Compute Center</h2><div style={{ color: "#64748b", fontSize: 12 }}>Local backends, scientific broker jobs, and live resources</div></div>
        <div style={{ display: "flex", gap: 8 }}><button type="button" style={button} onClick={() => void refresh(true)} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh"}</button><button type="button" style={button} autoFocus onClick={onClose}>Close</button></div>
      </header>
      <nav aria-label="Compute sections" style={{ display: "flex", gap: 7 }}>
        <button type="button" style={button} aria-pressed={activeTab === "overview"} onClick={() => setActiveTab("overview")}>Overview</button>
        <button type="button" style={button} aria-pressed={activeTab === "runtimes"} onClick={() => setActiveTab("runtimes")}>Runtimes</button>
      </nav>
      {error && <div role="status" style={{ color: "#b42318" }}>{error}</div>}
      {activeTab === "overview" && <>
      <section style={card} aria-label="Local backends"><h3 style={{ margin: "0 0 10px", fontSize: 14 }}>Local</h3><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
        {localRoutes.map((entry) => <div key={entry.id} data-testid={`runtime-route-${entry.id}`} style={{ display: "flex", gap: 8, alignItems: "start", background: "white", border: "1px solid #e2e8f0", borderRadius: 8, padding: "8px 10px" }}><span aria-label={entry.state} style={{ color: statusColor(entry.state), fontWeight: 800 }}>{entry.state === "ready" ? "✓" : "○"}</span><div><strong style={{ fontSize: 12 }}>{entry.label}</strong><div style={{ fontSize: 11, color: "#64748b", overflowWrap: "anywhere" }}>{entry.detail}</div>{entry.version && <small>Version {entry.version}{entry.transport ? ` · ${entry.transport}` : ""}</small>}{entry.launchOrigin && <div style={{ fontSize: 10, color: "#64748b" }}>{entry.launchOrigin} · app {entry.packageVersion ?? "unknown"}{entry.artifactSha256 ? ` · SHA-256 ${entry.artifactSha256.slice(0, 12)}…` : ""}</div>}</div></div>)}
      </div><div style={{ color: "#64748b", fontSize: 11, marginTop: 10 }}>Broker routes discovered from active scientific job adapters</div>
      {brokerRoutes.length ? <div data-testid="compute-center-broker-backends" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 5 }}>{brokerRoutes.map((backend) => <span key={backend.id} data-testid={`runtime-route-${backend.id}`} title={backend.detail} style={{ background: "white", border: "1px solid #dbe4f0", borderRadius: 6, padding: "4px 7px", fontSize: 11 }}>{backend.state === "ready" ? "✓" : "○"} {backend.label} · {backend.transport} · v{backend.version} · {backend.state}</span>)}</div> : <div style={{ color: "#64748b", fontSize: 11 }}>No broker adapters active yet.</div>}
      {brokerFailures.length > 0 && <div data-testid="compute-center-broker-discovery-failures" role="status" style={{ color: "#92400e", fontSize: 11, marginTop: 6 }}>{brokerFailures.map(item => `${item.name}: ${item.reason === "probe-failed" ? "capability probe failed" : "duplicate backend identity"}`).join(" · ")}</div>}
      <button type="button" style={{ ...button, marginTop: 10 }} onClick={() => setActiveTab("runtimes")}>Open Runtimes</button></section>
      <section style={card} aria-label="Sage routes" data-testid="runtime-center-sage-routes"><h3 style={{ margin: "0 0 6px", fontSize: 14 }}>Sage routes</h3>
        <p style={{ fontSize: 11, color: "#64748b" }}>Each route uses its own live health and capability manifest. A running Docker container alone does not verify the Sage operation route.</p>
        <div data-testid="runtime-center-checked-at" style={{ fontSize: 11, color: "#64748b", marginBottom: 7 }}>
          {runtimeReport.checkedAt ? `Checked ${new Date(runtimeReport.checkedAt).toLocaleString()}` : "Checking routes…"}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>{sageRoutes.map(entry =>
          <div key={entry.id} data-testid={`runtime-route-${entry.id}`} data-state={entry.state} style={{ background: "white", border: "1px solid #e2e8f0", borderRadius: 8, padding: 9, fontSize: 11 }}>
            <strong>{entry.label}</strong> · <span style={{ color: statusColor(entry.state) }}>{entry.state}</span>
            <div>{entry.detail}</div><div>Version: {entry.version ?? "Not reported"} · {entry.transport ?? "Transport not reported"}</div>
          </div>)}</div>
        <button type="button" style={{ ...button, marginTop: 9 }} onClick={() => setActiveTab("runtimes")}>Open route diagnostics</button>
      </section>
      <section style={card} aria-label="Broker jobs"><h3 style={{ margin: "0 0 4px", fontSize: 14 }}>Jobs</h3><div style={{ color: "#64748b", fontSize: 11, marginBottom: 10 }}>Scientific broker history in this app session: Curve, Volume, Mesh differential, and Sage jobs.</div>
        {jobs.length === 0 ? <div data-testid="compute-center-empty-jobs" style={{ color: "#64748b", fontSize: 12 }}>No broker jobs have run in this session.</div> : <div style={{ display: "grid", gap: 6 }}>{jobs.map((job) => {
          const presentation = presentComputeJob(job);
          const worker = presentComputeWorker(job);
          return <div key={job.jobId} data-testid={`compute-job-${job.jobId}`} style={{ display: "grid", gridTemplateColumns: "minmax(120px, 1fr) auto auto", gap: 10, alignItems: "center", border: "1px solid #e2e8f0", borderRadius: 7, background: "white", padding: "8px 10px", fontSize: 12 }}>
            <div><strong>{labelFor(job)}</strong><div title={job.jobId} style={{ color: "#64748b", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{job.backendId ?? job.jobId}{job.attemptCount ? ` · ${job.attemptCount} route attempt(s)` : ""}</div></div>
            <span data-tone={presentation.tone} style={{ color: presentation.tone === "error" ? "#b42318" : presentation.tone === "current" ? "#16803e" : "#1d4ed8" }}>{presentation.label}</span>
            <span>{job.progress === null ? "—" : `${Math.round(job.progress * 100)}%`}</span>
            <div style={{ gridColumn: "1 / -1", color: presentation.tone === "error" ? "#b42318" : "#64748b", fontSize: 11 }}>{presentation.detail}</div>
            {worker && <div data-testid="compute-job-worker-state" style={{ gridColumn: "1 / -1", color: "#475569", fontSize: 11 }}>{worker}</div>}
            {(job.attempts?.length || job.source || job.resultId) && <details style={{ gridColumn: "1 / -1", fontSize: 11 }}>
              <summary>Route and source trace</summary>
              {job.attempts?.map((attempt, index) => <div key={`${attempt.backendId}-${index}`} data-testid={`compute-job-attempt-${job.jobId}-${index}`}>
                Attempt {index + 1}: {attempt.backendId} v{attempt.backendVersion} · {attempt.transport} · {attempt.outcome}{attempt.retryable ? " · retryable" : ""}
              </div>)}
              {job.source && <div>Source {job.source.documentId} · revision {job.source.revision} · generation {job.source.generation} · {job.source.structuralHash}</div>}
              {job.resultId && <div>Saved Result ID: {job.resultId}</div>}
            </details>}
          </div>;
        })}</div>}
      </section>
      <section style={card} aria-label="Resources"><h3 style={{ margin: "0 0 10px", fontSize: 14 }}>Resources</h3><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, fontSize: 12 }}>
        <div><strong>Renderer CPU</strong><div data-testid="compute-center-cpu">{memory?.ok && memory.cpuPercent !== undefined ? `${memory.cpuPercent.toFixed(1)}%` : "Unavailable"}</div></div>
        <div><strong>Renderer memory</strong><div data-testid="compute-center-memory">{memory?.ok && memory.workingSetBytes !== undefined ? formatBytes(memory.workingSetBytes) : "Unavailable"}</div></div>
        <div><strong>Broker jobs active</strong><div>{activeBrokerJobs}</div></div>
        <div><strong>Python worker admission</strong><div data-testid="compute-center-python-admission">{python?.admission ? `${python.admission.active} active · ${python.admission.queued} queued` : "Unavailable"}</div></div>
      </div></section>
      </>}
      {activeTab === "runtimes" && <div data-testid="compute-runtimes" style={{ display: "grid", gap: 12 }}>
        <MathRuntimeManager workbench="compute-center" />
        <button type="button" style={{ ...button, justifySelf: "start" }} data-testid="runtime-export-receipt" disabled={!runtimeReport.checkedAt || refreshing} onClick={exportReceipt}>Export capability receipt</button>
        {receiptStatus && <div role="status" style={{ fontSize: 11 }}>{receiptStatus}</div>}
        <section style={card} aria-label="Operation route admission" data-testid="runtime-operation-admission">
          <h3 style={{ margin: "0 0 8px", fontSize: 14 }}>Operation routes</h3>
          {listedOperations.length ? <>
            <label style={{ fontSize: 12 }}>Operation <select data-testid="runtime-operation-select" value={inspectedOperation} onChange={event => setSelectedOperation(event.target.value)}>{listedOperations.map(operation => <option key={operation} value={operation}>{operation}</option>)}</select></label>
            <div style={{ display: "grid", gap: 4, marginTop: 8 }}>{admissions.map(admission => {
              const route = runtimeReport.routes.find(item => item.id === admission.routeId)!;
              return <div key={route.id} data-testid={`runtime-operation-route-${route.id}`} data-admitted={admission.admitted} style={{ fontSize: 11, padding: 6, background: "white", border: "1px solid #dbe4f0", borderRadius: 6 }}>
                <strong>{route.label}</strong> · {admission.admitted ? "Admitted" : "Unavailable"} · {admission.reason}
              </div>;
            })}</div>
          </> : <div style={{ fontSize: 11, color: "#64748b" }}>No operation catalog is available from a live route probe.</div>}
        </section>
        <SageRuntimeInspector />
        <ComputeEngineManagerPanel embedded />
      </div>}
    </div>
  </div>;
}
