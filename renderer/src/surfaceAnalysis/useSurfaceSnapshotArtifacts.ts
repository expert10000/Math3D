import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { serializeSurfaceAnalysisWorkspace, type SavedSurfaceResultReference, type SurfaceAnalysisWorkspaceDocument } from "./persistence";
import { importPortableSurfaceSnapshot, readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { IndexedDBSurfaceSnapshotArtifacts, mergeSurfaceSnapshotCheckpoints, persistSurfaceSnapshotArtifact,
  planSurfaceSnapshotImport, sameSurfaceSnapshotReference, SurfaceSnapshotCommitQueue, type SurfaceSnapshotBackupVersion,
  type SurfaceSnapshotRepairTarget, type SurfaceSnapshotVersionInfo } from "./surfaceSnapshotArtifacts";
import { MAX_SURFACE_PORTABLE_FILE_BYTES } from "./surfaceSnapshotArtifactTypes";
import type { SurfaceSavedResultMessage } from "../components/SurfaceSavedResultsPanel";

async function readSnapshotFile(file: File) {
  if (file.size > MAX_SURFACE_PORTABLE_FILE_BYTES) throw new Error("Portable Surface snapshot file exceeds the 192 MiB import limit.");
  return importPortableSurfaceSnapshot(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
}

/** Owns asynchronous artifact operations, without publishing any result into live analysis. */
export function useSurfaceSnapshotArtifacts(document: SurfaceAnalysisWorkspaceDocument,
  setDocument: Dispatch<SetStateAction<SurfaceAnalysisWorkspaceDocument>>, workspaceKey: string) {
  const documentRef = useRef(document); documentRef.current = document;
  const [store] = useState(() => new IndexedDBSurfaceSnapshotArtifacts());
  const [queue] = useState(() => new SurfaceSnapshotCommitQueue());
  const generation = useRef(0);
  const [message, setMessage] = useState<SurfaceSavedResultMessage | null>(null);
  const [pending, setPending] = useState(0);
  const [selection, setSelection] = useState<{ snapshot: SavedSurfaceResultReference; version?: SurfaceSnapshotVersionInfo } | null>(null);
  const [repairTargets, setRepairTargets] = useState<SurfaceSnapshotRepairTarget[]>([]);
  const selectedRef = useRef<string | null>(null);
  const error = useCallback((prefix: string, reason: unknown) => setMessage({ kind: "error",
    text: `${prefix}: ${reason instanceof Error ? reason.message : String(reason)}` }), []);

  const clearView = useCallback(() => {
    selectedRef.current = null;
    setSelection(null);
  }, []);
  const close = useCallback(() => {
    generation.current++;
    setRepairTargets([]);
    clearView();
  }, [clearView]);

  const publish = useCallback((update: (value: SurfaceAnalysisWorkspaceDocument) => SurfaceAnalysisWorkspaceDocument, durable: boolean) => {
    const next = update(documentRef.current);
    try { localStorage.setItem(workspaceKey, serializeSurfaceAnalysisWorkspace(next)); }
    catch (reason) { if (!durable) throw reason; } // Checkpoint already committed. This is a startup cache.
    documentRef.current = next;
    setDocument(update);
  }, [setDocument, workspaceKey]);

  useEffect(() => {
    let active = true;
    void queue.run(async () => {
      const checkpoints = await store.restoreReferences(documentRef.current.savedResults);
      if (active) publish(value => ({ ...value, savedResults: mergeSurfaceSnapshotCheckpoints(value.savedResults, checkpoints) }), true);
    }).catch(reason => {
      if (active) error("Could not restore the Surface save index", reason);
    });
    return () => { active = false; };
  }, [error, publish, queue, store]);

  const commit = useCallback(async (reference: SavedSurfaceResultReference) => {
    await store.commitReference(reference, documentRef.current.savedResults.find(entry => entry.id === reference.id));
    const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value,
      savedResults: [...value.savedResults.filter(entry => entry.id !== reference.id), reference] });
    publish(update, true);
  }, [publish, store]);

  const show = useCallback((reference: SavedSurfaceResultReference, loaded: SavedSurfaceResultReference, token: number,
    version?: SurfaceSnapshotVersionInfo): boolean => {
    const current = documentRef.current.savedResults.find(entry => entry.id === reference.id);
    if (generation.current !== token || !sameSurfaceSnapshotReference(reference, current)) return false;
    const recovered = readSavedSurfaceSnapshot(loaded);
    if (!recovered.snapshot) throw new Error(recovered.error ?? "Saved Surface data is unavailable.");
    selectedRef.current = loaded.id;
    setSelection({ snapshot: loaded, version });
    return true;
  }, []);

  const save = useCallback(async (capture: () => SavedSurfaceResultReference): Promise<boolean> => {
    setMessage(null);
    setPending(count => count + 1);
    try {
      const reference = capture(); // Freeze current inputs before any asynchronous work.
      await queue.run(() => persistSurfaceSnapshotArtifact(reference, store, async stored => {
        await commit(stored);
        setRepairTargets(targets => targets.filter(target => target.reference.id !== stored.id));
        if (selectedRef.current === stored.id) clearView();
      }));
      setMessage({ kind: "saved", text: `Exact Surface snapshot saved in artifact storage: ${reference.label}.` });
      return true;
    } catch (reason) { error("Surface snapshot not saved", reason); return false; }
    finally { setPending(count => count - 1); }
  }, [clearView, commit, error, queue, store]);

  const inspect = useCallback(async (referenceId: string): Promise<"snapshot" | "session" | "error"> => {
    setMessage(null);
    setRepairTargets([]);
    const token = ++generation.current;
    const reference = documentRef.current.savedResults.find(entry => entry.id === referenceId);
    if (!reference) return "error";
    if (selectedRef.current !== referenceId) clearView();
    if (!reference.snapshotArtifact && reference.snapshot === undefined) return "session";
    setPending(count => count + 1);
    try {
      const { loaded, recovered, repairTargets: targets, failure } = await store.inspectReference(reference);
      if (token !== generation.current) return "error";
      setRepairTargets(targets);
      if (!loaded) {
        clearView();
        error("Saved Surface snapshot could not be opened", failure);
        return "error";
      }
      if (!show(reference, loaded, token)) return "error";
      if (recovered) setMessage({ kind: "status",
        text: "The latest Surface snapshot is missing or damaged. Opened the previous verified save." });
      return "snapshot";
    } catch (reason) {
      if (token === generation.current) {
        clearView();
        error("Saved Surface snapshot could not be opened", reason);
      }
      return "error";
    } finally { setPending(count => count - 1); }
  }, [clearView, error, show, store]);

  const inspectVersion = useCallback(async (reference: SavedSurfaceResultReference, target: SurfaceSnapshotBackupVersion): Promise<void> => {
    const current = documentRef.current.savedResults.find(entry => entry.id === reference.id);
    if (!sameSurfaceSnapshotReference(reference, current)) {
      throw new Error("The saved versions changed. Reopen this result's versions and try again.");
    }
    const token = ++generation.current;
    clearView();
    setMessage(null);
    setPending(count => count + 1);
    try {
      const loaded = await store.loadRetainedVersion(reference, target);
      if (token !== generation.current) return;
      if (!show(reference, loaded, token, { version: target.version, backupId: target.backupId })) {
        throw new Error("The saved versions changed. Reopen this result's versions and try again.");
      }
    } finally { setPending(count => count - 1); }
  }, [clearView, show, store]);

  const importFile = useCallback(async (file: File): Promise<void> => {
    setMessage(null);
    const token = ++generation.current;
    setPending(count => count + 1);
    try {
      const incoming = await readSnapshotFile(file);
      let imported!: SavedSurfaceResultReference, alreadyPresent = false;
      await queue.run(() => persistSurfaceSnapshotArtifact(incoming, store, async stored => {
        const plan = planSurfaceSnapshotImport(documentRef.current.savedResults, stored, incoming.snapshot!);
        imported = plan.reference; alreadyPresent = plan.alreadyPresent;
        await commit(imported);
      }));
      setRepairTargets(targets => targets.filter(target => target.reference.snapshotArtifact.id !== imported.snapshotArtifact?.id));
      show(imported, { ...imported, snapshot: incoming.snapshot }, token);
      setMessage({ kind: "saved", text: alreadyPresent ? "Surface snapshot already present; its data and existing label were retained."
        : `Portable Surface snapshot imported: ${imported.label}. The active source is unchanged.` });
    } catch (reason) { error("Surface snapshot could not be imported", reason); }
    finally { setPending(count => count - 1); }
  }, [commit, error, queue, show, store]);

  const repairSnapshot = useCallback(async (target: SurfaceSnapshotRepairTarget, file: File): Promise<void> => {
    const current = documentRef.current.savedResults.find(reference => reference.id === target.reference.id);
    if (!current?.snapshotArtifact) return;
    const latestArtifactId = current.snapshotArtifact.id;
    const token = ++generation.current;
    setMessage(null);
    setPending(count => count + 1);
    try {
      const incoming = await readSnapshotFile(file);
      if (incoming.snapshot === undefined) throw new Error("This backup does not contain a Surface snapshot.");
      const serialized = incoming.snapshot;
      const restored = await queue.run(() => store.repairReference(target, latestArtifactId, serialized));
      if (!show(current, restored, token)) return;
      setRepairTargets(targets => targets.filter(entry => entry !== target));
      setMessage({ kind: "saved", text: target.version === "latest"
        ? "Restored the latest Surface snapshot from backup."
        : "Restored and opened the previous Surface snapshot from backup." });
    } catch (reason) {
      if (token === generation.current) error("Surface snapshot repair failed", reason);
    } finally { setPending(count => count - 1); }
  }, [error, queue, show, store]);

  const forget = useCallback(async (referenceId: string): Promise<void> => {
    setMessage(null);
    generation.current++;
    setPending(count => count + 1);
    try {
      await queue.run(async () => {
        const reference = documentRef.current.savedResults.find(entry => entry.id === referenceId);
        if (!reference) return;
        const durable = !!(reference.snapshotArtifact || reference.snapshot);
        if (durable) await store.forgetReference(referenceId);
        setRepairTargets(targets => targets.filter(target => target.reference.id !== referenceId));
        const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value, savedResults: value.savedResults.filter(reference => reference.id !== referenceId) });
        publish(update, durable);
        if (selectedRef.current === referenceId) clearView();
      });
      setMessage({ kind: "saved", text: "Saved reference forgotten; live source and computed results retained." });
    } catch (reason) { error("Saved reference could not be forgotten", reason); }
    finally { setPending(count => count - 1); }
  }, [clearView, error, publish, queue, store]);

  return { message, busy: pending > 0, selectedSnapshot: selection?.snapshot ?? null, selectedSnapshotVersion: selection?.version,
    repairTargets, repairSnapshot, save, inspect, inspectVersion, importFile, forget, close };
}
