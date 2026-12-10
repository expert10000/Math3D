import { downloadSplineFit, unpackSplineFitArtifact } from "../curveAnalysis/splineFitArtifact";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CurveAnalysisKernelBridge } from "../curveAnalysis/curveAnalysisKernelBridge";
import { CurveScientificJob, type CurveScientificHandle } from "../curveAnalysis/curveScientificJob";
import { CurveDocumentAdapter, curveDocumentFromLegacyDefinition } from "../curveAnalysis/curveDocumentAdapter";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { CURVE_OUTPUT_LIMITS, CURVE_PERFORMANCE_BUDGETS, CURVE_WORKER_OPERATION_LABELS, type CurveComputationArtifact, type CurveWorkerOperation, type CurveWorkerProgress, type CurveWorkerRequest, type CurveWorkloadClass } from "../curveAnalysis/curveComputation";
import { createBrowserCurveWorkerCoordinator } from "../curveAnalysis/curveWorkerCoordinator";

export type CurveWorkerPanelProps = { definition: CanonicalCurveDefinition; points: readonly { x: number; y: number; z: number }[]; sampleParameters?: readonly number[]; documentAdapter?: CurveDocumentAdapter;
  onEditFittedSpline?: (artifact: CurveComputationArtifact, request: CurveWorkerRequest) => void };
const OPERATIONS: CurveWorkerOperation[] = ["sampling", "differential-field", "diagnostics", "intersections", "spline-fit", "derived-operation"];
const WORKLOADS: CurveWorkloadClass[] = ["1k", "10k", "100k", "high-curvature", "many-control-points"];

export const CurveWorkerPanel: React.FC<CurveWorkerPanelProps> = ({ definition, points, sampleParameters, documentAdapter, onEditFittedSpline }) => {
  const fallbackAdapter = useMemo(() => new CurveDocumentAdapter(curveDocumentFromLegacyDefinition(definition)), [definition.fingerprint]);
  const activeDocumentAdapter = documentAdapter ?? fallbackAdapter;
  const adapterRef = useRef(activeDocumentAdapter); adapterRef.current = activeDocumentAdapter;
  const bridgeRef = useRef<CurveAnalysisKernelBridge | null>(null);
  if (!bridgeRef.current) bridgeRef.current = new CurveAnalysisKernelBridge(() => adapterRef.current);
  const identityRef = useRef({ curveId: definition.identity.curveId, curveRevision: definition.identity.curveRevision }); identityRef.current = { curveId: definition.identity.curveId, curveRevision: definition.identity.curveRevision };
  const coordinatorRef = useRef<ReturnType<typeof createBrowserCurveWorkerCoordinator> | null>(null);
  if (!coordinatorRef.current) coordinatorRef.current = createBrowserCurveWorkerCoordinator((curveId) => curveId === identityRef.current.curveId ? identityRef.current.curveRevision : -1);
  const scientificJobRef = useRef<CurveScientificJob | null>(null);
  if (!scientificJobRef.current) scientificJobRef.current = new CurveScientificJob(bridgeRef.current, coordinatorRef.current);
  const [operation, setOperation] = useState<CurveWorkerOperation>("sampling"); const [workload, setWorkload] = useState<CurveWorkloadClass>("10k");
  const [artifact, setArtifact] = useState<CurveComputationArtifact | null>(null); const [progress, setProgress] = useState<CurveWorkerProgress | null>(null); const [previewSeen, setPreviewSeen] = useState(false); const [active, setActive] = useState<CurveScientificHandle | null>(null); const [lastRequest, setLastRequest] = useState<CurveWorkerRequest | null>(null);
  const [fitControls, setFitControls] = useState(16);
  const [fitDegree, setFitDegree] = useState(3);
  const [fitTolerance, setFitTolerance] = useState(0.001);
  const [fitNotice,setFitNotice]=useState("");
  const fitView = useMemo(() => {
    if (!artifact || artifact.operation !== "spline-fit" || !["ready", "cached"].includes(artifact.state)) return { fit: null, error: null };
    try { return { fit: unpackSplineFitArtifact(artifact), error: null }; }
    catch (error) { return { fit: null, error: String(error) }; }
  }, [artifact]);
  const [kernelPublication, setKernelPublication] = useState<string | null>(null);
  useEffect(() => { bridgeRef.current?.invalidate(); setKernelPublication(null); setArtifact(null); setLastRequest(null); }, [activeDocumentAdapter, definition.fingerprint]);
  useEffect(() => () => scientificJobRef.current?.dispose(), []);
  const runHandle = (handle: CurveScientificHandle) => {
    setActive(handle); setArtifact(null); setKernelPublication(null);setFitNotice("");
    void handle.promise.then(({ artifact: value, result, broker }) => {
      setArtifact(value); setActive(null);
      setKernelPublication(result ? `${result.status} · ${result.artifacts[0].artifactId} · ${broker.ok ? broker.backend.backendId : broker.code}` : broker.ok ? "stale result rejected" : broker.code);
    });
  };
  const run = () => {
    const positions = new Float64Array(points.length * 3); points.forEach((point, index) => positions.set([point.x, point.y, point.z], index * 3)); const budget = CURVE_PERFORMANCE_BUDGETS[workload];
    const targetCount = operation === "sampling" ? budget.maximumSamples : Math.min(points.length, budget.maximumSamples);
    const request = coordinatorRef.current!.createRequest({ definition, operation, positions, parameterValues: sampleParameters ? Float64Array.from(sampleParameters) : undefined, targetCount, workload, tolerance: operation === "spline-fit" ? fitTolerance : undefined, consumers: ["viewport", "plots", "probes", "diagnostics", "derived", "curve-mesh"], parameters: operation === "spline-fit" ? { controlPoints: Math.min(points.length, budget.maximumControlPoints, fitControls), degree: Math.min(fitDegree, points.length - 1), dimension: definition.dimension, closed: definition.domain.closed, domainMax: definition.domain.max, positionUnit: definition.units.position, parameterUnit: definition.units.parameter } : operation === "derived-operation" ? { operation: "translate-y", offset: 0.1 } : undefined });
    setLastRequest(request); setProgress(null); setPreviewSeen(false);
    runHandle(scientificJobRef.current!.submit(request, (value) => { setProgress(value); if (value.previewLabel === "coarse-preview") setPreviewSeen(true); }));
  };
  const retry = () => { if (!lastRequest) return; setProgress(null); runHandle(scientificJobRef.current!.submit({ ...lastRequest, requestId: `${lastRequest.requestId}:retry:${Date.now()}` }, setProgress)); };
  return <div data-testid="curve-worker-panel" style={{ marginTop: 8, borderTop: "1px solid #d6deea", paddingTop: 7, display: "grid", gap: 6 }}>
    <strong>Scientific job · Curve worker backend and dependency cache</strong>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}><label>Operation<select data-testid="curve-worker-operation" value={operation} onChange={(event) => setOperation(event.target.value as CurveWorkerOperation)} style={{ width: "100%" }}>{OPERATIONS.map((value) => <option key={value} value={value}>{CURVE_WORKER_OPERATION_LABELS[value]}</option>)}</select></label><label>Budget<select data-testid="curve-worker-workload" value={workload} onChange={(event) => setWorkload(event.target.value as CurveWorkloadClass)} style={{ width: "100%" }}>{WORKLOADS.map((value) => <option key={value}>{value}</option>)}</select></label></div>
    {operation === "spline-fit" && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
      <label>Degree<select aria-label="Fit degree" value={fitDegree} onChange={e => setFitDegree(Number(e.target.value))}>{[1,2,3].map(degree => <option key={degree}>{degree}</option>)}</select></label>
      <label>Controls<input aria-label="Fit control points" type="number" min={Math.min(fitDegree + 1, points.length)} max={CURVE_PERFORMANCE_BUDGETS[workload].maximumControlPoints} value={fitControls} onChange={e => setFitControls(Number(e.target.value))} style={{ width: "100%" }} /></label>
      <label>Tolerance<input aria-label="Fit tolerance" type="number" min={1e-12} step={0.001} value={fitTolerance} onChange={e => setFitTolerance(Number(e.target.value))} style={{ width: "100%" }} /></label>
    </div>}
    <div>Budget: ≤ {CURVE_PERFORMANCE_BUDGETS[workload].maximumSamples.toLocaleString()} samples · timeout {CURVE_PERFORMANCE_BUDGETS[workload].timeoutMs / 1000}s · transfer ≤ {CURVE_PERFORMANCE_BUDGETS[workload].maximumTransferBytes.toLocaleString()} bytes</div>
    <div style={{ display: "flex", gap: 4 }}><button data-testid="curve-worker-run" type="button" disabled={!!active || points.length < 2} onClick={run}>Run / reuse</button><button data-testid="curve-worker-cancel" type="button" disabled={!active} onClick={() => active?.cancel()}>Cancel</button><button data-testid="curve-worker-retry" type="button" disabled={!!active || !lastRequest || !artifact?.failure?.retryable} onClick={retry}>Retry</button></div>
    <div data-testid="curve-worker-lifecycle" style={{ border: "1px solid #bfdbfe", borderRadius: 6, background: "#eff6ff", padding: 6, display: "grid", gap: 2 }}>
      <strong>{active ? "running" : artifact?.state ?? "idle"}</strong>
      <span>{active?.requestId ?? artifact?.artifactId ?? "No request"}</span>
      {progress && <span>Progress {Math.round(progress.fraction * 100)}% · {progress.phase}</span>}
      {previewSeen && <span>Progressive result: coarse-preview (cannot replace full result)</span>}
      {artifact && <span>{artifact.output.length.toLocaleString()} values · {artifact.runtimeMs.toFixed(2)} ms · consumers {artifact.consumers.length}</span>}
      {artifact?.warnings.map(warning => <span key={warning}>{warning}</span>)}
      {artifact?.failure && <span style={{ color: "#9a3412" }}>{artifact.failure.code}: {artifact.failure.message} {artifact.failure.detail}</span>}
      {fitView.error && <span>{fitView.error}</span>}
      {fitView.fit && <div data-testid="curve-worker-fit-result" style={{ display: "grid", gap: 3 }}>
        <strong>{fitView.fit.accepted ? "Measured tolerance met" : "Measured tolerance not met"}</strong>
        <span>degree {fitView.fit.definition.degree} · {fitView.fit.definition.controlPoints.length} controls · {fitView.fit.residuals.length} measured samples</span>
        <span>Maximum residual {fitView.fit.maximumResidual.toPrecision(6)} · RMS {fitView.fit.rmsResidual.toPrecision(6)} · requested {fitView.fit.tolerance}</span>
        <span>{fitView.fit.residualBasis}; no global error bound.</span>
        <button data-testid="curve-worker-fit-download" type="button" onClick={() => downloadSplineFit(fitView.fit!, { curveId: artifact!.curveId, curveRevision: artifact!.curveRevision, cacheKey: artifact!.cacheKey, fingerprint: lastRequest?.curveFingerprint, dependencies: lastRequest?.dependencies, units: { position: lastRequest?.parameters?.positionUnit, parameter: lastRequest?.parameters?.parameterUnit } })}>Download fitted spline and residuals</button>
        {onEditFittedSpline&&<><button data-testid="curve-worker-fit-edit" type="button" disabled={!!active||!lastRequest||lastRequest.curveFingerprint!==definition.fingerprint||artifact?.curveId!==definition.identity.curveId||artifact?.curveRevision!==definition.identity.curveRevision}
          onClick={()=>{try{if(artifact&&lastRequest)onEditFittedSpline(artifact,lastRequest);}catch(error){setFitNotice(String(error));}}}>Create editable fitted Curve</button>
          <span>Creates a separate scene source with creation residuals retained. Later control or knot edits do not recertify its tolerance. Interactive editing: up to 256 controls and 8192 observations.</span></>}
        {fitNotice&&<p role="status">{fitNotice}</p>}
      </div>}
      {kernelPublication && <span data-testid="curve-worker-kernel-publication">Kernel result: {kernelPublication}</span>}
    </div>
    <div data-testid="curve-worker-cache">Cache: {coordinatorRef.current.cache.size} artifacts · {coordinatorRef.current.cache.byteLength.toLocaleString()} / {CURVE_OUTPUT_LIMITS.cacheBytes.toLocaleString()} bytes · render {CURVE_OUTPUT_LIMITS.renderPoints} · plots {CURVE_OUTPUT_LIMITS.plotPoints} · glyphs {CURVE_OUTPUT_LIMITS.frameGlyphs}</div>
  </div>;
};
