import type { SavedSurfaceSnapshot } from "../surfaceAnalysis/savedSurfaceSnapshot";
import type { CanonicalSurfaceDefinition } from "../surfaceAnalysis/contracts";
import type { SurfaceAnalysisResultStore } from "../surfaceAnalysis/infrastructure";
import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { qualifySavedSurfaceResult } from "../surfaceAnalysis/savedSurfaceResults";
import type { SurfaceSnapshotBackupVersion, SurfaceSnapshotRepairTarget, SurfaceSnapshotVersionInfo } from "../surfaceAnalysis/surfaceSnapshotArtifacts";
import { surfaceSnapshotFingerprint } from "../surfaceAnalysis/surfaceSnapshotArtifactTypes";
import { SurfaceSavedSnapshotInspector } from "./SurfaceSavedSnapshotInspector";
import { SurfaceSavedVersionBackups } from "./SurfaceSavedVersionBackups";

export type SurfaceSavedResultMessage = { kind: "saved" | "status" | "error"; text: string };
export function SurfaceSavedResultStatus({ message }: { message?: SurfaceSavedResultMessage | null }) {
  return message ? <div data-testid="surface-saved-result-message" role={message.kind === "error" ? "alert" : "status"}>{message.text}</div> : null;
}

export type SurfaceSavedResultsControls = {
  references: readonly SavedSurfaceResultReference[];
  onInspect: (referenceId: string) => void;
  onInspectVersion?: (reference: SavedSurfaceResultReference, target: SurfaceSnapshotBackupVersion) => Promise<void>;
  onRecompute: (referenceId: string) => void;
  onForget: (referenceId: string) => void;
  selectedSnapshot?: SavedSurfaceResultReference | null;
  selectedSnapshotVersion?: SurfaceSnapshotVersionInfo;
  onCloseSnapshot?: () => void;
  onOpenRecordedMesh?: (snapshot: SavedSurfaceSnapshot) => void;
  message?: SurfaceSavedResultMessage | null;
  busy?: boolean;
  onImport?: (file: File) => void | Promise<void>;
  repairTargets?: readonly SurfaceSnapshotRepairTarget[];
  onRepair?: (target: SurfaceSnapshotRepairTarget, file: File) => void | Promise<void>;
};

function SnapshotFileInput({ label, name = label, disabled, onFile }: {
  label: string; name?: string; disabled?: boolean; onFile: (file: File) => void | Promise<void>;
}) {
  return <label>{label} <input type="file" accept=".json,application/json" aria-label={name} disabled={disabled}
    onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void onFile(file); }} /></label>;
}

export function SurfaceSavedResultsPanel({ definition, store, references, onInspect, onInspectVersion, onRecompute, onForget, selectedSnapshot, selectedSnapshotVersion, onCloseSnapshot, onOpenRecordedMesh, message, busy, onImport, repairTargets = [], onRepair }:
  SurfaceSavedResultsControls & { definition: CanonicalSurfaceDefinition; store: SurfaceAnalysisResultStore }) {
  return <><SurfaceSavedResultStatus message={message} />
    {busy && <div role="status" data-testid="surface-snapshot-storage-busy">Working with saved snapshots…</div>}
    <details data-testid="surface-saved-results">
    <summary>Saved results ({references.length})</summary>
    <p>Saved snapshots retain exact data and source definitions across reloads. Older references without snapshots may contain only metadata.</p>
    {onImport && <SnapshotFileInput label="Import snapshot JSON" name="Import Surface snapshot" disabled={busy} onFile={onImport} />}
    {!references.length && <div>No saved result references.</div>}
    <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
      {references.map(reference => {
        const qualification = qualifySavedSurfaceResult(reference, definition, store);
        const targets = repairTargets.filter(target => target.reference.id === reference.id);
        return <li key={reference.id} data-testid="surface-saved-result" data-reference-id={reference.id} data-status={qualification.status}
          style={{ borderTop: "1px solid #e2e8f0", paddingTop: 6 }}>
          <strong>{reference.label}</strong>
          <div>{reference.identity.surfaceId}@{reference.identity.surfaceRevision} · {reference.kind} · {reference.variant}</div>
          <div><strong>{qualification.status}</strong> · {qualification.reason}</div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
            <button type="button" disabled={busy || !qualification.canInspect} onClick={() => onInspect(reference.id)}>Inspect saved result</button>
            <button type="button" disabled={busy || !qualification.canRecompute} onClick={() => onRecompute(reference.id)}>Recompute current</button>
            <button type="button" disabled={busy} title="Remove this reference; keep the Surface and computed data" onClick={() => onForget(reference.id)}>Forget reference</button>
            {(reference.snapshotArtifact || reference.snapshot !== undefined) &&
              <SurfaceSavedVersionBackups key={reference.snapshotArtifact?.id ?? reference.id} reference={reference} disabled={busy} onInspect={onInspectVersion} />}
          </div>
          {onRepair && targets.length > 0 && <fieldset data-testid="surface-snapshot-repair" style={{ marginTop: 8 }}>
            <legend>Repair from backup</legend>
            <p>Choose an export of the version you want to restore. Its filename may include the backup ID shown here.</p>
            {targets.map(target => {
              const fingerprint = surfaceSnapshotFingerprint(target.reference.snapshotArtifact);
              const recordedAt = target.reference.resultReceipt?.updatedAt;
              return <div key={target.version} data-testid={`surface-snapshot-repair-${target.version}`}>
                <div><strong>{target.version === "latest" ? "Latest saved version" : "Previous saved version"}</strong>
                  {recordedAt !== undefined && <> · Recorded {new Date(recordedAt).toLocaleString()}</>}</div>
                <div>Backup ID <code>{fingerprint}</code></div>
                <SnapshotFileInput label={`Repair ${target.version} version from backup`} disabled={busy}
                  onFile={file => onRepair(target, file)} />
              </div>;
            })}
          </fieldset>}
        </li>;
      })}
    </ul>
  </details>
    {selectedSnapshot && <SurfaceSavedSnapshotInspector key={selectedSnapshot.snapshotArtifact?.id ?? selectedSnapshot.id}
      reference={selectedSnapshot} version={selectedSnapshotVersion} onClose={onCloseSnapshot ?? (() => {})}
      onOpenRecordedMesh={onOpenRecordedMesh} />}
  </>;
}
