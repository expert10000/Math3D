import type { CanonicalSurfaceDefinition } from "../surfaceAnalysis/contracts";
import type { SurfaceAnalysisResultStore } from "../surfaceAnalysis/infrastructure";
import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { qualifySavedSurfaceResult } from "../surfaceAnalysis/savedSurfaceResults";

export type SurfaceSavedResultsControls = {
  references: readonly SavedSurfaceResultReference[];
  onInspect: (referenceId: string) => void;
  onRecompute: (referenceId: string) => void;
  onForget: (referenceId: string) => void;
};

export function SurfaceSavedResultsPanel({ definition, store, references, onInspect, onRecompute, onForget }:
  SurfaceSavedResultsControls & { definition: CanonicalSurfaceDefinition; store: SurfaceAnalysisResultStore }) {
  return <details data-testid="surface-saved-results">
    <summary>Saved results ({references.length})</summary>
    <p>References retain provenance. Numerical arrays are available only for computations still in this session.</p>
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
            <button type="button" disabled={!qualification.canInspect} onClick={() => onInspect(reference.id)}>Inspect saved result</button>
            <button type="button" disabled={!qualification.canRecompute} onClick={() => onRecompute(reference.id)}>Recompute current</button>
            <button type="button" title="Remove this reference; keep the Surface and computed data" onClick={() => onForget(reference.id)}>Forget reference</button>
          </div>
        </li>;
      })}
    </ul>
  </details>;
}
