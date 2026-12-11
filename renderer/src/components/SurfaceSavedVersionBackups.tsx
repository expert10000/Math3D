import { useEffect, useRef, useState } from "react";
import type { SavedSurfaceResultReference } from "../surfaceAnalysis/persistence";
import { IndexedDBSurfaceSnapshotArtifacts, loadSurfaceSnapshotReference, type SurfaceSnapshotBackupVersion } from "../surfaceAnalysis/surfaceSnapshotArtifacts";
import { downloadSurfaceSnapshot } from "./surfaceSnapshotDownload";

type BackupProps = {
  reference: SavedSurfaceResultReference;
  disabled?: boolean;
  onInspect?: (reference: SavedSurfaceResultReference, target: SurfaceSnapshotBackupVersion) => Promise<void>;
};
type Version = SurfaceSnapshotBackupVersion["version"];
type VersionFeedback = { kind: "error" | "status"; text: string };

function BackupVersions({ reference, disabled, onInspect }: BackupProps) {
  const [store] = useState(() => new IndexedDBSurfaceSnapshotArtifacts());
  const [versions, setVersions] = useState<SurfaceSnapshotBackupVersion[]>();
  const [listError, setListError] = useState<string>();
  const [pending, setPending] = useState<Version>();
  const [feedback, setFeedback] = useState<Partial<Record<Version, VersionFeedback>>>({});
  const session = useRef<{ closed: boolean }>(null);

  useEffect(() => {
    const request = { closed: false };
    session.current = request;
    setVersions(undefined);
    setListError(undefined);
    setPending(undefined);
    setFeedback({});
    void store.backupVersions(reference).then(result => {
      if (!request.closed) setVersions(result);
    }).catch((reason: unknown) => {
      if (!request.closed) setListError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => { request.closed = true; };
  }, [reference, store]);

  async function actOnVersion(target: SurfaceSnapshotBackupVersion, action: "inspect" | "download") {
    const request = session.current;
    if (!request || request.closed || pending) return;
    setPending(target.version);
    setFeedback(previous => ({ ...previous, [target.version]: undefined }));
    try {
      if (action === "inspect") {
        await onInspect?.(reference, target);
        return;
      }
      const loaded = await loadSurfaceSnapshotReference(target.reference, store);
      if (request.closed) return;
      downloadSurfaceSnapshot(loaded, true, target.backupId);
      setFeedback(previous => ({ ...previous, [target.version]: { kind: "status", text: "Backup verified. Download started." } }));
    } catch (reason) {
      if (!request.closed) {
        const text = reason instanceof Error ? reason.message : String(reason);
        setFeedback(previous => ({ ...previous, [target.version]: { kind: "error", text } }));
      }
    } finally {
      if (!request.closed) setPending(undefined);
    }
  }

  return <fieldset data-testid="surface-snapshot-backups" style={{ flexBasis: "100%", minWidth: 0 }}>
    <legend>Snapshot backups</legend>
    {listError ? <div role="alert">{listError}</div>
      : !versions ? <div role="status">Finding saved versions…</div>
        : <>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {versions.map(target => {
              const recordedAt = new Date(target.reference.resultReceipt?.updatedAt ?? NaN);
              const result = feedback[target.version];
              return <li key={target.version} data-testid={`surface-snapshot-backup-${target.version}`}>
                <strong>{target.version === "latest" ? "Latest saved version" : "Previous saved version"}</strong>
                {Number.isNaN(recordedAt.getTime()) ? <div>Recorded time unavailable</div>
                  : <div>Recorded <time dateTime={recordedAt.toISOString()}>{recordedAt.toLocaleString()}</time></div>}
                <div>Backup ID {target.backupId ? <code>{target.backupId}</code> : "unavailable"}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {onInspect && <button type="button" disabled={disabled || pending !== undefined} onClick={() => void actOnVersion(target, "inspect")}>
                    Inspect this version
                  </button>}
                  <button type="button" disabled={disabled || pending !== undefined} onClick={() => void actOnVersion(target, "download")}>
                    Verify and download
                  </button>
                </div>
                {pending === target.version && <div role="status">Verifying snapshot…</div>}
                {result && <div role={result.kind === "error" ? "alert" : "status"}>{result.text}</div>}
              </li>;
            })}
          </ul>
          {versions.length === 1 && <p>No previous version is retained.</p>}
        </>}
  </fieldset>;
}

export function SurfaceSavedVersionBackups({ reference, disabled, onInspect }: BackupProps) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-expanded={open} disabled={disabled && !open} onClick={() => setOpen(value => !value)}>
      Back up versions
    </button>
    {open && <BackupVersions reference={reference} disabled={disabled} onInspect={onInspect} />}
  </>;
}
