import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { exportPortableSurfaceSnapshot, type SavedSurfaceSnapshot } from "../surfaceAnalysis/savedSurfaceSnapshot";
import { recordedSurfaceConvergenceCsv } from "../surfaceAnalysis/surfaceConvergenceCsv";
import { surfaceSnapshotFingerprint } from "../surfaceAnalysis/surfaceSnapshotArtifactTypes";

function downloadSurfaceEvidence(content: string, type: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadSurfaceSnapshot(
  reference: SavedSurfaceResultReference,
  portable: boolean,
  backupId = reference.snapshotArtifact && surfaceSnapshotFingerprint(reference.snapshotArtifact),
): void {
  const content = portable ? exportPortableSurfaceSnapshot(reference) : reference.snapshot;
  if (!content) throw new Error("This Surface version has no snapshot to download.");
  const suffix = backupId ? `-${backupId}` : "";
  const filename = `surface-snapshot-${portable ? "portable-" : ""}${reference.kind}-r${reference.identity.surfaceRevision}${suffix}.json`;
  downloadSurfaceEvidence(content, "application/json", filename);
}

export function downloadRecordedSurfaceConvergence(snapshot: SavedSurfaceSnapshot): void {
  const csv = recordedSurfaceConvergenceCsv(snapshot);
  if (csv === null) return;
  const { surfaceRevision } = snapshot.definition.identity;
  const filename = `surface-convergence-r${surfaceRevision}-${snapshot.result.updatedAt}.csv`;
  downloadSurfaceEvidence(csv, "text/csv;charset=utf-8", filename);
}
