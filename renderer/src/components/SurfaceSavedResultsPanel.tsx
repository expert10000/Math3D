import type { CanonicalSurfaceDefinition } from "../surfaceAnalysis/contracts";
import type { SurfaceAnalysisResultStore } from "../surfaceAnalysis/infrastructure";
import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { qualifySavedSurfaceResult } from "../surfaceAnalysis/savedSurfaceResults";
import { SurfaceSavedSnapshotInspector } from "./SurfaceSavedSnapshotInspector";

export type SurfaceSavedResultMessage = { kind: "saved" | "status" | "error"; text: string };
export function SurfaceSavedResultStatus({ message }: { message?: SurfaceSavedResultMessage | null }) {
  return message ? <div data-testid="surface-saved-result-message" role={message.kind === "error" ? "alert" : "status"}>{message.text}</div> : null;
}

export type SurfaceSavedResultsControls = {
  references: readonly SavedSurfaceResultReference[];
  onInspect: (referenceId: string) => void;
  onRecompute: (referenceId: string) => void;
  onForget: (referenceId: string) => void;
  selectedSnapshot?: SavedSurfaceResultReference | null;
  onCloseSnapshot?: () => void;
  message?: SurfaceSavedResultMessage | null;
  busy?: boolean;
  onImport?: (file: File) => void | Promise<void>;
};

export function SurfaceSavedResultsPanel({ definition, store, references, onInspect, onRecompute, onForget, selectedSnapshot, onCloseSnapshot, message, busy, onImport }:
  SurfaceSavedResultsControls & { definition: CanonicalSurfaceDefinition; store: SurfaceAnalysisResultStore }) {
  return <><SurfaceSavedResultStatus message={message} />
    {busy && <div role="status" data-testid="surface-snapshot-storage-busy">Working with saved snapshots…</div>}
    <details data-testid="surface-saved-results">
    <summary>Saved results ({references.length})</summary>
    <p>Saved snapshots retain exact data and source definitions across reloads. Older references without snapshots may contain only metadata.</p>
    {onImport && <label>Import snapshot JSON <input type="file" accept=".json,application/json" aria-label="Import Surface snapshot" disabled={busy}
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void onImport(file); }} /></label>}
    {!references.length && <div>No saved result references.</div>}
    <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
      {references.map(reference => {
        const qualification = qualifySavedSurfaceResult(reference, definition, store);
        return <li key={reference.id} data-testid="surface-saved-result" data-reference-id={reference.id} data-status={qualification.status}
          style={{ borderTop: "1px solid #e2e8f0", paddingTop: 6 }}>
          <strong>{reference.label}</strong>
          <div>{reference.identity.surfaceId}@{reference.identity.surfaceRevision} · {reference.kind} · {reference.variant}</div>
          <div><strong>{qualification.status}</strong> · {qualification.reason}</div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
            <button type="button" disabled={busy || !qualification.canInspect} onClick={() => onInspect(reference.id)}>Inspect saved result</button>
            <button type="button" disabled={busy || !qualification.canRecompute} onClick={() => onRecompute(reference.id)}>Recompute current</button>
            <button type="button" disabled={busy} title="Remove this reference; keep the Surface and computed data" onClick={() => onForget(reference.id)}>Forget reference</button>
          </div>
        </li>;
      })}
    </ul>
  </details>
    {selectedSnapshot && <SurfaceSavedSnapshotInspector key={selectedSnapshot.snapshotArtifact?.id ?? selectedSnapshot.id}
      reference={selectedSnapshot} onClose={onCloseSnapshot ?? (() => {})} />}
  </>;
}
