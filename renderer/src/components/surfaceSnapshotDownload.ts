import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { exportPortableSurfaceSnapshot } from "../surfaceAnalysis/savedSurfaceSnapshot";
import { surfaceSnapshotFingerprint } from "../surfaceAnalysis/surfaceSnapshotArtifactTypes";

export function downloadSurfaceSnapshot(
  reference: SavedSurfaceResultReference,
  portable: boolean,
  backupId = reference.snapshotArtifact && surfaceSnapshotFingerprint(reference.snapshotArtifact),
): void {
  const content = portable ? exportPortableSurfaceSnapshot(reference) : reference.snapshot;
  if (!content) throw new Error("This Surface version has no snapshot to download.");
  const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    const suffix = backupId ? `-${backupId}` : "";
    anchor.download = `surface-snapshot-${portable ? "portable-" : ""}${reference.kind}-r${reference.identity.surfaceRevision}${suffix}.json`;
    anchor.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
