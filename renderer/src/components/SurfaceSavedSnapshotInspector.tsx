import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { readSavedSurfaceSnapshot, type SavedSurfaceSnapshot } from "../surfaceAnalysis/savedSurfaceSnapshot";
import { requiresRecordedSurfacePatchMeshVerification, verifyRecordedSurfacePatchMesh, type RecordedMeshVerification } from "../surfaceAnalysis/recordedSurfacePatchMeshVerification";
import type { SurfaceSnapshotVersionInfo } from "../surfaceAnalysis/surfaceSnapshotArtifacts";
import { SurfaceAnalysisReportPanel } from "./SurfaceAnalysisReport";
import { SurfaceConvergenceEvidence } from "./SurfaceConvergencePanel";
import { downloadRecordedSurfaceConvergence, downloadSurfaceSnapshot } from "./surfaceSnapshotDownload";
import "./surfaceSavedSnapshot.css";

const noop = () => {};
const format = (value: unknown) => typeof value === "number" && Object.is(value, -0) ? "-0" : String(value);

/** Expand bounded portions of the original data without constructing a giant DOM tree. */
function SnapshotValues({ value, label }: { value: unknown; label: string }) {
  const [open, setOpen] = useState(false), [count, setCount] = useState(50);
  if (value === null || typeof value !== "object") return <div><strong>{label}:</strong> {format(value)}</div>;
  const typed = ArrayBuffer.isView(value);
  const keys = typed ? null : Object.keys(value);
  const length = typed ? (value as unknown as ArrayLike<number>).length : keys!.length;
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{label} · {typed ? value.constructor.name : Array.isArray(value) ? "Array" : "Object"} ({length})</summary>
    {open && <div style={{ paddingLeft: 10, overflowWrap: "anywhere" }}>
      {Array.from({ length: Math.min(count, length) }, (_, index) => {
        const key = typed ? String(index) : keys![index];
        return <SnapshotValues key={key} label={key} value={(value as Record<string, unknown>)[key]} />;
      })}
      {count < length && <button type="button" onClick={() => setCount(count + 50)}>Show next {Math.min(50, length - count)}</button>}
    </div>}
  </details>;
}

class SnapshotReportBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div role="alert">The saved report preview is unavailable. Inspect or export the recorded data below.</div> : this.props.children; }
}

function SavedReport({ snapshot, onOpenRecordedMesh }: {
  snapshot: SavedSurfaceSnapshot; onOpenRecordedMesh?: (snapshot: SavedSurfaceSnapshot) => void;
}) {
  const view = snapshot.reportView;
  const [field, setField] = useState(view?.field ?? "K");
  const [verified, setVerified] = useState<{ snapshot: SavedSurfaceSnapshot; result: RecordedMeshVerification | null } | null>(null);
  const report = snapshot.report;
  if (!report) return null;
  const { convergence, definition, recordedPatchMesh, sections } = report;
  const requiresVerification = requiresRecordedSurfacePatchMeshVerification(report);
  const verification = verified?.snapshot === snapshot ? verified.result : null;
  const warnings = convergence
    ? [...new Set(sections.find(section => section.kind === "surface-convergence")?.warnings)]
      .filter(warning => !convergence.notes.includes(warning))
    : [];
  return <>
    <label>Saved report field <select aria-label="Saved report field" value={field} onChange={event => setField(event.target.value as typeof field)}>
      {["K", "H", "k1", "k2", "shapeIndex", "curvedness"].map(value => <option key={value}>{value}</option>)}
    </select></label>
    <p>Section statuses and display settings below were recorded at save time.</p>
    <details className="surface-snapshot-convergence" data-testid="surface-saved-convergence">
      <summary>Recorded convergence</summary>
      {convergence ? <div className="surface-convergence">
        {convergence.rows.length > 0 && <div className="surface-convergence-actions">
          <button type="button" onClick={() => downloadRecordedSurfaceConvergence(snapshot)}>Download convergence CSV</button>
          {requiresVerification && <button type="button" onClick={() => setVerified({ snapshot, result: verifyRecordedSurfacePatchMesh(report) })}>
            Verify recorded mesh
          </button>}
          {recordedPatchMesh && onOpenRecordedMesh && <button type="button"
            disabled={requiresVerification && verification?.status !== "verified"}
            aria-describedby={requiresVerification ? "surface-recorded-mesh-verification" : undefined}
            onClick={() => onOpenRecordedMesh(snapshot)}>
            Open recorded mesh in Mesh
          </button>}
        </div>}
        {requiresVerification && <p id="surface-recorded-mesh-verification" data-testid="surface-recorded-mesh-verification" role="status">
          {verification?.status === "verified"
            ? `Recorded mesh verified · triangle area ${verification.meshArea.toPrecision(10)} · recorded area ${verification.recordedArea.toPrecision(10)} ${definition.units.length}².`
            : verification?.status === "inconsistent" ? `Mesh verification failed. ${verification.reason}`
              : "Verify the recorded mesh before opening it."}
        </p>}
        <SurfaceConvergenceEvidence result={convergence} lengthUnit={definition.units.length} />
        {warnings.length > 0 && <ul aria-label="Recorded convergence warnings">
          {warnings.map(warning => <li key={warning}>{warning}</li>)}
        </ul>}
      </div> : <p>No convergence study recorded.</p>}
    </details>
    <fieldset className="surface-snapshot-report" disabled style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} aria-label="Read-only saved report">
      <SurfaceAnalysisReportPanel report={snapshot.report} selectedField={field} selectedSampleIndex={null}
        viewerImage={view?.viewerImage ?? null} chartLinked={false} fieldLinked={false}
        chartControls={{ field: "metricDeterminant", onChangeField: noop, visible: [], onToggle: noop, curvature: snapshot.report.curvature,
          palette: view?.palette ?? "blueRed", selectedSampleIndex: null, sourceLabel: "Recorded snapshot" }}
        range={view?.range} palette={view?.palette} rangeMode={view?.rangeMode}
        onSelectField={noop} onSelectRegion={noop} onSelectChartRegion={noop} onToggleLayer={noop}
        onProbe={noop} onComputeCurvature={noop} onComputeChart={noop} onCollectFeatures={noop}
        onSave={noop} onExport={noop} onPrint={noop} />
    </fieldset>
  </>;
}

export function SurfaceSavedSnapshotInspector({ reference, version, onClose, onOpenRecordedMesh }: {
  reference: SavedSurfaceResultReference; version?: SurfaceSnapshotVersionInfo; onClose: () => void;
  onOpenRecordedMesh?: (snapshot: SavedSurfaceSnapshot) => void;
}) {
  const versionHeading = useRef<HTMLDivElement>(null);
  useEffect(() => { if (version) versionHeading.current?.focus(); }, [version]);
  const { snapshot, error } = readSavedSurfaceSnapshot(reference);
  if (!snapshot) return <div role="alert">{error ?? "No saved numerical snapshot is available."}</div>;
  const data = snapshot.result.payload!.data;
  const recordedAt = new Date(snapshot.result.updatedAt);
  return <section data-testid="surface-saved-snapshot" data-reference-id={reference.id} style={{ display: "grid", gap: 6, marginTop: 8 }}>
    <strong>{reference.label} · saved snapshot</strong>
    {version && <div ref={versionHeading} tabIndex={-1} data-testid="surface-saved-snapshot-version">
      <strong>{version.version === "latest" ? "Latest saved version" : "Previous saved version"}</strong>
      {Number.isNaN(recordedAt.getTime()) ? <div>Recorded time unavailable</div>
        : <div>Recorded <time dateTime={recordedAt.toISOString()}>{recordedAt.toLocaleString()}</time></div>}
      <div>Backup ID {version.backupId ? <code>{version.backupId}</code> : "unavailable"}</div>
    </div>}
    <div role="status">Read-only recorded data · {reference.identity.surfaceId}@{reference.identity.surfaceRevision}. The active Surface and its live results are unchanged.</div>
    <div>Method: {snapshot.result.payload!.method} · backend: {snapshot.result.backend} · result version {snapshot.result.resultVersion}</div>
    <div>Units: {snapshot.definition.units.length} · orientation: {snapshot.definition.orientation.convention} ({snapshot.definition.orientation.sign})</div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      <button type="button" onClick={() => downloadSurfaceSnapshot(reference, false)}>Export exact snapshot JSON</button>
      <button type="button" onClick={() => downloadSurfaceSnapshot(reference, true, version?.backupId)}>Export portable snapshot</button>
      <button type="button" onClick={onClose}>Close saved snapshot</button>
    </div>
    {data.kind === "local-probe" && <div data-testid="surface-saved-probe-values">
      <div>Probe: {data.probeId}</div><div>Position: {data.position.map(format).join(", ")}</div>
      <div>Angle: {data.normalCurvature.angleDeg}° · K: {format(data.gaussianCurvature)} · H: {format(data.meanCurvature)}</div>
      <div>Classification: {data.classification} · normal curvature: {format(data.normalCurvature.value)}</div>
    </div>}
    {(data.kind === "curve-layers" || data.kind === "feature-layers") && <div data-testid="surface-saved-layer-values">
      {data.layers.map(layer => <div key={layer.layerId}><strong>{layer.label}</strong> · {layer.state} · {layer.layerKind}
        <div>Geometry: {layer.polylines.length} polylines{"points" in layer ? ` · ${layer.points.length} points` : ""}</div>
        <SnapshotValues label="Statistics" value={layer.statistics} /><SnapshotValues label="Parameters" value={layer.parameters} />
      </div>)}
    </div>}
    {snapshot.report && <SnapshotReportBoundary key={`${snapshot.result.resultVersion}:${snapshot.result.updatedAt}`}><SavedReport snapshot={snapshot} onOpenRecordedMesh={onOpenRecordedMesh} /></SnapshotReportBoundary>}
    <SnapshotValues label="Complete saved data and provenance" value={snapshot} />
  </section>;
}
